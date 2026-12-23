import type { Metadata } from "next"
import Alert from "@mui/material/Alert"
import Button from "@mui/material/Button"
import { Suspense } from "react"
import { AuthCard } from "@/components/auth-card"
import { ActionForm } from "@/components/forms"
import { verifyEmail } from "@/lib/actions/auth"

export const metadata: Metadata = { title: "Confirm your email" }

async function VerifyForm({ searchParams }: { searchParams: PageProps<"/verify">["searchParams"] }) {
  const token = (await searchParams).token
  if (typeof token !== "string" || !token) return <Alert severity="error">This link is missing its token.</Alert>
  return (
    <ActionForm action={verifyEmail} submit="Confirm my email" submitProps={{ size: "large" }}>
      <input type="hidden" name="token" value={token} />
    </ActionForm>
  )
}

export default function VerifyPage(props: PageProps<"/verify">) {
  return (
    <AuthCard
      title="Confirm your email"
      intro="One click and you're done. We ask for the click, rather than confirming when the page opens, so link scanners in mail clients can't use up the link."
      aside={<Button href="/app" variant="text">Go to the app</Button>}
    >
      <Suspense fallback={<div style={{ minHeight: 60 }} />}>
        <VerifyForm searchParams={props.searchParams} />
      </Suspense>
    </AuthCard>
  )
}
