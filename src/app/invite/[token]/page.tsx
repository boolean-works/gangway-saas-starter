import type { Metadata } from "next"
import Alert from "@mui/material/Alert"
import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Stack from "@mui/material/Stack"
import Typography from "@mui/material/Typography"
import { Suspense } from "react"
import { AuthCard } from "@/components/auth-card"
import { ActionForm } from "@/components/forms"
import { logOut } from "@/lib/actions/auth"
import { acceptInvite } from "@/lib/actions/org"
import { ROLE_LABEL } from "@/lib/permissions"
import { getSession } from "@/lib/session"
import { getStore } from "@/lib/store"

export const metadata: Metadata = { title: "Join an organisation", robots: { index: false } }

async function Invite({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params
  const store = await getStore()
  const invite = await store.inviteByToken(token)
  const org = invite ? await store.org(invite.orgId) : null
  if (!invite || !org) {
    return <Alert severity="error">This invite has expired or was withdrawn. Ask whoever invited you to send a new one.</Alert>
  }
  const session = await getSession()
  const intro = (
    <Typography sx={{ mb: 3 }}>
      You&apos;ve been invited to <strong>{org.name}</strong> as <strong>{ROLE_LABEL[invite.role].toLowerCase()}</strong>. The invite is for <strong>{invite.email}</strong>.
    </Typography>
  )
  if (!session) {
    const existing = await store.userByEmail(invite.email)
    return (
      <Box>
        {intro}
        <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 1.5 }}>
          {existing ? (
            <Button href="/login" variant="contained" size="large">Sign in as {invite.email}</Button>
          ) : (
            <Button href={`/signup?invite=${encodeURIComponent(token)}&email=${encodeURIComponent(invite.email)}`} variant="contained" size="large">Create an account to join</Button>
          )}
        </Stack>
        {existing ? <Typography variant="body2" sx={{ mt: 2, color: "text.secondary" }}>After signing in, open this invite link again.</Typography> : null}
      </Box>
    )
  }
  if (session.user.email !== invite.email) {
    return (
      <Box>
        {intro}
        <Alert severity="warning" sx={{ mb: 2 }}>You&apos;re signed in as {session.user.email}. Sign out, then open this link again as {invite.email}.</Alert>
        <Box component="form" action={logOut}><Button type="submit" variant="outlined">Sign out</Button></Box>
      </Box>
    )
  }
  return (
    <Box>
      {intro}
      <ActionForm action={acceptInvite} submit={`Join ${org.name}`} submitProps={{ size: "large" }}>
        <input type="hidden" name="token" value={token} />
      </ActionForm>
    </Box>
  )
}

export default function InvitePage(props: PageProps<"/invite/[token]">) {
  return (
    <AuthCard title="Join an organisation">
      <Suspense fallback={<div style={{ minHeight: 120 }} />}>
        <Invite params={props.params} />
      </Suspense>
    </AuthCard>
  )
}
