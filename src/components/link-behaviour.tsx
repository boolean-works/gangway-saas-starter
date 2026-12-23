"use client"
import NextLink, { type LinkProps } from "next/link"
import { forwardRef, type AnchorHTMLAttributes } from "react"

/** Lets MUI's Button, Link and ListItemButton navigate with Next's client router. */
export const LinkBehaviour = forwardRef<HTMLAnchorElement, LinkProps & AnchorHTMLAttributes<HTMLAnchorElement>>(function LinkBehaviour(props, ref) {
  const { href, ...rest } = props
  const external = typeof href === "string" && /^https?:\/\//.test(href)
  if (external) return <a ref={ref} href={href} {...rest} />
  return <NextLink ref={ref} href={href} {...rest} />
})
