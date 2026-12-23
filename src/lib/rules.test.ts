import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { applyBillingEvent, seatLimit, type Subscription } from "./billing"
import { can, canActOn, ROLES } from "./permissions"
import { canAddProject, money, monthly, PLANS } from "./plans"

const sub = (over: Partial<Subscription> = {}): Subscription => ({
  provider: "stripe", externalId: "sub_1", plan: "team", seats: 5, status: "active", currentPeriodEnd: "2027-01-01T00:00:00.000Z", cancelAtPeriodEnd: false, ...over,
})

describe("permissions", () => {
  test("members can add projects but not delete them, invite, or see billing", () => {
    assert.ok(can("member", "project.create"))
    for (const a of ["project.delete", "member.invite", "member.remove", "billing.view", "billing.manage", "activity.view", "org.delete"] as const) {
      assert.equal(can("member", a), false, a)
    }
  })
  test("only the owner manages billing, roles and deletion", () => {
    for (const a of ["billing.manage", "member.role", "org.delete"] as const) {
      assert.deepEqual(ROLES.filter((r) => can(r, a)), ["owner"], a)
    }
    assert.ok(can("admin", "billing.view"))
  })
  test("nobody acts on the owner or on themselves; admins can't remove admins", () => {
    const owner = { id: "o", role: "owner" as const }
    const admin = { id: "a", role: "admin" as const }
    const admin2 = { id: "a2", role: "admin" as const }
    const member = { id: "m", role: "member" as const }
    assert.ok(canActOn(owner, admin, "member.remove"))
    assert.ok(canActOn(admin, member, "member.remove"))
    assert.equal(canActOn(admin, admin2, "member.remove"), false)
    assert.equal(canActOn(admin, owner, "member.remove"), false)
    assert.equal(canActOn(owner, owner, "member.remove"), false)
    assert.equal(canActOn(member, { id: "m2", role: "member" }, "member.remove"), false)
    assert.equal(canActOn(admin, member, "member.role"), false, "only the owner changes roles")
    assert.ok(canActOn(owner, member, "member.role"))
  })
})

describe("billing state machine", () => {
  const free = { plan: "free" as const, subscription: null }

  test("a started subscription sets the plan and clamps seats to the plan's maximum", () => {
    const next = applyBillingEvent(free, { type: "subscription.started", subscription: sub({ seats: 500 }) })
    assert.equal(next.plan, "team")
    assert.equal(next.subscription?.seats, PLANS.team.maxSeats)
  })
  test("an update arriving as cancelled drops to Free", () => {
    const paid = applyBillingEvent(free, { type: "subscription.started", subscription: sub() })
    assert.deepEqual(applyBillingEvent(paid, { type: "subscription.updated", subscription: sub({ status: "canceled" }) }), free)
  })
  test("a failed payment marks past due without changing the plan", () => {
    const paid = applyBillingEvent(free, { type: "subscription.started", subscription: sub() })
    const next = applyBillingEvent(paid, { type: "payment.failed", externalId: "sub_1" })
    assert.equal(next.plan, "team")
    assert.equal(next.subscription?.status, "past_due")
  })
  test("events for a different subscription are ignored", () => {
    const paid = applyBillingEvent(free, { type: "subscription.started", subscription: sub() })
    assert.deepEqual(applyBillingEvent(paid, { type: "subscription.ended", externalId: "sub_old" }), paid)
    assert.deepEqual(applyBillingEvent(paid, { type: "payment.failed", externalId: "sub_old" }), paid)
    assert.deepEqual(applyBillingEvent(free, { type: "subscription.ended", externalId: "sub_1" }), free)
  })
  test("seat limit is paid seats on a plan and the fixed cap on Free", () => {
    assert.equal(seatLimit(free), PLANS.free.maxSeats)
    assert.equal(seatLimit({ plan: "team", subscription: sub({ seats: 7 }) }), 7)
  })
})

describe("plans", () => {
  test("project limits and prices", () => {
    assert.ok(canAddProject(PLANS.free, 2))
    assert.equal(canAddProject(PLANS.free, 3), false)
    assert.ok(canAddProject(PLANS.business, 10_000))
    assert.equal(money(monthly(PLANS.team, 6)), "£72")
    assert.equal(money(1250), "£12.50")
  })
})
