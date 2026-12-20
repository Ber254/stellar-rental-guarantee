/**
 * Continúa el lanzamiento en mainnet: propose_settlement, accept_settlement y
 * execute_settlement sobre una garantía existente.
 *
 *   $env:GUARANTOR_SECRET="S..." ; $env:LANDLORD_SECRET="S..."
 *   npx tsx scripts/mainnet-finish.ts <contractId> <guarantorUserId> <landlordUserId> [baseUrl] [apiKey]
 */
import { readFileSync, writeFileSync } from "node:fs";

import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const [contractId, guarantorId, landlordId] = process.argv.slice(2, 5);
const baseUrl = process.argv[5] ?? "https://rental-guarantee-stellar.vercel.app";
const apiKey = process.argv[6] ?? "";
const passphrase = "Public Global Stellar Network ; September 2015";

const guarantor = Keypair.fromSecret(process.env.GUARANTOR_SECRET ?? "");
const landlord = Keypair.fromSecret(process.env.LANDLORD_SECRET ?? "");

type Outcome = { mode: string; step: string; txHash?: string | null; xdr?: string };

async function call(path: string, options: { body?: unknown; actorId?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  if (options.actorId) headers["x-safexy-user-id"] = options.actorId;
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new Error(`POST ${path} -> ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

async function step(name: string, fn: string, actorId: string, keypair: Keypair, body: Record<string, unknown> = {}) {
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
  const movements = [];
  movements.push(await step("propose", "propose_settlement", landlordId, landlord, { propose: { toGuarantor: "0.9", toLandlord: "0" } }));
  console.log(`3. propose_settlement    ${movements[0].txHash}`);
  movements.push(await step("accept", "accept_settlement", guarantorId, guarantor));
  console.log(`4. accept_settlement     ${movements[1].txHash}`);
  movements.push(await step("execute", "execute_settlement", guarantorId, guarantor));
  console.log(`5. execute_settlement    ${movements[2].txHash}`);

  // Actualiza la evidencia con los tres hashes nuevos.
  const file = "MD/MAINNET_LAUNCH_EVIDENCE.md";
  let md = readFileSync(file, "utf8");
  md = md.replace(
    "| Función del contrato | Transacción | Explorador |",
    "| Función del contrato | Transacción | Explorador |",
  );
  const rows = movements
    .map((m) => `| \`${m.fn}\` | \`${m.txHash}\` | [stellar.expert](https://stellar.expert/explorer/public/tx/${m.txHash}) |`)
    .join("\n");
  md += (md.endsWith("\n") ? "" : "\n") + rows + "\n";
  writeFileSync(file, md);
  console.log("Evidencia actualizada.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
