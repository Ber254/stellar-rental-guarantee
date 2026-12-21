# Code review — tenant isolation, webhook tenancy + SSRF guard, API projections, OG image, a11y

**Range:** `59472fd..HEAD` (HEAD = `afc9d26` at review start)
**Reviewed at:** `afc9d26dc7aebe669d72309da53de43d28f49033`, working tree clean for the reviewed files
**Skill:** `.agents/skills/code-review-and-quality` (five axes + `security-checklist`, `performance-checklist`)
**Note on the tree:** while this review ran, a concurrent session was editing `src/lib/i18n/dictionaries.ts`,
`src/app/robots.ts`, `src/app/sitemap.ts`, `MD/WEB_QUALITY_AUDIT_2026-12-21.md`. Those edits are *not* part of the
reviewed range and were not touched. All fixes listed below are uncommitted changes to
`src/lib/services/webhooks.ts` and `src/lib/services/webhooks.test.ts` only.

**Verification (after fixes):** `npx tsc --noEmit` ✅ · `npm test` ✅ 111 passed (102 baseline + 9 new) ·
`npx eslint src/lib/services/webhooks.ts src/lib/services/webhooks.test.ts` ✅ · mutation checks (below) ✅

---

## Verdict per area

| Area | Verdict |
|---|---|
| (a) Webhook tenancy (M1) | **Approve** — no event path bypasses it; one dead branch removed |
| (b) SSRF guard (M2) | **Request changes → fixed here** — literal-IP and redirect bypasses found and closed |
| (c) `partnerId` migration 0009 | **Approve with ops condition** — rollback-safe, but pre-migration managed users need a backfill |
| (d) v1 route error paths | **Approve with one required fix outside my write scope** (`src/lib/api.ts`) |
| (e) OG image + a11y | **Approve** (nits only) |
| (f) Tests / infra hygiene | Approve (nits only) |

---

## Findings (severity-ranked)

### Critical: — SSRF guard accepted internal targets in production (fixed)

`src/lib/services/webhooks.ts:34-58` (old) — the `PRIVATE_HOST` regex missed several literal-IP
spellings, and every one of them passed the guard **in production** over https:

- IPv6 unique-local `https://[fd00::1]/…` — the `\[?fc[0-9a-f]{2}:$` alternative was effectively dead code
  (it only matched a host of exactly `fcXX:`), so `fd00::/8` (the whole ULA range) was unguarded.
- IPv6 link-local `https://[fe80::1]/…`, unspecified `https://[::]/…` (routes to loopback on Linux).
- IPv4-mapped `https://[::ffff:7f00:1]/…` (= 127.0.0.1), NAT64 `https://[64:ff9b::7f00:1]/…`,
  6to4 `https://[2002:7f00:1::]/…`.
- Hostname trailing dot `https://localhost./…` (WHATWG keeps the dot for names; `localhost` itself was matched).

**Fix applied:** replaced the regex with `isPrivateHost()` (`webhooks.ts:108-139`): strips trailing dots,
checks `localhost` / `*.localhost` / `*.local` (mDNS), an explicit IPv4 CIDR list (loopback, RFC1918,
169.254/16 metadata, CGNAT 100.64/10, benchmarking, TEST-NETs, multicast, reserved), and full IPv6
group parsing with embedded-IPv4 folding (mapped, compat, 6to4, NAT64) plus ULA / link-local /
site-local / multicast. Verified with probes that WHATWG `URL` already canonicalizes `2130706433`,
`0x7f000001`, `0177.0.0.1` and `127.1` to `127.0.0.1` before the check — those spellings are covered;
`0.0.0.0`, `100.64.0.1`, `172.31/172.32` boundaries now behave correctly (tests pin the boundaries).

### Critical: — `fetch` followed redirects past the guard (fixed)

