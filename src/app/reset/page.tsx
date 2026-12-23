import type { Metadata } from "next"
import Alert from "@mui/material/Alert"
import Link from "@mui/material/Link"
import { Suspense } from "react"
import { AuthCard } from "@/components/auth-card"
import { ActionForm, Field } from "@/components/forms"
import { resetPassword } from "@/lib/actions/auth"

export const metadata: Metadata = { title: "Choose a new password" }

async function ResetForm({ searchParams }: { searchParams: PageProps<"/reset">["searchParams"] }) {
  const token = (await searchParams).token
  if (typeof token !== "string" || !token) return <Alert severity="error">This link is missing its token. <Link href="/forgot">Ask for a new one</Link>.</Alert>
  return (
    <ActionForm action={resetPassword} submit="Save new password" submitProps={{ size: "large" }}>
      <input type="hidden" name="token" value={token} />
      <Field name="password" label="New password" type="password" autoComplete="new-password" helperText="At least 10 characters." required />
    </ActionForm>
  )
}

export default function ResetPage(props: PageProps<"/reset">) {
  return (
    <AuthCard title="Choose a new password" intro="Saving it signs you in and ends every other session for this account.">
      <Suspense fallback={<div style={{ minHeight: 140 }} />}>
        <ResetForm searchParams={props.searchParams} />
      </Suspense>
    </AuthCard>
  )
}
