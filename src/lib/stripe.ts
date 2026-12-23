import "server-only"
import Stripe from "stripe"
import { applyBillingEvent, nextPeriodEnd, type BillingEvent, type Subscription } from "./billing"
import { newId } from "./crypto"
import { appUrl } from "./mail"
import { PLANS, type PlanId } from "./plans"
import type { PostgresStore } from "./store/postgres"
import type { Org, Store } from "./store/types"

/**
 * Billing adapter. With Stripe keys, prices and a database configured, checkout,
 * seat changes and the customer portal go through Stripe and the signed webhook
 * is the only thing that changes an organisation's plan. Without them, a test
 * checkout feeds the same events through the same state machine.
 */
type PaidPlan = Exclude<PlanId, "free">

export function billingMode(): "stripe" | "test" {
  const e = process.env
  return e.STRIPE_SECRET_KEY && e.STRIPE_WEBHOOK_SECRET && e.STRIPE_PRICE_TEAM && e.STRIPE_PRICE_BUSINESS && e.DATABASE_URL ? "stripe" : "test"
}

let client: Stripe | null = null
function stripe(): Stripe {
  if (!client) client = new Stripe(process.env.STRIPE_SECRET_KEY as string, { maxNetworkRetries: 2, timeout: 15_000 })
  return client
}

const priceFor = (plan: PaidPlan) => (plan === "team" ? process.env.STRIPE_PRICE_TEAM : process.env.STRIPE_PRICE_BUSINESS) as string

export function planForPrice(priceId: string, prices: { team?: string; business?: string } = { team: process.env.STRIPE_PRICE_TEAM, business: process.env.STRIPE_PRICE_BUSINESS }): PaidPlan | null {
  if (priceId === prices.team) return "team"
  if (priceId === prices.business) return "business"
  return null
}

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? ""))

/** Stripe's subscription object, reduced to what the app stores. Incomplete checkouts are ignored. */
export function toSubscription(s: Stripe.Subscription, prices?: { team?: string; business?: string }): Subscription | null {
  const item = s.items.data[0]
  if (!item) return null
  const plan = planForPrice(item.price.id, prices)
  if (!plan) return null
  const status =
    s.status === "active" || s.status === "trialing" ? "active"
    : s.status === "past_due" || s.status === "unpaid" ? "past_due"
    : s.status === "canceled" || s.status === "incomplete_expired" ? "canceled"
    : null
  if (!status) return null
  return {
    provider: "stripe",
    externalId: s.id,
    plan,
    seats: item.quantity ?? 1,
    status,
    currentPeriodEnd: new Date(item.current_period_end * 1000).toISOString(),
    cancelAtPeriodEnd: s.cancel_at_period_end,
  }
}

export function toBillingEvent(event: Stripe.Event, prices?: { team?: string; business?: string }): { customer: string; event: BillingEvent } | null {
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const sub = toSubscription(event.data.object, prices)
      if (!sub) return null
      return { customer: idOf(event.data.object.customer), event: { type: event.type === "customer.subscription.created" ? "subscription.started" : "subscription.updated", subscription: sub } }
    }
    case "customer.subscription.deleted":
      return { customer: idOf(event.data.object.customer), event: { type: "subscription.ended", externalId: event.data.object.id } }
    case "invoice.payment_failed": {
      const subId = event.data.object.parent?.subscription_details?.subscription
      if (!subId) return null
      return { customer: idOf(event.data.object.customer), event: { type: "payment.failed", externalId: idOf(subId) } }
    }
    default:
      return null
  }
}

export function describeEvent(e: BillingEvent): string {
  switch (e.type) {
    case "subscription.started":
      return `Subscribed to ${PLANS[e.subscription.plan].name} with ${e.subscription.seats} seats`
    case "subscription.updated":
      return e.subscription.cancelAtPeriodEnd
        ? `${PLANS[e.subscription.plan].name} set to end on ${e.subscription.currentPeriodEnd.slice(0, 10)}`
        : `${PLANS[e.subscription.plan].name}, ${e.subscription.seats} seats, ${e.subscription.status.replace("_", " ")}`
    case "subscription.ended":
      return "Subscription ended; back on Free"
    case "payment.failed":
      return "A payment failed; the subscription is past due"
  }
}

export interface WebhookDeps {
  stripe: Pick<Stripe, "webhooks"> & { subscriptions?: Pick<Stripe["subscriptions"], "retrieve"> }
  secret: string
  prices?: { team?: string; business?: string }
  /** Re-read the subscription from Stripe so out-of-order deliveries can't roll state back. */
  refetch?: boolean
}

/**
 * The webhook: verify the signature against the raw body, skip events already
 * applied, map to a BillingEvent and run it through applyBillingEvent.
 */
