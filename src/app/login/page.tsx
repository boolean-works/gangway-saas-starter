import type { Metadata } from "next"
import Alert from "@mui/material/Alert"
import Link from "@mui/material/Link"
import Typography from "@mui/material/Typography"
import { AuthCard } from "@/components/auth-card"
import { ActionForm, Field } from "@/components/forms"
import { DemoButton } from "@/components/site-chrome"
import { logIn } from "@/lib/actions/auth"
import { DEMO_LOGIN } from "@/lib/seed"
import { storeMode } from "@/lib/store"

export const metadata: Metadata = { title: "Sign in" }

export default function LoginPage() {
  const sandbox = storeMode() === "sandbox"
  return (
    <AuthCard
      title="Sign in"
      intro={<>New here? <Link href="/signup">Create an account</Link>.</>}
      aside={sandbox ? (
        <Alert severity="info" icon={false} sx={{ display: "block" }}>
          <Typography sx={{ fontWeight: 800 }}>Demo sandbox</Typography>
          <Typography variant="body2" sx={{ mt: 0.5, mb: 1.5 }}>
            Open the demo to get a fictional team, signed in as its owner. Afterwards you can sign back in as {DEMO_LOGIN.email} with the password <code>{DEMO_LOGIN.password}</code>.
          </Typography>
          <DemoButton />
        </Alert>
      ) : null}
    >
      <ActionForm action={logIn} submit="Sign in" submitProps={{ size: "large" }}>
        <Field name="email" label="Email" type="email" autoComplete="email" required />
        <Field name="password" label="Password" type="password" autoComplete="current-password" required />
      </ActionForm>
      <Typography sx={{ mt: 2 }}><Link href="/forgot">Forgotten your password?</Link></Typography>
    </AuthCard>
  )
}
