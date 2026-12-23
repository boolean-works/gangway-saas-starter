import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Typography from "@mui/material/Typography"
import type { Metadata } from "next"
import { ActionForm, Field } from "@/components/forms"
import { PageHeader, Section } from "@/components/ui"
import { changePassword, updateProfile } from "@/lib/actions/auth"
import { resetSandbox } from "@/lib/actions/demo"
import { createOrg, deleteOrg, leaveOrg, renameOrg } from "@/lib/actions/org"
import { can } from "@/lib/permissions"
import { requireOrg } from "@/lib/session"
import { SandboxStore } from "@/lib/store/sandbox"

export const metadata: Metadata = { title: "Settings" }

export default async function SettingsPage() {
  const s = await requireOrg()
  const sandboxBytes = s.store instanceof SandboxStore ? s.store.size() : null
  return (
    <>
      <PageHeader title="Settings" />
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "1fr 1fr" }, alignItems: "start" }}>
        <Section title="Your profile" id="profile" intro={<>Signed in as <strong>{s.user.email}</strong>{s.user.emailVerified ? " (confirmed)" : " (not confirmed yet)"}.</>}>
          <ActionForm action={updateProfile} submit="Save name">
            <Field name="name" label="Name" defaultValue={s.user.name} required />
          </ActionForm>
        </Section>

        <Section title="Password" id="password">
          <ActionForm action={changePassword} resetOnSuccess submit="Change password">
            <Field name="current" label="Current password" type="password" autoComplete="current-password" required />
            <Field name="next" label="New password" type="password" autoComplete="new-password" helperText="At least 10 characters." required />
          </ActionForm>
        </Section>

        {can(s.role, "org.rename") ? (
          <Section title="Organisation" id="org">
            <ActionForm action={renameOrg} submit="Rename">
              <Field name="name" label="Organisation name" defaultValue={s.org.name} required />
            </ActionForm>
          </Section>
        ) : null}

        <Section title="Another organisation" id="another" intro="Start a separate team with its own members, plan and projects. You'll be its owner.">
          <ActionForm action={createOrg} resetOnSuccess submit="Create organisation" submitProps={{ variant: "outlined" }}>
            <Field name="name" label="Organisation name" required />
          </ActionForm>
        </Section>

        {s.role !== "owner" ? (
          <Section title="Leave this organisation" id="leave" intro={`You'll lose access to ${s.org.name} straight away. Someone will have to invite you again.`}>
            <ActionForm action={leaveOrg} submit={`Leave ${s.org.name}`} submitProps={{ variant: "outlined", color: "error" }} />
          </Section>
        ) : null}

        {can(s.role, "org.delete") ? (
          <Section title="Delete this organisation" id="delete" intro="Deletes its projects, members, invites and activity. This can't be undone.">
            <ActionForm action={deleteOrg} submit="Delete organisation" submitProps={{ variant: "outlined", color: "error" }}>
              <Field name="confirm" label={`Type ${s.org.name} to confirm`} required autoComplete="off" />
            </ActionForm>
          </Section>
        ) : null}

        {sandboxBytes !== null ? (
          <Section title="Demo sandbox" id="sandbox" intro={`Your whole workspace is ${(sandboxBytes / 1024).toFixed(1)} KB, encrypted in one cookie (the limit is about 3.8 KB). Resetting deletes it.`}>
            <Box component="form" action={resetSandbox}>
              <Button type="submit" variant="outlined" color="secondary">Reset the demo</Button>
            </Box>
            <Typography variant="body2" sx={{ mt: 1.5, color: "text.secondary" }}>Nothing is stored on our servers in demo mode.</Typography>
          </Section>
        ) : null}
      </Box>
    </>
  )
}
