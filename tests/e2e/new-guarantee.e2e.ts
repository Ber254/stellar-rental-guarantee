import { expect, test } from "@playwright/test";

import { gotoAndWait, registerViaUi, uniqueUser } from "./helpers";

/**
 * "Nueva garantía" form validation. The suite only exercises client-side and
 * lookup validation, never a real guarantee creation (that would touch the
 * Stellar flow). Requires the local Postgres from .env.local (registration).
 */
test.describe("new guarantee form", () => {
  test("shows validation errors for bad input", async ({ page }) => {
    const user = uniqueUser();
    await registerViaUi(page, user);
    await expect(page).toHaveURL(/\/dashboard$/);

    await gotoAndWait(page, "/contracts/new");
    await expect(
      page.getByRole("heading", { name: /Nueva garant/ }),
    ).toBeVisible();

    // 1. Unknown landlord alias: the lookup fails and an error alert shows.
    await page.getByLabel("Alias del locador").fill("no.existe.e2e");
    await expect(async () => {
      await page.getByRole("button", { name: "Verificar", exact: true }).click();
      await expect(
        page.getByText(/No encontramos ning.n usuario/),
      ).toBeVisible();
    }).toPass();

    // Submitting is impossible until a landlord is verified.
    const submit = page.getByRole("button", { name: /Enviar garant/ });
    await expect(submit).toBeDisabled();

    // 2. The Stellar wallet field rejects anything that is not a G... key.
    const wallet = page.getByLabel("Tu wallet");
    await wallet.fill("no-es-una-wallet");
    expect(
      await wallet.evaluate((el) => (el as HTMLInputElement).checkValidity()),
    ).toBe(false);
    await wallet.fill(`G${"A".repeat(55)}`);
    expect(
      await wallet.evaluate((el) => (el as HTMLInputElement).checkValidity()),
    ).toBe(true);

    // 3. Required amount/date fields are marked invalid when empty.
    const amount = page.getByLabel("Monto de la garant");
    const startDate = page.getByLabel("Fecha de inicio");
    expect(
      await amount.evaluate((el) => (el as HTMLInputElement).checkValidity()),
    ).toBe(false);
    expect(
      await startDate.evaluate((el) => (el as HTMLInputElement).checkValidity()),
    ).toBe(false);
    await startDate.fill("2026-01-10");
    expect(
      await startDate.evaluate((el) => (el as HTMLInputElement).checkValidity()),
    ).toBe(true);
  });
});
