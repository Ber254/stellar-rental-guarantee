# Instawards LATAM — December 2026 cohort · Form answers (EN)

**Listo para pegar campo por campo en el formulario.**
https://www.thebafnetwork.com/stellar/instawards/baf

Tres cosas del formulario que no se pueden fallar:

1. **Todo en inglés.** SDF revisa en inglés y devuelve lo que esté en español.
2. **Deadline: lunes 7 de diciembre, 23:59 hora de México** (02:59 del martes en Argentina).
3. **Los 7 checkboxes** son obligatorios, todos.

Documento SOW para adjuntar: `SAFEXY-SOW-Stage2-EN.docx` (40 KB, Word, en inglés).

---

## COMPANY

- **Project name:** Safexy
- **Country / chapter:** Argentina

## 01 · The project

**What are you building? (one or two sentences)**

Safexy is a non-custodial rental-deposit escrow on Stellar: the guarantor locks
USDC in a Soroban contract in favor of the landlord and the money is only
released when both parties agree on how to split it. The platform never holds
funds or keys — every release is a public, auditable transaction.

**Website, repo or demo (optional):** https://rental-guarantee-stellar.vercel.app

## 02 · The team

| Field | Main contact | Member 2 |
| --- | --- | --- |
| Full name | Bernardo Foco | Guillermo Fernando Farfan Romero |
| Email | bernardofoco@gmail.com | fernando.farfan16@gmail.com |
| Telegram | @Berna_F | @churrasco21 |
| Role | Founder or CEO | Engineering / technical |

## 03 · Is your project a fit?

| Question | Answer |
| --- | --- |
| How does your team take part in your country's Ambassador chapter? | Actively: meetups, workshops, demos or collaboration |
| Chapter Lead or ambassador you have worked with | Daniela Henao (Argentina) |
| Are you building on Stellar? | Yes, we already build on Stellar |
| What stage is the project at? | MVP with test users |
| Have you talked to potential users or customers? | Yes, and we have evidence (interviews, demos, pilots) |
| Have you received an Instaward before? | Yes, this would be the second |
| Can your team dedicate itself to this sprint over the next 30 days? | Yes |

## 04 · The proposal (SOW)

- **GitHub repository:** https://github.com/Ber254/stellar-rental-guarantee
- **Team Stellar wallet (starts with G):** GCDC372IQRY6CL4MQHNASJVSW6IJ6PIHPQU2HCI3524BKQXC4H25KAKA
- **Requested amount (in USD, up to 5,000):** 5,000
- **Suggested sprint start date:** 15/12/2026
- **SOW file:** `SAFEXY-SOW-Stage2-EN.docx`
- **Other documents (optional):** https://github.com/Ber254/stellar-rental-guarantee/blob/main/MD/VERIFICATION.md

---

### Problem statement & objective

Safexy's rental-deposit escrow is fully built and independently verifiable on
Stellar testnet: 33 contract tests, 48 application tests, 42 real on-chain
transactions with a public explorer link each, and a complete lifecycle driven
only through the public UI (successive partial returns, the landlord's
unilateral return, and extensions with amount increase and decrease).

What is missing to make the product usable by institutions is not the escrow
itself. It is (1) a headless interface so a fintech, brokerage or property
platform can offer the guarantee inside its own app instead of sending users to
ours; (2) a first integration pilot with a real institution to measure the
actual friction; and (3) a security posture strong enough to move real funds.

At the end of 30 days Safexy Core will be live as a documented, authenticated
API on testnet with signed webhooks; one institution will have created and
closed guarantees through it; and the Soroban contract will have a published
security review with every finding fixed and a mainnet deployment published.

---

### Deliverable 1 — Safexy Core: headless API and public sandbox (testnet)

**What you will deliver:** Ship Safexy Core — a documented, authenticated API
exposing the full guarantee lifecycle on testnet (create guarantee, fund and
lock, propose and accept a return, execute settlement, read state), with
per-partner API keys, signed webhooks for every state transition, an embeddable
request flow a partner can brand as their own, and a public sandbox.

