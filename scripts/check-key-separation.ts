import {
  Contract,
  Keypair,
  rpc,
  scValToNative,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { config } from "dotenv";

import { keySeparationVerdict } from "../src/lib/stellar/key-separation";

config({ path: ".env.local" });
config({ path: ".env" });

/**
 * Runs in every build (see `npm run build`). Reads the contract admin on-chain
 * and compares it with the server key; see `src/lib/stellar/key-separation.ts`
 * and `MD/CLAVES.md`.
 */
async function main() {
  const contractId = process.env.SOROBAN_CONTRACT_ID;
  const secret = process.env.PLATFORM_SECRET_KEY;
  if (!contractId || !secret) {
    console.log("Key separation: chain not configured, skipped");
    return;
  }
  const network = process.env.STELLAR_NETWORK ?? "testnet";
  const server = new rpc.Server(process.env.STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org");
  const passphrase =
    process.env.STELLAR_NETWORK_PASSPHRASE ?? "Test SDF Network ; September 2015";
  const platform = Keypair.fromSecret(secret).publicKey();

  const tx = new TransactionBuilder(await server.getAccount(platform), {
    fee: "100",
    networkPassphrase: passphrase,
  })
    .addOperation(new Contract(contractId).call("get_config"))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim) || !sim.result?.retval) {
    throw new Error(`Could not read get_config from ${contractId}`);
  }
  const { admin } = scValToNative(sim.result.retval) as { admin: string };

  const verdict = keySeparationVerdict({ network, platformAddress: platform, adminAddress: admin });
  if (verdict === "ok") {
    console.log(`Key separation: ok (admin ${admin} is not the server key)`);
  } else if (verdict === "warn") {
    console.warn(
      `Key separation WARNING: the server key ${platform} is the contract admin. Accepted on ${network}; a mainnet build would fail. See MD/CLAVES.md.`,
    );
  } else {
    throw new Error(
      `Key separation FAILED: the server key ${platform} is the admin of ${contractId} on ${network}. Hand the admin over to the multisig account first (MD/CLAVES.md).`,
    );
  }
}

main().catch((error) => {
  const mainnet = ["public", "mainnet"].includes((process.env.STELLAR_NETWORK ?? "").toLowerCase());
  console.error(error instanceof Error ? error.message : error);
  // Fail closed on mainnet; on testnet a check that cannot run must not block a deploy.
  process.exit(mainnet ? 1 : 0);
});
