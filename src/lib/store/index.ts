import "server-only"
import { cookies } from "next/headers"
import { connection } from "next/server"
import { PostgresStore } from "./postgres"
import { SandboxStore, type CookieJar } from "./sandbox"
import type { Store } from "./types"

/** Postgres when DATABASE_URL is set; otherwise every visitor gets a private sandbox in a cookie. */
export const storeMode = (): Store["kind"] => (process.env.DATABASE_URL ? "postgres" : "sandbox")

export async function cookieJar(): Promise<CookieJar> {
  const jar = await cookies()
  return {
    get: (name) => jar.get(name)?.value,
    set: (name, value, maxAge) =>
      jar.set(name, value, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge }),
    delete: (name) => jar.delete(name),
  }
}

export async function getStore(): Promise<Store> {
  // The store is per request by nature (cookies, clock, random tokens), so render it at request time.
  await connection()
  const jar = await cookieJar()
  return storeMode() === "postgres" ? new PostgresStore(jar) : new SandboxStore(jar)
}

export type { Store } from "./types"
