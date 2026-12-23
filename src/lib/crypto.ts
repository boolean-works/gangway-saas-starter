import "server-only"
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import { deflateRawSync, inflateRawSync } from "node:zlib"

/** Passwords: scrypt with a random salt, compared in constant time. */
const N = 16384

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 32, { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))),
  )
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  return `scrypt$${N}$${salt.toString("base64url")}$${(await scryptAsync(password, salt)).toString("base64url")}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, , salt, hash] = stored.split("$")
  if (scheme !== "scrypt" || !salt || !hash) return false
  const expected = Buffer.from(hash, "base64url")
  const actual = await scryptAsync(password, Buffer.from(salt, "base64url"))
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/** Tokens for sessions, invites and resets: random, and only their hash is stored. */
export const newToken = () => randomBytes(32).toString("base64url")
export const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url")
export const newId = (prefix: string) => `${prefix}_${randomBytes(9).toString("base64url")}`

function key(): Buffer {
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production" && !process.env.ALLOW_DEMO_SECRET) {
      throw new Error("SESSION_SECRET must be set to at least 32 characters.")
    }
    return createHash("sha256").update("gangway-local-development-only").digest()
  }
  return createHash("sha256").update(secret).digest()
}

/** Compress, then encrypt and authenticate (AES-256-GCM). Tampering makes unseal return null. */
export function seal(value: unknown): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  const body = Buffer.concat([cipher.update(deflateRawSync(Buffer.from(JSON.stringify(value)))), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")
}

export function unseal<T>(sealed: string): T | null {
  try {
    const raw = Buffer.from(sealed, "base64url")
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12))
    decipher.setAuthTag(raw.subarray(12, 28))
    const body = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()])
    return JSON.parse(inflateRawSync(body).toString("utf8")) as T
  } catch {
    return null
  }
}
