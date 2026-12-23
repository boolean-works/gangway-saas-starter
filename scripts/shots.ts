/**
 * Screenshots, walkthrough video and cover images, taken from the running app
 * in demo mode (each browser context gets its own fresh sandbox).
 *   BASE_URL=https://gangway-saas-starter.vercel.app pnpm shots
 *   pnpm shots compose      (re-compose covers from existing screenshots)
 */
import { chromium, type Browser, type BrowserContextOptions, type Page } from "@playwright/test"
import { copyFile, mkdir, readdir, rename, rm } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { execFileSync } from "node:child_process"

const BASE = process.env.BASE_URL ?? "http://localhost:3990"
const ROOT = process.cwd()
const OUT = path.join(ROOT, "screenshots")
const UPWORK = path.join(ROOT, "upwork")

async function go(page: Page, url: string) {
  for (let i = 1; ; i++) {
    try {
      await page.goto(url.startsWith("http") ? url : BASE + url, { waitUntil: "domcontentloaded", timeout: 60_000 })
      await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 30_000 })
      return
    } catch (e) {
      if (i >= 3) throw e
      await page.waitForTimeout(1500)
    }
  }
}

async function prep(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => {})
  await page.addStyleTag({ content: "nextjs-portal{display:none!important} *{caret-color:transparent!important}" })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
}

const shot = async (page: Page, name: string, full = false) => {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: full })
  console.log("  ✓", name)
}

async function openDemo(page: Page) {
  await go(page, "/")
  await page.getByRole("button", { name: "Open the live demo" }).first().click()
  await page.waitForURL(/\/app$/)
  await page.getByRole("heading", { level: 1, name: "Projects" }).waitFor()
}

/** A little history, so the activity log and outbox have something real in them. */
async function liveIn(page: Page) {
  await go(page, "/app/team")
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("sam@example.com")
  await page.getByRole("button", { name: "Send invite" }).click()
  await page.getByRole("main").getByRole("status").waitFor()
  await go(page, "/app/billing")
  await page.getByRole("spinbutton", { name: "Seats", exact: true }).fill("8")
  await page.getByRole("button", { name: "Update seats" }).click()
  await page.getByText("Seats set to 8").waitFor()
}

async function desktop(browser: Browser) {
  console.log("desktop")
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" })
  const page = await ctx.newPage()
  await go(page, "/")
  await prep(page)
  await shot(page, "desktop-home")
  await shot(page, "desktop-home-full", true)
  await go(page, "/pricing")
  await prep(page)
  await shot(page, "desktop-pricing")

  await openDemo(page)
  await prep(page)
  await shot(page, "desktop-app")
  await liveIn(page)
  await go(page, "/app/team")
  await prep(page)
  await shot(page, "desktop-team")
  await page.getByRole("heading", { name: "What each role can do" }).scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, -24))
  await page.waitForTimeout(300)
  await shot(page, "desktop-roles")
  await go(page, "/app/billing")
  await prep(page)
  await shot(page, "desktop-billing")
  await page.getByRole("button", { name: "Payment failed" }).click()
  await page.getByText("The last payment failed.").first().waitFor()
  await go(page, "/app")
  await prep(page)
  await shot(page, "desktop-past-due")
  await go(page, "/app/billing")
  await page.getByRole("button", { name: "Payment recovered" }).click()
  await page.getByText("Event applied.").waitFor()
  await go(page, "/app/activity")
  await prep(page)
  await shot(page, "desktop-activity")
  await go(page, "/app/outbox")
  await prep(page)
  await shot(page, "desktop-outbox")
  await page.getByLabel("Team member to view the app as").selectOption({ label: "Tom Okafor · Member" })
  await page.getByRole("button", { name: "View as" }).click()
  await page.waitForURL(/\/app$/)
  await go(page, "/app/team")
  await prep(page)
  await shot(page, "desktop-member-view")
  await ctx.close()

  // A fresh account on Free, to photograph the test checkout.
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" })
  const p2 = await ctx2.newPage()
  await go(p2, "/signup")
  await prep(p2)
  await shot(p2, "desktop-signup")
  await p2.getByLabel("Your name").fill("Jo Rivers")
  await p2.getByLabel("Work email").fill("jo@example.com")
  await p2.getByLabel("Password").fill("a-long-enough-password")
  await p2.getByLabel("Organisation name").fill("Rivers Studio")
  await p2.getByRole("button", { name: "Create account" }).click()
  await p2.waitForURL(/\/app$/)
  await go(p2, "/app/billing")
  await p2.getByRole("button", { name: "Upgrade to Team" }).click()
  await p2.getByRole("heading", { level: 1, name: "Test checkout" }).waitFor()
  await prep(p2)
  await shot(p2, "desktop-checkout")
  await ctx2.close()
}

