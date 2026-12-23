import "server-only"
import { deflateRawSync } from "node:zlib"
import { hashToken, newId, newToken, seal, unseal } from "../crypto"
import type { Role } from "../permissions"
import type { ActivityEntry, Email, Invite, Member, Org, Project, Store, TokenKind, User } from "./types"

/**
 * The demo store: a visitor's entire workspace — users, organisations,
 * members, invites, projects, activity and outbox — compressed, encrypted and
 * authenticated into one cookie. Every rule still runs on the server; the
 * visitor can't read or alter the state, and no database is shared between
 * visitors. Size is capped to fit a cookie, trimming the oldest activity first.
 */
export interface CookieJar {
  get(name: string): string | undefined
  set(name: string, value: string, maxAgeSeconds: number): void
  delete(name: string): void
}

interface World {
  v: 1
  currentUserId: string | null
  users: User[]
  orgs: Org[]
  memberships: { orgId: string; userId: string; role: Role; joinedAt: string }[]
  invites: (Invite & { tokenHash: string })[]
  tokens: { kind: TokenKind; userId: string; hash: string; expiresAt: string }[]
  projects: Project[]
  activity: ActivityEntry[]
  outbox: Email[]
}

export const SANDBOX_COOKIE = "gw_sandbox"
const MAX_COOKIE = 3900
const LIMITS = { users: 8, orgs: 3, projects: 40, activity: 60, outbox: 12 }

const empty = (): World => ({
  v: 1, currentUserId: null, users: [], orgs: [], memberships: [], invites: [], tokens: [], projects: [], activity: [], outbox: [],
})
const now = () => new Date().toISOString()
const addMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString()

export class SandboxFull extends Error {}

/** An invite without its token hash. */
function publicInvite(i: Invite & { tokenHash: string }): Invite {
  return { id: i.id, orgId: i.orgId, email: i.email, role: i.role, invitedBy: i.invitedBy, createdAt: i.createdAt, expiresAt: i.expiresAt }
}

export class SandboxStore implements Store {
  readonly kind = "sandbox" as const
  private world: World
  private dirty = false

  constructor(private jar: CookieJar) {
    const raw = jar.get(SANDBOX_COOKIE)
    const world = raw ? unseal<World>(raw) : null
    this.world = world?.v === 1 ? world : empty()
  }

  private touch() {
    this.dirty = true
  }

  async currentUserId() {
    const id = this.world.currentUserId
    return id && this.world.users.some((u) => u.id === id) ? id : null
  }
  async signIn(userId: string) {
    this.world.currentUserId = userId
    this.touch()
  }
  async signOut() {
    this.world.currentUserId = null
    this.touch()
  }

  async userById(id: string) {
    return this.world.users.find((u) => u.id === id) ?? null
  }
  async userByEmail(email: string) {
    const e = email.trim().toLowerCase()
    return this.world.users.find((u) => u.email === e) ?? null
  }
  async createUser(input: { email: string; name: string; passwordHash: string }) {
    if (this.world.users.length >= LIMITS.users) throw new SandboxFull("This demo workspace holds 8 people. Reset it to start again.")
    const user: User = { id: newId("usr"), email: input.email.trim().toLowerCase(), name: input.name, passwordHash: input.passwordHash, emailVerified: false, createdAt: now() }
    this.world.users.push(user)
    this.touch()
    return user
  }
  async updateUser(id: string, patch: Partial<Pick<User, "name" | "passwordHash" | "emailVerified">>) {
    const u = this.world.users.find((x) => x.id === id)
    if (u) Object.assign(u, patch)
    this.touch()
  }

  async createToken(kind: TokenKind, userId: string, ttlMinutes: number) {
    const token = newToken()
    this.world.tokens = this.world.tokens.filter((t) => !(t.kind === kind && t.userId === userId))
    this.world.tokens.push({ kind, userId, hash: hashToken(token), expiresAt: addMinutes(ttlMinutes) })
    this.touch()
    return token
  }
  async consumeToken(kind: TokenKind, token: string) {
    const hash = hashToken(token)
    const t = this.world.tokens.find((x) => x.kind === kind && x.hash === hash)
    if (!t) return null
    this.world.tokens = this.world.tokens.filter((x) => x !== t)
    this.touch()
    return t.expiresAt > now() ? t.userId : null
  }

  async createOrg(name: string, ownerId: string) {
    if (this.world.orgs.length >= LIMITS.orgs) throw new SandboxFull("This demo workspace holds 3 organisations.")
    const org: Org = { id: newId("org"), name, plan: "free", subscription: null, stripeCustomerId: null, createdAt: now() }
    this.world.orgs.push(org)
    this.world.memberships.push({ orgId: org.id, userId: ownerId, role: "owner", joinedAt: now() })
    this.touch()
    return org
  }
  async org(id: string) {
    return this.world.orgs.find((o) => o.id === id) ?? null
  }
  async updateOrg(id: string, patch: Partial<Pick<Org, "name" | "plan" | "subscription" | "stripeCustomerId">>) {
    const o = this.world.orgs.find((x) => x.id === id)
    if (o) Object.assign(o, patch)
    this.touch()
  }
  async orgByStripeCustomer(customerId: string) {
    return this.world.orgs.find((o) => o.stripeCustomerId === customerId) ?? null
  }
  async orgsForUser(userId: string) {
    return this.world.memberships
      .filter((m) => m.userId === userId)
      .flatMap((m) => {
        const org = this.world.orgs.find((o) => o.id === m.orgId)
        return org ? [{ org, role: m.role }] : []
      })
  }
  async deleteOrg(id: string) {
    const w = this.world
    w.orgs = w.orgs.filter((o) => o.id !== id)
    w.memberships = w.memberships.filter((m) => m.orgId !== id)
    w.invites = w.invites.filter((i) => i.orgId !== id)
    w.projects = w.projects.filter((p) => p.orgId !== id)
    w.activity = w.activity.filter((a) => a.orgId !== id)
    this.touch()
  }

