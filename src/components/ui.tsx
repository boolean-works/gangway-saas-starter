import Avatar from "@mui/material/Avatar"
import Box from "@mui/material/Box"
import Paper from "@mui/material/Paper"
import Typography from "@mui/material/Typography"
import type { ReactNode } from "react"

export function PageHeader({ title, intro, action }: { title: string; intro?: ReactNode; action?: ReactNode }) {
  return (
    <Box sx={{ display: "flex", gap: 2, alignItems: { sm: "flex-end" }, flexDirection: { xs: "column", sm: "row" }, mb: 3 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="h1" sx={{ fontSize: { xs: 28, md: 34 } }}>{title}</Typography>
        {intro ? <Typography component="div" sx={{ mt: 0.75, color: "text.secondary" }}>{intro}</Typography> : null}
      </Box>
      {action}
    </Box>
  )
}

export function Section({ title, intro, children, id }: { title: string; intro?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <Paper variant="outlined" component="section" aria-labelledby={id} sx={{ p: { xs: 2, sm: 3 }, borderRadius: 3, minWidth: 0 }}>
      <Typography variant="h2" id={id} sx={{ fontSize: 20 }}>{title}</Typography>
      {intro ? <Typography component="div" sx={{ mt: 0.5, color: "text.secondary" }}>{intro}</Typography> : null}
      <Box sx={{ mt: 2 }}>{children}</Box>
    </Paper>
  )
}

export function Stat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
      <Typography variant="body2" sx={{ color: "text.secondary", fontWeight: 700 }}>{label}</Typography>
      <Typography sx={{ fontSize: 28, fontWeight: 800, mt: 0.5 }}>{value}</Typography>
      {detail ? <Typography variant="body2" component="div" sx={{ color: "text.secondary", mt: 0.5 }}>{detail}</Typography> : null}
    </Paper>
  )
}

const TONES = ["#0b4f6c", "#7a3e9d", "#1f6b3a", "#a63c0c", "#5b4a00", "#8a1f3d"]
export function Initials({ name, size = 36 }: { name: string; size?: number }) {
  const letters = name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()
  const tone = TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length]
  return <Avatar aria-hidden="true" sx={{ width: size, height: size, bgcolor: tone, fontSize: size * 0.4, fontWeight: 800 }}>{letters}</Avatar>
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })

export const srOnly = { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const