`webhooks.ts:197` (old) — `fetch(subscription.url)` follows 3xx by default (probe-confirmed on this
Node/undici: `redirect: "manual"` returns the real 302 + `location`, so the default silently follows).
A tenant could register a public https endpoint that 302s to `http://169.254.169.254/latest/meta-data/`
and the SSRF guard — which only ever saw the stored URL — never applied to the hop. Blind SSRF into
the infrastructure is exactly what finding M2 claims to close.

**Fix applied:** `fetchWebhook()` (`webhooks.ts:298-311`) sends with `redirect: "manual"` and re-passes
every hop through `assertSafeWebhookUrl`, capped at `WEBHOOK_MAX_REDIRECTS = 3` (508 beyond).
Legitimate redirecting receivers keep working (test pins the happy path).

### (no prefix) — pre-migration users all become "web users"; deploy needs a backfill

`drizzle/0009_reflective_wonder_man.sql:1-2`, `src/lib/db/schema.ts:112-122` — the column is additive,
nullable, `ON DELETE set null`. **Rollback safety is good:** old code ignores the column; leaving the
schema in place after a code rollback is harmless; a schema rollback (`DROP COLUMN`) is the only thing
that loses data (inherent to the change).

**Behavior for existing users** (`partner_id IS NULL`): the A2 rules treat them as self-registered web
users, consistently and fail-closed (`api-auth.ts:79`, `users/[id]/route.ts:22-26`, `managed-users.ts:45`,
`webhooks.ts:239-250` — correct and tested). But for **managed users that existed before the migration**
this is a silent lockout: their partner gets 404 on every `x-safexy-user-id` call, re-registering the
alias is refused forever with `aliasTaken` (`managed-users.ts:45`), and their contract events fan out to
no partner. If any pre-migration managed user exists, the deploy must backfill first:

```sql
UPDATE users u SET partner_id = p.id
FROM <provenance table or partner mapping> p
WHERE u.partner_id IS NULL AND <u was partner-managed>;
```

(If the project is pre-GA and no managed user predates 0009, this is a no-op — say so in the deploy notes.)

FYI: `ON DELETE set null` means deleting a partner silently converts its managed users into
unclaimable, unloginable web users. Acceptable if partner deletion is rare/never; document it.

### (no prefix) — malformed JSON body answers 500 in every v1 route

`src/lib/api.ts:29-42` (outside my permitted write set — **fix location flagged for the author**) —
`await request.json()` throws `SyntaxError` on a malformed body, which falls through `errorResponse` to
`500 unexpected` (A10: mishandling of exceptional conditions). No information leak (body is generic),
but the status is wrong for every POST/PATCH in `src/app/api/v1/**`. Suggested one-liner in
`errorResponse`, before the final branch:

```ts
if (error instanceof SyntaxError) {
  return Response.json({ error: "Invalid JSON body", code: "invalidInput" }, { status: 400 });
}
```

### Nit: — uuid-cast fallback returns the `contractNotFound` code on the users route

`src/lib/api.ts:33-37` — a malformed id on `GET /v1/users/:id` correctly answers 404 but with code
`contractNotFound`. Wrong code string, right behavior.

### Nit: — docstring vs code on the http allowance

`webhooks.ts:133-141` (old comment said "localhost receivers"; the code allowed any private host over
http outside production). Comment updated to "local receivers"; code semantics intentionally unchanged.

### Nit: — `test-results/.last-run.json` is committed

Playwright artifacts belong in `.gitignore` (outside my permitted write set — recommend deleting the
file and ignoring `test-results/`).

### Nit: — OG image is Spanish-only in a bilingual product

