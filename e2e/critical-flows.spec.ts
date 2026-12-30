import { expect, test } from "@playwright/test"

test.describe("Vitruvian v2 — Critical Smoke Flows", () => {
  test("1. reindirizza utenti non autenticati a /login senza errori console", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (err) => errors.push(err.message))
    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/login/)
    await expect(page.locator("form")).toBeVisible()
    expect(errors).toEqual([])
  })

  test("2. applica i token Precision Biometric e color-scheme sul documento", async ({ page }) => {
    await page.goto("/login")
    const htmlInfo = await page.evaluate(() => ({
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      hasDarkClass: document.documentElement.classList.contains("dark"),
      metaColorScheme: document.querySelector('meta[name="color-scheme"]')?.getAttribute("content") ?? "",
    }))
    expect(htmlInfo.metaColorScheme).toContain("dark")
    expect(htmlInfo.hasDarkClass).toBe(true)
    expect(htmlInfo.colorScheme).toBeTruthy()
  })

  test("3. serve manifest PWA e service worker v11 con header cache sicuri", async ({ request }) => {
    const manifestRes = await request.get("/manifest.webmanifest")
    expect(manifestRes.status()).toBe(200)
    const manifest = (await manifestRes.json()) as { name?: string }
    expect(manifest.name).toBeTruthy()

    const swRes = await request.get("/sw.js")
    expect(swRes.status()).toBe(200)
    expect(swRes.headers()["cache-control"]).toContain("no-store")
    const swBody = await swRes.text()
    expect(swBody).toContain('const VERSION = "v11"')
  })

  test("4. nessun overflow orizzontale su mobile 390x844", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/login")
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  })

  test("5. flusso autenticato: 6 Hub, HubSubNav e context pill Dashboard Oggi", async ({ page }) => {
    const email = process.env.E2E_EMAIL
    const password = process.env.E2E_PASSWORD
    test.skip(!email || !password, "Imposta E2E_EMAIL e E2E_PASSWORD per il test E2E autenticato.")

    await page.goto("/login")
    await page.getByLabel(/email/i).fill(email as string)
    await page.getByLabel(/password/i).fill(password as string)
    await page.getByRole("button", { name: /accedi|entra/i }).click()
    await expect(page).toHaveURL(/\/dashboard/)

    await expect(page.getByRole("group", { name: /Contesto dashboard Oggi/i })).toBeVisible()
    await page.getByRole("button", { name: "Palestra" }).click()
    await expect(page.getByRole("button", { name: "Palestra" })).toHaveAttribute("aria-pressed", "true")

    await page.goto("/labs")
    await expect(page.getByRole("navigation", { name: /Sezioni Corpo & Salute/i })).toBeVisible()
  })
})
