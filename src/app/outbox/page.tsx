import type { Metadata } from "next"
import Alert from "@mui/material/Alert"
import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Paper from "@mui/material/Paper"
import Typography from "@mui/material/Typography"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { AuthCard } from "@/components/auth-card"
import { when } from "@/components/ui"
import { mailMode } from "@/lib/mail"
import { getStore, storeMode } from "@/lib/store"

export const metadata: Metadata = { title: "Demo outbox", robots: { index: false } }

/** Sandbox only: the visitor's own outbox, readable while signed out (for password resets). */
async function Mail() {
  if (storeMode() !== "sandbox" || mailMode() !== "outbox") redirect("/app/outbox")
  const mail = await (await getStore()).outbox()
  if (mail.length === 0) return <Alert severity="info">Nothing has been sent from this browser yet.</Alert>
  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      {mail.slice(0, 6).map((m) => (
        <Paper key={m.id} variant="outlined" component="article" sx={{ p: 2, borderRadius: 3 }}>
          <Typography variant="body2" sx={{ color: "text.secondary", overflowWrap: "anywhere" }}>To {m.to} · <time dateTime={m.at}>{when(m.at)}</time></Typography>
          <Typography variant="h2" sx={{ fontSize: 18, mt: 0.5 }}>{m.subject}</Typography>
          <Typography sx={{ mt: 0.75 }}>{m.body}</Typography>
          {m.link ? <Button href={m.link.replace(/^https?:\/\/[^/]+/, "")} variant="outlined" sx={{ mt: 1.5 }}>Open the link in this email</Button> : null}
        </Paper>
      ))}
    </Box>
  )
}

export default function PublicOutbox() {
  return (
    <AuthCard title="Demo outbox" intro="Mail sent from this browser's sandbox, newest first. Nobody else can see it: it lives in your cookie.">
      <Suspense fallback={<div style={{ minHeight: 200 }} />}>
        <Mail />
      </Suspense>
    </AuthCard>
  )
}
