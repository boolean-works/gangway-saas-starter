import "server-only"
import { Pool, type PoolClient } from "pg"
import { hashToken, newId, newToken } from "../crypto"
import type { Subscription } from "../billing"
import type { Role } from "../permissions"
import type { PlanId } from "../plans"
import type { CookieJar } from "./sandbox"
import { SCHEMA } from "./schema"
import type { ActivityEntry, Email, Invite, Org, Project, Store, TokenKind, User } from "./types"

/**
 * The real store: one Postgres database shared by every user. Sessions are
 * random tokens in an httpOnly cookie; only their SHA-256 hash is stored, so a
 * leaked database can't be used to sign in. Every query is parameterised.
 */
export const SESSION_COOKIE = "gw_session"
const SESSION_DAYS = 30

let pool: Pool | null = null
let ready: Promise<void> | null = null

export function getPool(url = process.env.DATABASE_URL): Pool {
  if (!url) throw new Error("DATABASE_URL is not set")
  if (!pool) {
    pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 })
    ready = pool.query(SCHEMA).then(() => undefined)
  }
  return pool
}

export async function closePool() {
  await pool?.end()
  pool = null
  ready = null
}

type Row = Record<string, unknown>
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v))

const toUser = (r: Row): User => ({
  id: r.id as string, email: r.email as string, name: r.name as string,
  passwordHash: r.password_hash as string, emailVerified: r.email_verified as boolean, createdAt: iso(r.created_at),
})
const toOrg = (r: Row): Org => ({
  id: r.id as string, name: r.name as string, plan: r.plan as PlanId,
  subscription: (r.subscription as Subscription | null) ?? null,
  stripeCustomerId: (r.stripe_customer_id as string | null) ?? null, createdAt: iso(r.created_at),
})
const toInvite = (r: Row): Invite => ({
  id: r.id as string, orgId: r.org_id as string, email: r.email as string, role: r.role as Invite["role"],
  invitedBy: r.invited_by as string, createdAt: iso(r.created_at), expiresAt: iso(r.expires_at),
})
const toProject = (r: Row): Project => ({
  id: r.id as string, orgId: r.org_id as string, name: r.name as string, createdBy: r.created_by as string, createdAt: iso(r.created_at),
})

export class PostgresStore implements Store {
  readonly kind = "postgres" as const
  private db: Pool

  constructor(private jar: CookieJar, url?: string) {
    this.db = getPool(url)
  }

  private async q(sql: string, params: unknown[] = []): Promise<Row[]> {
    await ready
    return (await this.db.query(sql, params)).rows
  }

