import Box from "@mui/material/Box"
import Chip from "@mui/material/Chip"
import Typography from "@mui/material/Typography"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { PageHeader, Section, when } from "@/components/ui"
import { can } from "@/lib/permissions"
import { requireOrg } from "@/lib/session"

export const metadata: Metadata = { title: "Activity" }

const KIND: Record<string, string> = {
  billing: "Billing", "member.invite": "Invite", "member.join": "Joined", "member.role": "Role", "member.remove": "Removed",
  "project.create": "Project", "project.delete": "Project", "org.create": "Organisation", "org.rename": "Organisation",
}

export default async function ActivityPage() {
  const s = await requireOrg()
  if (!can(s.role, "activity.view")) redirect("/app")
  const entries = await s.store.activity(s.org.id)
  return (
    <>
      <PageHeader title="Activity" intro={`Every change to ${s.org.name}, newest first. Only owners and admins can read this.`} />
      <Section title={`${entries.length} events`} id="events">
        {entries.length === 0 ? (
          <Typography sx={{ color: "text.secondary" }}>Nothing has happened yet.</Typography>
        ) : (
          <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, display: "grid" }}>
            {entries.map((e) => (
              <Box component="li" key={e.id} sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "150px 110px 1fr" }, gap: { xs: 0.5, sm: 2 }, py: 1.5, borderBottom: 1, borderColor: "divider", alignItems: "center" }}>
                <Typography variant="body2" sx={{ color: "text.secondary" }}><time dateTime={e.at}>{when(e.at)}</time></Typography>
                <Box><Chip size="small" variant="outlined" label={KIND[e.action] ?? e.action} /></Box>
                <Typography sx={{ overflowWrap: "anywhere" }}><strong>{e.actor}</strong> — {e.detail}</Typography>
              </Box>
            ))}
          </Box>
        )}
      </Section>
    </>
  )
}
