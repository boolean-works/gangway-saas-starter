import { unstable_rethrow } from "next/navigation"
import { SandboxFull } from "../store/sandbox"

export interface FormState {
  status: "idle" | "error" | "success"
  message: string
  fields?: Record<string, string>
}

export const idle: FormState = { status: "idle", message: "" }
export const fail = (message: string, fields?: Record<string, string>): FormState => ({ status: "error", message, fields })
export const done = (message: string): FormState => ({ status: "success", message })

/** Turns thrown errors into a message for the form, letting Next's redirects through. */
export async function guard(fn: () => Promise<FormState>): Promise<FormState> {
  try {
    return await fn()
  } catch (e) {
    unstable_rethrow(e)
    if (e instanceof SandboxFull) return fail(e.message)
    console.error(e)
    return fail("Something went wrong on our side. Nothing was changed.")
  }
}

export const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim()
