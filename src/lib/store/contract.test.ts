import assert from "node:assert/strict"
import { after, before, describe, test } from "node:test"
import { PostgresStore, closePool, getPool } from "./postgres"
import { seedDemo } from "../seed"
import { SandboxStore, type CookieJar } from "./sandbox"
import type { Store } from "./types"

/**
 * One suite, two stores. The sandbox always runs; Postgres runs when
 * TEST_DATABASE_URL points at a database it may wipe.
 */
function memoryJar(): CookieJar & { raw: Map<string, string> } {
  const raw = new Map<string, string>()
  return { raw, get: (n) => raw.get(n), set: (n, v) => void raw.set(n, v), delete: (n) => void raw.delete(n) }
}

const PG = process.env.TEST_DATABASE_URL
const kinds: { name: string; open: (jar: CookieJar) => Store }[] = [{ name: "sandbox", open: (jar) => new SandboxStore(jar) }]
if (PG) kinds.push({ name: "postgres", open: (jar) => new PostgresStore(jar, PG) })

if (PG) {
  before(async () => {
    const pool = getPool(PG)
    await new PostgresStore(memoryJar(), PG).userById("warm-up")
    await pool.query("truncate gw_users, gw_orgs, gw_outbox, gw_webhook_events cascade")
  })
  after(closePool)
}

const unique = () => Math.random().toString(36).slice(2, 8)

