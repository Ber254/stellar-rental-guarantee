import { rpc } from "@stellar/stellar-sdk";

import { serverEnv } from "@/lib/env";

export const networkConfig = () => ({
  network: serverEnv.stellarNetwork(),
  rpcUrl: serverEnv.stellarRpcUrl(),
  horizonUrl: serverEnv.stellarHorizonUrl(),
  networkPassphrase: serverEnv.networkPassphrase(),
  usdcContractId: serverEnv.usdcSacId(),
  guaranteeContractId: serverEnv.sorobanContractId(),
});

let cached: rpc.Server | undefined;

export function rpcServer(): rpc.Server {
  if (!cached) {
    cached = new rpc.Server(serverEnv.stellarRpcUrl());
  }
  return cached;
}

function explorerNetworkSegment(): "public" | "testnet" {
  const network = serverEnv.stellarNetwork().toLowerCase();
  return network === "public" || network === "mainnet" ? "public" : "testnet";
}

/**
 * Mainnet Horizon and explorer links, for pages that show **public mainnet
 * data** (the team wallet) while the app itself runs on testnet.
 */
export const MAINNET_HORIZON_URL = "https://horizon.stellar.org";

export function explorerTxUrl(hash: string, network?: "public" | "testnet"): string {
  return `https://stellar.expert/explorer/${network ?? explorerNetworkSegment()}/tx/${hash}`;
}

export function explorerAccountUrl(
  address: string,
  network?: "public" | "testnet",
): string {
  return `https://stellar.expert/explorer/${network ?? explorerNetworkSegment()}/account/${address}`;
}

export function explorerContractUrl(
  contractId: string,
  network?: "public" | "testnet",
): string {
  return `https://stellar.expert/explorer/${network ?? explorerNetworkSegment()}/contract/${contractId}`;
}

export function shortenAddress(address: string, size = 4): string {
  if (address.length <= size * 2 + 3) return address;
  return `${address.slice(0, size + 1)}…${address.slice(-size)}`;
}

type HorizonBalance = {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  balance: string;
};

export type AccountSnapshot = {
  exists: boolean;
  xlm: string;
  usdc: string | null;
  hasUsdcTrustline: boolean;
};

/**
 * Everything the app needs to tell a guarantor whether their wallet is ready to
 * fund a guarantee: account exists, USDC trustline, USDC balance and XLM for
 * network fees.
 */
export async function fetchAccountSnapshot(
  address: string,
  horizonUrl = serverEnv.stellarHorizonUrl(),
): Promise<AccountSnapshot> {
  try {
    const response = await fetch(
      `${horizonUrl}/accounts/${address}`,
      { cache: "no-store" },
    );
    if (!response.ok) {
      return { exists: false, xlm: "0", usdc: null, hasUsdcTrustline: false };
    }
    const data = (await response.json()) as { balances?: HorizonBalance[] };
    const balances = data.balances ?? [];
    const xlm = balances.find((b) => b.asset_type === "native")?.balance ?? "0";
    const issuer = serverEnv.usdcIssuer();
    const code = serverEnv.usdcCode();
    const entry = balances.find(
      (b) => b.asset_code === code && (!issuer || b.asset_issuer === issuer),
    );
    return {
      exists: true,
      xlm,
      usdc: entry?.balance ?? null,
      hasUsdcTrustline: Boolean(entry),
    };
  } catch {
    return { exists: false, xlm: "0", usdc: null, hasUsdcTrustline: false };
  }
}

/**
 * The USDC balance of a Stellar account, read straight from Horizon.
 * Returns null when there is no USDC issuer configured (demo mode), the
 * account does not exist yet on the network, or it never added the USDC
 * trustline — all of those are normal in testnet/demo, not errors to show.
 */
export async function fetchUsdcBalance(address: string): Promise<string | null> {
  const issuer = serverEnv.usdcIssuer();
  if (!issuer) return null;

  try {
    const response = await fetch(
      `${serverEnv.stellarHorizonUrl()}/accounts/${address}`,
      { cache: "no-store" },
    );
    if (!response.ok) return null;

    const data = (await response.json()) as { balances?: HorizonBalance[] };
    const code = serverEnv.usdcCode();
    const entry = (data.balances ?? []).find(
      (balance) => balance.asset_code === code && balance.asset_issuer === issuer,
    );
    return entry?.balance ?? null;
  } catch {
    return null;
  }
}

export type RecentPayment = {
  id: string;
  hash: string;
  at: string;
  direction: "in" | "out";
  counterparty: string;
  amount: string;
  asset: string;
};

/**
 * The last native-asset payments in and out of an account, straight from
 * Horizon. Used by the transparency page so a deposit can be pointed at: a
 * balance alone does not show *when* money arrived or *who* sent it.
 *
 * Returns `[]` when the account genuinely has no payments and `null` when the
 * read failed, so callers can tell an empty wallet from a broken read.
 */
export async function fetchRecentPayments(
  address: string,
  limit = 6,
  horizonUrl = serverEnv.stellarHorizonUrl(),
): Promise<RecentPayment[] | null> {
  try {
    const response = await fetch(
      `${horizonUrl}/accounts/${address}/payments?order=desc&limit=${limit}`,
      { cache: "no-store" },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      _embedded?: { records?: Record<string, unknown>[] };
    };
    return (data._embedded?.records ?? [])
      .filter((p) => p.type === "payment" || p.type === "create_account")
      .map((p) => {
        // A create_account record names `funder`/`account`, not `to`/`from`.
        const incoming =
          p.type === "create_account"
            ? String(p.account ?? "") === address
            : String(p.to ?? "") === address;
        const amount =
          p.type === "create_account" ? String(p.starting_balance ?? "0") : String(p.amount ?? "0");
        const counterparty =
          p.type === "create_account"
            ? String(incoming ? (p.funder ?? "") : (p.account ?? ""))
            : String(incoming ? (p.from ?? "") : (p.to ?? ""));
        return {
          id: String(p.id ?? ""),
          hash: String(p.transaction_hash ?? ""),
          at: String(p.created_at ?? ""),
          direction: incoming ? ("in" as const) : ("out" as const),
          counterparty,
          amount,
          asset: p.asset_type === "native" ? "XLM" : String(p.asset_code ?? "asset"),
        };
      });
  } catch {
    return null;
  }
}
