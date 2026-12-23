"use server"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { seatLimit, seatsNeeded } from "../billing"
import { appUrl, deliver } from "../mail"
import { can, canActOn, ROLE_LABEL, type Role } from "../permissions"
import { canAddProject, PLANS } from "../plans"
import { ORG_COOKIE, requireOrg, requireSession } from "../session"
import { done, fail, guard, text, type FormState } from "./state"

const NO = "Your role doesn't allow that. Ask an owner or admin."

export async function createProject(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "project.create")) return fail(NO)
    const name = text(form, "name")
    if (!name || name.length > 60) return fail("Give the project a name of up to 60 characters.", { name: "Required, up to 60 characters." })
    const existing = await s.store.projects(s.org.id)
    if (!canAddProject(PLANS[s.org.plan], existing.length)) {
      return fail(`The ${PLANS[s.org.plan].name} plan includes ${PLANS[s.org.plan].maxProjects} projects. Upgrade in Billing to add more.`)
    }
    await s.store.createProject(s.org.id, name, s.user.id)
    await s.store.log(s.org.id, s.user.name, "project.create", `Created ${name}`)
    await s.store.commit()
    revalidatePath("/app")
    return done(`Created ${name}.`)
  })
}

export async function deleteProject(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "project.delete")) return fail(NO)
    const project = (await s.store.projects(s.org.id)).find((p) => p.id === text(form, "id"))
    if (!project) return fail("That project no longer exists.")
    await s.store.deleteProject(s.org.id, project.id)
    await s.store.log(s.org.id, s.user.name, "project.delete", `Deleted ${project.name}`)
    await s.store.commit()
    revalidatePath("/app")
    return done(`Deleted ${project.name}.`)
  })
}

export async function inviteMember(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "member.invite")) return fail(NO)
    const parsed = z.object({ email: z.email({ error: "Enter a valid email address." }), role: z.enum(["admin", "member"]) }).safeParse({ email: text(form, "email").toLowerCase(), role: text(form, "role") })
    if (!parsed.success) return fail("Check the email address and role.", { email: parsed.error.issues[0].message })
    if (parsed.data.role === "admin" && s.role !== "owner") return fail("Only the owner can invite admins.")
    const [members, invites] = await Promise.all([s.store.members(s.org.id), s.store.invites(s.org.id)])
    if (members.some((m) => m.user.email === parsed.data.email)) return fail(`${parsed.data.email} is already in ${s.org.name}.`, { email: "Already a member." })
    const pendingOther = invites.filter((i) => i.email !== parsed.data.email).length
    const limit = seatLimit(s.org)
    if (seatsNeeded(members.length, pendingOther + 1) > limit) {
      return fail(s.org.subscription
        ? `All ${limit} paid seats are in use or invited. Add a seat in Billing first.`
        : `The Free plan has ${limit} seats. Upgrade in Billing to invite more people.`)
    }
    const { token } = await s.store.createInvite({ orgId: s.org.id, email: parsed.data.email, role: parsed.data.role, invitedBy: s.user.id })
    await deliver(s.store, {
      to: parsed.data.email,
      subject: `${s.user.name} invited you to ${s.org.name}`,
      body: `You've been invited to join ${s.org.name} on Gangway as ${ROLE_LABEL[parsed.data.role].toLowerCase()}. The invite works for 7 days.`,
      link: appUrl(`/invite/${token}`),
    })
    await s.store.log(s.org.id, s.user.name, "member.invite", `Invited ${parsed.data.email} as ${ROLE_LABEL[parsed.data.role]}`)
    await s.store.commit()
    revalidatePath("/app/team")
    return done(`Invite sent to ${parsed.data.email}.`)
  })
}

export async function revokeInvite(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "member.invite")) return fail(NO)
    const invite = (await s.store.invites(s.org.id)).find((i) => i.id === text(form, "id"))
    if (!invite) return fail("That invite is already gone.")
    await s.store.deleteInvite(invite.id)
    await s.store.log(s.org.id, s.user.name, "member.invite", `Withdrew the invite for ${invite.email}`)
    await s.store.commit()
    revalidatePath("/app/team")
    return done(`Withdrew the invite for ${invite.email}.`)
  })
}

