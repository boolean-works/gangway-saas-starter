import Alert from "@mui/material/Alert"
import Box from "@mui/material/Box"
import Chip from "@mui/material/Chip"
import Paper from "@mui/material/Paper"
import Typography from "@mui/material/Typography"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ActionForm, Field } from "@/components/forms"
import { PageHeader, Section, Stat, day } from "@/components/ui"
import { openPortal, setCancelAtPeriodEnd, setSeats, simulate, startCheckout } from "@/lib/actions/billing"
import { can } from "@/lib/permissions"
import { money, monthly, PLAN_IDS, PLANS } from "@/lib/plans"
import { requireOrg } from "@/lib/session"
import { billingMode } from "@/lib/stripe"

export const metadata: Metadata = { title: "Billing" }

const STATUS = { active: { label: "Active", color: "success" }, past_due: { label: "Past due", color: "error" }, canceled: { label: "Cancelled", color: "default" } } as const

export default async function BillingPage(props: PageProps<"/app/billing">) {
  const s = await requireOrg()
  if (!can(s.role, "billing.view")) redirect("/app")
  const checkout = (await props.searchParams).checkout
  const [members, invites] = await Promise.all([s.store.members(s.org.id), s.store.invites(s.org.id)])
  const used = members.length + invites.length
  const sub = s.org.subscription
  const plan = PLANS[s.org.plan]
  const owner = can(s.role, "billing.manage")
  const mode = billingMode()

  return (
    <>
      <PageHeader title="Billing" intro={owner ? "Plans are priced per seat. Changes are prorated from the day you make them." : "Only the owner can change billing. You can see it because you're an admin."} />
      <Box sx={{ display: "grid", gap: 2 }}>
        {checkout === "success" ? <Alert severity="success" role="status">Subscription started. Welcome aboard {plan.name}.</Alert> : null}
        {checkout === "cancelled" ? <Alert severity="info" role="status">Checkout was cancelled. Nothing changed.</Alert> : null}
        {mode === "test" ? (
          <Alert severity="info" icon={false}>
            <strong>Test mode.</strong> No Stripe keys are set, so checkout is simulated and no card is asked for. Every change still runs through the same <code>applyBillingEvent()</code> that Stripe&apos;s webhook uses.
          </Alert>
        ) : null}
        {sub?.status === "past_due" ? <Alert severity="error">The last payment failed. {mode === "stripe" ? "Update the card in the customer portal." : "Use “Payment recovered” below to simulate the retry succeeding."}</Alert> : null}

        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" } }}>
          <Stat label="Current plan" value={plan.name} detail={sub ? <Chip size="small" label={STATUS[sub.status].label} color={STATUS[sub.status].color} /> : "Free forever"} />
          <Stat label="Seats" value={sub ? `${used} of ${sub.seats}` : `${used} of ${plan.maxSeats}`} detail={sub ? `${money(plan.pricePerSeat)} per seat` : "Fixed on Free"} />
          <Stat label={sub?.cancelAtPeriodEnd ? "Ends on" : "Next invoice"} value={sub ? money(monthly(plan, sub.seats)) : "£0"} detail={sub ? (sub.cancelAtPeriodEnd ? `Moves to Free on ${day(sub.currentPeriodEnd)}` : `On ${day(sub.currentPeriodEnd)}`) : "No card on file"} />
        </Box>

        <Section title={sub ? "Change plan" : "Upgrade"} id="plans" intro={sub ? "Switching plans keeps your seats and prorates the difference." : `You're using ${used} seats, so a paid plan starts with at least ${used}.`}>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" } }}>
            {PLAN_IDS.map((id) => {
              const p = PLANS[id]
              const current = id === s.org.plan
              return (
                <Paper key={id} variant="outlined" sx={{ p: 2.5, borderRadius: 3, borderWidth: current ? 2 : 1, borderColor: current ? "primary.main" : "divider", display: "flex", flexDirection: "column", gap: 1 }}>
                  <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                    <Typography variant="h3" sx={{ fontSize: 20 }}>{p.name}</Typography>
                    {current ? <Chip size="small" color="primary" label="Current" /> : null}
                  </Box>
                  <Typography sx={{ fontWeight: 800 }}>{p.pricePerSeat ? `${money(p.pricePerSeat)} per seat / month` : `£0 for up to ${p.maxSeats} people`}</Typography>
                  <Typography variant="body2" sx={{ color: "text.secondary" }}>{p.features.join(" · ")}</Typography>
                  <Box sx={{ mt: "auto", pt: 1 }}>
                    {owner && !current && id !== "free" ? (
                      <ActionForm action={startCheckout} row submit={sub ? `Switch to ${p.name}` : `Upgrade to ${p.name}`} submitProps={{ variant: id === "team" ? "contained" : "outlined" }}>
                        <input type="hidden" name="plan" value={id} />
                        {!sub ? <Field name="seats" label="Seats" type="number" defaultValue={Math.max(used, 3)} size="small" sx={{ width: 110 }} slotProps={{ htmlInput: { min: used, max: p.maxSeats } }} /> : null}
                      </ActionForm>
                    ) : null}
                    {owner && !current && id === "free" && sub ? (
                      <Typography variant="body2" sx={{ color: "text.secondary" }}>To move to Free, cancel below. You keep {PLANS[sub.plan].name} until the period ends.</Typography>
                    ) : null}
                  </Box>
                </Paper>
              )
            })}
          </Box>
        </Section>

        {sub && owner ? (
          <Section title="Seats and renewal" id="seats">
            <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
              <ActionForm action={setSeats} row submit="Update seats">
                <Field name="seats" label="Seats" type="number" defaultValue={sub.seats} sx={{ width: 220 }} helperText={`At least ${used}, at most ${PLANS[sub.plan].maxSeats}.`} slotProps={{ htmlInput: { min: used, max: PLANS[sub.plan].maxSeats } }} />
              </ActionForm>
              <ActionForm action={setCancelAtPeriodEnd} submit={sub.cancelAtPeriodEnd ? "Keep the subscription" : "Cancel at end of period"} submitProps={{ variant: "outlined", color: sub.cancelAtPeriodEnd ? "primary" : "error" }}>
                <input type="hidden" name="cancel" value={sub.cancelAtPeriodEnd ? "false" : "true"} />
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                  {sub.cancelAtPeriodEnd ? `Set to end on ${day(sub.currentPeriodEnd)}.` : `You keep ${plan.name} until ${day(sub.currentPeriodEnd)}, then move to Free. No refund for the current period.`}
                </Typography>
              </ActionForm>
            </Box>
            {mode === "stripe" ? (
              <Box sx={{ mt: 3 }}>
                <ActionForm action={openPortal} submit="Open the Stripe customer portal" submitProps={{ variant: "outlined" }} />
              </Box>
            ) : null}
          </Section>
        ) : null}

        {sub && owner && mode === "test" ? (
          <Section title="Simulate Stripe events" id="simulate" intro="Play the webhooks Stripe would send and watch the plan, the banner and the activity log react.">
            <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
              <ActionForm action={simulate} submit="Payment failed" submitProps={{ variant: "outlined", color: "error" }}><input type="hidden" name="event" value="payment.failed" /></ActionForm>
              <ActionForm action={simulate} submit="Payment recovered" submitProps={{ variant: "outlined" }}><input type="hidden" name="event" value="payment.recovered" /></ActionForm>
              <ActionForm action={simulate} submit="Subscription ended" submitProps={{ variant: "outlined", color: "inherit" }}><input type="hidden" name="event" value="subscription.ended" /></ActionForm>
            </Box>
          </Section>
        ) : null}
      </Box>
    </>
  )
}
