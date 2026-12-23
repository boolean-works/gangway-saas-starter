import assert from "node:assert/strict"
import { after, before, describe, test } from "node:test"
import Stripe from "stripe"
import { closePool, getPool, PostgresStore } from "./store/postgres"
import type { CookieJar } from "./store/sandbox"
import { handleStripeWebhook, toBillingEvent } from "./stripe"

/**
 * The webhook against a real Postgres, with payloads signed the way Stripe
 * signs them. No network: the client is built with a placeholder key and
 * never makes a request.
 */
const PG = process.env.TEST_DATABASE_URL
const jar: CookieJar = { get: () => undefined, set: () => {}, delete: () => {} }
const stripe = new Stripe(["sk", "test", "placeholder", "notreal"].join("_"))
const secret = ["whsec", "unit", "test", "secret"].join("_")
const prices = { team: "price_team_test", business: "price_business_test" }

let n = 0
function event(type: string, object: Record<string, unknown>) {
  n += 1
  return { id: `evt_${Date.now()}_${n}`, object: "event", api_version: "2026-12-16", created: Math.floor(Date.now() / 1000), type, data: { object } }
}
function subscription(customer: string, over: Record<string, unknown> = {}) {
  return {
    id: "sub_hook_1", object: "subscription", customer, status: "active", cancel_at_period_end: false,
    items: { object: "list", data: [{ id: "si_1", object: "subscription_item", price: { id: prices.team }, quantity: 5, current_period_end: 1800000000 }] },
    ...over,
  }
}
function signed(payload: object) {
  const body = JSON.stringify(payload)
  return { body, header: stripe.webhooks.generateTestHeaderString({ payload: body, secret }) }
}

describe("mapping Stripe events", () => {
  test("subscription events become billing events; incomplete checkouts and unknown prices are ignored", () => {
    const created = toBillingEvent(event("customer.subscription.created", subscription("cus_x")) as unknown as Stripe.Event, prices)
    assert.equal(created?.event.type, "subscription.started")
    assert.equal(created?.customer, "cus_x")
    assert.equal(toBillingEvent(event("customer.subscription.created", subscription("cus_x", { status: "incomplete" })) as unknown as Stripe.Event, prices), null)
    const foreign = subscription("cus_x", { items: { object: "list", data: [{ id: "si", price: { id: "price_other" }, quantity: 1, current_period_end: 1 }] } })
    assert.equal(toBillingEvent(event("customer.subscription.updated", foreign) as unknown as Stripe.Event, prices), null)
    assert.equal(toBillingEvent(event("charge.succeeded", {}) as unknown as Stripe.Event, prices), null)
  })
  test("a failed invoice points at its subscription", () => {
    const failed = toBillingEvent(event("invoice.payment_failed", { id: "in_1", object: "invoice", customer: "cus_x", parent: { type: "subscription_details", subscription_details: { subscription: "sub_hook_1" } } }) as unknown as Stripe.Event, prices)
    assert.deepEqual(failed?.event, { type: "payment.failed", externalId: "sub_hook_1" })
  })
})

describe("webhook handler", { skip: !PG && "set TEST_DATABASE_URL to run" }, () => {
  let store: PostgresStore
  let orgId = ""
  const customer = `cus_${Math.random().toString(36).slice(2, 10)}`
  const deps = () => ({ stripe, secret, prices })

  before(async () => {
    store = new PostgresStore(jar, PG)
    const u = await store.createUser({ email: `hook-${customer}@example.com`, name: "Hook", passwordHash: "h" })
    const org = await store.createOrg("Webhook Test Org", u.id)
    orgId = org.id
    await store.updateOrg(org.id, { stripeCustomerId: customer })
  })
  after(async () => {
    await getPool(PG).query("delete from gw_orgs where id = $1", [orgId])
    await closePool()
  })

  test("rejects a missing or wrong signature", async () => {
    const { body } = signed(event("customer.subscription.created", subscription(customer)))
    assert.equal((await handleStripeWebhook(store, body, null, deps())).status, 400)
    const forged = stripe.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_someone_else" })
    assert.equal((await handleStripeWebhook(store, body, forged, deps())).status, 400)
    const tampered = signed(event("customer.subscription.created", subscription(customer)))
    assert.equal((await handleStripeWebhook(store, tampered.body.replace('"quantity":5', '"quantity":99'), tampered.header, deps())).status, 400)
    assert.equal((await store.org(orgId))?.plan, "free")
  })

  test("a signed subscription event upgrades the organisation, once", async () => {
    const { body, header } = signed(event("customer.subscription.created", subscription(customer)))
    assert.deepEqual(await handleStripeWebhook(store, body, header, deps()), { status: 200, message: "Applied" })
    const org = await store.org(orgId)
    assert.equal(org?.plan, "team")
    assert.equal(org?.subscription?.seats, 5)
    assert.equal(org?.subscription?.currentPeriodEnd, new Date(1800000000 * 1000).toISOString())
    const logged = (await store.activity(orgId)).length
    assert.deepEqual(await handleStripeWebhook(store, body, header, deps()), { status: 200, message: "Already applied" })
    assert.equal((await store.activity(orgId)).length, logged, "a retry doesn't log twice")
  })

  test("payment failure, recovery and cancellation flow through", async () => {
    const failed = signed(event("invoice.payment_failed", { id: "in_1", object: "invoice", customer, parent: { type: "subscription_details", subscription_details: { subscription: "sub_hook_1" } } }))
    await handleStripeWebhook(store, failed.body, failed.header, deps())
    assert.equal((await store.org(orgId))?.subscription?.status, "past_due")

    const recovered = signed(event("customer.subscription.updated", subscription(customer, { items: { object: "list", data: [{ id: "si_1", price: { id: prices.business }, quantity: 8, current_period_end: 1800000000 }] } })))
    await handleStripeWebhook(store, recovered.body, recovered.header, deps())
    let org = await store.org(orgId)
    assert.equal(org?.plan, "business")
    assert.equal(org?.subscription?.status, "active")
    assert.equal(org?.subscription?.seats, 8)

    const ended = signed(event("customer.subscription.deleted", subscription(customer, { status: "canceled" })))
    await handleStripeWebhook(store, ended.body, ended.header, deps())
    org = await store.org(orgId)
    assert.equal(org?.plan, "free")
    assert.equal(org?.subscription, null)
    assert.match((await store.activity(orgId))[0].detail, /back on Free/)
  })

  test("events for customers we don't know are acknowledged and ignored", async () => {
    const { body, header } = signed(event("customer.subscription.created", subscription("cus_unknown")))
    assert.deepEqual(await handleStripeWebhook(store, body, header, deps()), { status: 200, message: "No organisation for this customer" })
  })
})
