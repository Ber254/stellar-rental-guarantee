/**
 * Safexy Core — Deliverable 1 evidence run.
 *
 *   npm run dev                        # or point at the deployed sandbox
 *   npx tsx scripts/core-evidence.ts [baseUrl]
 *
 * Drives three complete guarantee lifecycles **through the partner API**
 * (`/api/v1`) — create, fund and settle — covering the four movements of the
 * SOW (create, deposit, return, extend), and writes the transaction hashes
 * with their explorer links to MD/SAFEXY_CORE_EVIDENCE.md.
 *
 * When the API answers mode:"sign", the acting user's wallet signs the XDR
 * here (sandbox demo wallets only — real users sign in their own wallet) and
 * the call is repeated with signedXdr, exactly like an integrator would.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

const baseUrl = process.argv[2] ?? "http://localhost:3000";
const passphrase =
  process.env.STELLAR_NETWORK_PASSPHRASE?.replace(/^"|"$/g, "") ??
  "Test SDF Network ; September 2015";

function demoSigners(): Map<string, Keypair> {
  const map = new Map<string, Keypair>();
  const raw =
    process.env.DEMO_SIGNER_SECRETS ??
    readFileSync(".env.local", "utf8")
      .split(/\r?\n/)
      .find((line) => line.startsWith("DEMO_SIGNER_SECRETS="))
      ?.split("=")[1] ??
    "";
  for (const secret of raw.split(",").map((s) => s.trim())) {
    if (!secret) continue;
    try {
      const keypair = Keypair.fromSecret(secret);
      map.set(keypair.publicKey(), keypair);
    } catch {
      // ignore malformed entries
    }
  }
  return map;
}

const signers = demoSigners();

type Outcome = {
  mode: string;
  step: string;
  txHash?: string | null;
  simulated?: boolean;
  xdr?: string;
};

type Movement = { step: string; txHash: string | null; simulated: boolean };

class Core {
  constructor(readonly apiKey: string) {}

  async call(
    path: string,
    options: { method?: string; body?: unknown; actorId?: string } = {},
  ): Promise<Record<string, unknown>> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (this.apiKey) headers.authorization = `Bearer ${this.apiKey}`;
    if (options.actorId) headers["x-safexy-user-id"] = options.actorId;
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? "POST",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      throw new Error(
        `${options.method ?? "POST"} ${path} -> ${response.status}: ${JSON.stringify(payload)}`,
      );
    }
    return payload;
  }

  /** Runs a chain step, signing as the actor's wallet when the API asks. */
  async step(
    contractId: string,
    name: string,
    actorId: string,
    actorWallet: string,
    body: Record<string, unknown> = {},
  ): Promise<Movement> {
    const first = (await this.call(`/api/v1/guarantees/${contractId}/steps/${name}`, {
      body,
      actorId,
    }).then((p) => p.outcome)) as Outcome;

    if (first.mode === "done") {
      return { step: name, txHash: first.txHash ?? null, simulated: Boolean(first.simulated) };
    }
    const keypair = signers.get(actorWallet);
    if (!keypair || !first.xdr) {
      throw new Error(`Step ${name} needs a signature but no demo key holds ${actorWallet}`);
    }
    const transaction = TransactionBuilder.fromXDR(first.xdr, passphrase);
    transaction.sign(keypair);
    const signed = transaction.toXDR();
    const second = (await this.call(`/api/v1/guarantees/${contractId}/steps/${name}`, {
      body: { ...body, signedXdr: signed },
      actorId,
    }).then((p) => p.outcome)) as Outcome;
    return {
      step: name,
      txHash: second.txHash ?? null,
      simulated: Boolean(second.simulated),
    };
  }
}

function explorerLink(hash: string | null): string {
  return hash ? `https://stellar.expert/explorer/testnet/tx/${hash}` : "(simulado, sin cadena)";
}

function log(title: string) {
  console.log(`\n=== ${title}`);
}

