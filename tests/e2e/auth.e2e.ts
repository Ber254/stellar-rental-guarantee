import { expect, test } from "@playwright/test";

import {
  gotoAndWait,
  loginViaUi,
  registerViaUi,
  uniqueUser,
  type TestUser,
} from "./helpers";

/**
 * Register + login flow against the real API (needs the local Postgres from
 * .env.local). A fresh identity is generated with `Date.now()` on every attempt
 * so retries can never collide on email/alias.
 */
test.describe("authentication", () => {
  test("register, logout and log back in", async ({ page }) => {
    const header = page.locator("header").first();
    let user: TestUser = uniqueUser();

    await expect(async () => {
      user = uniqueUser();
      await registerViaUi(page, user);
      await expect(page).toHaveURL(/\/dashboard$/);
    }).toPass({ timeout: 90_000 });

    // Signed in: the header shows the new user's alias.
    await expect(header).toContainText(`@${user.alias}`);

    // Log out.
    await header.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(header.getByRole("link", { name: "Ingresar" })).toBeVisible();

    // Log back in with the same credentials.
    await expect(async () => {
      await loginViaUi(page, user);
      await expect(page).toHaveURL(/\/dashboard$/);
    }).toPass({ timeout: 90_000 });
    await expect(header).toContainText(`@${user.alias}`);
  });

  test("login with a wrong password shows an error and stays on /login", async ({
    page,
  }) => {
    await gotoAndWait(page, "/login");
    await page.getByLabel("Email").fill(`wrong.${Date.now()}@example.com`);
    await page.getByLabel("Contrase").fill("esta-no-es-la-contrasena");

    await page.locator("form").getByRole("button", { name: "Ingresar" }).click();

    await expect(page.getByText(/Email o contrase.a incorrectos/)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator("header").first()).toContainText("Ingresar");
  });
});
