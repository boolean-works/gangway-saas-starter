import type { Subscription } from "../billing"
import type { Role } from "../permissions"
import type { PlanId } from "../plans"

export interface User {
  id: string
  email: string
  name: string
  passwordHash: string
  emailVerified: boolean
  createdAt: string
}

export interface Org {
  id: string
  name: string
  plan: PlanId
  subscription: Subscription | null
  stripeCustomerId: string | null
  createdAt: string
}

export interface Member {
  user: Pick<User, "id" | "email" | "name">
  role: Role
  joinedAt: string
}

export interface Invite {
  id: string
  orgId: string
  email: string
  role: Exclude<Role, "owner">
  invitedBy: string
  createdAt: string
  expiresAt: string
}

export interface Project {
  id: string
  orgId: string
  name: string
  createdBy: string
  createdAt: string
}

export interface ActivityEntry {
  id: string
  orgId: string
  actor: string
  action: string
  detail: string
  at: string
}

/** Emails the app would send. In the demo they land in an outbox you can read instead of an inbox. */
export interface Email {
  id: string
  to: string
  subject: string
  body: string
  link: string | null
  at: string
}

export type TokenKind = "verify" | "reset"

/**
 * Everything the app needs from storage. The sandbox keeps a visitor's whole
 * workspace in one encrypted cookie; Postgres is the real multi-user store.
 * Both pass the same contract tests (src/lib/store/contract.test.ts).
 */
export interface Store {
  readonly kind: "sandbox" | "postgres"

  currentUserId(): Promise<string | null>
  signIn(userId: string): Promise<void>
  signOut(): Promise<void>

  userById(id: string): Promise<User | null>
  userByEmail(email: string): Promise<User | null>
  createUser(input: { email: string; name: string; passwordHash: string }): Promise<User>
  updateUser(id: string, patch: Partial<Pick<User, "name" | "passwordHash" | "emailVerified">>): Promise<void>

  /** Returns the raw token; only its hash is kept. */
  createToken(kind: TokenKind, userId: string, ttlMinutes: number): Promise<string>
  /** Returns the user id once, then the token is gone. */
  consumeToken(kind: TokenKind, token: string): Promise<string | null>

  createOrg(name: string, ownerId: string): Promise<Org>
  org(id: string): Promise<Org | null>
  updateOrg(id: string, patch: Partial<Pick<Org, "name" | "plan" | "subscription" | "stripeCustomerId">>): Promise<void>
  orgByStripeCustomer(customerId: string): Promise<Org | null>
  orgsForUser(userId: string): Promise<{ org: Org; role: Role }[]>
  deleteOrg(id: string): Promise<void>

  members(orgId: string): Promise<Member[]>
  role(orgId: string, userId: string): Promise<Role | null>
  addMember(orgId: string, userId: string, role: Role): Promise<void>
  setRole(orgId: string, userId: string, role: Role): Promise<void>
  removeMember(orgId: string, userId: string): Promise<void>

  createInvite(input: Omit<Invite, "id" | "createdAt" | "expiresAt">): Promise<{ invite: Invite; token: string }>
  invites(orgId: string): Promise<Invite[]>
  inviteByToken(token: string): Promise<Invite | null>
  deleteInvite(id: string): Promise<void>

  projects(orgId: string): Promise<Project[]>
  createProject(orgId: string, name: string, userId: string): Promise<Project>
  deleteProject(orgId: string, id: string): Promise<void>

  log(orgId: string, actor: string, action: string, detail: string): Promise<void>
  activity(orgId: string): Promise<ActivityEntry[]>

  sendEmail(email: Omit<Email, "id" | "at">): Promise<void>
  /** Newest first. With a recipient, only mail addressed to them. */
  outbox(recipient?: string): Promise<Email[]>

  /** Write pending changes. The sandbox seals its cookie here; Postgres has already committed. */
  commit(): Promise<void>
}
