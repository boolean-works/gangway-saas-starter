import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Container from "@mui/material/Container"
import Link from "@mui/material/Link"
import Stack from "@mui/material/Stack"
import Typography from "@mui/material/Typography"
import type { ReactNode } from "react"
import { startDemo } from "@/lib/actions/demo"
import { storeMode } from "@/lib/store"
import { Wordmark } from "./brand"

export const REPO = "https://github.com/boolean-works/gangway-saas-starter"

export function DemoButton({ size = "medium", label = "Open the live demo" }: { size?: "medium" | "large"; label?: string }) {
  if (storeMode() !== "sandbox") {
    return <Button href="/signup" variant="contained" color="secondary" size={size}>Create an account</Button>
  }
  return (
    <Box component="form" action={startDemo} sx={{ display: "inline-flex" }}>
      <Button type="submit" variant="contained" color="secondary" size={size}>{label}</Button>
    </Box>
  )
}

export function SiteHeader() {
  return (
    <Box component="header" sx={{ borderBottom: 1, borderColor: "divider", bgcolor: "background.default" }}>
      <Container maxWidth="lg" sx={{ display: "flex", alignItems: "center", gap: 1, minHeight: 68 }}>
        <Link href="/" underline="none" aria-label="Gangway home" sx={{ display: "inline-flex", minHeight: 44, alignItems: "center", mr: "auto" }}>
          <Wordmark />
        </Link>
        <Stack direction="row" component="nav" aria-label="Main" sx={{ gap: 0.5, alignItems: "center" }}>
          <Button href="/pricing" color="inherit" sx={{ display: { xs: "none", sm: "inline-flex" } }}>Pricing</Button>
          <Button href="/login" color="inherit">Sign in</Button>
          <Box sx={{ display: { xs: "none", sm: "inline-flex" } }}>
            <DemoButton label="Try the demo" />
          </Box>
        </Stack>
      </Container>
    </Box>
  )
}

export function SiteFooter({ sample = true }: { sample?: boolean }) {
  return (
    <Box component="footer" sx={{ bgcolor: "#13212b", color: "#e8eef2", mt: "auto" }}>
      <Container maxWidth="lg" sx={{ py: 5, display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1.4fr 1fr" } }}>
        <Box>
          <Wordmark light />
          <Typography sx={{ mt: 1.5, maxWidth: 420, color: "#c5d1d9" }}>
            A SaaS foundation you can build on: accounts, organisations, roles, per-seat billing and an audit trail.
          </Typography>
        </Box>
        <Stack sx={{ gap: 0.5, alignItems: { md: "flex-end" } }}>
          <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap" }}>
            <Link href="/pricing" color="inherit" sx={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Pricing</Link>
            <Link href="/login" color="inherit" sx={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Sign in</Link>
            <Link href={REPO} color="inherit" sx={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Source on GitHub</Link>
          </Stack>
          <Typography sx={{ color: "#c5d1d9" }}>
            Gangway is a Boolean Works product ·{" "}
            <Link href="https://booleanworks.com" color="inherit">booleanworks.com</Link>
          </Typography>
          {sample ? <Typography variant="body2" sx={{ color: "#c5d1d9" }}>Business details shown are sample content.</Typography> : null}
        </Stack>
      </Container>
    </Box>
  )
}

export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <SiteHeader />
      <Box component="main" id="main" sx={{ flex: 1 }}>{children}</Box>
      <SiteFooter />
    </Box>
  )
}
