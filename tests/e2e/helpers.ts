import type { BrowserContext, Page } from "@playwright/test";

/** Same resolution as playwright.config.ts; used to attach cookies. */
export const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

/** Cookies read server-side by src/lib/i18n to pick locale and theme. */
export const LOCALE_COOKIE = "rg_locale";
export const THEME_COOKIE = "rg_theme";

export type Locale = "es" | "en";
export type Theme = "modern" | "retro";

export interface TestUser {
  name: string;
  lastName: string;
  alias: string;
  email: string;
  password: string;
}

/**
 * Fresh identity per call: `Date.now()` plus a random suffix so parallel runs
 * or retries never collide on email/alias.
 */
export function uniqueUser(): TestUser {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return {
    name: "E2e",
    lastName: "Tester",
    alias: `e2e.${tag}`,
    email: `e2e.${tag}@example.com`,
    password: "e2e-Passw0rd!",
  };
}

export function setCookie(
  context: BrowserContext,
  name: string,
  value: string,
): Promise<void> {
  return context.addCookies([{ name, value, url: BASE_URL }]);
}

/**
 * Navigate and give the page a chance to hydrate before interacting with
 * client components. `networkidle` is best-effort (the dev server keeps an HMR
 * connection open), so idempotent actions are additionally retried with
 * `expect(...).toPass()` in the tests themselves.
 */
export async function gotoAndWait(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: "load" });
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
}

/** Registers through the UI and lands on /dashboard. */
export async function registerViaUi(page: Page, user: TestUser): Promise<void> {
  await gotoAndWait(page, "/register");
  // Labels wrap hint text in some fields, so match by substring.
  await page.getByLabel("Nombre").fill(user.name);
  await page.getByLabel("Apellido").fill(user.lastName);
  await page.getByLabel("Alias").fill(user.alias);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Contrase").fill(user.password);
  // The submit button is the form's "Crear cuenta" button (the header has a
  // link with the same label).
  await page.locator("form").getByRole("button", { name: "Crear cuenta" }).click();
}

/** Signs in through the UI and lands on /dashboard. */
export async function loginViaUi(page: Page, user: TestUser): Promise<void> {
  await gotoAndWait(page, "/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Contrase").fill(user.password);
  await page.locator("form").getByRole("button", { name: "Ingresar" }).click();
}
