import "server-only"
import { nextPeriodEnd } from "./billing"
import { hashPassword } from "./crypto"
import type { Store } from "./store/types"

/** Fictional people and a fictional company for the demo. Every address is @example.com. */
export const DEMO_LOGIN = { email: "robin@example.com", password: "gangway-demo" }

const TEAM = [
  { name: "Priya Lane", email: "priya@example.com", role: "admin" as const },
  { name: "Tom Okafor", email: "tom@example.com", role: "member" as const },
  { name: "Mei Hart", email: "mei@example.com", role: "member" as const },
]

export async function seedDemo(store: Store): Promise<{ ownerId: string; orgId: string }> {
  const owner = await store.createUser({ email: DEMO_LOGIN.email, name: "Robin Ash", passwordHash: await hashPassword(DEMO_LOGIN.password) })
  await store.updateUser(owner.id, { emailVerified: true })
  const org = await store.createOrg("Fernhollow Labs", owner.id)

  const people: Record<string, string> = { [owner.id]: owner.name }
  for (const p of TEAM) {
    // Teammates can't sign in with a password; use "View as" in the demo bar to see their permissions.
    const u = await store.createUser({ email: p.email, name: p.name, passwordHash: "disabled" })
    await store.updateUser(u.id, { emailVerified: true })
    await store.addMember(org.id, u.id, p.role)
    people[u.id] = p.name
  }
  await store.updateOrg(org.id, {
    plan: "team",
    subscription: { provider: "test", externalId: "sub_test_fernhollow", plan: "team", seats: 6, status: "active", currentPeriodEnd: nextPeriodEnd(), cancelAtPeriodEnd: false },
  })
  await store.createInvite({ orgId: org.id, email: "dev@example.com", role: "member", invitedBy: owner.id })

  const ids = Object.keys(people)
  for (const [i, name] of ["Mobile app beta", "Pricing page test", "Customer portal", "Onboarding emails", "Spring launch site"].entries()) {
    await store.createProject(org.id, name, ids[i % ids.length])
  }
  await store.log(org.id, "Robin Ash", "billing", "Subscribed to Team with 6 seats")
  await store.log(org.id, "Robin Ash", "member.invite", "Invited priya@example.com as Admin")
  await store.log(org.id, "Priya Lane", "member.join", "Joined Fernhollow Labs")
  await store.log(org.id, "Priya Lane", "project.create", "Created Customer portal")
  await store.log(org.id, "Robin Ash", "member.invite", "Invited dev@example.com as Member")
  await store.sendEmail({
    to: DEMO_LOGIN.email,
    subject: "Welcome to Fernhollow Labs on Gangway",
    body: "This is the demo outbox. Sign-up checks, invites and password resets you trigger here land in this list instead of a real inbox.",
    link: null,
  })
  return { ownerId: owner.id, orgId: org.id }
}