export async function handleStripeWebhook(store: PostgresStore, body: string, signature: string | null, deps?: WebhookDeps): Promise<{ status: number; message: string }> {
  const d: WebhookDeps = deps ?? { stripe: stripe(), secret: process.env.STRIPE_WEBHOOK_SECRET as string, refetch: true }
  if (!signature) return { status: 400, message: "Missing Stripe-Signature header" }
  let event: Stripe.Event
  try {
    event = d.stripe.webhooks.constructEvent(body, signature, d.secret)
  } catch {
    return { status: 400, message: "Signature check failed" }
  }
  if (await store.webhookSeen(event.id)) return { status: 200, message: "Already applied" }

  if (d.refetch && d.stripe.subscriptions && event.type.startsWith("customer.subscription.") && event.type !== "customer.subscription.deleted") {
    const latest = await d.stripe.subscriptions.retrieve((event.data.object as Stripe.Subscription).id)
    ;(event.data as { object: unknown }).object = latest
  }

  const mapped = toBillingEvent(event, d.prices)
  if (!mapped) {
    await store.markWebhookEvent(event.id)
    return { status: 200, message: `Ignored ${event.type}` }
  }
  const org = await store.orgByStripeCustomer(mapped.customer)
  if (!org) return { status: 200, message: "No organisation for this customer" }

  const next = applyBillingEvent({ plan: org.plan, subscription: org.subscription }, mapped.event)
  await store.updateOrg(org.id, next)
  await store.log(org.id, "Stripe", "billing", describeEvent(mapped.event))
  await store.markWebhookEvent(event.id)
  return { status: 200, message: "Applied" }
}

/* ---------- actions used by the billing page ---------- */

export async function checkoutUrl(store: Store, org: Org, ownerEmail: string, plan: PaidPlan, seats: number): Promise<string> {
  if (billingMode() === "test") return `/app/billing/checkout?plan=${plan}&seats=${seats}`
  let customer = org.stripeCustomerId
  if (!customer) {
    customer = (await stripe().customers.create({ name: org.name, email: ownerEmail, metadata: { orgId: org.id } })).id
    await store.updateOrg(org.id, { stripeCustomerId: customer })
  }
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: org.id,
    line_items: [{ price: priceFor(plan), quantity: seats }],
    subscription_data: { metadata: { orgId: org.id } },
    success_url: appUrl("/app/billing?checkout=success"),
    cancel_url: appUrl("/app/billing?checkout=cancelled"),
  })
  if (!session.url) throw new Error("Stripe did not return a checkout URL")
  return session.url
}

export async function portalUrl(org: Org): Promise<string> {
  if (!org.stripeCustomerId) throw new Error("This organisation has no Stripe customer yet")
  return (await stripe().billingPortal.sessions.create({ customer: org.stripeCustomerId, return_url: appUrl("/app/billing") })).url
}

/**
 * Change plan or seats on an existing subscription, prorated. On Stripe the
 * webhook that follows updates the organisation; in test mode the event is
 * applied straight away.
 */
export async function changeSubscription(store: Store, org: Org, change: { plan?: PaidPlan; seats?: number; cancelAtPeriodEnd?: boolean }): Promise<void> {
  const sub = org.subscription
  if (!sub) throw new Error("No subscription to change")
  if (sub.provider === "stripe") {
    const live = await stripe().subscriptions.retrieve(sub.externalId)
    const item = live.items.data[0]
    await stripe().subscriptions.update(sub.externalId, {
      items: change.plan || change.seats ? [{ id: item.id, price: change.plan ? priceFor(change.plan) : undefined, quantity: change.seats }] : undefined,
      cancel_at_period_end: change.cancelAtPeriodEnd,
      proration_behavior: "create_prorations",
    })
    return
  }
  await applyTestEvent(store, org, {
    type: "subscription.updated",
    subscription: { ...sub, plan: change.plan ?? sub.plan, seats: change.seats ?? sub.seats, cancelAtPeriodEnd: change.cancelAtPeriodEnd ?? sub.cancelAtPeriodEnd },
  })
}

export async function applyTestEvent(store: Store, org: Org, event: BillingEvent) {
  const next = applyBillingEvent({ plan: org.plan, subscription: org.subscription }, event)
  await store.updateOrg(org.id, next)
  await store.log(org.id, "Test billing", "billing", describeEvent(event))
}

export function testSubscription(plan: PaidPlan, seats: number): Subscription {
  return { provider: "test", externalId: newId("sub_test"), plan, seats, status: "active", currentPeriodEnd: nextPeriodEnd(), cancelAtPeriodEnd: false }
}
