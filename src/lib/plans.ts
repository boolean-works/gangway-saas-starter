/** The demo SaaS's plans. Limits are enforced on the server; the pricing page reads the same table. */
export const PLAN_IDS = ["free", "team", "business"] as const
export type PlanId = (typeof PLAN_IDS)[number]

export interface Plan {
  id: PlanId
  name: string
  /** Per seat per month, in pence. */
  pricePerSeat: number
  maxSeats: number
  /** null means unlimited. */
  maxProjects: number | null
  blurb: string
  features: string[]
}

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free", name: "Free", pricePerSeat: 0, maxSeats: 2, maxProjects: 3,
    blurb: "For trying it out on your own or with one other person.",
    features: ["2 seats", "3 projects", "Activity log for 7 days"],
  },
  team: {
    id: "team", name: "Team", pricePerSeat: 1200, maxSeats: 20, maxProjects: 25,
    blurb: "For a small team shipping every week.",
    features: ["Up to 20 seats", "25 projects", "Roles and invites", "Full activity log"],
  },
  business: {
    id: "business", name: "Business", pricePerSeat: 2900, maxSeats: 100, maxProjects: null,
    blurb: "For teams that need room to grow and an audit trail.",
    features: ["Up to 100 seats", "Unlimited projects", "Activity log export", "Priority support"],
  },
}

export const money = (pence: number) => (pence % 100 === 0 ? `£${pence / 100}` : `£${(pence / 100).toFixed(2)}`)
export const monthly = (plan: Plan, seats: number) => plan.pricePerSeat * seats

export function canAddProject(plan: Plan, current: number): boolean {
  return plan.maxProjects === null || current < plan.maxProjects
}
