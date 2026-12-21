import { Keypair } from "@stellar/stellar-sdk";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { BASE_URL, gotoAndWait, uniqueUser, type TestUser } from "./helpers";

/**
 * Full guarantee lifecycle, walked entirely through the UI:
 *
 *   1. Register a fresh guarantor + landlord (unique aliases per run).
 *   2. Guarantor sends a guarantee to the landlord's alias.
 *   3. Landlord accepts it from the dashboard → detail page.
 *   4. Guarantor registers the escrow ("1. Registrar escrow") and locks the
 *      deposit ("2. Depositar y bloquear").
 *   5. Guarantor requests the return ("Solicitar devolución"), the landlord
 *      accepts the split ("Aceptar"), and the settlement is executed
 *      ("Ejecutar y liberar") → the guarantee ends "Completada" / "Liberada".
 *
 * RUNS ONLY WITH: RUN_LIFECYCLE=1 and a local dev server (`npm run dev`) with
 * the Postgres from .env.local on 127.0.0.1:5433. The on-chain steps need
 * `DEMO_SIGNER_SECRETS` in the dev server's .env.local so they auto-sign
 * server-side (src/lib/stellar/demo-signer.ts) — no browser wallet is ever
 * prompted. On Windows PowerShell:  $env:RUN_LIFECYCLE = "1"; npm run test:e2e
 *
 * The two fresh users are registered with the wallets held by
 * DEMO_SIGNER_SECRETS (the funded testnet keys seeded for @alice.guarantor and
 * @bob.landlord), which is what lets "Registrar escrow", "Depositar y bloquear"
 * and the settlement steps complete without Freighter. When the secrets are
 * rotated, re-point LIFECYCLE_GUARANTOR_WALLET / LIFECYCLE_LANDLORD_WALLET at
 * the new public keys. If the chain is not configured at all (no
 * SOROBAN_CONTRACT_ID) the steps are simulated off-chain and the test still
 * walks the same UI, only skipping the escrow-registration click.
 *
 * Two deviations from the written brief, taken from the actual UI
 * (src/components/contract-actions.tsx + src/lib/i18n/dictionaries.ts):
 *  - The *guarantor* is the one who requests the return ("Solicitar devolución"
 *    is rendered for role GUARANTOR); the *landlord* accepts the split.
 *  - The execute button is labelled "Ejecutar y liberar", not "Ejecutar
 *    liquidación". The final states are "Completada" (contract) and "Liberada"
 *    (escrow), as the brief says.
 */

/** Shown in the UI as "500 USDC" (en-US grouping + suffix). Keep the amount
 *  comfortably below the demo wallet's USDC balance — the funding checklist
 *  reads it live from Horizon and "Depositar y bloquear" really moves it. */
const GUARANTEE_AMOUNT = "500";
const GUARANTEE_DISPLAY = "500 USDC";

/** Generous budgets: real Stellar testnet transactions can be slow. */
const CHAIN_TIMEOUT = 120_000;

/** The app renders failures as <Alert tone="error"> (ui.tsx). */
const errorAlert = (page: Page) => page.locator('p[role="alert"].text-danger-fg');

/**
 * Waits for the UI state a chain step should reach, but fails fast (instead of
 * waiting out CHAIN_TIMEOUT) when the step errors and the page shows an alert.
 */
async function expectChainStep(
  page: Page,
  expected: Locator,
  what: string,
): Promise<void> {
  const error = errorAlert(page).first();
  await Promise.any([
    expected.waitFor({ timeout: CHAIN_TIMEOUT }),
    error.waitFor({ timeout: CHAIN_TIMEOUT }).then(async () => {
      throw new Error(
        `${what} failed — the page shows: "${((await error.textContent()) ?? "").trim()}"`,
      );
    }),
  ]).catch((cause: unknown) => {
    // Neither appeared: fall through to the plain assertion for the standard
    // Playwright report. Anything else (our own message) rethrows.
    if (cause instanceof AggregateError) return;
    throw cause;
  });
  await expect(expected).toBeVisible();
}

