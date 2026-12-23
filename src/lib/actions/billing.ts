"use server"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { can } from "../permissions"
import { PLANS, type PlanId } from "../plans"
import { requireOrg } from "../session"
import { applyTestEvent, billingMode, changeSubscription, checkoutUrl, portalUrl, testSubscription } from "../stripe"
import { done, fail, guard, text, type FormState } from "./state"

type Paid = Exclude<PlanId, "free">
const paid = (v: string): v is Paid => v === "team" || v === "business"
const NO = "Only the owner can change billing."

async function seatsInUse(s: Awaited<ReturnType<typeof requireOrg>>) {
  const [m, i] = await Promise.all([s.store.members(s.org.id), s.store.invites(s.org.id)])
  return m.length + i.length
}

export async function startCheckout(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "billing.manage")) return fail(NO)
    const plan = text(form, "plan")
    if (!paid(plan)) return fail("Pick a paid plan.")
    const seats = Math.max(await seatsInUse(s), Number(text(form, "seats")) || 1)
    if (seats > PLANS[plan].maxSeats) return fail(`${PLANS[plan].name} goes up to ${PLANS[plan].maxSeats} seats.`)
    if (s.org.subscription) {
      await changeSubscription(s.store, s.org, { plan })
      await s.store.commit()
      revalidatePath("/app/billing")
      return done(billingMode() === "stripe" ? `Switching to ${PLANS[plan].name}. Stripe will confirm in a moment.` : `Switched to ${PLANS[plan].name}, prorated.`)
    }
    const url = await checkoutUrl(s.store, s.org, s.user.email, plan, seats)
    await s.store.commit()
    redirect(url)
  })
}

export async function confirmTestCheckout(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    if (billingMode() !== "test") return fail("Test checkout is off because Stripe is configured.")
    const s = await requireOrg()
    if (!can(s.role, "billing.manage")) return fail(NO)
    const plan = text(form, "plan")
    if (!paid(plan)) return fail("Pick a paid plan.")
    const seats = Math.min(PLANS[plan].maxSeats, Math.max(await seatsInUse(s), Number(text(form, "seats")) || 1))
    await applyTestEvent(s.store, s.org, { type: "subscription.started", subscription: testSubscription(plan, seats) })
    await s.store.commit()
    redirect("/app/billing?checkout=success")
  })
}

export async function setSeats(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "billing.manage")) return fail(NO)
    if (!s.org.subscription) return fail("Seats are fixed on the Free plan.")
    const seats = Number(text(form, "seats"))
    const used = await seatsInUse(s)
    const max = PLANS[s.org.subscription.plan].maxSeats
    if (!Number.isInteger(seats) || seats < 1 || seats > max) return fail(`Choose between 1 and ${max} seats.`, { seats: `1 to ${max}.` })
    if (seats < used) return fail(`${used} seats are in use or invited. Remove people or withdraw invites first.`, { seats: `At least ${used}.` })
    await changeSubscription(s.store, s.org, { seats })
    await s.store.commit()
    revalidatePath("/app/billing")
    return done(`Seats set to ${seats}, prorated from today.`)
  })
}

export async function setCancelAtPeriodEnd(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "billing.manage")) return fail(NO)
    if (!s.org.subscription) return fail("There's no subscription to cancel.")
    const cancel = text(form, "cancel") === "true"
    await changeSubscription(s.store, s.org, { cancelAtPeriodEnd: cancel })
    await s.store.commit()
    revalidatePath("/app/billing")
    return done(cancel ? `The plan stays active until ${s.org.subscription.currentPeriodEnd.slice(0, 10)}, then moves to Free.` : "Cancellation withdrawn.")
  })
}

/** Test mode only: play the events Stripe would send, to see how the app reacts. */
export async function simulate(_: FormState, form: FormData): Promise<FormState> {
  return guard(async () => {
    if (billingMode() !== "test") return fail("Simulations are off because Stripe is configured.")
    const s = await requireOrg()
    if (!can(s.role, "billing.manage")) return fail(NO)
    const sub = s.org.subscription
    if (!sub) return fail("Start a subscription first.")
    const what = text(form, "event")
    if (what === "payment.failed") await applyTestEvent(s.store, s.org, { type: "payment.failed", externalId: sub.externalId })
    else if (what === "payment.recovered") await applyTestEvent(s.store, s.org, { type: "subscription.updated", subscription: { ...sub, status: "active" } })
    else if (what === "subscription.ended") await applyTestEvent(s.store, s.org, { type: "subscription.ended", externalId: sub.externalId })
    else return fail("Unknown event.")
    await s.store.commit()
    revalidatePath("/app/billing")
    return done("Event applied.")
  })
}

export async function openPortal(): Promise<FormState> {
  return guard(async () => {
    const s = await requireOrg()
    if (!can(s.role, "billing.manage")) return fail(NO)
    if (billingMode() !== "stripe") return fail("The customer portal needs Stripe keys. In test mode, use the controls on this page.")
    redirect(await portalUrl(s.org))
  })
}