const phoneCtx: BrowserContextOptions = {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
}

async function mobile(browser: Browser) {
  console.log("mobile")
  const ctx = await browser.newContext(phoneCtx)
  const page = await ctx.newPage()
  await go(page, "/")
  await prep(page)
  await shot(page, "mobile-home")
  await openDemo(page)
  await prep(page)
  await shot(page, "mobile-app")
  await go(page, "/app/team")
  await prep(page)
  await page.getByRole("heading", { name: "Members (4)" }).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140))
  await page.waitForTimeout(300)
  await shot(page, "mobile-team")
  await go(page, "/app/billing")
  await prep(page)
  await page.getByRole("heading", { name: "Current plan" }).count()
  await page.evaluate(() => window.scrollTo(0, 360))
  await page.waitForTimeout(300)
  await shot(page, "mobile-billing")
  await ctx.close()
}

async function video(browser: Browser) {
  console.log("video")
  for (const url of ["/", "/app", "/app/team", "/app/billing"]) await fetch(BASE + url).catch(() => {})
  const dir = path.join(OUT, "_video")
  await rm(dir, { recursive: true, force: true })
  const ctx = await browser.newContext({ ...phoneCtx, deviceScaleFactor: 2, reducedMotion: "no-preference", recordVideo: { dir, size: { width: 780, height: 1688 } } })
  const page = await ctx.newPage()
  const pause = (ms: number) => page.waitForTimeout(ms)
  await page.goto(`${BASE}/`, { waitUntil: "load" })
  await pause(1600)
  await page.getByRole("button", { name: "Open the live demo" }).first().click()
  await page.getByRole("heading", { level: 1, name: "Projects" }).waitFor({ timeout: 60_000 })
  await pause(1800)
  await page.getByRole("tab", { name: "Team" }).tap()
  await page.getByRole("heading", { level: 1, name: "Team" }).waitFor()
  await pause(900)
  await page.getByRole("textbox", { name: "Email", exact: true }).pressSequentially("sam@example.com", { delay: 45 })
  await page.getByRole("button", { name: "Send invite" }).tap()
  await page.getByRole("main").getByRole("status").waitFor()
  await pause(1400)
  await page.evaluate(() => window.scrollTo({ top: 700, behavior: "smooth" }))
  await pause(1800)
  await page.goto(`${BASE}/app/billing`, { waitUntil: "load" })
  await pause(1500)
  await page.evaluate(() => window.scrollTo({ top: 1500, behavior: "smooth" }))
  await pause(1500)
  await page.getByRole("button", { name: "Payment failed" }).tap()
  await page.getByText("Event applied.").waitFor()
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }))
  await pause(2200)
  await page.goto(`${BASE}/app/activity`, { waitUntil: "load" })
  await pause(2400)
  await page.getByLabel("Team member to view the app as").selectOption({ label: "Tom Okafor · Member" })
  await page.getByRole("button", { name: "View as" }).click()
  await page.getByRole("heading", { level: 1, name: "Projects" }).waitFor({ timeout: 60_000 })
  await pause(2200)
  await ctx.close()
  const file = (await readdir(dir)).find((f) => f.endsWith(".webm"))
  if (file) await rename(path.join(dir, file), path.join(OUT, "walkthrough.webm"))
  await rm(dir, { recursive: true, force: true })
  console.log("  ✓ walkthrough.webm")
  fitVideo(path.join(OUT, "walkthrough.webm"), 29)
  try {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(OUT, "walkthrough.webm"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", path.join(OUT, "walkthrough.mp4")])
    console.log("  ✓ walkthrough.mp4")
  } catch {
    console.log("  - ffmpeg not found, skipped mp4")
  }
}

