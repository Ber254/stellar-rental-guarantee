import { defineConfig } from "@playwright/test";

/**
 * E2E suite for Safexy (Next.js 16).
 *
 * The tests target an already-running dev server; start it yourself:
 *
 *   npm run dev          # needs local Postgres on 127.0.0.1:5433 (see .env.local)
 *   npm run test:e2e     # BASE_URL=http://localhost:3000 by default
 *
 * Files are named `*.e2e.ts` (not `*.spec.ts`/`*.test.ts`) so that vitest
 * (`npm test`) does not pick them up.
 */
const baseURL = process.env.BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /\.e2e\.ts$/,
  // Serial execution keeps the app's in-memory rate limits (10 register/login
  // attempts per minute) and DB churn predictable.
  fullyParallel: false,
  workers: 1,
  retries: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    // Generous limits: the first visit to a route compiles it in dev mode.
    navigationTimeout: 45_000,
    actionTimeout: 15_000,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        viewport: { width: 1280, height: 720 },
      },
    },
  ],
});
