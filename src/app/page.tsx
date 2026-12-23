import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Chip from "@mui/material/Chip"
import Container from "@mui/material/Container"
import Paper from "@mui/material/Paper"
import Stack from "@mui/material/Stack"
import Typography from "@mui/material/Typography"
import BadgeOutlined from "@mui/icons-material/BadgeOutlined"
import CreditCardOutlined from "@mui/icons-material/CreditCardOutlined"
import GroupAddOutlined from "@mui/icons-material/GroupAddOutlined"
import HistoryOutlined from "@mui/icons-material/HistoryOutlined"
import LockOutlined from "@mui/icons-material/LockOutlined"
import MarkEmailReadOutlined from "@mui/icons-material/MarkEmailReadOutlined"
import ArrowForward from "@mui/icons-material/ArrowForward"
import { DemoButton, MarketingShell, REPO } from "@/components/site-chrome"

const FEATURES = [
  { icon: LockOutlined, title: "Accounts that hold up", body: "Passwords hashed with scrypt, sign-in attempts rate-limited, email confirmation, and reset links that work once and expire in 30 minutes." },
  { icon: GroupAddOutlined, title: "Organisations and invites", body: "One person can belong to several teams. Invites go by email, expire after 7 days and only work for the address they were sent to." },
  { icon: BadgeOutlined, title: "Roles checked on the server", body: "One permission table for owner, admin and member. Every action re-reads membership on the server — hiding a button is never the only guard." },
  { icon: CreditCardOutlined, title: "Per-seat Stripe billing", body: "Checkout for new subscriptions, prorated seat and plan changes, and the customer portal. Only the signed webhook changes a plan." },
  { icon: MarkEmailReadOutlined, title: "Email with a fallback", body: "Sends through Resend when a key is set. Without one, mail lands in an outbox page, so every flow works on a laptop." },
  { icon: HistoryOutlined, title: "An activity log", body: "Who invited whom, who changed a role, when a payment failed. Admins and owners can read it; members can't." },
]

const STEPS = [
  { label: "Sign up", detail: "robin@example.com", chip: "Email confirmed", tone: "success" as const },
  { label: "Organisation", detail: "Fernhollow Labs", chip: "Owner", tone: "primary" as const },
  { label: "Invite", detail: "priya@example.com", chip: "Admin", tone: "primary" as const },
  { label: "Subscribe", detail: "Team · 6 seats · £72/mo", chip: "Active", tone: "success" as const },
  { label: "Audit", detail: "Every change logged", chip: "5 events", tone: "default" as const },
]

const FLOW = ["Checkout or portal", "Stripe", "Signed webhook", "applyBillingEvent()", "Plan and seats"]