/** Wallets behind the seeded @alice.guarantor / @bob.landlord demo accounts. */
const SEEDED_GUARANTOR_WALLET =
  "GDGZ7E2PJZ33M2X7EDDZ65KJCJWQP5QCZWDEBHSBRNHNQRYCGMHXJGBH";
const SEEDED_LANDLORD_WALLET =
  "GBYME6KARFMF4GX62SOH6WWJJXBOUKZNBJN3XOPOYQUOG3RGF4A3HX5A";

/**
 * Public keys of the dev server's DEMO_SIGNER_SECRETS (when the variable is
 * exported to the test shell): secret #1 signs as the guarantor, secret #2 as
 * the landlord — the same order as the seeded .env.local. Falls back to the
 * seeded keys above so the test works without exporting anything.
 */
function demoSignerWallets(): { guarantor: string; landlord: string } {
  const derived: string[] = [];
  for (const secret of (process.env.DEMO_SIGNER_SECRETS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)) {
    try {
      derived.push(Keypair.fromSecret(secret).publicKey());
    } catch {
      // Ignore malformed entries like the app does.
    }
  }
  return {
    guarantor:
      process.env.LIFECYCLE_GUARANTOR_WALLET ?? derived[0] ?? SEEDED_GUARANTOR_WALLET,
    landlord:
      process.env.LIFECYCLE_LANDLORD_WALLET ?? derived[1] ?? SEEDED_LANDLORD_WALLET,
  };
}

function isoDate(offsetDays: number): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

/** Same fields as helpers.registerViaUi, plus the Stellar wallet. */
async function registerUser(
  page: Page,
  user: TestUser,
  wallet: string,
): Promise<void> {
  await gotoAndWait(page, "/register");
  await page.getByLabel("Nombre").fill(user.name);
  await page.getByLabel("Apellido").fill(user.lastName);
  await page.getByLabel("Alias").fill(user.alias);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Contrase").fill(user.password);
  await page.getByLabel("Dirección Stellar").fill(wallet);
  await page.locator("form").getByRole("button", { name: "Crear cuenta" }).click();
}

/** The contract status pill in the detail header (see ui.StatusBadge). */
function statusBadge(page: Page, label: string) {
  return page.locator("span.rounded-badge").filter({ hasText: label });
}