for (const kind of kinds) {
  describe(`${kind.name} store`, () => {
    /** Commit and reopen from the same cookies, the way the next request would. */
    async function reopen(store: Store, jar: CookieJar) {
      await store.commit()
      return kind.open(jar)
    }

    test("users: create, find by email in any case, update, persist", async () => {
      const jar = memoryJar()
      let store = kind.open(jar)
      const email = `ada-${unique()}@example.com`
      const u = await store.createUser({ email: email.toUpperCase(), name: "Ada", passwordHash: "h" })
      assert.equal(u.email, email)
      assert.equal(u.emailVerified, false)
      await store.updateUser(u.id, { name: "Ada L", emailVerified: true })
      store = await reopen(store, jar)
      const found = await store.userByEmail(`  ${email.toUpperCase()} `)
      assert.equal(found?.id, u.id)
      assert.equal(found?.name, "Ada L")
      assert.equal(found?.emailVerified, true)
      assert.equal(await store.userByEmail("nobody@example.com"), null)
    })

    test("sessions: sign in survives a reopen, sign out ends it", async () => {
      const jar = memoryJar()
      let store = kind.open(jar)
      const u = await store.createUser({ email: `s-${unique()}@example.com`, name: "S", passwordHash: "h" })
      assert.equal(await store.currentUserId(), null)
      await store.signIn(u.id)
      store = await reopen(store, jar)
      assert.equal(await store.currentUserId(), u.id)
      await store.signOut()
      store = await reopen(store, jar)
      assert.equal(await store.currentUserId(), null)
    })

    test("tokens: single use, kind-checked, and a new one replaces the old", async () => {
      const jar = memoryJar()
      let store = kind.open(jar)
      const u = await store.createUser({ email: `t-${unique()}@example.com`, name: "T", passwordHash: "h" })
      const first = await store.createToken("reset", u.id, 30)
      const second = await store.createToken("reset", u.id, 30)
      store = await reopen(store, jar)
      assert.equal(await store.consumeToken("reset", first), null, "older token is replaced")
      assert.equal(await store.consumeToken("verify", second), null, "wrong kind")
      assert.equal(await store.consumeToken("reset", second), u.id)
      assert.equal(await store.consumeToken("reset", second), null, "second use fails")
      const expired = await store.createToken("verify", u.id, -1)
      assert.equal(await store.consumeToken("verify", expired), null, "expired")
    })

    test("organisations: creator is owner; plan, subscription and Stripe customer round-trip", async () => {
      const jar = memoryJar()
      let store = kind.open(jar)
      const u = await store.createUser({ email: `o-${unique()}@example.com`, name: "O", passwordHash: "h" })
      const org = await store.createOrg("Fernhollow Labs", u.id)
      assert.equal(org.plan, "free")
      const sub = { provider: "test" as const, externalId: `sub_${unique()}`, plan: "team" as const, seats: 4, status: "active" as const, currentPeriodEnd: "2027-01-23T00:00:00.000Z", cancelAtPeriodEnd: false }
      const cus = `cus_${unique()}`
      await store.updateOrg(org.id, { plan: "team", subscription: sub, stripeCustomerId: cus })
      store = await reopen(store, jar)
      assert.equal(await store.role(org.id, u.id), "owner")
      const again = await store.org(org.id)
      assert.deepEqual(again?.subscription, sub)
      assert.equal(again?.plan, "team")
      assert.equal((await store.orgByStripeCustomer(cus))?.id, org.id)
      const mine = await store.orgsForUser(u.id)
      assert.equal(mine.length, 1)
      assert.equal(mine[0].role, "owner")
      await store.updateOrg(org.id, { plan: "free", subscription: null })
      assert.equal((await store.org(org.id))?.subscription, null)
    })

    test("members: add is idempotent, roles change, removal sticks", async () => {
      const jar = memoryJar()
      let store = kind.open(jar)
      const owner = await store.createUser({ email: `m1-${unique()}@example.com`, name: "Owner", passwordHash: "h" })
      const other = await store.createUser({ email: `m2-${unique()}@example.com`, name: "Other", passwordHash: "h" })
      const org = await store.createOrg("Team", owner.id)
      await store.addMember(org.id, other.id, "member")
      await store.addMember(org.id, other.id, "admin")
      assert.equal(await store.role(org.id, other.id), "member", "second add doesn't change the role")
      await store.setRole(org.id, other.id, "admin")
      store = await reopen(store, jar)
      const members = await store.members(org.id)
      assert.deepEqual(members.map((m) => [m.user.name, m.role]), [["Owner", "owner"], ["Other", "admin"]])
      await store.removeMember(org.id, other.id)
      store = await reopen(store, jar)
      assert.equal(await store.role(org.id, other.id), null)
      assert.equal((await store.orgsForUser(other.id)).length, 0)
    })

    test("invites: token lookup, re-inviting replaces the old link, withdrawal", async () => {
      const jar = memoryJar()
      let store = kind.open(jar)
      const owner = await store.createUser({ email: `i-${unique()}@example.com`, name: "I", passwordHash: "h" })
      const org = await store.createOrg("Team", owner.id)
      const a = await store.createInvite({ orgId: org.id, email: "New@Example.com", role: "member", invitedBy: owner.id })
      const b = await store.createInvite({ orgId: org.id, email: "new@example.com", role: "admin", invitedBy: owner.id })
      store = await reopen(store, jar)
      assert.equal(await store.inviteByToken(a.token), null, "old link stops working")
      const found = await store.inviteByToken(b.token)
      assert.equal(found?.email, "new@example.com")
      assert.equal(found?.role, "admin")
      assert.equal((await store.invites(org.id)).length, 1)
      await store.deleteInvite(b.invite.id)
      store = await reopen(store, jar)
      assert.equal(await store.inviteByToken(b.token), null)
    })

    test("projects: newest first, and deletes are scoped to the organisation", async () => {
      const jar = memoryJar()
      let store = kind.open(jar)
      const u = await store.createUser({ email: `p-${unique()}@example.com`, name: "P", passwordHash: "h" })
      const one = await store.createOrg("One", u.id)
      const two = await store.createOrg("Two", u.id)
      const first = await store.createProject(one.id, "First", u.id)
      await store.createProject(one.id, "Second", u.id)
      const theirs = await store.createProject(two.id, "Theirs", u.id)
      await store.deleteProject(one.id, theirs.id)
      store = await reopen(store, jar)
      assert.deepEqual((await store.projects(one.id)).map((p) => p.name), ["Second", "First"])
      assert.equal((await store.projects(two.id)).length, 1, "another org's project survives")
      await store.deleteProject(one.id, first.id)
      assert.deepEqual((await store.projects(one.id)).map((p) => p.name), ["Second"])
    })

    test("deleting an organisation removes its members, invites and projects", async () => {
      const jar = memoryJar()
      let store = kind.open(jar)
      const u = await store.createUser({ email: `d-${unique()}@example.com`, name: "D", passwordHash: "h" })
      const org = await store.createOrg("Doomed", u.id)
      await store.createProject(org.id, "X", u.id)
      const inv = await store.createInvite({ orgId: org.id, email: "x@example.com", role: "member", invitedBy: u.id })
      await store.deleteOrg(org.id)
      store = await reopen(store, jar)
      assert.equal(await store.org(org.id), null)
      assert.equal((await store.orgsForUser(u.id)).length, 0)
      assert.equal((await store.projects(org.id)).length, 0)
      assert.equal(await store.inviteByToken(inv.token), null)
    })

    test("activity and outbox: newest first, scoped and filterable", async () => {
      const jar = memoryJar()
      let store = kind.open(jar)
      const u = await store.createUser({ email: `a-${unique()}@example.com`, name: "A", passwordHash: "h" })
      const org = await store.createOrg("Logged", u.id)
      await store.log(org.id, "A", "project.create", "one")
      await new Promise((r) => setTimeout(r, 5))
      await store.log(org.id, "A", "project.create", "two")
      const to = `mail-${unique()}@example.com`
      await store.sendEmail({ to, subject: "First", body: "b", link: null })
      await new Promise((r) => setTimeout(r, 5))
      await store.sendEmail({ to, subject: "Second", body: "b", link: "https://example.com/x" })
      store = await reopen(store, jar)
      assert.deepEqual((await store.activity(org.id)).map((e) => e.detail), ["two", "one"])
      const mail = await store.outbox(to)
      assert.deepEqual(mail.map((m) => m.subject), ["Second", "First"])
      assert.equal(mail[0].link, "https://example.com/x")
      assert.equal((await store.outbox("someone-else@example.com")).length, 0)
    })
  })
}

