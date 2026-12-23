"use server"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"
import { hashPassword, verifyPassword } from "../crypto"
import { appUrl, deliver } from "../mail"
import { limited } from "../rate-limit"
import { ORG_COOKIE, requireSession } from "../session"
import { getStore } from "../store"
import { PostgresStore } from "../store/postgres"
import { done, fail, guard, text, type FormState } from "./state"

const email = z.email({ error: "Enter a valid email address." }).max(200)
const password = z.string().min(10, { error: "Use at least 10 characters." }).max(200)
const name = z.string().min(1, { error: "Enter your name." }).max(80)

// A real scrypt hash so a missing account takes as long to reject as a wrong password.
const DUMMY = "scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const parsed = z.object({ name, email, password, org: z.string().max(80) }).safeParse({
      name: text(form, "name"), email: text(form, "email"), password: String(form.get("password") ?? ""), org: text(form, "org"),
    })
    if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])))
    if (await limited("signup", 10, 60 * 60_000)) return fail("Too many sign-ups from here. Try again in an hour.")
    const store = await getStore()
    if (await store.userByEmail(parsed.data.email)) return fail("An account with that email already exists. Sign in instead.", { email: "Already registered." })

    const user = await store.createUser({ email: parsed.data.email, name: parsed.data.name, passwordHash: await hashPassword(parsed.data.password) })
    const invite = text(form, "invite")
    if (!invite) {
      const org = await store.createOrg(parsed.data.org || `${parsed.data.name.split(" ")[0]}'s team`, user.id)
      await store.log(org.id, user.name, "org.create", `Created ${org.name}`)
    }
    const token = await store.createToken("verify", user.id, 24 * 60)
    await deliver(store, {
      to: user.email,
      subject: "Confirm your email for Gangway",
      body: `Hi ${user.name.split(" ")[0]}, confirm this address to finish setting up your account. The link works for 24 hours.`,
      link: appUrl(`/verify?token=${token}`),
    })
    await store.signIn(user.id)
    await store.commit()
    redirect(invite ? `/invite/${encodeURIComponent(invite)}` : "/app")
  })
}

export async function logIn(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const address = text(form, "email").toLowerCase()
    const pw = String(form.get("password") ?? "")
    if (!address || !pw) return fail("Enter your email and password.")
    if (await limited("login", 8, 15 * 60_000, address)) return fail("Too many attempts. Wait 15 minutes, or reset your password.")
    const store = await getStore()
    const user = await store.userByEmail(address)
    const ok = await verifyPassword(pw, user?.passwordHash ?? DUMMY)
    if (!user || !ok) return fail("That email and password don't match an account.")
    await store.signIn(user.id)
    await store.commit()
    const next = text(form, "next")
    redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/app")
  })
}

export async function logOut() {
  const store = await getStore()
  await store.signOut()
  await store.commit()
  ;(await cookies()).delete(ORG_COOKIE)
  redirect("/login")
}

export async function forgotPassword(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const address = text(form, "email").toLowerCase()
    if (!email.safeParse(address).success) return fail("Enter a valid email address.", { email: "Enter a valid email address." })
    if (await limited("forgot", 5, 60 * 60_000, address)) return fail("Too many reset requests. Try again in an hour.")
    const store = await getStore()
    const user = await store.userByEmail(address)
    if (user) {
      const token = await store.createToken("reset", user.id, 30)
      await deliver(store, {
        to: user.email,
        subject: "Reset your Gangway password",
        body: "Someone asked to reset the password for this account. If it was you, use the link within 30 minutes. If not, ignore this email.",
        link: appUrl(`/reset?token=${token}`),
      })
      await store.commit()
    }
    // Same answer either way, so this form can't be used to find out who has an account.
    return done("If that address has an account, a reset link is on its way. It works for 30 minutes.")
  })
}

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const parsed = password.safeParse(String(form.get("password") ?? ""))
    if (!parsed.success) return fail(parsed.error.issues[0].message, { password: parsed.error.issues[0].message })
    const store = await getStore()
    const userId = await store.consumeToken("reset", text(form, "token"))
    if (!userId) return fail("This reset link has expired or was already used. Ask for a new one.")
    await store.updateUser(userId, { passwordHash: await hashPassword(parsed.data), emailVerified: true })
    if (store instanceof PostgresStore) await store.endSessionsFor(userId)
    await store.signIn(userId)
    await store.commit()
    redirect("/app")
  })
}

export async function verifyEmail(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const store = await getStore()
    const userId = await store.consumeToken("verify", text(form, "token"))
    if (!userId) return fail("This link has expired or was already used. Sign in and send a new one from Settings.")
    await store.updateUser(userId, { emailVerified: true })
    await store.commit()
    return done("Email confirmed. You're all set.")
  })
}

export async function resendVerification(): Promise<FormState> {
  return guard(async () => {
    const { store, user } = await requireSession()
    if (user.emailVerified) return done("Your email is already confirmed.")
    if (await limited("verify", 5, 60 * 60_000, user.id)) return fail("We've sent several already. Check your outbox or try in an hour.")
    const token = await store.createToken("verify", user.id, 24 * 60)
    await deliver(store, { to: user.email, subject: "Confirm your email for Gangway", body: "Here's a fresh link to confirm this address. It works for 24 hours.", link: appUrl(`/verify?token=${token}`) })
    await store.commit()
    return done(`Sent a new link to ${user.email}.`)
  })
}

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const parsed = name.safeParse(text(form, "name"))
    if (!parsed.success) return fail(parsed.error.issues[0].message, { name: parsed.error.issues[0].message })
    const { store, user } = await requireSession()
    await store.updateUser(user.id, { name: parsed.data })
    await store.commit()
    return done("Name saved.")
  })
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const { store, user } = await requireSession()
    if (!(await verifyPassword(String(form.get("current") ?? ""), user.passwordHash))) return fail("Your current password isn't right.", { current: "Doesn't match." })
    const parsed = password.safeParse(String(form.get("next") ?? ""))
    if (!parsed.success) return fail(parsed.error.issues[0].message, { next: parsed.error.issues[0].message })
    await store.updateUser(user.id, { passwordHash: await hashPassword(parsed.data) })
    await store.commit()
    return done("Password changed.")
  })
}
