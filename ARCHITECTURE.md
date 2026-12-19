# Architecture

## Components

| Layer | Implementation |
| --- | --- |
| UI | Next.js App Router, server components + a few client components |
| API | Route handlers under `src/app/api` |
| Domain | `src/lib/services` (contracts, chain steps), `src/lib/contract-state.ts` |
| Persistence | Drizzle ORM over PostgreSQL via `pg` (Neon in production, TLS verified) |
| Chain | `src/lib/stellar` (network, contract bindings, demo signer) |
| Escrow | Soroban contract in `contracts/safexy-guarantee` |

## Request flow for a chain action

1. The browser posts `{ step }` to `/api/contracts/[id]/chain`.
2. `startStep` loads the contract, resolves the caller's role, validates the
   transition, and builds the Soroban call **only** if the chain is configured.
3. If the user must sign, the server returns `{ mode: "sign", xdr }`; the client
   signs with Freighter and posts back `{ signedXdr }` to `completeStep`.
4. The server re-validates the signed XDR against the planned call
   (`assertMatchesCall`), submits it, waits for the transaction, then writes
   the domain change (guarantee, proposals, agreement, notifications) plus a row
   in `blockchain_transactions` with the hash, ledger and `simulated` flag. That
   write (`applyStep`) runs in one database transaction: all of it or nothing.
5. `execute` is the only step signed by the platform key, because both parties
   already authorized the distribution on chain.

When the chain is not configured the same domain change is applied with
`simulated = true` and no hash, so demo runs are always distinguishable.

## Data model

16 tables (12 + `partners`, `api_keys`, `webhook_subscriptions`,
`webhook_deliveries` since 2026-12-19 — see the note at the end of `MD/DATABASE.md`).

`users`, `user_alias_history`, `properties`, `rental_contracts`,
`guarantees`, `proposals`, `proposal_actions`, `agreements`, `extensions`,
`blockchain_transactions`, `notifications` and `contract_counters` (for the
`SFX-2026-000001` reference sequence). CHECK constraints back the main money
and date rules (`MD/DATABASE.md`).

All primary keys are UUIDs. Amounts are stored as `numeric(20,7)` and converted
to `bigint` stroops before touching Stellar (`src/lib/money.ts`), so no split is
ever off by a rounding error.

## State machine

`src/lib/contract-state.ts` owns the allowed transitions and is the single place
that decides whether an action is legal off chain; the Soroban contract enforces
the same order on chain. A contract cannot skip funding, release twice or reopen
after `COMPLETED`/`CANCELLED`.

## Authentication

Email + password (bcrypt) with a JWT (HS256, `jose`) in an HTTP-only cookie
`rg_session` valid for 7 days. The token carries the user's
`session_version`; logging out bumps it, which revokes every earlier token.
Every route handler calls `requireUser()` and
every contract query is scoped to the caller being the guarantor or the
landlord **of that guarantee** (roles belong to the guarantee, not the account).

## Keys

- Guarantor/landlord keys never reach the server: they sign in Freighter.
- `PLATFORM_SECRET_KEY` only submits `execute_settlement`, whose outcome is
  already fixed by the accepted on-chain agreement, simulates reads and, when
  `STELLAR_SPONSOR_FEES=true`, pays fee bumps so users do not need XLM.
- The contract admin (treasury and fee) is a different account: the project wallet on mainnet
  (2-of-2 multisig handover scheduled 2026-12-23), never on the server. Every build checks it
  (`scripts/check-key-separation.ts`); see `MD/CLAVES.md`.
- `DEMO_SIGNER_SECRETS` is an explicit opt-in for throwaway testnet accounts
  used by `scripts/demo-flow.ts`; it is empty by default.

Security review and remaining hardening plan: [`MD/AUDIT_2026-12.md`](MD/AUDIT_2026-12.md).

## Partner API (Safexy Core, 2026-12-19)

`/api/v1` — headless API authenticated by per-partner API keys with scopes
(`users`, `guarantees`, `webhooks` read/write): managed users, the full
guarantee lifecycle and the 11 on-chain movements in two-phase signing.
Signed webhooks (`t=<unix>,v1=<hmac>`) fire on every state transition with a
retry queue (`/api/cron/webhooks`). Docs: `/docs` + `/safexy-core-openapi.json`.