export default function Home() {
  return (
    <MarketingShell>
      <Container maxWidth="lg" sx={{ py: { xs: 5, md: 9 }, display: "grid", gap: { xs: 5, md: 6 }, gridTemplateColumns: { xs: "1fr", md: "1.15fr 1fr" }, alignItems: "center" }}>
        <Box>
          <Typography variant="overline" color="secondary" component="p">SaaS starter · Next.js · Stripe · Postgres</Typography>
          <Typography variant="h1" sx={{ fontSize: { xs: 40, sm: 52, md: 60 }, mt: 1 }}>
            Everything your SaaS needs before its first feature.
          </Typography>
          <Typography sx={{ mt: 2.5, fontSize: { xs: 17, md: 19 }, color: "text.secondary", maxWidth: 560 }}>
            Sign-up with email checks, organisations and invites, owner, admin and member roles, per-seat Stripe billing and an activity log — built, tested and running. Open the demo as the owner of a fictional team and try to break it.
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 1.5, mt: 4 }}>
            <DemoButton size="large" />
            <Button href="/signup" variant="outlined" size="large">Create your own account</Button>
          </Stack>
          <Typography variant="body2" sx={{ mt: 2, color: "text.secondary", maxWidth: 520 }}>
            The demo lives in an encrypted cookie in your browser. No real emails are sent and no card is asked for.
          </Typography>
        </Box>

        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4 }} aria-label="What the demo walks through">
          <Typography variant="overline" component="p" sx={{ color: "text.secondary" }}>Boarding, step by step</Typography>
          <Box component="ol" sx={{ listStyle: "none", p: 0, m: 0, mt: 1, display: "grid", gap: 1.25 }}>
            {STEPS.map((s, i) => (
              <Box component="li" key={s.label} sx={{ display: "grid", gridTemplateColumns: "36px 1fr auto", gap: 1.5, alignItems: "center", p: 1.5, borderRadius: 2.5, bgcolor: i === 3 ? "primary.light" : "background.default" }}>
                <Box sx={{ width: 36, height: 36, borderRadius: "50%", bgcolor: "primary.main", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800 }}>{i + 1}</Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 800 }}>{s.label}</Typography>
                  <Typography variant="body2" sx={{ color: "text.secondary", overflowWrap: "anywhere" }}>{s.detail}</Typography>
                </Box>
                <Chip label={s.chip} size="small" color={s.tone} variant={s.tone === "default" ? "outlined" : "filled"} />
              </Box>
            ))}
          </Box>
        </Paper>
      </Container>

      <Box id="features" sx={{ bgcolor: "background.paper", borderBlock: 1, borderColor: "divider" }}>
        <Container maxWidth="lg" sx={{ py: { xs: 6, md: 9 } }}>
          <Typography variant="h2" sx={{ fontSize: { xs: 32, md: 42 }, maxWidth: 720 }}>The parts every SaaS rebuilds, done once and done properly.</Typography>
          <Box sx={{ mt: 5, display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "repeat(3, 1fr)" } }}>
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <Paper key={title} variant="outlined" sx={{ p: 3, borderRadius: 3 }}>
                <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: "secondary.light", color: "secondary.dark", display: "grid", placeItems: "center" }}>
                  <Icon aria-hidden="true" />
                </Box>
                <Typography variant="h3" sx={{ fontSize: 20, mt: 2 }}>{title}</Typography>
                <Typography sx={{ mt: 1, color: "text.secondary" }}>{body}</Typography>
              </Paper>
            ))}
          </Box>
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 9 }, display: "grid", gap: 5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, alignItems: "start" }}>
        <Box>
          <Typography variant="h2" sx={{ fontSize: { xs: 32, md: 42 } }}>Billing that can&apos;t drift from Stripe.</Typography>
          <Typography sx={{ mt: 2, color: "text.secondary" }}>
            The app never decides on its own that someone has paid. Checkout and the portal hand off to Stripe; Stripe&apos;s signed webhook comes back; one function turns it into the organisation&apos;s plan and seats.
          </Typography>
          <Box component="ul" sx={{ mt: 3, pl: 2.5, display: "grid", gap: 1, color: "text.primary" }}>
            <li>The signature is checked against the raw request body.</li>
            <li>Each event is applied once, however often Stripe retries it.</li>
            <li>The subscription is re-read from Stripe, so a late event can&apos;t roll the plan back.</li>
            <li>The demo&apos;s test checkout runs the same state machine a paying customer does.</li>
          </Box>
        </Box>
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4 }}>
          <Typography variant="overline" component="p" sx={{ color: "text.secondary" }}>One path for every plan change</Typography>
          <Box component="ol" sx={{ listStyle: "none", p: 0, m: 0, mt: 1.5, display: "grid", gap: 1 }}>
            {FLOW.map((step, i) => (
              <Box component="li" key={step} sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <Box sx={{ flex: 1, p: 1.75, borderRadius: 2.5, border: 1, borderColor: i === 3 ? "secondary.main" : "divider", bgcolor: i === 3 ? "secondary.light" : "background.default", fontWeight: 800, fontFamily: i === 3 ? "ui-monospace, Menlo, monospace" : undefined }}>
                  {step}
                </Box>
                {i < FLOW.length - 1 ? <ArrowForward aria-hidden="true" sx={{ transform: "rotate(90deg)", color: "text.secondary" }} /> : <Box sx={{ width: 24 }} />}
              </Box>
            ))}
          </Box>
        </Paper>
      </Container>

      <Box sx={{ bgcolor: "primary.main", color: "#fff" }}>
        <Container maxWidth="lg" sx={{ py: { xs: 6, md: 8 }, display: "grid", gap: 4, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
          <Box>
            <Typography variant="h2" sx={{ fontSize: { xs: 30, md: 38 } }}>Runs with nothing configured. Moves to Postgres and Stripe with a few settings.</Typography>
            <Typography sx={{ mt: 2, color: "#d7e6ec" }}>
              With no database, every visitor gets a private sandbox. Set <code>DATABASE_URL</code> and the same code runs on Postgres; add Stripe and Resend keys and billing and email go live. Both stores pass one contract test suite.
            </Typography>
          </Box>
          <Paper sx={{ p: 2.5, bgcolor: "#073a50", color: "#e8f1f5", borderRadius: 3, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 14 }}>
            <Box component="pre" sx={{ m: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
{`DATABASE_URL=postgres://…        # shared store
SESSION_SECRET=…                 # 32+ characters
STRIPE_SECRET_KEY=…              # billing
STRIPE_WEBHOOK_SECRET=…
STRIPE_PRICE_TEAM=price_…
STRIPE_PRICE_BUSINESS=price_…
RESEND_API_KEY=…  EMAIL_FROM=…   # email`}
            </Box>
          </Paper>
        </Container>
      </Box>

      <Container maxWidth="md" sx={{ py: { xs: 6, md: 9 }, textAlign: "center" }}>
        <Typography variant="h2" sx={{ fontSize: { xs: 30, md: 40 } }}>Want this under your product?</Typography>
        <Typography sx={{ mt: 2, color: "text.secondary", maxWidth: 620, mx: "auto" }}>
          Boolean Works adapts Gangway to your plans, your roles and your brand, then builds the product on top. The code is open to read first.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 1.5, mt: 4, justifyContent: "center" }}>
          <DemoButton size="large" />
          <Button href={REPO} variant="outlined" size="large">Read the source</Button>
        </Stack>
      </Container>
    </MarketingShell>
  )
}
