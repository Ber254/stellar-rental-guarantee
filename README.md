# Safexy — Rental Guarantee on Stellar

[![CI](https://github.com/Ber254/stellar-rental-guarantee/actions/workflows/ci.yml/badge.svg)](https://github.com/Ber254/stellar-rental-guarantee/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Stellar mainnet](https://img.shields.io/badge/Stellar-mainnet-14b8e6)
![Contract tests](https://img.shields.io/badge/contract%20tests-40-green)
![App tests](https://img.shields.io/badge/app%20tests-102-green)

## Try it in 60 seconds

**Mainnet: lanzado el sábado 19 de diciembre de 2026.** El mismo escrow de
testnet vive ahora en la red principal de Stellar:
`CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y`.

1. Open **https://rental-guarantee-stellar.vercel.app**
2. Click **"Entrar como Garante"** (no sign-up, no wallet, nothing to install).
3. Send a guarantee to the landlord, have the other button accept it, and lock
   the deposit. Every step is a real transaction on Stellar testnet — the UI
   links each one to its explorer page.

Prefer to read first? The whole walkthrough in plain Spanish is
[`MD/GUIA_REVISORA.md`](MD/GUIA_REVISORA.md) (10 minutes), the 88-second cut of
the full flow is
[`MD/screenshots/Safexy-demo-88s.mp4`](MD/screenshots/Safexy-demo-88s.mp4), and
the unedited recording is
[`MD/screenshots/demo-ui-completo.webm`](MD/screenshots/demo-ui-completo.webm).

**Every claim here is checkable.** 42 real transactions with their
`stellar.expert` links live in [`MD/VERIFICATION.md`](MD/VERIFICATION.md) —
including partial returns, a unilateral return, and extensions that grow and
shrink the locked balance.

![The guarantee detail screen, with every step linked to its transaction on the explorer](MD/screenshots/04-contract-detail-onchain.png)

## How it connects to Stellar

```
the guarantor signs in Freighter
        │  a signed XDR, validated against what the server planned
        ▼
  safexy-guarantee (Soroban) ── locks USDC ──► the escrow holds it
        │
        └── on agreement: pays the split, charges 0.5% on what the
            guarantor gets back, keeps the rest locked until it is zero
```

A rental guarantee is money a **guarantor** locks in a Soroban escrow in favor
of a **landlord** — roles belong to the guarantee, not to the account, so the
same user can be guarantor in one guarantee and landlord in another. The
platform custodies nothing, decides nothing and never judges who is right: it
records what both parties agree to and executes it on Stellar. The escrow
supports repeated **partial** returns (the remainder stays locked), a
**0.5% fee** on what is returned, and **extensions** that grow or shrink the
locked amount.

- Money: USDC on Stellar — testnet sandbox + contract on **mainnet** (no custom token).
- Escrow: Soroban smart contract in `contracts/safexy-guarantee`.
- App: Next.js (App Router) + TypeScript + Tailwind, PostgreSQL/Neon via Drizzle.
- Product model and full context: see [`/MD`](MD/README.md).

## For reviewers

- Live demo (Stellar testnet, 1-click demo accounts): https://rental-guarantee-stellar.vercel.app
- Plain-language walkthrough (Spanish): [`MD/GUIA_REVISORA.md`](MD/GUIA_REVISORA.md)
- Verification report with every transaction hash and stellar.expert link: [`MD/VERIFICATION.md`](MD/VERIFICATION.md)
- Screen recording of the full flow: [`MD/screenshots/demo-ui-completo.webm`](MD/screenshots/demo-ui-completo.webm)

## Lifecycle

```
guarantor sends a guarantee by alias -> landlord accepts or rejects (reason)
-> guarantor funds (USDC locked) -> guarantor requests a return (full or
partial) / landlord returns unilaterally -> landlord approves, rejects
(reason) or counters -> execute -> repeat while locked > 0 -> completed
```

A guarantee pending acceptance for more than a month after its period starts
is cancelled automatically. When the period ends it becomes `EXPIRED`, and the
guarantor can return the balance or propose an extension.

Off-chain statuses mirror the on-chain state machine: `DRAFT`,
`PENDING_ACCEPTANCE`, `AWAITING_FUNDING`, `ACTIVE`, `RETURN_REQUESTED`,
`NEGOTIATION`, `AGREED`, `COMPLETED`, `CANCELLED`, `REJECTED`, `EXPIRED`.

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full picture and
[SMART_CONTRACT.md](SMART_CONTRACT.md) for the escrow interface and invariants.

```
Next.js app (UI + route handlers)
  |- Drizzle ORM (node-postgres) -> PostgreSQL (Neon in production, TLS verified)
  |- Freighter (user signs) / platform key (network fees + agreed payouts only)
  '- Soroban RPC -> safexy-guarantee contract -> USDC SAC
```

## Language and themes

The interface ships in LATAM Spanish (default) and English. Dictionaries live in
`src/lib/i18n/dictionaries.ts`; the choice is stored in the `rg_locale` cookie and
read on the server, so pages render already translated.

Two experiences replace the usual light/dark switch: `modern` (dark, default) and
`retro` (light, monospace). The choice is stored in the `rg_theme` cookie and applied
as `data-theme` on `<html>`; both palettes are defined as CSS variables in
`src/app/globals.css` and exposed to Tailwind as semantic colors (`bg-surface`,
`text-muted`, `border-line`, …).

## Local development

```bash
nvm use 22
npm install
cp .env.example .env.local     # fill DATABASE_URL and AUTH_SECRET
npm run db:migrate
npm run db:seed                # optional demo users (alice/bob, demo1234)
npm run dev
```

Quality gates:

```bash
npm run lint
npm run typecheck
npm test                       # vitest (integration tests skip without a database)
cd contracts && cargo test     # Soroban contract tests
```

End-to-end walkthrough against a running server:

```bash
npx tsx scripts/demo-flow.ts
```

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string (Neon in production) |
| `AUTH_SECRET` | Signs the session cookie (32+ random chars) |
| `STELLAR_NETWORK` | `testnet` |
| `STELLAR_RPC_URL` | Soroban RPC endpoint |
| `STELLAR_HORIZON_URL` | Horizon endpoint |
| `STELLAR_NETWORK_PASSPHRASE` | Network passphrase |
| `STELLAR_USDC_CODE` / `STELLAR_USDC_ISSUER` | USDC asset |
| `STELLAR_USDC_CONTRACT_ID` | USDC Stellar Asset Contract address |
| `SOROBAN_CONTRACT_ID` | Deployed escrow contract |
| `PLATFORM_SECRET_KEY` | Server hot key: submits agreed payouts, pays fee bumps, simulates reads. Must not be the contract admin on mainnet (see [`MD/CLAVES.md`](MD/CLAVES.md)) |
| `STELLAR_SPONSOR_FEES` | `true` to wrap user transactions in a fee bump paid by the platform key (off by default, off in production today) |
| `DEMO_SIGNER_SECRETS` | Testnet-only throwaway keys for the scripted demo |
| `NEXT_PUBLIC_DEMO_MODE` | Shows the demo banner in the UI |
| `CRON_SECRET` | Authenticates the daily `/api/cron/expire` job (see below) |
| `NOTIFICATION_WEBHOOK_URL` / `NOTIFICATION_WEBHOOK_SECRET` | Optional webhook for notifications, signed with HMAC-SHA256 in `x-safexy-signature` |

Demo mode: when `SOROBAN_CONTRACT_ID`, `STELLAR_USDC_CONTRACT_ID` or
`PLATFORM_SECRET_KEY` are missing, every chain step is recorded as `simulated`
and the UI labels it as such. Simulated activity is never presented as a real
Stellar transaction.

## Background expiry job

`vercel.json` schedules Vercel Cron to call `GET /api/cron/expire` once a day.
It sweeps every guarantee still `PENDING_ACCEPTANCE` past its one-month
deadline (cancels it) or `ACTIVE` past its end date (marks it `EXPIRED`) —
the same rule (`expireDue`) the app applies lazily whenever someone opens a
guarantee, just guaranteed to run even if nobody does. The rule is re-checked
in SQL inside a transaction, so a racing page view and sweep apply it once. Requires `CRON_SECRET`
to be set; without it the endpoint refuses every request. Outside Vercel, hit
the same endpoint with `Authorization: Bearer $CRON_SECRET` from any
scheduler (cron, GitHub Actions, etc.).

## Neon

1. Create a **new** project in the Neon console (existing projects are untouched).
2. Copy the pooled connection string into `DATABASE_URL`.
3. `npm run db:migrate` applies `drizzle/` to that database.

The app and the scripts connect with `pg` (node-postgres) and validate Neon's
TLS certificate (`src/lib/db/pool-config.ts`). The `neon-http` driver is not
used: it has no transaction support, and chain steps and expiry are atomic.

## Stellar testnet

Deploying the escrow, the USDC asset contract and funding accounts is documented
step by step in [TESTNET.md](TESTNET.md).

## Vercel

1. Import the repository as a **new** Vercel project.
2. Add every variable above as an environment variable (Production + Preview).
3. Deploy. `npm run build` runs, in order: `scripts/_prep_db.ts`,
   `scripts/migrate.ts` (applies `drizzle/` and reports any CHECK constraint
   left unvalidated), `scripts/check-key-separation.ts` (reads the contract
   admin on-chain; on mainnet the build fails if it is the server key) and
   `next build`.

## Security notes

- Private keys are never stored in the database, the repo or the browser bundle.
  Users sign with Freighter; only the platform hot key lives in server env.
  The contract admin (treasury and fee) is a separate account, a 2-of-2 multisig
  on mainnet ([`MD/CLAVES.md`](MD/CLAVES.md)).
- Logging out revokes every session token issued to that user so far
  (`users.session_version`).
- No unilateral withdrawal in the guarantor's favor: every payout to the
  landlord requires a proposal the guarantor authorized, or is a return the
  landlord grants in the guarantor's favor.
- A settlement can never pay out more than the locked balance (checked
  on-chain and off-chain); the remainder stays locked and the guarantee stays
  active.
- Double execution is blocked on-chain (`locked` is written down before any
  transfer) and off-chain (status transitions are validated).
- Personal data (names, emails, last names, photos) stays in Postgres, never
  on chain; guarantees always reference the immutable `user_id`, never the
  mutable alias.

## Safexy Core — partner API (2026-12-19)

- **`/api/v1`** — headless API with per-partner API keys and scopes (`users`,
  `guarantees`, `webhooks`): managed users, guarantee lifecycle and the 11
  on-chain movements with two-phase signing. Issue keys with `npm run core:key`.
- **Signed webhooks** on every state transition (`t=<unix>,v1=<hmac>`), with a
  retry queue (backoff 1m → 24h, 6 attempts) driven by `/api/cron/webhooks`.
- **Docs**: `/docs` and `/safexy-core-openapi.json` (OpenAPI 3.1).
- Env: `CORE_BOOTSTRAP_KEY` (operator bootstrap key, registered idempotently at
  build time by `scripts/bootstrap-core-key.ts`).
- **Mainnet contract** (2026-12-19): `CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y`
  — see `MD/MAINNET_DEPLOY.md`.
