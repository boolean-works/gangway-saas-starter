import type { Metadata, Viewport } from "next"
import { Figtree } from "next/font/google"
import { Providers } from "@/components/providers"
import "./globals.css"

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" })

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "https://gangway-saas-starter.vercel.app"),
  title: { default: "Gangway — SaaS starter with teams, roles and Stripe billing", template: "%s · Gangway" },
  description:
    "A working SaaS foundation: sign-up with email checks, organisations and invites, owner/admin/member roles, per-seat Stripe billing driven by signed webhooks, and an activity log. Try the live demo.",
  openGraph: { images: ["/og.png"], type: "website", siteName: "Gangway" },
  twitter: { card: "summary_large_image" },
}

export const viewport: Viewport = { themeColor: "#0b4f6c" }

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={figtree.variable}>
      <body>
        <a href="#main" className="gw-skip">Skip to content</a>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
