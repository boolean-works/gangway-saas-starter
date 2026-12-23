import { expect, test } from "@playwright/test"

async function noSidewaysScroll(page: import("@playwright/test").Page) {
  const { sw, cw, wide } = await page.evaluate(() => {
    const cw = document.documentElement.clientWidth
    const wide = [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > cw + 1).map((el) => `${el.tagName}.${String(el.className).slice(0, 50)}`).slice(0, 3)
    return { sw: document.documentElement.scrollWidth, cw, wide }
  })
  expect(sw, `${page.url()} ${wide.join(" | ")}`).toBeLessThanOrEqual(cw)
}

for (const path of ["/", "/pricing", "/login", "/signup", "/forgot"]) {
  test(`no sideways scroll on ${path}`, async ({ page }) => {
    await page.goto(path)
    await noSidewaysScroll(page)
  })
}

test("the app fits a phone, section by section", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Open the live demo" }).first().click()
  await expect(page).toHaveURL(/\/app$/)
  for (const path of ["/app", "/app/team", "/app/billing", "/app/activity", "/app/outbox", "/app/settings"]) {
    await page.goto(path)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await noSidewaysScroll(page)
  }
})

test("tap targets in the app are at least 44px tall", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Open the live demo" }).first().click()
  await expect(page).toHaveURL(/\/app$/)
  await page.goto("/app/team")
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("main a, main button, main input:not([type=hidden]), main select, header a, header button")]
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .map((el) => ({ el: (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 40), h: el.getBoundingClientRect().height }))
      .filter((x) => x.h > 0 && x.h < 44),
  )
  expect(small).toEqual([])
})
