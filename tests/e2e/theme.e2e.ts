import { expect, test } from "@playwright/test";

import { gotoAndWait, THEME_COOKIE } from "./helpers";

/**
 * Theme toggle (Moderno/Retro) in the header preferences. The active theme is
 * reflected in `html[data-theme]` and persisted in the `rg_theme` cookie.
 */
test.describe("theme toggle", () => {
  test("switches between Moderno and Retro and persists the choice", async ({ page }) => {
    await gotoAndWait(page, "/");

    const html = page.locator("html");
    const header = page.locator("header").first();
    const retroButton = header.getByRole("button", { name: "Retro", exact: true });
    const modernButton = header.getByRole("button", { name: "Moderno", exact: true });

    await expect(html).toHaveAttribute("data-theme", "modern");
    await expect(modernButton).toHaveAttribute("aria-pressed", "true");

    // Clicks are retried until the theme flips: the toggle is a client
    // component and does nothing before hydration.
    await expect(async () => {
      await retroButton.click();
      await expect(html).toHaveAttribute("data-theme", "retro");
    }).toPass();
    await expect(retroButton).toHaveAttribute("aria-pressed", "true");

    const cookies = await page.context().cookies();
    expect(cookies.find((cookie) => cookie.name === THEME_COOKIE)?.value).toBe("retro");

    // The choice survives a full page reload (server reads the cookie).
    await page.reload({ waitUntil: "load" });
    await expect(html).toHaveAttribute("data-theme", "retro");

    await expect(async () => {
      await header.getByRole("button", { name: "Moderno", exact: true }).click();
      await expect(html).toHaveAttribute("data-theme", "modern");
    }).toPass();
  });
});
