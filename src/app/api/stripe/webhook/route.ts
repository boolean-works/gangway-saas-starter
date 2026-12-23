import { PostgresStore } from "@/lib/store/postgres"
import { billingMode, handleStripeWebhook } from "@/lib/stripe"

/**
 * Stripe's webhook. It reads the raw body (the signature is computed over the
 * exact bytes), never the visitor's cookies, and answers 2xx for events it
 * chooses to ignore so Stripe stops retrying them.
 */
export async function POST(request: Request) {
  if (billingMode() !== "stripe") return Response.json({ error: "Stripe is not configured on this deployment." }, { status: 404 })
  const store = new PostgresStore({ get: () => undefined, set: () => {}, delete: () => {} })
  const result = await handleStripeWebhook(store, await request.text(), request.headers.get("stripe-signature"))
  return Response.json({ message: result.message }, { status: result.status })
}
