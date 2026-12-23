import Alert from "@mui/material/Alert"
import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Paper from "@mui/material/Paper"
import Typography from "@mui/material/Typography"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { PageHeader, when } from "@/components/ui"
import { mailMode } from "@/lib/mail"
import { requireSession } from "@/lib/session"

export const metadata: Metadata = { title: "Outbox" }

/** Where mail goes when no email provider is set. In a shared production database it only shows your own mail. */
export default async function OutboxPage() {
  const s = await requireSession()
  if (mailMode() !== "outbox") redirect("/app")
  const own = s.store.kind === "postgres" && process.env.NODE_ENV === "production"
  const mail = await s.store.outbox(own ? s.user.email : undefined)
  return (
    <>
      <PageHeader title="Outbox" intro="No email provider is set, so messages land here instead of an inbox. Set RESEND_API_KEY and EMAIL_FROM to send them for real." />
      {mail.length === 0 ? <Alert severity="info">Nothing has been sent yet.</Alert> : null}
      <Box sx={{ display: "grid", gap: 2 }}>
        {mail.map((m) => (
          <Paper key={m.id} variant="outlined" component="article" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 3 }}>
            <Typography variant="body2" sx={{ color: "text.secondary", overflowWrap: "anywhere" }}>To {m.to} · <time dateTime={m.at}>{when(m.at)}</time></Typography>
            <Typography variant="h2" sx={{ fontSize: 19, mt: 0.5 }}>{m.subject}</Typography>
            <Typography sx={{ mt: 1 }}>{m.body}</Typography>
            {m.link ? <Button href={m.link.replace(/^https?:\/\/[^/]+/, "")} variant="outlined" sx={{ mt: 2 }}>Open the link in this email</Button> : null}
          </Paper>
        ))}
      </Box>
    </>
  )
}
