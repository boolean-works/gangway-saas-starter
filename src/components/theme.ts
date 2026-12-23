"use client"
import { createTheme } from "@mui/material/styles"
import { LinkBehaviour } from "./link-behaviour"

/**
 * Gangway's art direction: harbour navy and a rust signal colour on warm
 * paper, Figtree throughout, square-ish 10px corners, flat outlined surfaces.
 * Every text colour here passes WCAG AA on both paper and white.
 */
export const theme = createTheme({
  cssVariables: true,
  palette: {
    mode: "light",
    primary: { main: "#0b4f6c", dark: "#073a50", light: "#dbe9ef", contrastText: "#ffffff" },
    secondary: { main: "#a63c0c", dark: "#7f2e09", light: "#f8e4d8", contrastText: "#ffffff" },
    success: { main: "#1f6b3a", light: "#dcefe2" },
    warning: { main: "#8a5a00", light: "#f7ebcf" },
    error: { main: "#b3261e", light: "#f9dedc" },
    info: { main: "#0b4f6c" },
    background: { default: "#f5f3ee", paper: "#ffffff" },
    text: { primary: "#13212b", secondary: "#4a5866" },
    divider: "#dcd8cf",
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: "var(--font-figtree), system-ui, sans-serif",
    h1: { fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.05 },
    h2: { fontWeight: 800, letterSpacing: "-0.025em", lineHeight: 1.1 },
    h3: { fontWeight: 750, letterSpacing: "-0.02em" },
    h4: { fontWeight: 750, letterSpacing: "-0.015em" },
    h5: { fontWeight: 700 },
    h6: { fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 700, letterSpacing: 0 },
    overline: { fontWeight: 800, letterSpacing: "0.12em" },
  },
  components: {
    MuiButtonBase: { defaultProps: { LinkComponent: LinkBehaviour } },
    MuiLink: { defaultProps: { component: LinkBehaviour, underline: "always" } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { minHeight: 44, paddingInline: 18 }, sizeSmall: { minHeight: 44 } },
    },
    MuiIconButton: { styleOverrides: { root: { minWidth: 44, minHeight: 44 } } },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: "none" }, outlined: { borderColor: "#dcd8cf" } },
    },
    MuiCard: { defaultProps: { variant: "outlined" } },
    MuiTextField: { defaultProps: { fullWidth: true } },
    MuiInputBase: { styleOverrides: { root: { minHeight: 44 } } },
    MuiChip: { styleOverrides: { root: { fontWeight: 700 } } },
    MuiTab: { styleOverrides: { root: { minHeight: 48, textTransform: "none", fontWeight: 700 } } },
    MuiListItemButton: { styleOverrides: { root: { minHeight: 44, borderRadius: 8 } } },
    MuiTableCell: { styleOverrides: { head: { fontWeight: 800, color: "#4a5866" } } },
    // Static notices aren't live regions; form results set role="alert" or "status" themselves.
    MuiAlert: { defaultProps: { role: "note" }, styleOverrides: { root: { alignItems: "center" } } },
  },
})
