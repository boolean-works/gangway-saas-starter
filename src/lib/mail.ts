import "server-only"
import type { Store } from "./store/types"

/**
 * Email adapter. With RESEND_API_KEY and EMAIL_FROM set, mail goes out through
 * Resend's HTTP API. Without them it lands in the outbox page, so sign-up,
 * invites and password resets all work in the demo with nothing configured.
 */
export const mailMode = () => (process.env.RESEND_API_KEY && process.env.EMAIL_FROM ? "resend" : "outbox")

export interface Mail {
  to: string
  subject: string
  body: string
  link: string | null
}

export async function deliver(store: Store, mail: Mail): Promise<"resend" | "outbox"> {
  if (mailMode() === "outbox") {
    await store.sendEmail(mail)
    return "outbox"
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [mail.to],
      subject: mail.subject,
      text: mail.link ? `${mail.body}\n\n${mail.link}\n` : mail.body,
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Email provider returned ${res.status}`)
  return "resend"
}

export function appUrl(path: string): string {
  const base = process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
  return new URL(path, base).toString()
}
