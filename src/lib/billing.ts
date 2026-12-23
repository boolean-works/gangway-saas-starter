import { PLANS, type PlanId } from "./plans"

/**
 * The subscription state machine. Stripe's webhook and the built-in test
 * checkout both turn what happened into a BillingEvent and run it through
 * this one function, so the demo exercises the same code a paying customer would.
 */
export type SubscriptionStatus = "active" | "past_due" | "canceled"

export interface Subscription {
  provider: "stripe" | "test"
  externalId: string
  plan: Exclude<PlanId, "free">
  seats: number
  status: SubscriptionStatus
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
}

export interface BillingState {
  plan: PlanId
  subscription: Subscription | null
}

export type BillingEvent =
  | { type: "subscription.started"; subscription: Subscription }
  | { type: "subscription.updated"; subscription: Subscription }
  | { type: "subscription.ended"; externalId: string }
  | { type: "payment.failed"; externalId: string }

export function applyBillingEvent(state: BillingState, event: BillingEvent): BillingState {
  switch (event.type) {
    case "subscription.started":
    case "subscription.updated": {
      const s = event.subscription
      if (s.status === "canceled") return { plan: "free", subscription: null }
      return { plan: s.plan, subscription: { ...s, seats: Math.max(1, Math.min(s.seats, PLANS[s.plan].maxSeats)) } }
    }
    case "subscription.ended":
      // An event for a subscription this organisation no longer has is ignored, not applied.
      if (state.subscription?.externalId !== event.externalId) return state
      return { plan: "free", subscription: null }
    case "payment.failed":
      if (state.subscription?.externalId !== event.externalId) return state
      return { ...state, subscription: { ...state.subscription, status: "past_due" } }
  }
}

/** Seats paid for, or the free plan's fixed cap. */
export function seatLimit(org: BillingState): number {
  return org.subscription ? org.subscription.seats : PLANS[org.plan].maxSeats
}

/** Seats a paid plan needs for this many members; free plans have a fixed cap instead. */
export function seatsNeeded(members: number, pendingInvites: number) {
  return members + pendingInvites
}

export function nextPeriodEnd(from = new Date()): string {
  const d = new Date(from)
  d.setUTCMonth(d.getUTCMonth() + 1)
  return d.toISOString()
}
