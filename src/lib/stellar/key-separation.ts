/**
 * The server's hot key (PLATFORM_SECRET_KEY) pays fees and submits agreed
 * payouts. It must not also be the contract admin, which can redirect the fee
 * treasury and raise the fee: a leaked server key would then reach every
 * future return. On mainnet that is a hard failure; on testnet a warning.
 */
export type KeySeparationVerdict = "ok" | "warn" | "fail";

export function isMainnet(network: string): boolean {
  const value = network.toLowerCase();
  return value === "public" || value === "mainnet";
}

export function keySeparationVerdict(input: {
  network: string;
  platformAddress: string;
  adminAddress: string;
}): KeySeparationVerdict {
  if (input.platformAddress !== input.adminAddress) return "ok";
  return isMainnet(input.network) ? "fail" : "warn";
}