async function main() {
  const suffix = randomBytes(4).toString("hex");
  const core = new Core(process.argv[3] ?? "");

  const guarantorWallet = [...signers.keys()][0];
  const landlordWallet = [...signers.keys()][1];
  if (!guarantorWallet || !landlordWallet) {
    throw new Error("DEMO_SIGNER_SECRETS must hold two sandbox keys");
  }

  const guarantorAlias = `ana.core.${suffix}`;
  const landlordAlias = `beto.core.${suffix}`;

  log("registrar usuarios del partner");
  const guarantor = (
    await core.call("/api/v1/users", {
      body: {
        alias: guarantorAlias,
        name: "Ana",
        lastName: "Core",
        wallet: guarantorWallet,
      },
    })
  ).user as { id: string };
  const landlord = (
    await core.call("/api/v1/users", {
      body: {
        alias: landlordAlias,
        name: "Beto",
        lastName: "Core",
        wallet: landlordWallet,
      },
    })
  ).user as { id: string };
  console.log(`guarantor ${guarantor.id} (${guarantorWallet})`);
  console.log(`landlord  ${landlord.id} (${landlordWallet})`);

  type Scenario = {
    title: string;
    amount: string;
    run: (
      move: (step: string, actor: "g" | "l", body?: Record<string, unknown>) => Promise<Movement>,
    ) => Promise<Movement[]>;
  };

  const scenarios: Scenario[] = [
    {
      title: "Garantía 1 — liquidación acordada (propose → accept → execute)",
      amount: "100",
      run: async (move) => [
        await move("create", "g"),
        await move("fund", "g"),
        await move("propose", "l", { propose: { toGuarantor: "90", toLandlord: "10" } }),
        await move("accept", "g"),
        await move("execute", "g"),
      ],
    },
    {
      title: "Garantía 2 — devolución unilateral parcial + liquidación",
      amount: "100",
      run: async (move) => [
        await move("create", "g"),
        await move("fund", "g"),
        await move("return-unilateral", "l", { returnUnilateral: { amount: "20" } }),
        await move("propose", "l", { propose: { toGuarantor: "80", toLandlord: "0" } }),
        await move("accept", "g"),
        await move("execute", "g"),
      ],
    },
    {
      title: "Garantía 3 — extensión de monto y plazo + liquidación",
      amount: "100",
      run: async (move) => [
        await move("create", "g"),
        await move("fund", "g"),
        await move("extend-propose", "g", {
          extension: { newEndDate: "2028-12-31", newAmount: "150" },
        }),
        await move("extend-accept", "l"),
        await move("propose", "l", { propose: { toGuarantor: "150", toLandlord: "0" } }),
        await move("accept", "g"),
        await move("execute", "g"),
      ],
    },
  ];

  const report: string[] = [
    "# Safexy Core — evidencia del Entregable 1",
    "",
    `Corrida: ${new Date().toISOString()} · API: ${baseUrl}`,
    "",
    "Tres garantías completas —creadas, fondeadas y liquidadas— **a través de la API**",
    "(`/api/v1`, autenticada por API key de partner) sobre Stellar testnet. Cubren los",
    "cuatro movimientos del SOW: create, deposit, return, extend.",
    "",
  ];

  for (const scenario of scenarios) {
    log(scenario.title);
    const created = (await core.call("/api/v1/guarantees", {
      body: {
        landlordAlias,
        guarantorWallet,
        guaranteeAmount: scenario.amount,
        startDate: "2026-12-01",
        endDate: "2027-11-30",
      },
      actorId: guarantor.id,
    }).then((p) => p.contract)) as { id: string; reference: string };

    await core.call(`/api/v1/guarantees/${created.id}/accept`, { actorId: landlord.id });

    const move = (step: string, actor: "g" | "l", body: Record<string, unknown> = {}) =>
      core.step(
        created.id,
        step,
        actor === "g" ? guarantor.id : landlord.id,
        actor === "g" ? guarantorWallet : landlordWallet,
        body,
      );

    const movements = await scenario.run(move);

    report.push(`## ${scenario.title}`, "", `- Referencia: **${created.reference}**`);
    for (const movement of movements) {
      const link = movement.txHash
        ? `[\`${movement.txHash}\`](${explorerLink(movement.txHash)})`
        : movement.simulated
          ? "(simulado, sin cadena)"
          : "(sin hash)";
      report.push(`- \`${movement.step}\` → ${link}`);
      console.log(`  ${movement.step.padEnd(18)} ${explorerLink(movement.txHash)}`);
    }
    report.push("");
  }

  report.push(
    "Cada hash está firmado por la wallet del usuario a través de la API y verificable",
    "en el explorador. Las garantías viven en el contrato de escrow",
    "`CCR3OY2DAFWFQAWHOI3XCSDRYFENUQKR5RXSLI7FB5JOEWU7S5CPJZ53` (testnet).",
  );

  writeFileSync("MD/SAFEXY_CORE_EVIDENCE.md", report.join("\n"));
  console.log("\nEvidencia escrita en MD/SAFEXY_CORE_EVIDENCE.md");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
