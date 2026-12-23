import Alert from "@mui/material/Alert"
import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import List from "@mui/material/List"
import ListItem from "@mui/material/ListItem"
import Typography from "@mui/material/Typography"
import { ActionForm, Field } from "@/components/forms"
import { PageHeader, Section, Stat, day } from "@/components/ui"
import { resendVerification } from "@/lib/actions/auth"
import { createProject, deleteProject } from "@/lib/actions/org"
import { seatLimit } from "@/lib/billing"
import { can } from "@/lib/permissions"
import { money, monthly, PLANS } from "@/lib/plans"
import { requireOrg } from "@/lib/session"

export default async function ProjectsPage() {
  const s = await requireOrg()
  const [projects, members, invites] = await Promise.all([s.store.projects(s.org.id), s.store.members(s.org.id), s.store.invites(s.org.id)])
  const plan = PLANS[s.org.plan]
  const names = new Map(members.map((m) => [m.user.id, m.user.name]))
  const sub = s.org.subscription
  const limit = seatLimit(s.org)
  const used = members.length + invites.length
  const atProjectLimit = plan.maxProjects !== null && projects.length >= plan.maxProjects

  return (
    <>
      <PageHeader title="Projects" intro={`Everything ${s.org.name} is working on. Anyone in the team can add a project; owners and admins can delete them.`} />
      <Box sx={{ display: "grid", gap: 2 }}>
        {!s.user.emailVerified ? (
          <Alert severity="warning" action={null}>
            <Typography sx={{ fontWeight: 700 }}>Confirm your email address</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}>We sent a link to {s.user.email}. Until you confirm it, you can&apos;t receive invites to other organisations.</Typography>
            <ActionForm action={resendVerification} submit="Send a new link" submitProps={{ size: "small", variant: "outlined", color: "warning" }} />
          </Alert>
        ) : null}
        {sub?.status === "past_due" ? (
          <Alert severity="error">The last payment for {s.org.name} failed. {can(s.role, "billing.manage") ? "Update the card in Billing to keep the plan." : "Ask the owner to update the card."}</Alert>
        ) : null}

        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" } }}>
          <Stat label="Plan" value={plan.name} detail={sub ? `${money(monthly(plan, sub.seats))} a month` : "No card on file"} />
          <Stat label="Seats" value={`${used} of ${limit}`} detail={invites.length ? `${members.length} members, ${invites.length} invited` : `${members.length} members`} />
          <Stat label="Projects" value={plan.maxProjects === null ? projects.length : `${projects.length} of ${plan.maxProjects}`} detail={plan.maxProjects === null ? "Unlimited on Business" : atProjectLimit ? "At your plan's limit" : `${plan.maxProjects - projects.length} left on ${plan.name}`} />
        </Box>

        <Section title="New project" id="new-project">
          {atProjectLimit ? (
            <Alert severity="info" action={can(s.role, "billing.view") ? <Button href="/app/billing" color="inherit">See plans</Button> : null}>
              {plan.name} includes {plan.maxProjects} projects. Upgrade to add more.
            </Alert>
          ) : (
            <ActionForm action={createProject} row resetOnSuccess submit="Add project">
              <Field name="name" label="Project name" required sx={{ flex: "1 1 260px" }} slotProps={{ htmlInput: { maxLength: 60 } }} />
            </ActionForm>
          )}
        </Section>

        <Section title={`All projects (${projects.length})`} id="all-projects">
          {projects.length === 0 ? (
            <Typography sx={{ color: "text.secondary" }}>No projects yet. Add the first one above.</Typography>
          ) : (
            <List disablePadding sx={{ display: "grid", gap: 1 }}>
              {projects.map((p) => (
                <ListItem key={p.id} disableGutters sx={{ border: 1, borderColor: "divider", borderRadius: 2, px: 2, py: 1.25, gap: 2, flexWrap: "wrap" }}>
                  <Box sx={{ flex: "1 1 220px", minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 800, overflowWrap: "anywhere" }}>{p.name}</Typography>
                    <Typography variant="body2" sx={{ color: "text.secondary" }}>Added by {names.get(p.createdBy) ?? "a former member"} on {day(p.createdAt)}</Typography>
                  </Box>
                  {can(s.role, "project.delete") ? (
                    <ActionForm action={deleteProject} submit="Delete" submitProps={{ variant: "text", color: "error", "aria-label": `Delete ${p.name}` }}>
                      <input type="hidden" name="id" value={p.id} />
                    </ActionForm>
                  ) : null}
                </ListItem>
              ))}
            </List>
          )}
        </Section>
      </Box>
    </>
  )
}
