import type { Metadata } from "next"
import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Chip from "@mui/material/Chip"
import Container from "@mui/material/Container"
import Paper from "@mui/material/Paper"
import Typography from "@mui/material/Typography"
import Check from "@mui/icons-material/Check"
import { MarketingShell } from "@/components/site-chrome"
import { money, PLAN_IDS, PLANS } from "@/lib/plans"

export const metadata: Metadata = { title: "Pricing", description: "The demo SaaS's three plans: Free, Team and Business, priced per seat per month." }

const FAQ = [
  { q: "How do seats work?", a: "Each member and each pending invite uses a seat. Owners add or remove seats in Billing, and the change is prorated from that day." },
  { q: "What happens if a payment fails?", a: "The subscription is marked past due and the owner sees a warning. Nothing is deleted. When Stripe collects the payment, it goes back to active." },
  { q: "Can we cancel?", a: "Yes, from the customer portal. The plan stays active until the end of the period you paid for, then the organisation moves to Free." },
]

export default function Pricing() {
  return (
    <MarketingShell>
      <Container maxWidth="lg" sx={{ py: { xs: 5, md: 8 } }}>
        <Typography variant="h1" sx={{ fontSize: { xs: 38, md: 52 } }}>Pricing</Typography>
        <Typography sx={{ mt: 1.5, color: "text.secondary", maxWidth: 640 }}>
          These are the demo SaaS&apos;s own plans, read from the same table the server enforces. Put your Stripe price IDs in the settings and they become yours.
        </Typography>
        <Box sx={{ mt: 5, display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" } }}>
          {PLAN_IDS.map((id) => {
            const p = PLANS[id]
            const featured = id === "team"
            return (
              <Paper key={id} variant="outlined" sx={{ p: 3, borderRadius: 4, borderWidth: featured ? 2 : 1, borderColor: featured ? "primary.main" : "divider", display: "flex", flexDirection: "column" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <Typography variant="h2" sx={{ fontSize: 26 }}>{p.name}</Typography>
                  {featured ? <Chip label="Most teams" color="primary" size="small" /> : null}
                </Box>
                <Typography sx={{ mt: 1, color: "text.secondary" }}>{p.blurb}</Typography>
                <Typography sx={{ mt: 2.5 }}>
                  <Box component="span" sx={{ fontSize: 40, fontWeight: 800 }}>{money(p.pricePerSeat)}</Box>{" "}
                  <Box component="span" sx={{ color: "text.secondary" }}>{p.pricePerSeat ? "per seat / month" : "for up to 2 people"}</Box>
                </Typography>
                <Box component="ul" sx={{ listStyle: "none", p: 0, my: 3, display: "grid", gap: 1 }}>
                  {p.features.map((f) => (
                    <Box component="li" key={f} sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                      <Check fontSize="small" color="success" aria-hidden="true" /> {f}
                    </Box>
                  ))}
                </Box>
                <Button href="/signup" variant={featured ? "contained" : "outlined"} sx={{ mt: "auto" }}>
                  {id === "free" ? "Start on Free" : `Start on Free, upgrade to ${p.name}`}
                </Button>
              </Paper>
            )
          })}
        </Box>
        <Box sx={{ mt: 8, display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" } }}>
          {FAQ.map((f) => (
            <Box key={f.q}>
              <Typography variant="h3" sx={{ fontSize: 19 }}>{f.q}</Typography>
              <Typography sx={{ mt: 1, color: "text.secondary" }}>{f.a}</Typography>
            </Box>
          ))}
        </Box>
      </Container>
    </MarketingShell>
  )
}