test.describe("guarantee lifecycle", () => {
  test.skip(
    !process.env.RUN_LIFECYCLE,
    "Full lifecycle needs the local dev server with DEMO_SIGNER_SECRETS " +
      "configured (.env.local). Set RUN_LIFECYCLE=1 to enable.",
  );

  test("register → create → accept → escrow → fund → return → execute", async ({
    browser,
  }) => {
    test.setTimeout(600_000);
    const wallets = demoSignerWallets();

    // Two isolated sessions: one per party, no logout dance in between.
    const guarantorContext = await browser.newContext({
      baseURL: BASE_URL,
      viewport: { width: 1280, height: 720 },
    });
    const landlordContext = await browser.newContext({
      baseURL: BASE_URL,
      viewport: { width: 1280, height: 720 },
    });
    const guarantorPage = await guarantorContext.newPage();
    const landlordPage = await landlordContext.newPage();

    // Fresh identities per run (and per retry), shared with every step below.
    let guarantor: TestUser = uniqueUser();
    let landlord: TestUser = uniqueUser();

    try {
      // ---------------------------------------------------------------- 1
      await test.step("register guarantor and landlord", async () => {
        await expect(async () => {
          guarantor = uniqueUser();
          await registerUser(guarantorPage, guarantor, wallets.guarantor);
          await expect(guarantorPage).toHaveURL(/\/dashboard$/);
        }).toPass({ timeout: 90_000 });
        await expect(guarantorPage.locator("header").first()).toContainText(
          `@${guarantor.alias}`,
        );

        await expect(async () => {
          landlord = uniqueUser();
          await registerUser(landlordPage, landlord, wallets.landlord);
          await expect(landlordPage).toHaveURL(/\/dashboard$/);
        }).toPass({ timeout: 90_000 });
        await expect(landlordPage.locator("header").first()).toContainText(
          `@${landlord.alias}`,
        );
      });

      // ---------------------------------------------------------------- 2
      let contractId = "";
      await test.step("guarantor creates the guarantee", async () => {
        await gotoAndWait(guarantorPage, "/contracts/new");
        await expect(
          guarantorPage.getByRole("heading", { name: /Nueva garant/ }),
        ).toBeVisible();

        await guarantorPage.getByLabel("Alias del locador").fill(landlord.alias);
        await expect(async () => {
          await guarantorPage
            .getByRole("button", { name: "Verificar", exact: true })
            .click();
          await expect(
            guarantorPage.getByText(/Vas a garantizar a favor de/),
          ).toBeVisible();
        }).toPass();
        await expect(guarantorPage.getByText(`@${landlord.alias}`)).toBeVisible();

        // The wallet defaults to the registered demo-signer key; set it anyway
        // so the test does not depend on the prefill.
        await guarantorPage.getByLabel("Tu wallet").fill(wallets.guarantor);
        await guarantorPage.getByLabel("Monto de la garantía").fill(GUARANTEE_AMOUNT);
        await guarantorPage.getByLabel("Alquiler mensual").fill("850");
        await guarantorPage.getByLabel("Fecha de inicio").fill(isoDate(0));
        await guarantorPage.getByLabel("Fecha de fin").fill(isoDate(365));

        await guarantorPage.getByRole("button", { name: "Enviar garantía" }).click();

        await expect(guarantorPage).toHaveURL(/\/contracts\/[0-9a-f-]{36}$/i);
        contractId = new URL(guarantorPage.url()).pathname.split("/").pop()!;

        // PENDING_ACCEPTANCE, guarantor side: waiting for the landlord.
        await expect(
          guarantorPage.getByText(/Esperando que .* revise la garantía/),
        ).toBeVisible();
        await expect(statusBadge(guarantorPage, "Pendiente")).toBeVisible();
      });

      // ---------------------------------------------------------------- 3
      await test.step("landlord accepts the guarantee from the dashboard", async () => {
        await gotoAndWait(landlordPage, "/dashboard");
        await expect(
          landlordPage.getByRole("heading", { name: "Garantías a mi favor" }),
        ).toBeVisible();
        // The dashboard card links straight to the contract detail.
        await landlordPage.locator(`a[href="/contracts/${contractId}"]`).click();
        await expect(landlordPage).toHaveURL(new RegExp(`/contracts/${contractId}`));

        await expect(
          landlordPage.getByRole("button", { name: "Aceptar", exact: true }),
        ).toBeVisible();
        await landlordPage
          .getByRole("button", { name: "Aceptar", exact: true })
          .click();

        // AWAITING_FUNDING, landlord side.
        await expect(
          landlordPage.getByText("El garante todavía no depositó la garantía."),
        ).toBeVisible({ timeout: CHAIN_TIMEOUT });
      });

      // ---------------------------------------------------------------- 4
      await test.step("guarantor registers the escrow and locks the deposit", async () => {
        await gotoAndWait(guarantorPage, `/contracts/${contractId}`);

        // AWAITING_FUNDING, guarantor side: the funding checklist + both steps.
        const registerEscrow = guarantorPage.getByRole("button", {
          name: "1. Registrar escrow",
        });
        await expect(registerEscrow).toBeVisible();
        await expect(
          guarantorPage.getByRole("button", { name: "2. Depositar y bloquear" }),
        ).toBeVisible();

        if (await registerEscrow.isEnabled()) {
          // Demo signers complete the step server-side (mode "done"): there is
          // no wallet prompt and the button flips to "Escrow registrado".
          await registerEscrow.click();
          await expectChainStep(
            guarantorPage,
            guarantorPage.getByText("Escrow registrado en Stellar", { exact: true }),
            "registering the escrow",
          );
        }
        // Without a configured chain the escrow is simulated and the button
        // starts out already marked as registered/disabled.
        await expect(
          guarantorPage.getByRole("button", { name: "Escrow registrado", exact: true }),
        ).toBeDisabled();

        await guarantorPage
          .getByRole("button", { name: "2. Depositar y bloquear" })
          .click();

        // ACTIVE: money is locked and the return request becomes available.
        await expectChainStep(
          guarantorPage,
          guarantorPage.getByText(`Saldo bloqueado: ${GUARANTEE_DISPLAY}`),
          "locking the deposit",
        );
        await expect(statusBadge(guarantorPage, "Activa")).toBeVisible();
        await expect(guarantorPage.getByText("Bloqueada", { exact: true })).toBeVisible();
        await expect(
          guarantorPage.getByText("Depósito bloqueado en escrow", { exact: true }),
        ).toBeVisible();
        await expect(
          guarantorPage.getByText("Pedir devolución", { exact: true }),
        ).toBeVisible();
      });

      // ---------------------------------------------------------------- 5
      await test.step("guarantor requests the full return", async () => {
        await guarantorPage.getByLabel("Monto a devolver").fill(GUARANTEE_AMOUNT);
        await guarantorPage
          .getByRole("button", { name: "Solicitar devolución" })
          .click();

        // RETURN_REQUESTED: the guarantor now waits for the counterparty.
        await expectChainStep(
          guarantorPage,
          guarantorPage.getByText("Esperando a la otra parte."),
          "requesting the return",
        );
        await expect(statusBadge(guarantorPage, "En devolución")).toBeVisible();
        await expect(
          guarantorPage.getByText("Propuesta de devolución", { exact: true }),
        ).toBeVisible();
      });

      await test.step("landlord accepts the split", async () => {
        await gotoAndWait(landlordPage, `/contracts/${contractId}`);

        await expect(
          landlordPage.getByText(
            new RegExp(
              `Propuesta abierta: ${GUARANTEE_AMOUNT} USDC para el garante, 0 USDC para el locador`,
            ),
          ),
        ).toBeVisible();
        await landlordPage.getByRole("button", { name: "Aceptar", exact: true }).click();

        // AGREED: "Ejecutar y liberar" is offered to either party.
        await expectChainStep(
          landlordPage,
          landlordPage.getByRole("button", { name: "Ejecutar y liberar" }),
          "accepting the split",
        );
        await expect(
          landlordPage.getByText("Propuesta de devolución aceptada", { exact: true }),
        ).toBeVisible();
      });

      await test.step("guarantor executes the settlement", async () => {
        await gotoAndWait(guarantorPage, `/contracts/${contractId}`);
        await guarantorPage
          .getByRole("button", { name: "Ejecutar y liberar" })
          .click();

        // COMPLETED / RELEASED: nothing left locked.
        await expectChainStep(
          guarantorPage,
          guarantorPage.getByText("La garantía se cerró. No queda nada bloqueado."),
          "executing the settlement",
        );
        await expect(statusBadge(guarantorPage, "Completada")).toBeVisible();
        await expect(guarantorPage.getByText("Liberada", { exact: true })).toBeVisible();
        await expect(
          guarantorPage.getByText("Fondos liberados del escrow", { exact: true }),
        ).toBeVisible();
        await expect(
          guarantorPage.getByRole("button", { name: "Ejecutar y liberar" }),
        ).toHaveCount(0);
      });

      await test.step("landlord sees the closed guarantee", async () => {
        await gotoAndWait(landlordPage, `/contracts/${contractId}`);
        await expect(statusBadge(landlordPage, "Completada")).toBeVisible();
        await expect(
          landlordPage.getByText("La garantía se cerró. No queda nada bloqueado."),
        ).toBeVisible();
      });
    } finally {
      // Best-effort cleanup: on failure these can race Playwright's trace
      // collection and must never mask the real test error.
      await guarantorContext.close().catch(() => {});
      await landlordContext.close().catch(() => {});
    }
  });
});