  async members(orgId: string): Promise<Member[]> {
    return this.world.memberships
      .filter((m) => m.orgId === orgId)
      .flatMap((m) => {
        const u = this.world.users.find((x) => x.id === m.userId)
        return u ? [{ user: { id: u.id, email: u.email, name: u.name }, role: m.role, joinedAt: m.joinedAt }] : []
      })
  }
  async role(orgId: string, userId: string) {
    return this.world.memberships.find((m) => m.orgId === orgId && m.userId === userId)?.role ?? null
  }
  async addMember(orgId: string, userId: string, role: Role) {
    if (!this.world.memberships.some((m) => m.orgId === orgId && m.userId === userId)) {
      this.world.memberships.push({ orgId, userId, role, joinedAt: now() })
      this.touch()
    }
  }
  async setRole(orgId: string, userId: string, role: Role) {
    const m = this.world.memberships.find((x) => x.orgId === orgId && x.userId === userId)
    if (m) m.role = role
    this.touch()
  }
  async removeMember(orgId: string, userId: string) {
    this.world.memberships = this.world.memberships.filter((m) => !(m.orgId === orgId && m.userId === userId))
    this.touch()
  }

  async createInvite(input: Omit<Invite, "id" | "createdAt" | "expiresAt">) {
    const token = newToken()
    const invite: Invite = { ...input, email: input.email.trim().toLowerCase(), id: newId("inv"), createdAt: now(), expiresAt: addMinutes(7 * 24 * 60) }
    this.world.invites = this.world.invites.filter((i) => !(i.orgId === input.orgId && i.email === invite.email))
    this.world.invites.push({ ...invite, tokenHash: hashToken(token) })
    this.touch()
    return { invite, token }
  }
  async invites(orgId: string) {
    return this.world.invites.filter((i) => i.orgId === orgId).map(publicInvite)
  }
  async inviteByToken(token: string) {
    const hash = hashToken(token)
    const found = this.world.invites.find((i) => i.tokenHash === hash)
    if (!found || found.expiresAt < now()) return null
    return publicInvite(found)
  }
  async deleteInvite(id: string) {
    this.world.invites = this.world.invites.filter((i) => i.id !== id)
    this.touch()
  }

  async projects(orgId: string) {
    // Reverse first so projects created in the same millisecond still list newest first.
    return this.world.projects.filter((p) => p.orgId === orgId).reverse().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
  async createProject(orgId: string, name: string, userId: string) {
    if (this.world.projects.length >= LIMITS.projects) throw new SandboxFull("This demo workspace holds 40 projects.")
    const p: Project = { id: newId("prj"), orgId, name, createdBy: userId, createdAt: now() }
    this.world.projects.push(p)
    this.touch()
    return p
  }
  async deleteProject(orgId: string, id: string) {
    this.world.projects = this.world.projects.filter((p) => !(p.orgId === orgId && p.id === id))
    this.touch()
  }

  async log(orgId: string, actor: string, action: string, detail: string) {
    this.world.activity.push({ id: newId("act"), orgId, actor, action, detail, at: now() })
    this.world.activity = this.world.activity.slice(-LIMITS.activity)
    this.touch()
  }
  async activity(orgId: string) {
    return this.world.activity.filter((a) => a.orgId === orgId).reverse()
  }

  async sendEmail(email: Omit<Email, "id" | "at">) {
    this.world.outbox.push({ ...email, id: newId("eml"), at: now() })
    this.world.outbox = this.world.outbox.slice(-LIMITS.outbox)
    this.touch()
  }
  async outbox(recipient?: string) {
    return [...this.world.outbox].reverse().filter((e) => !recipient || e.to === recipient)
  }

  async commit() {
    if (!this.dirty) return
    let sealed = seal(this.world)
    // Trim the least important history until it fits a cookie.
    while (sealed.length > MAX_COOKIE && (this.world.activity.length > 5 || this.world.outbox.length > 2)) {
      if (this.world.outbox.length > 2) this.world.outbox = this.world.outbox.slice(-Math.max(2, this.world.outbox.length - 3))
      if (this.world.activity.length > 5) this.world.activity = this.world.activity.slice(-Math.max(5, this.world.activity.length - 10))
      sealed = seal(this.world)
    }
    if (sealed.length > MAX_COOKIE) throw new SandboxFull("This demo workspace is full. Reset it to start again.")
    this.jar.set(SANDBOX_COOKIE, sealed, 7 * 24 * 3600)
    this.dirty = false
  }

  /** Size of the sealed cookie, for the settings page. Computed without encrypting, so it's safe to call while rendering. */
  size() {
    const compressed = deflateRawSync(Buffer.from(JSON.stringify(this.world))).length + 28
    return Math.ceil((compressed * 4) / 3)
  }
}
