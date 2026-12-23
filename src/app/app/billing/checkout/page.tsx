import Alert from "@mui/material/Alert"
import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Divider from "@mui/material/Divider"
import Paper from "@mui/material/Paper"
import Typography from "@mui/material/Typography"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ActionForm } from "@/components/forms"
import { PageHeader, day } from "@/components/ui"
import { confirmTestCheckout } from "@/lib/actions/billing"
import { nextPeriodEnd } from "@/lib/billing"
import { can } from "@/lib/permissions"
import { money, PLANS } from "@/lib/plans"
import { requireOrg } from "@/lib/session"
import { billingMode } from "@/lib/stripe"

export const metadata: Metadata = { title: "Test checkout" }

export default async function TestCheckout(props: PageProps<"/app/billing/checkout">) {
  const s = await requireOrg()
  if (billingMode() !== "test" || !can(s.role, "billing.manage")) redirect("/app/billing")
  const sp = await props.searchParams
  const planId = sp.plan === "business" ? "business" : "team"
  const plan = PLANS[planId]
  const [members, invites] = await Promise.all([s.store.members(s.org.id), s.store.invites(s.org.id)])
  const seats = Math.min(plan.maxSeats, Math.max(members.length + invites.length, Number(sp.seats) || 1))
  const rows: [string, string][] = [
    ["Organisation", s.org.name],
    ["Plan", plan.name],
    ["Seats", String(seats)],
    ["Price per seat", `${money(plan.pricePerSeat)} / month`],
    ["Renews on", day(nextPeriodEnd())],
  ]

  return (
    <>
      <PageHeader title="Test checkout" intro="This stands in for Stripe Checkout while no Stripe keys are set." />
      <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 4, maxWidth: 560 }}>
        <Alert severity="warning" icon={false} sx={{ mb: 3 }}>
          <strong>No card, no charge.</strong> Confirming starts a test subscription in this demo only. With Stripe configured, this step is Stripe&apos;s own hosted checkout.
        </Alert>
        <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: 1.25, columnGap: 3 }}>
          {rows.map(([k, v]) => (
            <Box key={k} sx={{ display: "contents" }}>
              <Typography component="dt" sx={{ color: "text.secondary" }}>{k}</Typography>
              <Typography component="dd" sx={{ m: 0, fontWeight: 700, textAlign: "right", overflowWrap: "anywhere" }}>{v}</Typography>
            </Box>
          ))}
        </Box>
        <Divider sx={{ my: 2.5 }} />
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <Typography sx={{ fontWeight: 800 }}>Due today</Typography>
          <Typography sx={{ fontWeight: 800, fontSize: 28 }}>{money(plan.pricePerSeat * seats)}</Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1.5, mt: 3, flexWrap: "wrap" }}>
          <ActionForm action={confirmTestCheckout} submit="Confirm test subscription" submitProps={{ size: "large", color: "secondary" }}>
            <input type="hidden" name="plan" value={planId} />
            <input type="hidden" name="seats" value={seats} />
          </ActionForm>
          <Button href="/app/billing?checkout=cancelled" size="large">Cancel</Button>
        </Box>
      </Paper>
    </>
  )
}
