import Box from "@mui/material/Box"
import Typography from "@mui/material/Typography"

/** The mark: a gangway plank rising to a deck, with a signal light. */
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#0b4f6c" />
      <path d="M5 24 L23 11" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M7 19 L23 7.5" stroke="#9cc3d3" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M21 11 H28" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="26" cy="6" r="2.4" fill="#f08a4b" />
    </svg>
  )
}

export function Wordmark({ light }: { light?: boolean }) {
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1.25 }}>
      <Mark />
      <Typography component="span" sx={{ fontWeight: 800, fontSize: 20, letterSpacing: "-0.02em", color: light ? "#fff" : "text.primary" }}>
        Gangway
      </Typography>
    </Box>
  )
}