**Evidence:** Public API documentation URL and sandbox URL; at least 3
guarantees created, funded and settled through the API with their transaction
hashes on stellar.expert; a runnable request/response example in the repo; and
the commits that implement it.

---

### Deliverable 2 — First integration pilot with an institution

**What you will deliver:** One institution (fintech, real-estate brokerage or
property platform) runs the complete guarantee lifecycle through Safexy Core in
the sandbox — from creating the request to the final settlement — including the
management fee that the institution bills outside the escrow. We document the
timings and the friction points found and fix what is fixable inside the sprint.

**Evidence:** The pilot's transactions on stellar.expert; a short pilot report
(steps, timings, friction found, what changed); and screenshots or a screen
recording of the flow running inside the partner's own surface.

---

### Deliverable 3 — Security review and mainnet readiness

**What you will deliver:** A published security review of the Soroban contract
and the signing path (static analysis, property/invariant tests, XDR
authorization validation review, key-management runbook), every finding fixed
with its commit, and the contract deployed to mainnet with the deployment
transaction published. Real user funds stay out of this sprint.

**Evidence:** The public review report in the repo; the findings list with the
fix commit for each one; the property tests running in CI; the deployment
runbook; and the mainnet deployment transaction on the public explorer.

---

### Out of scope

- Handling real user funds or issuing real guarantees on mainnet (needs
  regulatory clearance and an external certified audit, funded separately).
  Deploying the contract to mainnet is in scope as long as it moves no real funds.
- A formal third-party security certification: we publish our own review.
- Legal or regulatory structuring of rental guarantees.
- Marketing, paid acquisition or onboarding a real tenant cohort.
- Production-scale infrastructure: load testing, monitoring SLAs.

---

### Budget per deliverable (must add up to the requested amount)

| Deliverable | USD |
| --- | --- |
| Deliverable 1 — Safexy Core API + sandbox | 2,000 |
| Deliverable 2 — Integration pilot with an institution | 1,500 |
| Deliverable 3 — Security review + mainnet deployment | 1,500 |
| **Total** | **5,000** |

---

### Week 1

Expose the existing guarantee state machine as an API: create, fund and lock,
propose and accept a return, execute settlement, read state. Per-partner API
keys with scopes. Output: API running on testnet with every movement verified
against the contract.

### Week 2

Signed webhooks with retries, the public sandbox, and documentation with
request/response examples. Output: an external developer integrates following
only the documentation.

### Week 3

Integration with the pilot institution: onboarding, user mapping and the first
real guarantees on testnet, including the management fee billed outside the
escrow. Output: 5 to 10 guarantees executed by people outside the team.

### Week 4

Measure timings and friction, run the security review and ship its fixes,
deploy the contract to mainnet and publish the runbook. Output: pilot report +
published security review + mainnet deployment transaction.

---

### What comes after the sprint?

- [x] Apply to SCF Build Award
- [ ] Apply for a follow-on Instaward (if eligible)
- [ ] Continue development independently
- [ ] Seek other ecosystem support

### What have you contributed to the Ambassador chapter? (optional)

Presented Safexy at a Stellar community event in Mendoza (28 Nov 2026) with the
Argentina chapter lead attending, where the institutional-adoption model was
first discussed. The whole project is open source (MIT) and ships with a Spanish
step-by-step reviewer guide and a consolidated on-chain verification report, so
any builder in the chapter can replicate the same evidence practice without
local setup.

---

## The 7 required checkboxes

Todos obligatorios, marcar los 7:

1. This scope will be completed within 30 days or less. → **accept**
2. Instawards support execution, not open-ended exploration. → **accept**
3. A project may receive no more than two follow-on Instawards. → **accept**
4. Each Instaward is capped at $5,000. → **accept**
5. Total Instawards funding may not exceed $15,000. → **accept**
6. We know SDF requires a KYC process before any payment and we meet the
   eligibility requirements. → **accept**
7. I agree that BAF may contact my team by email and Telegram about Instawards.
   I understand that applying does not guarantee an Instaward. → **accept**