export async function acceptInvite(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireSession()
    const invite = await s.store.inviteByToken(text(form, "token"))
    if (!invite) return fail("This invite has expired or was withdrawn. Ask for a new one.")
    if (invite.email !== s.user.email) return fail(`This invite is for ${invite.email}. You're signed in as ${s.user.email}.`)
    const org = await s.store.org(invite.orgId)
    if (!org) return fail("That organisation no longer exists.")
    await s.store.addMember(org.id, s.user.id, invite.role)
    await s.store.deleteInvite(invite.id)
    await s.store.log(org.id, s.user.name, "member.join", `Joined ${org.name} as ${ROLE_LABEL[invite.role]}`)
    await s.store.commit()
    ;(await cookies()).set(ORG_COOKIE, org.id, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 365 * 24 * 3600 })
    redirect("/app")
  })
}

export async function changeRole(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    const role = text(form, "role") as Role
    const targetId = text(form, "userId")
    const target = (await s.store.members(s.org.id)).find((m) => m.user.id === targetId)
    if (!target) return fail("That person is no longer in this organisation.")
    if (!canActOn({ id: s.user.id, role: s.role }, { id: target.user.id, role: target.role }, "member.role")) return fail(NO)
    if (role === "owner") {
      // Handing over ownership: the old owner stays on as an admin.
      await s.store.setRole(s.org.id, target.user.id, "owner")
      await s.store.setRole(s.org.id, s.user.id, "admin")
      await s.store.log(s.org.id, s.user.name, "member.role", `Made ${target.user.name} the owner`)
    } else if (role === "admin" || role === "member") {
      await s.store.setRole(s.org.id, target.user.id, role)
      await s.store.log(s.org.id, s.user.name, "member.role", `Changed ${target.user.name} to ${ROLE_LABEL[role]}`)
    } else return fail("Pick a role.")
    await s.store.commit()
    revalidatePath("/app/team")
    return done(role === "owner" ? `${target.user.name} is now the owner.` : `${target.user.name} is now ${ROLE_LABEL[role].toLowerCase()}.`)
  })
}

export async function removeMember(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    const target = (await s.store.members(s.org.id)).find((m) => m.user.id === text(form, "userId"))
    if (!target) return fail("That person is no longer in this organisation.")
    if (!canActOn({ id: s.user.id, role: s.role }, { id: target.user.id, role: target.role }, "member.remove")) return fail(NO)
    await s.store.removeMember(s.org.id, target.user.id)
    await s.store.log(s.org.id, s.user.name, "member.remove", `Removed ${target.user.name}`)
    await s.store.commit()
    revalidatePath("/app/team")
    return done(`Removed ${target.user.name}. Their seat is free again.`)
  })
}

export async function leaveOrg(): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (s.role === "owner") return fail("Hand ownership to someone else before you leave.")
    await s.store.removeMember(s.org.id, s.user.id)
    await s.store.log(s.org.id, s.user.name, "member.remove", "Left the organisation")
    await s.store.commit()
    ;(await cookies()).delete(ORG_COOKIE)
    redirect("/app")
  })
}

export async function renameOrg(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "org.rename")) return fail(NO)
    const name = text(form, "name")
    if (!name || name.length > 80) return fail("Use a name of up to 80 characters.", { name: "Required, up to 80 characters." })
    await s.store.updateOrg(s.org.id, { name })
    await s.store.log(s.org.id, s.user.name, "org.rename", `Renamed the organisation to ${name}`)
    await s.store.commit()
    return done("Organisation renamed.")
  })
}

export async function deleteOrg(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "org.delete")) return fail(NO)
    if (text(form, "confirm") !== s.org.name) return fail(`Type ${s.org.name} exactly to confirm.`, { confirm: "Doesn't match." })
    if (s.org.subscription && s.org.subscription.status !== "canceled" && s.org.subscription.provider === "stripe") {
      return fail("Cancel the subscription in Billing first, so nobody is charged for a deleted organisation.")
    }
    await s.store.deleteOrg(s.org.id)
    await s.store.commit()
    ;(await cookies()).delete(ORG_COOKIE)
    redirect("/app")
  })
}

export async function createOrg(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireSession()
    const name = text(form, "name")
    if (!name || name.length > 80) return fail("Use a name of up to 80 characters.", { name: "Required, up to 80 characters." })
    const org = await s.store.createOrg(name, s.user.id)
    await s.store.log(org.id, s.user.name, "org.create", `Created ${name}`)
    await s.store.commit()
    ;(await cookies()).set(ORG_COOKIE, org.id, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 365 * 24 * 3600 })
    redirect("/app")
  })
}

export async function switchOrg(form: FormData) {
  const s = await requireSession()
  const id = text(form, "orgId")
  if (s.orgs.some((o) => o.org.id === id)) {
    ;(await cookies()).set(ORG_COOKIE, id, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 365 * 24 * 3600 })
  }
  redirect("/app")
}
