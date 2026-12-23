import type { Metadata } from "next"
import Link from "@mui/material/Link"
import { AuthCard } from "@/components/auth-card"
import { ActionForm, Field } from "@/components/forms"
import Typography from "@mui/material/Typography"
import { forgotPassword } from "@/lib/actions/auth"
import { mailMode } from "@/lib/mail"
import { storeMode } from "@/lib/store"

export const metadata: Metadata = { title: "Reset your password" }

export default function ForgotPage() {
  return (
    <AuthCard title="Reset your password" intro={<>We&apos;ll email a link that works once, for 30 minutes. <Link href="/login">Back to sign in</Link>.</>}>
      <ActionForm action={forgotPassword} submit="Send reset link" submitProps={{ size: "large" }}>
        <Field name="email" label="Email" type="email" autoComplete="email" required />
      </ActionForm>
      {storeMode() === "sandbox" && mailMode() === "outbox" ? (
        <Typography variant="body2" sx={{ mt: 2, color: "text.secondary" }}>
          Demo: no real email is sent. The reset message appears in this browser&apos;s <Link href="/outbox">demo outbox</Link>.
        </Typography>
      ) : null}
    </AuthCard>
  )
}
