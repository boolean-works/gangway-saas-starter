/** Who may do what in an organisation. One table, checked on the server before every action. */
export const ROLES = ["owner", "admin", "member"] as const
export type Role = (typeof ROLES)[number]

export type Action =
  | "project.create" | "project.delete" | "member.invite" | "member.remove" | "member.role"
  | "billing.view" | "billing.manage" | "org.rename" | "org.delete" | "activity.view"

const TABLE: Record<Action, readonly Role[]> = {
  "project.create": ["owner", "admin", "member"],
  "project.delete": ["owner", "admin"],
  "member.invite": ["owner", "admin"],
  "member.remove": ["owner", "admin"],
  "member.role": ["owner"],
  "billing.view": ["owner", "admin"],
  "billing.manage": ["owner"],
  "org.rename": ["owner", "admin"],
  "org.delete": ["owner"],
  "activity.view": ["owner", "admin"],
}

export const can = (role: Role, action: Action) => TABLE[action].includes(role)

/**
 * Rules the table can't express: nobody acts on the owner but the owner, an
 * admin can't remove another admin, and nobody removes themselves this way.
 */
export function canActOn(actor: { id: string; role: Role }, target: { id: string; role: Role }, action: "member.remove" | "member.role"): boolean {
  if (!can(actor.role, action)) return false
  if (actor.id === target.id) return false
  if (target.role === "owner") return false
  if (actor.role === "admin" && target.role === "admin") return false
  return true
}

export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", member: "Member" }
