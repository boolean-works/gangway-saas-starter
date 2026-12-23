import Box from "@mui/material/Box"
import Container from "@mui/material/Container"
import Link from "@mui/material/Link"
import Paper from "@mui/material/Paper"
import Typography from "@mui/material/Typography"
import type { ReactNode } from "react"
import { Wordmark } from "./brand"
import { SiteFooter } from "./site-chrome"

export function AuthCard({ title, intro, children, aside }: { title: string; intro?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Container maxWidth="sm" component="main" id="main" sx={{ flex: 1, py: { xs: 4, md: 7 } }}>
        <Link href="/" underline="none" aria-label="Gangway home" sx={{ display: "inline-flex", minHeight: 44, alignItems: "center" }}>
          <Wordmark />
        </Link>
        <Paper variant="outlined" sx={{ mt: 3, p: { xs: 2.5, sm: 4 }, borderRadius: 4 }}>
          <Typography variant="h1" sx={{ fontSize: { xs: 28, sm: 32 } }}>{title}</Typography>
          {intro ? <Typography component="div" sx={{ mt: 1, mb: 3, color: "text.secondary" }}>{intro}</Typography> : <Box sx={{ mb: 3 }} />}
          {children}
        </Paper>
        {aside ? <Box sx={{ mt: 2.5 }}>{aside}</Box> : null}
      </Container>
      <SiteFooter />
    </Box>
  )
}
