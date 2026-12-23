"use client"
import Box from "@mui/material/Box"
import List from "@mui/material/List"
import ListItemButton from "@mui/material/ListItemButton"
import ListItemIcon from "@mui/material/ListItemIcon"
import ListItemText from "@mui/material/ListItemText"
import Tab from "@mui/material/Tab"
import Tabs from "@mui/material/Tabs"
import DashboardOutlined from "@mui/icons-material/DashboardOutlined"
import GroupsOutlined from "@mui/icons-material/GroupsOutlined"
import CreditCardOutlined from "@mui/icons-material/CreditCardOutlined"
import HistoryOutlined from "@mui/icons-material/HistoryOutlined"
import SettingsOutlined from "@mui/icons-material/SettingsOutlined"
import MailOutlined from "@mui/icons-material/MailOutlined"
import { usePathname } from "next/navigation"
import { LinkBehaviour } from "./link-behaviour"

const ICONS = { projects: DashboardOutlined, team: GroupsOutlined, billing: CreditCardOutlined, activity: HistoryOutlined, settings: SettingsOutlined, outbox: MailOutlined }
export type NavKey = keyof typeof ICONS
export interface NavItem { key: NavKey; href: string; label: string }

const isActive = (path: string, href: string) => (href === "/app" ? path === "/app" : path.startsWith(href))

export function SideNav({ items }: { items: NavItem[] }) {
  const path = usePathname()
  return (
    <List component="nav" aria-label="App" sx={{ display: "grid", gap: 0.5 }}>
      {items.map((it) => {
        const Icon = ICONS[it.key]
        const active = isActive(path, it.href)
        return (
          <ListItemButton key={it.href} component={LinkBehaviour} href={it.href} selected={active} aria-current={active ? "page" : undefined}
            sx={{ "&.Mui-selected": { bgcolor: "primary.light", color: "primary.dark", "& .MuiListItemIcon-root": { color: "primary.dark" } } }}>
            <ListItemIcon sx={{ minWidth: 38 }}><Icon aria-hidden="true" /></ListItemIcon>
            <ListItemText primary={it.label} slotProps={{ primary: { sx: { fontWeight: 700 } } }} />
          </ListItemButton>
        )
      })}
    </List>
  )
}

export function TopTabs({ items }: { items: NavItem[] }) {
  const path = usePathname()
  const current = items.find((it) => isActive(path, it.href))?.href ?? false
  return (
    <Box component="nav" aria-label="App" sx={{ borderBottom: 1, borderColor: "divider", bgcolor: "background.paper" }}>
      <Tabs value={current} variant="scrollable" scrollButtons={false} aria-label="App sections">
        {items.map((it) => (
          <Tab key={it.href} label={it.label} value={it.href} component={LinkBehaviour} href={it.href} aria-current={current === it.href ? "page" : undefined} />
        ))}
      </Tabs>
    </Box>
  )
}
