"use server"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { seedDemo } from "../seed"
import { ORG_COOKIE, requireOrg } from "../session"
import { cookieJar, storeMode } from "../store"
import { SANDBOX_COOKIE, SandboxStore } from "../store/sandbox"
import { fail, guard, text, type FormState } from "./state"

/** A fresh sandbox with the fictional Fernhollow Labs team, signed in as its owner. */
export async function startDemo() {
  if (storeMode() !== "sandbox") redirect("/signup")
  const jar = await cookieJar()
  jar.delete(SANDBOX_COOKIE)
  const store = new SandboxStore({ ...jar, get: () => undefined })
  const { ownerId, orgId } = await seedDemo(store)
  await store.signIn(ownerId)
  await store.commit()
  ;(await cookies()).set(ORG_COOKIE, orgId, { path: "/", sameSite: "lax", httpOnly: true })
  redirect("/app")
}

export async function resetSandbox() {
  if (storeMode() !== "sandbox") redirect("/app")
  const jar = await cookies()
  jar.delete(SANDBOX_COOKIE)
  jar.delete(ORG_COOKIE)
  redirect("/")
}

/** Sandbox only: sign in as another member of the demo team to see what their role allows. */
export async function viewAs(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    if (storeMode() !== "sandbox") return fail("Only available in the demo sandbox.")
    const s = await requireOrg()
    const target = (await s.store.members(s.org.id)).find((m) => m.user.id === text(form, "userId"))
    if (!target) return fail("That person isn't in this organisation.")
    await s.store.signIn(target.user.id)
    await s.store.commit()
    redirect("/app")
  })
}
