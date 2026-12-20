/**
 * Ship It — Misión especial "Lanza en mainnet" (+150).
 *
 *   npx tsx scripts/mainnet-launch.ts [baseUrl] [apiKey]
 *
 * Runs the five functions the Safexy frontend calls against the MAINNET
 * contract, through the app's own API (`/api/v1`, two-phase wallet signing):
 *
 *   1. create_guarantee        — UI: "Registrar escrow"
 *   2. fund_guarantee          — UI: "Depositar y bloquear"
 *   3. propose_settlement      — UI: "Solicitar devolución"
 *   4. accept_settlement       — UI: "Aceptar" (la contraparte)
 *   5. execute_settlement      — UI: "Ejecutar liquidación" (firmada por la plataforma)
 *
 * Prints the transaction hashes and writes MD/MAINNET_LAUNCH_EVIDENCE.md.
 */
import { writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const baseUrl = process.argv[2] ?? "https://rental-guarantee-stellar.vercel.app";
const apiKey = process.argv[3] ?? "";
const passphrase = "Public Global Stellar Network ; September 2015";

// The two signing wallets are passed in via env (never committed):
//   $env:GUARANTOR_SECRET="S..." ; $env:LANDLORD_SECRET="S..." ; npx tsx scripts/mainnet-launch.ts
const GUARANTOR_SECRET = process.env.GUARANTOR_SECRET ?? "";
const LANDLORD_SECRET = process.env.LANDLORD_SECRET ?? "";
if (!GUARANTOR_SECRET || !LANDLORD_SECRET) {
  console.error("Set GUARANTOR_SECRET and LANDLORD_SECRET in the environment.");
  process.exit(1);
}
const guarantor = Keypair.fromSecret(GUARANTOR_SECRET);
const landlord = Keypair.fromSecret(LANDLORD_SECRET);

type Outcome = { mode: string; step: string; txHash?: string | null; simulated?: boolean; xdr?: string };
type Movement = { fn: string; step: string; txHash: string | null };

async function call(path: string, options: { method?: string; body?: unknown; actorId?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  if (options.actorId) headers["x-safexy-user-id"] = options.actorId;
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "POST",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(`${options.method ?? "POST"} ${path} -> ${response.status}: ${JSON.stringify(payload)}`);
  }
  return payload;
}

async function step(
  contractId: string,
  name: string,
  fn: string,
  actorId: string,
  keypair: Keypair,
  body: Record<string, unknown> = {},
): Promise<Movement> {
  const first = (await call(`/api/v1/guarantees/${contractId}/steps/${name}`, { body, actorId }).then((p) => p.outcome)) as Outcome;
  if (first.mode === "done") return { fn, step: name, txHash: first.txHash ?? null };

  const tx = TransactionBuilder.fromXDR(first.xdr!, passphrase);
  tx.sign(keypair);
  const second = (await call(`/api/v1/guarantees/${contractId}/steps/${name}`, {
    body: { ...body, signedXdr: tx.toXDR() },
    actorId,
  }).then((p) => p.outcome)) as Outcome;
  return { fn, step: name, txHash: second.txHash ?? null };
}

async function main() {
  const suffix = randomBytes(3).toString("hex");
  const guarantorAlias = `ana.mainnet.${suffix}`;
  const landlordAlias = `beto.mainnet.${suffix}`;

  console.log("== registro de usuarios (API de partners) ==");
  const g = (await call("/api/v1/users", {
    body: { alias: guarantorAlias, name: "Ana", lastName: "Mainnet", wallet: guarantor.publicKey() },
  }).then((p) => p.user)) as { id: string };
  const l = (await call("/api/v1/users", {
    body: { alias: landlordAlias, name: "Beto", lastName: "Mainnet", wallet: landlord.publicKey() },
  }).then((p) => p.user)) as { id: string };
  console.log(`guarantor ${g.id} (${guarantor.publicKey()})`);
  console.log(`landlord  ${l.id} (${landlord.publicKey()})`);

  console.log("\n== 1. create_guarantee — solicitud de garantía (0,9 USDC) ==");
  const created = (await call("/api/v1/guarantees", {
    body: {
      landlordAlias,
      guarantorWallet: guarantor.publicKey(),
      guaranteeAmount: "0.9",
      startDate: "2026-12-01",
      endDate: "2027-11-30",
    },
    actorId: g.id,
  }).then((p) => p.contract)) as { id: string; reference: string };
  console.log(`garantía ${created.reference} (${created.id})`);

  await call(`/api/v1/guarantees/${created.id}/accept`, { actorId: l.id });
  console.log("aceptada por la locadora");

  const movements: Movement[] = [];
  movements.push(await step(created.id, "create", "create_guarantee", g.id, guarantor));
  console.log(`1. create_guarantee      ${movements[0].txHash}`);

  console.log("\n== 2. fund_guarantee — fondeo y bloqueo del USDC ==");
  movements.push(await step(created.id, "fund", "fund_guarantee", g.id, guarantor));
  console.log(`2. fund_guarantee        ${movements[1].txHash}`);

  console.log("\n== 3. propose_settlement — propuesta de devolución total ==");
  movements.push(
    await step(created.id, "propose", "propose_settlement", l.id, landlord, {
      propose: { toGuarantor: "0.9", toLandlord: "0" },
    }),
  );
  console.log(`3. propose_settlement    ${movements[2].txHash}`);

  console.log("\n== 4. accept_settlement — aceptación del garante ==");
  movements.push(await step(created.id, "accept", "accept_settlement", g.id, guarantor));
  console.log(`4. accept_settlement     ${movements[3].txHash}`);

  console.log("\n== 5. execute_settlement — liquidación (firmada por la plataforma) ==");
  movements.push(await step(created.id, "execute", "execute_settlement", g.id, guarantor));
  console.log(`5. execute_settlement    ${movements[4].txHash}`);

  const lines = movements.map(
    (m) => `| \`${m.fn}\` | \`${m.txHash}\` | [stellar.expert](https://stellar.expert/explorer/public/tx/${m.txHash}) |`,
  );
  writeFileSync(
    "MD/MAINNET_LAUNCH_EVIDENCE.md",
    [
      "# Lanzamiento en mainnet — las 5 funciones del frontend",
      "",
      `Corrida: ${new Date().toISOString()} · App: ${baseUrl}`,
      "",
      "Garantía de prueba sobre el contrato **`CARWRU344CX4QVLWH4JGJH4CTYCG2EOPFHMR3F525IBO3XWFQINXA67Y`**",
      `(${created.reference}), ejecutada **a través de la API de la app** con la firma en`,
      "dos fases de la wallet del usuario, tal como la usa el frontend.",
      "",
      "| Función del contrato | Transacción | Explorador |",
      "| --- | --- | --- |",
      ...lines,
      "",
    ].join("\n"),
  );
  console.log("\nEvidencia escrita en MD/MAINNET_LAUNCH_EVIDENCE.md");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
