"use client"
import Alert from "@mui/material/Alert"
import Box from "@mui/material/Box"
import Button, { type ButtonProps } from "@mui/material/Button"
import TextField, { type TextFieldProps } from "@mui/material/TextField"
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type FormEvent, type ReactNode } from "react"
import type { SxProps, Theme } from "@mui/material/styles"
import type { FormState } from "@/lib/actions/state"

const idle: FormState = { status: "idle", message: "" }
const Ctx = createContext<{ state: FormState; pending: boolean }>({ state: idle, pending: false })

type Action = (state: FormState, form: FormData) => Promise<FormState>

/**
 * A form wired to a server action. Works without JavaScript (plain POST);
 * with it, keeps what was typed when the server says no, shows the pending
 * state, and announces the result.
 */
export function ActionForm({
  action, children, submit, submitProps, resetOnSuccess, sx, row, hideMessage,
}: {
  action: Action
  children?: ReactNode
  submit?: ReactNode
  submitProps?: ButtonProps
  resetOnSuccess?: boolean
  sx?: SxProps<Theme>
  row?: boolean
  hideMessage?: boolean
}) {
  const [state, formAction, pending] = useActionState(action, idle)
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (resetOnSuccess && state.status === "success") ref.current?.reset()
  }, [state, resetOnSuccess])

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter)
    startTransition(() => formAction(data))
  }

  return (
    <Ctx.Provider value={{ state, pending }}>
      <Box component="form" ref={ref} action={formAction} onSubmit={onSubmit} noValidate sx={sx}>
        <Box sx={row ? { display: "flex", gap: 1.5, alignItems: "flex-start", flexWrap: "wrap" } : { display: "grid", gap: 2 }}>
          {children}
          {submit ? (
            <Button type="submit" variant="contained" loading={pending} {...submitProps}>
              {submit}
            </Button>
          ) : null}
        </Box>
        {!hideMessage && state.message ? <FormMessage /> : null}
      </Box>
    </Ctx.Provider>
  )
}

export function FormMessage() {
  const { state } = useContext(Ctx)
  if (!state.message) return null
  return (
    <Alert severity={state.status === "error" ? "error" : "success"} role={state.status === "error" ? "alert" : "status"} sx={{ mt: 2 }}>
      {state.message}
    </Alert>
  )
}

export function Field(props: TextFieldProps & { name: string }) {
  const { state } = useContext(Ctx)
  const error = state.fields?.[props.name]
  return <TextField {...props} error={Boolean(error)} helperText={error ?? props.helperText} />
}

export function SubmitButton(props: ButtonProps) {
  const { pending } = useContext(Ctx)
  return <Button type="submit" loading={pending} {...props} />
}
