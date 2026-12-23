import "server-only"
import { headers } from "next/headers"

/**
 * A fixed-window limiter for sign-in, sign-up and reset requests. It lives in
 * memory, so on serverless it limits per instance; put Upstash or Postgres
 * behind the same function for a hard global limit.
 */
const hits = new Map<string, { count: number; resetAt: number }>()

export async function limited(bucket: string, max: number, windowMs: number, extra = ""): Promise<boolean> {
  const h = await headers()
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local"
  const key = `${bucket}:${ip}:${extra.toLowerCase()}`
  const now = Date.now()
  const entry = hits.get(key)
  if (!entry || entry.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + windowMs })
    if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt < now) hits.delete(k)
    return false
  }
  entry.count += 1
  return entry.count > max
}