  private async tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
    await ready
    const c = await this.db.connect()
    try {
      await c.query("begin")
      const out = await fn(c)
      await c.query("commit")
      return out
    } catch (e) {
      await c.query("rollback")
      throw e
    } finally {
      c.release()
    }
  }

  async currentUserId() {
    const token = this.jar.get(SESSION_COOKIE)
    if (!token) return null
    const rows = await this.q("select user_id from gw_sessions where token_hash = $1 and expires_at > now()", [hashToken(token)])
    return (rows[0]?.user_id as string) ?? null
  }
  async signIn(userId: string) {
    const token = newToken()
    await this.q("insert into gw_sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))", [hashToken(token), userId, SESSION_DAYS])
    this.jar.set(SESSION_COOKIE, token, SESSION_DAYS * 24 * 3600)
  }
  async signOut() {
    const token = this.jar.get(SESSION_COOKIE)
    if (token) await this.q("delete from gw_sessions where token_hash = $1", [hashToken(token)])
    this.jar.delete(SESSION_COOKIE)
  }
  /** After a password reset every other session for that user ends. */
  async endSessionsFor(userId: string) {
    await this.q("delete from gw_sessions where user_id = $1", [userId])
  }

  async userById(id: string) {
    const [r] = await this.q("select * from gw_users where id = $1", [id])
    return r ? toUser(r) : null
  }
  async userByEmail(email: string) {
    const [r] = await this.q("select * from gw_users where email = $1", [email.trim().toLowerCase()])
    return r ? toUser(r) : null
  }
  async createUser(input: { email: string; name: string; passwordHash: string }) {
    const [r] = await this.q(
      "insert into gw_users (id, email, name, password_hash) values ($1, $2, $3, $4) returning *",
      [newId("usr"), input.email.trim().toLowerCase(), input.name, input.passwordHash],
    )
    return toUser(r)
  }
  async updateUser(id: string, patch: Partial<Pick<User, "name" | "passwordHash" | "emailVerified">>) {
    await this.q(
      "update gw_users set name = coalesce($2, name), password_hash = coalesce($3, password_hash), email_verified = coalesce($4, email_verified) where id = $1",
      [id, patch.name ?? null, patch.passwordHash ?? null, patch.emailVerified ?? null],
    )
  }

  async createToken(kind: TokenKind, userId: string, ttlMinutes: number) {
    const token = newToken()
    await this.tx(async (c) => {
      await c.query("delete from gw_tokens where kind = $1 and user_id = $2", [kind, userId])
      await c.query("insert into gw_tokens (hash, kind, user_id, expires_at) values ($1, $2, $3, now() + make_interval(mins => $4))", [hashToken(token), kind, userId, ttlMinutes])
    })
    return token
  }
  async consumeToken(kind: TokenKind, token: string) {
    // Delete-returning makes a token single-use even under concurrent requests.
    const [r] = await this.q("delete from gw_tokens where hash = $1 and kind = $2 returning user_id, expires_at > now() as live", [hashToken(token), kind])
    return r?.live ? (r.user_id as string) : null
  }

  async createOrg(name: string, ownerId: string) {
    return this.tx(async (c) => {
      const { rows } = await c.query("insert into gw_orgs (id, name) values ($1, $2) returning *", [newId("org"), name])
      await c.query("insert into gw_memberships (org_id, user_id, role) values ($1, $2, 'owner')", [rows[0].id, ownerId])
      return toOrg(rows[0])
    })
  }
  async org(id: string) {
    const [r] = await this.q("select * from gw_orgs where id = $1", [id])
    return r ? toOrg(r) : null
  }
  async updateOrg(id: string, patch: Partial<Pick<Org, "name" | "plan" | "subscription" | "stripeCustomerId">>) {
    const sets: string[] = []
    const params: unknown[] = [id]
    const add = (col: string, v: unknown) => {
      params.push(v)
      sets.push(`${col} = $${params.length}`)
    }
    if (patch.name !== undefined) add("name", patch.name)
    if (patch.plan !== undefined) add("plan", patch.plan)
    if (patch.subscription !== undefined) add("subscription", patch.subscription === null ? null : JSON.stringify(patch.subscription))
    if (patch.stripeCustomerId !== undefined) add("stripe_customer_id", patch.stripeCustomerId)
    if (sets.length) await this.q(`update gw_orgs set ${sets.join(", ")} where id = $1`, params)
  }
  async orgByStripeCustomer(customerId: string) {
    const [r] = await this.q("select * from gw_orgs where stripe_customer_id = $1", [customerId])
    return r ? toOrg(r) : null
  }
  async orgsForUser(userId: string) {
    const rows = await this.q("select o.*, m.role from gw_memberships m join gw_orgs o on o.id = m.org_id where m.user_id = $1 order by m.joined_at", [userId])
    return rows.map((r) => ({ org: toOrg(r), role: r.role as Role }))
  }
  async deleteOrg(id: string) {
    await this.q("delete from gw_orgs where id = $1", [id])
  }

  async members(orgId: string) {
    const rows = await this.q("select u.id, u.email, u.name, m.role, m.joined_at from gw_memberships m join gw_users u on u.id = m.user_id where m.org_id = $1 order by m.joined_at", [orgId])
    return rows.map((r) => ({ user: { id: r.id as string, email: r.email as string, name: r.name as string }, role: r.role as Role, joinedAt: iso(r.joined_at) }))
  }
  async role(orgId: string, userId: string) {
    const [r] = await this.q("select role from gw_memberships where org_id = $1 and user_id = $2", [orgId, userId])
    return (r?.role as Role) ?? null
  }
  async addMember(orgId: string, userId: string, role: Role) {
    await this.q("insert into gw_memberships (org_id, user_id, role) values ($1, $2, $3) on conflict do nothing", [orgId, userId, role])
  }
  async setRole(orgId: string, userId: string, role: Role) {
    await this.q("update gw_memberships set role = $3 where org_id = $1 and user_id = $2", [orgId, userId, role])
  }
  async removeMember(orgId: string, userId: string) {
    await this.q("delete from gw_memberships where org_id = $1 and user_id = $2", [orgId, userId])
  }

  async createInvite(input: Omit<Invite, "id" | "createdAt" | "expiresAt">) {
    const token = newToken()
    const [r] = await this.q(
      `insert into gw_invites (id, org_id, email, role, invited_by, token_hash, expires_at)
       values ($1, $2, $3, $4, $5, $6, now() + interval '7 days')
       on conflict (org_id, email) do update set role = excluded.role, invited_by = excluded.invited_by,
         token_hash = excluded.token_hash, created_at = now(), expires_at = excluded.expires_at, id = excluded.id
       returning *`,
      [newId("inv"), input.orgId, input.email.trim().toLowerCase(), input.role, input.invitedBy, hashToken(token)],
    )
    return { invite: toInvite(r), token }
  }
  async invites(orgId: string) {
    return (await this.q("select * from gw_invites where org_id = $1 order by created_at", [orgId])).map(toInvite)
  }
  async inviteByToken(token: string) {
    const [r] = await this.q("select * from gw_invites where token_hash = $1 and expires_at > now()", [hashToken(token)])
    return r ? toInvite(r) : null
  }
  async deleteInvite(id: string) {
    await this.q("delete from gw_invites where id = $1", [id])
  }

  async projects(orgId: string) {
    return (await this.q("select * from gw_projects where org_id = $1 order by created_at desc", [orgId])).map(toProject)
  }
  async createProject(orgId: string, name: string, userId: string) {
    const [r] = await this.q("insert into gw_projects (id, org_id, name, created_by) values ($1, $2, $3, $4) returning *", [newId("prj"), orgId, name, userId])
    return toProject(r)
  }
  async deleteProject(orgId: string, id: string) {
    await this.q("delete from gw_projects where org_id = $1 and id = $2", [orgId, id])
  }

  async log(orgId: string, actor: string, action: string, detail: string) {
    await this.q("insert into gw_activity (id, org_id, actor, action, detail) values ($1, $2, $3, $4, $5)", [newId("act"), orgId, actor, action, detail])
  }
  async activity(orgId: string): Promise<ActivityEntry[]> {
    const rows = await this.q("select * from gw_activity where org_id = $1 order by at desc limit 200", [orgId])
    return rows.map((r) => ({ id: r.id as string, orgId: r.org_id as string, actor: r.actor as string, action: r.action as string, detail: r.detail as string, at: iso(r.at) }))
  }

  async sendEmail(email: Omit<Email, "id" | "at">) {
    await this.q("insert into gw_outbox (id, recipient, subject, body, link) values ($1, $2, $3, $4, $5)", [newId("eml"), email.to, email.subject, email.body, email.link])
  }
  async outbox(recipient?: string): Promise<Email[]> {
    const rows = recipient
      ? await this.q("select * from gw_outbox where recipient = $1 order by at desc limit 20", [recipient])
      : await this.q("select * from gw_outbox order by at desc limit 20")
    return rows.map((r) => ({ id: r.id as string, to: r.recipient as string, subject: r.subject as string, body: r.body as string, link: (r.link as string | null) ?? null, at: iso(r.at) }))
  }

  /** Stripe retries webhooks; an event id is recorded once it has been applied. */
  async webhookSeen(id: string): Promise<boolean> {
    return (await this.q("select 1 from gw_webhook_events where id = $1", [id])).length > 0
  }
  async markWebhookEvent(id: string) {
    await this.q("insert into gw_webhook_events (id) values ($1) on conflict do nothing", [id])
  }

  async commit() {}
}