function fitVideo(file: string, maxSeconds: number) {
  try {
    const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim())
    console.log(`  · raw length ${duration.toFixed(1)}s`)
    if (!(duration > maxSeconds)) return
    const tmp = file.replace(/\.webm$/, ".fit.webm")
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-filter:v", `setpts=PTS*${(maxSeconds / duration).toFixed(4)}`, "-an", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "34", "-row-mt", "1", tmp])
    execFileSync("mv", [tmp, file])
    console.log(`  ✓ walkthrough sped up ${duration.toFixed(1)}s → ${maxSeconds}s`)
  } catch {
    console.log("  - ffmpeg/ffprobe not found, video length not adjusted")
  }
}

async function compose(browser: Browser) {
  console.log("compose")
  const html = pathToFileURL(path.join(ROOT, "scripts", "cover.html")).href
  const frame = (shot: string, code: string, title: string, sub: string, out: string) =>
    ({ mode: "frame", out: path.join(UPWORK, out), w: 1600, h: 1200, q: { shot, code, title, sub } })
  const jobs: { mode: string; out: string; w: number; h: number; q?: Record<string, string> }[] = [
    { mode: "cover", out: path.join(OUT, "cover.png"), w: 1600, h: 1200 },
    { mode: "fiverr", out: path.join(OUT, "fiverr.png"), w: 1280, h: 769 },
    { mode: "og", out: path.join(ROOT, "public", "og.png"), w: 1200, h: 630 },
    { mode: "dribbble", out: path.join(OUT, "dribbble.png"), w: 1600, h: 1200 },
    frame("desktop-app", "02", "A working SaaS app, not a template",
      "Projects, plan limits and seat usage for each organisation, read from the same tables the server enforces.", "02-app.png"),
    frame("desktop-team", "03", "Organisations, invites and roles",
      "Invite by email, change roles, hand over ownership. Each pending invite takes a seat, and invites only work for the address they were sent to.", "03-team.png"),
    frame("desktop-billing", "04", "Per-seat billing that follows Stripe",
      "Upgrade, add seats, switch plans or cancel at the end of the period — prorated, with the signed webhook as the only thing that changes a plan.", "04-billing.png"),
    frame("desktop-roles", "05", "Permissions in one table, checked on the server",
      "Owner, admin and member. Hiding a button is never the only guard: every action re-reads membership before it runs.", "05-roles.png"),
    frame("desktop-activity", "06", "An audit trail for every change",
      "Invites, role changes, seat changes and failed payments, with who did it and when. Owners and admins only.", "06-activity.png"),
    { mode: "phones", out: path.join(UPWORK, "07-mobile.png"), w: 1600, h: 1200,
      q: { shots: "mobile-app,mobile-team,mobile-billing", code: "07", title: "Works on a phone",
        sub: "The whole app at 390px: no sideways scrolling, 44px tap targets, native selects for roles." } },
  ]
  for (const job of jobs) {
    const ctx = await browser.newContext({ viewport: { width: job.w, height: job.h }, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.goto(`${html}?${new URLSearchParams({ mode: job.mode, ...(job.q ?? {}) })}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(() => [...document.images].every((i) => i.complete))
    await page.waitForTimeout(500)
    await page.screenshot({ path: job.out })
    await ctx.close()
    console.log("  ✓", path.relative(ROOT, job.out))
  }
  await copyFile(path.join(OUT, "cover.png"), path.join(UPWORK, "01-cover.png"))
}

async function main() {
  const only = process.argv[2]
  const browser = await chromium.launch()
  await mkdir(OUT, { recursive: true })
  await mkdir(UPWORK, { recursive: true })
  await mkdir(path.join(ROOT, "public"), { recursive: true })
  if (!only || only === "screens") {
    await desktop(browser)
    await mobile(browser)
  }
  if (!only || only === "video") await video(browser)
  if (!only || only === "compose") await compose(browser)
  await browser.close()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
