import { expect, test } from "@playwright/test";

import { gotoAndWait, LOCALE_COOKIE } from "./helpers";

/**
 * Landing page: hero, navigation and the es/en language switch.
 * Assertions use ASCII-safe regexes so accented copy cannot cause false
 * failures regardless of source encoding.
 */
test.describe("landing page", () => {
  test("renders hero and navigation in Spanish (default locale)", async ({ page }) => {
    await gotoAndWait(page, "/");

    const header = page.locator("header").first();
    const hero = page.getByRole("heading", { level: 1 });

    await expect(hero).toContainText(/Tu dep.sito de alquiler/);
    await expect(header).toContainText("Safexy");
    await expect(header.getByRole("link", { name: "Preguntas frecuentes" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Ingresar" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Crear cuenta" })).toBeVisible();

    // Hero copy and the "how it works" section.
    await expect(page.getByText(/Bloqueado en un contrato de Stellar/)).toBeVisible();
    await expect(page.getByText(/0,5% s.lo sobre lo devuelto/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Crear cuenta gratis" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /C.mo funciona/ })).toBeVisible();
  });

  test("language switch toggles the UI between es and en", async ({ page }) => {
    await gotoAndWait(page, "/");

    const header = page.locator("header").first();
    const html = page.locator("html");
    const hero = page.getByRole("heading", { level: 1 });

    await expect(html).toHaveAttribute("lang", "es");
    await expect(header.getByRole("link", { name: "Ingresar" })).toBeVisible();

    // Switch to English. Clicks are retried: the toggle only works once the
    // client component is hydrated.
    await expect(async () => {
      await header.getByRole("button", { name: "EN", exact: true }).click();
      await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();
    }).toPass();

    await expect(html).toHaveAttribute("lang", "en");
    await expect(hero).toContainText(/rental deposit/);
    await expect(header.getByRole("link", { name: "FAQ" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Create account" })).toBeVisible();

    const cookies = await page.context().cookies();
    expect(cookies.find((cookie) => cookie.name === LOCALE_COOKIE)?.value).toBe("en");

    // And back to Spanish.
    await expect(async () => {
      await header.getByRole("button", { name: "ES", exact: true }).click();
      await expect(header.getByRole("link", { name: "Ingresar" })).toBeVisible();
    }).toPass();
    await expect(html).toHaveAttribute("lang", "es");
  });
});