`src/app/opengraph-image.tsx` — copy and `alt` are hardcoded `es`. A locale-aware variant would need
`generateImageMetadata` and dictionary keys (both outside this session's scope). Convention itself is
correct for the installed Next 16.3 (verified against `node_modules/next/dist/docs`: `ImageResponse`
from `next/og`, `alt`/`size`/`contentType` exports — matches the documented `opengraph-image` file convention).

### FYI

- `logo.tsx` and `vitest.config.mts` last changed in `263ac48`, which is *before* `59472fd` — they are
  not part of the reviewed diff. Spot check anyway: vitest `exclude` replaces the vitest defaults
  wholesale; prefer `exclude: [...configDefaults.exclude, ".agents/**", "tests/e2e/**"]`.
- `enqueueWebhooks` reads the contract/parties through `db` while inserts go through `executor`
  (`webhooks.ts:219-250`). Today's callers commit the contract before notifying (or update
  pre-existing rows inside `expireDue`'s transaction), so no live bug — but a caller that inserted a
  contract and notified inside the same uncommitted transaction would get **zero** deliveries
  (fail-closed). Documented at the docstring; the type is now `contractId: string`, so the old silent
  `null` no-op path is gone.
- Fire-and-forget `attemptDelivery` (`webhooks.ts:272` region) may send before the surrounding
  transaction commits (e.g. `GUARANTEE_EXPIRED` via `expireDue`): a receiver can observe an event
  whose state change then rolls back. Pre-existing; acceptable for at-least-once webhook semantics.
- Deliveries enqueued by the pre-tenancy code before this deploy are still `PENDING` rows fanned out to
  all partners; consider marking legacy pending rows `FAILED` at deploy (small window, low impact).
- Commit `984a2a5` mixes security fixes, a currency change, an OG image and a11y fixes — four logical
  changes in one commit. Per the change-sizing guidance these should have been separate.

---

## Answers to the focus questions

**(a) Does any webhook event path bypass the tenancy filter?** No. The only insert into
`webhookDeliveries` is `enqueueWebhooks` (`webhooks.ts:268` region), which every `notify()` call funnels
through (`contracts.ts:596`, all `chain.ts` event kinds). `processPendingDeliveries` only re-sends rows
that already passed the filter; `createWebhookSubscription` is the only subscription writer and is
scoped to `partner.id`. Unknown contract → nothing enqueued; parties with `partner_id IS NULL` → nothing
enqueued (test: "keeps events of web-user contracts away from every partner"; mutation
`partnerIds.has(...) || true` turns 2 tests red — verified).

**(b) SSRF guard bypasses.** Literal-IP: fixed comprehensively (see Critical above) — including the
decimal/hex/octal/short IPv4 spellings, which the URL parser canonicalizes before the check (probe-
verified). Scheme: `ftp:`, `file:`, `javascript:`, `data:` and plain http to public hosts are refused in
every env; http to local hosts is a deliberate non-production allowance. Redirect bypass: fixed.
DNS rebinding: out of scope per instructions (a resolve-then-pin would be the next step). FYI: bare
single-label intranet names are still resolvable via search domains — DNS-dependent, same out-of-scope
class as rebinding.

**(c) Migration.** Rollback-safe; see the required ops note above for pre-migration managed users.

**(d) v1 error paths.** All routes catch and map through `errorResponse` (generic 500 body, no internals;
uuid cast errors → 404 instead of leaking row existence). The one real gap is malformed JSON → 500
(fix in `src/lib/api.ts`, outside this session's write scope). AuthN/AuthZ paths: 401 before scope
checks, 403 `insufficientScope`, cross-tenant actor → 404 (no existence oracle).

## Tests added (`src/lib/services/webhooks.test.ts`)

- 6 pure tests for `assertSafeWebhookUrl`: scheme refusals, http allowance rules (incl. production),
  private/reserved literal IPs in every spelling, internal names with trailing dots, CIDR boundaries,
  public receivers still working.
- 3 DB-backed tests: redirect into private infra refused (only 1 fetch call, delivery rescheduled with
  the guard's message), safe redirect followed and delivered (2 calls, final URL), web-user contract
  events reach no partner.
- Mutation checks (per skill Step 2): disabling `isPrivateHost` → 5 failures; bypassing the tenancy
  predicate → 2 failures. Both mutations restored after the experiment.
