import "server-only"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"
import type { Role } from "./permissions"
import { getStore } from "./store"
import type { Org, Store, User } from "./store/types"

export const ORG_COOKIE = "gw_org"

export interface Session {
  store: Store
  user: User
  orgs: { org: Org; role: Role }[]
  org: Org | null
  role: Role | null
}

/** Who is signed in and which organisation they are looking at. Membership is re-read on every request. */
export const getSession = cache(async function getSession(): Promise<Session | null> {
  const store = await getStore()
  const userId = await store.currentUserId()
  if (!userId) return null
  const user = await store.userById(userId)
  if (!user) return null
  const orgs = await store.orgsForUser(userId)
  const wanted = (await cookies()).get(ORG_COOKIE)?.value
  const current = orgs.find((o) => o.org.id === wanted) ?? orgs[0] ?? null
  return { store, user, orgs, org: current?.org ?? null, role: current?.role ?? null }
})

export async function requireSession(): Promise<Session> {
  const s = await getSession()
  if (!s) redirect("/login")
  return s
}

export type OrgSession = Session & { org: Org; role: Role }

export async function requireOrg(): Promise<OrgSession> {
  const s = await requireSession()
  if (!s.org || !s.role) redirect("/app/new")
  return s as OrgSession
}