describe("sandbox only", () => {
  test("a tampered cookie is treated as an empty workspace", async () => {
    const jar = memoryJar()
    const store = new SandboxStore(jar)
    const u = await store.createUser({ email: "x@example.com", name: "X", passwordHash: "h" })
    await store.signIn(u.id)
    await store.commit()
    const sealed = jar.raw.get("gw_sandbox") as string
    const flipped = sealed.slice(0, 40) + (sealed[40] === "A" ? "B" : "A") + sealed.slice(41)
    jar.raw.set("gw_sandbox", flipped)
    const reopened = new SandboxStore(jar)
    assert.equal(await reopened.currentUserId(), null)
    assert.equal(await reopened.userByEmail("x@example.com"), null)
  })

  test("the cookie stays under the size limit as activity piles up", async () => {
    const jar = memoryJar()
    const store = new SandboxStore(jar)
    const u = await store.createUser({ email: "busy@example.com", name: "Busy Person", passwordHash: "scrypt$16384$" + "a".repeat(22) + "$" + "b".repeat(43) })
    const org = await store.createOrg("Busy Org", u.id)
    for (let i = 0; i < 30; i++) await store.createProject(org.id, `Project number ${i}`, u.id)
    for (let i = 0; i < 200; i++) await store.log(org.id, "Busy Person", "project.create", `Created Project number ${i} with a longer description`)
    for (let i = 0; i < 20; i++) await store.sendEmail({ to: "busy@example.com", subject: `Mail ${i}`, body: "A body long enough to matter for the cookie size. ".repeat(3), link: "https://gangway.example/reset?token=" + "t".repeat(43) })
    await store.commit()
    assert.ok((jar.raw.get("gw_sandbox") as string).length <= 3900)
    assert.equal((await new SandboxStore(jar).projects(org.id)).length, 30)
  })

  test("the seeded demo team fits in the cookie with room to work", async () => {
    const jar = memoryJar()
    const store = new SandboxStore(jar)
    const { ownerId, orgId } = await seedDemo(store)
    await store.signIn(ownerId)
    await store.commit()
    const size = (jar.raw.get("gw_sandbox") as string).length
    assert.ok(size < 2600, `seeded sandbox is ${size} bytes`)
    const reopened = new SandboxStore(jar)
    assert.equal(await reopened.currentUserId(), ownerId)
    assert.equal((await reopened.members(orgId)).length, 4)
    assert.equal((await reopened.org(orgId))?.plan, "team")
  })

  test("refuses to grow past its people limit", async () => {
    const store = new SandboxStore(memoryJar())
    for (let i = 0; i < 8; i++) await store.createUser({ email: `u${i}@example.com`, name: "U", passwordHash: "h" })
    await assert.rejects(store.createUser({ email: "u9@example.com", name: "U", passwordHash: "h" }), /holds 8 people/)
  })
})

if (PG) {
  describe("postgres only", () => {
    test("sessions are stored as hashes, never the cookie value", async () => {
      const jar = memoryJar()
      const store = new PostgresStore(jar, PG)
      const u = await store.createUser({ email: `h-${unique()}@example.com`, name: "H", passwordHash: "h" })
      await store.signIn(u.id)
      const cookie = jar.raw.get("gw_session") as string
      const { rows } = await getPool(PG).query("select token_hash from gw_sessions where user_id = $1", [u.id])
      assert.equal(rows.length, 1)
      assert.notEqual(rows[0].token_hash, cookie)
      await store.endSessionsFor(u.id)
      assert.equal(await store.currentUserId(), null)
    })
  })
}
