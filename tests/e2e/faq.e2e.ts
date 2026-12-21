import { expect, test } from "@playwright/test";

import { gotoAndWait, LOCALE_COOKIE, setCookie } from "./helpers";

/**
 * FAQ page renders every question as a card (h2) with its answer below.
 */
test.describe("FAQ page", () => {
  test("renders the questions and answers in Spanish", async ({ page }) => {
    await gotoAndWait(page, "/faq");

    await expect(
      page.getByRole("heading", { level: 1, name: "Preguntas frecuentes" }),
    ).toBeVisible();

    // The dictionary currently ships 18 questions; allow for additions.
    expect(await page.locator("h2").count()).toBeGreaterThanOrEqual(10);

    // Spot-check three Q&A pairs (ASCII-safe fragments).
    await expect(
      page.getByRole("heading", { level: 2, name: "es Safexy" }),
    ).toBeVisible();
    await expect(
      page.getByText(/Safexy es una garant.a de alquiler digital/),
    ).toBeVisible();

    await expect(
      page.getByRole("heading", { level: 2, name: "monto en USDC" }),
    ).toBeVisible();
    await expect(page.getByText(/respaldado 1 a 1/)).toBeVisible();

    await expect(
      page.getByRole("heading", { level: 2, name: "cobra Safexy" }),
    ).toBeVisible();
    await expect(
      page.getByText(/0,5% del monto efectivamente devuelto/),
    ).toBeVisible();
  });

  test("renders the FAQ in English", async ({ page, context }) => {
    await setCookie(context, LOCALE_COOKIE, "en");
    await gotoAndWait(page, "/faq");

    await expect(
      page.getByRole("heading", { level: 1, name: "Frequently asked questions" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "What is Safexy?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "How much does Safexy charge?" }),
    ).toBeVisible();
  });
});
