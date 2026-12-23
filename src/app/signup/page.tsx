import type { Metadata } from "next"
import Link from "@mui/material/Link"
import Typography from "@mui/material/Typography"
import { Suspense } from "react"
import { AuthCard } from "@/components/auth-card"
import { ActionForm, Field } from "@/components/forms"
import { signUp } from "@/lib/actions/auth"

export const metadata: Metadata = { title: "Create an account" }

async function SignupForm({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const sp = await searchParams
  const invite = typeof sp.invite === "string" ? sp.invite : ""
  const email = typeof sp.email === "string" ? sp.email : ""
  return (
    <ActionForm action={signUp} submit="Create account" submitProps={{ size: "large" }}>
      <Field name="name" label="Your name" autoComplete="name" required />
      <Field name="email" label="Work email" type="email" autoComplete="email" defaultValue={email} required />
      <Field name="password" label="Password" type="password" autoComplete="new-password" helperText="At least 10 characters." required />
      {invite ? <input type="hidden" name="invite" value={invite} /> : <Field name="org" label="Organisation name" helperText="Optional. You can rename it later." />}
      {invite ? <input type="hidden" name="org" value="" /> : null}
    </ActionForm>
  )
}

export default function SignupPage(props: PageProps<"/signup">) {
  return (
    <AuthCard title="Create your account" intro={<>Already have one? <Link href="/login">Sign in</Link>.</>}>
      <Suspense fallback={<div style={{ minHeight: 380 }} />}>
        <SignupForm searchParams={props.searchParams} />
      </Suspense>
      <Typography variant="body2" sx={{ mt: 2, color: "text.secondary" }}>
        You start on the Free plan. We&apos;ll send a link to confirm your email.
      </Typography>
    </AuthCard>
  )
}
