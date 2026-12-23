import AppBar from "@mui/material/AppBar"
import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Chip from "@mui/material/Chip"
import Container from "@mui/material/Container"
import Link from "@mui/material/Link"
import NativeSelect from "@mui/material/NativeSelect"
import Skeleton from "@mui/material/Skeleton"
import Toolbar from "@mui/material/Toolbar"
import Typography from "@mui/material/Typography"
import type { Metadata } from "next"
import { Suspense } from "react"
import { SideNav, TopTabs, type NavItem } from "@/components/app-nav"
import { Mark } from "@/components/brand"
import { ActionForm } from "@/components/forms"
import { SiteFooter } from "@/components/site-chrome"
import { Initials } from "@/components/ui"
import { logOut } from "@/lib/actions/auth"
import { resetSandbox, viewAs } from "@/lib/actions/demo"
import { switchOrg } from "@/lib/actions/org"
import { mailMode } from "@/lib/mail"
import { can, ROLE_LABEL } from "@/lib/permissions"
import { requireSession, type Session } from "@/lib/session"

export const metadata: Metadata = { title: "App", robots: { index: false } }

function navFor(s: Session): NavItem[] {
  const items: NavItem[] = [{ key: "projects", href: "/app", label: "Projects" }, { key: "team", href: "/app/team", label: "Team" }]
  if (s.role && can(s.role, "billing.view")) items.push({ key: "billing", href: "/app/billing", label: "Billing" })
  if (s.role && can(s.role, "activity.view")) items.push({ key: "activity", href: "/app/activity", label: "Activity" })
  if (mailMode() === "outbox") items.push({ key: "outbox", href: "/app/outbox", label: "Outbox" })
  items.push({ key: "settings", href: "/app/settings", label: "Settings" })
  return items
}

async function DemoBar({ s }: { s: Session }) {
  const members = s.org ? await s.store.members(s.org.id) : []
  return (
    <Box sx={{ bgcolor: "secondary.light", borderBottom: 1, borderColor: "#e9c3ad" }}>
      <Container maxWidth="xl" sx={{ py: 1, display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center" }}>
        <Typography variant="body2" sx={{ flex: "1 1 320px", color: "#5a2106" }}>
          <strong>Demo sandbox.</strong> This workspace lives in an encrypted cookie in your browser. Emails go to the Outbox and payments are test-only.
        </Typography>
        {members.length > 1 ? (
          <ActionForm action={viewAs} row hideMessage submit="View as" submitProps={{ variant: "outlined", color: "secondary", size: "small" }}>
            <NativeSelect name="userId" defaultValue={s.user.id} inputProps={{ "aria-label": "Team member to view the app as" }} sx={{ minWidth: 190, minHeight: 44, bgcolor: "#fff", px: 1, borderRadius: 1 }}>
              {members.map((m) => <option key={m.user.id} value={m.user.id}>{m.user.name} · {ROLE_LABEL[m.role]}</option>)}
            </NativeSelect>
          </ActionForm>
        ) : null}
        <Box component="form" action={resetSandbox}>
          <Button type="submit" size="small" color="secondary">Reset demo</Button>
        </Box>
      </Container>
    </Box>
  )
}

async function Shell({ children }: { children: React.ReactNode }) {
  const s = await requireSession()
  const items = navFor(s)
  return (
    <>
      {s.store.kind === "sandbox" ? <DemoBar s={s} /> : null}
      <AppBar position="static" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Toolbar sx={{ gap: 1.5, minHeight: 64, flexWrap: "wrap", py: { xs: 1, sm: 0 } }}>
          <Link href="/app" underline="none" aria-label="Gangway app home" sx={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>
            <Mark />
          </Link>
          <Box sx={{ minWidth: 0, flex: 1, display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            {s.orgs.length > 1 ? (
              <Box component="form" action={switchOrg} sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                <NativeSelect name="orgId" defaultValue={s.org?.id} inputProps={{ "aria-label": "Organisation" }} sx={{ fontWeight: 800, minHeight: 44 }}>
                  {s.orgs.map((o) => <option key={o.org.id} value={o.org.id}>{o.org.name}</option>)}
                </NativeSelect>
                <Button type="submit" size="small" variant="outlined">Switch</Button>
              </Box>
            ) : (
              <Typography sx={{ fontWeight: 800, overflowWrap: "anywhere" }}>{s.org?.name ?? "No organisation"}</Typography>
            )}
            {s.role ? <Chip size="small" label={ROLE_LABEL[s.role]} color={s.role === "owner" ? "primary" : "default"} variant={s.role === "owner" ? "filled" : "outlined"} /> : null}
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Initials name={s.user.name} size={34} />
            <Typography variant="body2" sx={{ display: { xs: "none", md: "block" }, fontWeight: 700 }}>{s.user.name}</Typography>
            <Box component="form" action={logOut}>
              <Button type="submit" size="small" color="inherit">Sign out</Button>
            </Box>
          </Box>
        </Toolbar>
      </AppBar>
      <Box sx={{ display: { xs: "block", md: "none" } }}><TopTabs items={items} /></Box>
      <Container maxWidth="xl" sx={{ flex: 1, display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "220px minmax(0, 1fr)" }, gap: 4, py: { xs: 3, md: 4 } }}>
        <Box sx={{ display: { xs: "none", md: "block" } }}><SideNav items={items} /></Box>
        <Box component="main" id="main" sx={{ minWidth: 0 }}>{children}</Box>
      </Container>
    </>
  )
}

function ShellFallback() {
  return (
    <>
      <Box sx={{ height: 64, borderBottom: 1, borderColor: "divider", bgcolor: "background.paper" }} />
      <Container maxWidth="xl" sx={{ flex: 1, py: 4 }}>
        <Skeleton variant="rounded" height={40} width="40%" />
        <Skeleton variant="rounded" height={160} sx={{ mt: 3 }} />
      </Container>
    </>
  )
}

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Suspense fallback={<ShellFallback />}>
        <Shell>{children}</Shell>
      </Suspense>
      <SiteFooter />
    </Box>
  )
}
