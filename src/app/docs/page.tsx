import Link from "next/link";

import { getLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-10 text-xl font-bold tracking-tight text-fg sm:text-2xl">
      {children}
    </h2>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-sm leading-relaxed text-muted">{children}</p>;
}

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-3 overflow-x-auto rounded-lg border border-line/70 bg-surface-muted/60 p-4 text-xs leading-relaxed text-fg">
      <code>{children}</code>
    </pre>
  );
}

function Endpoint({ method, path, scope }: { method: string; path: string; scope: string }) {
  return (
    <p className="mt-4 font-mono text-sm">
      <span className="mr-2 rounded bg-accent/10 px-1.5 py-0.5 font-bold text-accent">
        {method}
      </span>
      <span className="text-fg">{path}</span>
      <span className="ml-2 text-xs text-muted">— scope {scope}</span>
    </p>
  );
}

/**
 * Public documentation of the Safexy Core API — Deliverable 1 of the
 * Instaward 2 sprint: a documented, authenticated headless API with
 * per-partner scoped keys and signed webhooks for every state transition.
 */
export default async function DocsPage() {
  const isEs = (await getLocale()) === "es";

  return (
    <div className="mx-auto max-w-3xl space-y-2 pb-16">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
          Safexy Core · API
        </h1>
        <P>
          {isEs
            ? "API headless para crear, fondear, liquidar y extender garantías de alquiler sobre Stellar (Soroban + USDC), con API keys por partner y webhooks firmados en cada cambio de estado. Todo corre en testnet: la misma API que usa la app."
            : "Headless API to create, fund, settle and extend rental guarantees on Stellar (Soroban + USDC), with per-partner API keys and signed webhooks on every state transition. Everything runs on testnet: the same API the app itself uses."}
        </P>
        <P>
          <a
            href="/safexy-core-openapi.json"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-accent hover:underline"
          >
            OpenAPI 3.1 → safexy-core-openapi.json
          </a>
        </P>
      </div>

      <H2>{isEs ? "Autenticación" : "Authentication"}</H2>
      <P>
        {isEs
          ? "Todas las piden una API key en el header Authorization. Las claves se emiten por partner y cada una solo tiene los scopes que le fueron dados. Una clave sin el scope responde 403 antes de tocar nada; una clave inválida o revocada, 401."
          : "Every request carries an API key in the Authorization header. Keys are issued per partner and only hold the scopes they were given. A key without the scope gets 403 before touching anything; an invalid or revoked key gets 401."}
      </P>
      <Code>{`Authorization: Bearer sfk_<prefix>_<secret>`}</Code>
      <Code>{`# Algunas rutas además identifican al usuario final del partner:
x-safexy-user-id: <user id returned by POST /api/v1/users>`}</Code>
      <table className="mt-3 w-full text-left text-xs">
        <thead>
          <tr className="border-b border-line/70 text-muted">
            <th className="py-1.5 pr-4 font-semibold">Scope</th>
            <th className="py-1.5 font-semibold">{isEs ? "Permite" : "Allows"}</th>
          </tr>
        </thead>
        <tbody className="text-fg">
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">users:read</td><td className="py-1.5">{isEs ? "leer usuarios" : "read users"}</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">users:write</td><td className="py-1.5">{isEs ? "registrar usuarios" : "register users"}</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">guarantees:read</td><td className="py-1.5">{isEs ? "leer garantías" : "read guarantees"}</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">guarantees:write</td><td className="py-1.5">{isEs ? "crear y mover garantías" : "create and move guarantees"}</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">webhooks:read</td><td className="py-1.5">{isEs ? "ver suscripciones" : "list subscriptions"}</td></tr>
          <tr><td className="py-1.5 pr-4 font-mono">webhooks:write</td><td className="py-1.5">{isEs ? "crear o dar de baja suscripciones" : "create or deactivate subscriptions"}</td></tr>
        </tbody>
      </table>

      <H2>{isEs ? "Usuarios del partner" : "Partner users"}</H2>
      <P>
        {isEs
          ? "Un partner (inmobiliaria, proptech) registra a sus usuarios finales y actúa en su nombre. El registro es idempotente por alias: repetirlo devuelve el mismo usuario."
          : "A partner (an agency, a proptech) registers its end users and acts on their behalf. Registration is idempotent by alias: repeating it returns the same user."}
      </P>
      <Endpoint method="POST" path="/api/v1/users" scope="users:write" />
      <Code>{`curl -X POST https://rental-guarantee-stellar.vercel.app/api/v1/users \\
  -H "Authorization: Bearer $SAFEXY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "alias": "ana.sanchez",
    "name": "Ana",
    "lastName": "Sanchez",
    "wallet": "GDGZ7E2PJZ33M2X7EDDZ65KJCJWQP5QCZWDEBHSBRNHNQRYCGMHXJGBH"
  }'

# 201 Created
{
  "created": true,
  "user": { "id": "0b1e...", "alias": "ana.sanchez", "name": "Ana", ... }
}`}</Code>
      <Endpoint method="GET" path="/api/v1/users/:id" scope="users:read" />

      <H2>{isEs ? "Garantías" : "Guarantees"}</H2>
      <Endpoint method="POST" path="/api/v1/guarantees" scope="guarantees:write" />
      <P>
        {isEs
          ? "Crea la solicitud de garantía (el usuario del header es el garante). El destinatario se busca por alias. La respuesta incluye la referencia legible (SFX-2026-000001) y el id interno."
          : "Creates the guarantee request (the header user is the guarantor). The counterparty is found by alias. The response carries the human reference (SFX-2026-000001) and the internal id."}
      </P>
      <Code>{`curl -X POST https://rental-guarantee-stellar.vercel.app/api/v1/guarantees \\
  -H "Authorization: Bearer $SAFEXY_API_KEY" \\
  -H "x-safexy-user-id: $GARANTOR_ID" \\
  -H "Content-Type: application/json" \\
  -d '{
    "landlordAlias": "beto.lopez",
    "guarantorWallet": "GDGZ7E2PJZ33M2X7EDDZ65KJCJWQP5QCZWDEBHSBRNHNQRYCGMHXJGBH",
    "guaranteeAmount": "100",
    "startDate": "2026-12-01",
    "endDate": "2027-11-30"
  }'

# 201 Created
{ "contract": { "id": "6f2a...", "reference": "SFX-2026-000123", "status": "PENDING_ACCEPTANCE", ... } }`}</Code>
      <Endpoint method="GET" path="/api/v1/guarantees" scope="guarantees:read" />
      <Endpoint method="GET" path="/api/v1/guarantees/:id" scope="guarantees:read" />
      <Endpoint method="POST" path="/api/v1/guarantees/:id/accept" scope="guarantees:write" />
      <Endpoint method="POST" path="/api/v1/guarantees/:id/reject" scope="guarantees:write" />
      <Endpoint method="POST" path="/api/v1/guarantees/:id/cancel" scope="guarantees:write" />
      <P>
        {isEs
          ? "Aceptar es del locador, rechazar pide motivo, cancelar es del garante mientras nadie haya respondido."
          : "Accepting is the landlord's, rejecting takes a reason, cancelling is the guarantor's while nobody has responded."}
      </P>

      <H2>{isEs ? "Movimientos on-chain" : "On-chain movements"}</H2>
      <Endpoint method="POST" path="/api/v1/guarantees/:id/steps/:step" scope="guarantees:write" />
      <P>
        {isEs
          ? "Cada movimiento toca el escrow de Soroban y se firma en dos fases, igual que en la app: primero la API devuelve el XDR para que la wallet del usuario firme, y segundo se repite el llamado con signedXdr. Los pasos que firma la plataforma (execute) o las wallets demo del sandbox devuelven directamente el resultado."
          : "Each movement touches the Soroban escrow and signs in two phases, exactly like the app: first the API returns an XDR for the user's wallet to sign, then the call is repeated with signedXdr. Platform-signed steps (execute) and sandbox demo wallets return the result directly."}
      </P>
      <table className="mt-3 w-full text-left text-xs">
        <thead>
          <tr className="border-b border-line/70 text-muted">
            <th className="py-1.5 pr-4 font-semibold">Step</th>
            <th className="py-1.5 pr-4 font-semibold">{isEs ? "Qué hace" : "What it does"}</th>
            <th className="py-1.5 font-semibold">{isEs ? "Payload" : "Payload"}</th>
          </tr>
        </thead>
        <tbody className="text-fg">
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">create</td><td className="py-1.5 pr-4">{isEs ? "registra la garantía en el escrow" : "registers the guarantee in the escrow"}</td><td className="py-1.5">—</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">fund</td><td className="py-1.5 pr-4">{isEs ? "fondea y bloquea el USDC" : "funds and locks the USDC"}</td><td className="py-1.5">—</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">propose</td><td className="py-1.5 pr-4">{isEs ? "propone una devolución" : "proposes a return"}</td><td className="py-1.5 font-mono">{"{ propose: { toGuarantor, toLandlord } }"}</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">accept / reject</td><td className="py-1.5 pr-4">{isEs ? "la otra parte responde" : "the counterparty answers"}</td><td className="py-1.5 font-mono">{"{ propose: { reason } }"}</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">execute</td><td className="py-1.5 pr-4">{isEs ? "ejecuta el acuerdo (la plataforma firma)" : "executes the agreement (platform-signed)"}</td><td className="py-1.5">—</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">return-unilateral</td><td className="py-1.5 pr-4">{isEs ? "devolución parcial del locador" : "partial unilateral return"}</td><td className="py-1.5 font-mono">{"{ returnUnilateral: { amount } }"}</td></tr>
          <tr className="border-b border-line/40"><td className="py-1.5 pr-4 font-mono">extend-propose</td><td className="py-1.5 pr-4">{isEs ? "propone extensión (fondea el diferencial)" : "proposes an extension (funds the delta)"}</td><td className="py-1.5 font-mono">{"{ extension: { newEndDate, newAmount } }"}</td></tr>
          <tr><td className="py-1.5 pr-4 font-mono">extend-accept / extend-cancel</td><td className="py-1.5 pr-4">{isEs ? "cierra o cancela la extensión" : "closes or cancels the extension"}</td><td className="py-1.5">—</td></tr>
        </tbody>
      </table>
      <Code>{`# Fase 1 — la API devuelve el XDR para firmar
curl -X POST .../api/v1/guarantees/$ID/steps/fund \\
  -H "Authorization: Bearer $SAFEXY_API_KEY" \\
  -H "x-safexy-user-id: $GARANTOR_ID"

# { "outcome": { "mode": "sign", "step": "fund", "xdr": "AAAAAgAAAA..." } }

# Fase 2 — la wallet firmó: se repite con signedXdr
curl -X POST .../api/v1/guarantees/$ID/steps/fund \\
  -H "Authorization: Bearer $SAFEXY_API_KEY" \\
  -H "x-safexy-user-id: $GARANTOR_ID" \\
  -H "Content-Type: application/json" \\
  -d '{ "signedXdr": "AAAAAgAAAA...firmado..." }'

# { "outcome": { "mode": "done", "step": "fund", "txHash": "ac9e9e...", "simulated": false } }`}</Code>

      <H2>Webhooks</H2>
      <P>
        {isEs
          ? "Cada transición de estado —de la solicitud a la liquidación, pasando por fondeos, devoluciones y extensiones— dispara un webhook firmado a cada partner suscripto. Si el receptor está caído, la entrega se reintenta con backoff (1 min → 24 h, hasta 6 intentos) y queda registrada."
          : "Every state transition —from request to settlement, through funding, returns and extensions— fires a signed webhook to each subscribed partner. If the receiver is down, the delivery is retried with backoff (1 min → 24 h, up to 6 attempts) and stays recorded."}
      </P>
      <Endpoint method="POST" path="/api/v1/webhooks" scope="webhooks:write" />
      <Code>{`curl -X POST .../api/v1/webhooks \\
  -H "Authorization: Bearer $SAFEXY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "url": "https://tu-sistema.com/safexy", "events": [] }'

# 201 Created — el secreto se devuelve UNA sola vez
{
  "webhook": { "id": "c3d4...", "url": "https://tu-sistema.com/safexy", "events": [], "active": true },
  "secret": "whsec_9f3a..."
}`}</Code>
      <P>
        {isEs
          ? "Con events vacío (o ausente) se reciben todos los eventos: GUARANTEE_RECEIVED, GUARANTEE_ACCEPTED, GUARANTEE_REJECTED_BY_LANDLORD, GUARANTEE_WITHDRAWN, GUARANTEE_CANCELLED_UNFUNDED, GUARANTEE_EXPIRED, GUARANTEE_FUNDED, RETURN_REQUESTED, RETURN_APPROVED, RETURN_EXECUTED, EXTENSION_PROPOSED, EXTENSION_ACCEPTED, EXTENSION_CANCELLED y más."
          : "With empty (or absent) events you receive all of them: GUARANTEE_RECEIVED, GUARANTEE_ACCEPTED, GUARANTEE_REJECTED_BY_LANDLORD, GUARANTEE_WITHDRAWN, GUARANTEE_CANCELLED_UNFUNDED, GUARANTEE_EXPIRED, GUARANTEE_FUNDED, RETURN_REQUESTED, RETURN_APPROVED, RETURN_EXECUTED, EXTENSION_PROPOSED, EXTENSION_ACCEPTED, EXTENSION_CANCELLED and more."}
      </P>
      <Code>{`POST https://tu-sistema.com/safexy
x-safexy-event: GUARANTEE_FUNDED
x-safexy-delivery: 4b9c1e7a2f5d8e01c3a4b5d6e7f80912
x-safexy-signature: t=1767000000,v1=6b8f...

{
  "id": "4b9c1e7a2f5d8e01c3a4b5d6e7f80912",
  "event": "GUARANTEE_FUNDED",
  "createdAt": "2026-12-19T12:00:00.000Z",
  "contractId": "6f2a...",
  "data": { "reference": "SFX-2026-000123", "amount": "100" }
}`}</Code>
      <P>
        {isEs
          ? "La firma es HMAC-SHA256 del cuerpo con el secreto de la suscripción, sobre «timestamp.body», en formato t=<unix>,v1=<hex>. Verificá así:"
          : "The signature is HMAC-SHA256 of the body with the subscription secret, over 'timestamp.body', in the form t=<unix>,v1=<hex>. Verify like this:"}
      </P>
      <Code>{`import { createHmac, timingSafeEqual } from "node:crypto";

function verify(secret: string, body: string, header: string) {
  const match = header.match(/^t=(\\d+),v1=([0-9a-f]+)$/);
  if (!match) return false;
  const [, t, v1] = match;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // anti-replay
  const expected = createHmac("sha256", secret).update(\`\${t}.\${body}\`).digest("hex");
  return timingSafeEqual(Buffer.from(v1), Buffer.from(expected));
}`}</Code>
      <Code>{`import hmac, hashlib, time

def verify(secret: str, body: str, header: str) -> bool:
    try:
        t, v1 = dict(p.split("=", 1) for p in header.split(",")).values()
    except ValueError:
        return False
    if abs(time.time() - int(t)) > 300:
        return False
    expected = hmac.new(secret.encode(), f"{t}.{body}".encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(v1, expected)`}</Code>
      <P>
        {isEs
          ? "Usá x-safexy-delivery como idempotencia: cada entrega tiene un id único y puede reintentarse."
          : "Use x-safexy-delivery as the idempotency key: each delivery has a unique id and may be retried."}
      </P>

      <H2>{isEs ? "Sandbox" : "Sandbox"}</H2>
      <P>
        {isEs
          ? "El sandbox corre en Stellar testnet contra el contrato de escrow CCR3OY2DAFWFQAWHOI3XCSDRYFENUQKR5RXSLI7FB5JOEWU7S5CPJZ53, con USDC de prueba. Ninguna API key ni wallet del sandbox mueve dinero real. Los errores responden { error, code } con los códigos invalidInput, invalidApiKey, insufficientScope, contractNotFound, notAParty, invalidTransition y demás — siempre el mismo formato."
          : "The sandbox runs on Stellar testnet against the escrow contract CCR3OY2DAFWFQAWHOI3XCSDRYFENUQKR5RXSLI7FB5JOEWU7S5CPJZ53, with test USDC. No sandbox key or wallet moves real money. Errors answer { error, code } with codes invalidInput, invalidApiKey, insufficientScope, contractNotFound, notAParty, invalidTransition and others — always the same shape."}
      </P>
      <P>
        <Link href="/faq" className="font-semibold text-accent hover:underline">
          {isEs ? "Preguntas frecuentes del producto →" : "Product FAQ →"}
        </Link>
      </P>
    </div>
  );
}
