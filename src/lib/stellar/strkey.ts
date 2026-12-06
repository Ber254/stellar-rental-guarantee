import { StrKey } from "@stellar/stellar-sdk";

/**
 * Validates a Stellar account address **including its StrKey checksum**.
 *
 * The shape regex (`G[A-Z2-7]{55}`) only checks the alphabet and the length: a
 * mistyped address passes it and fails much later, when the transaction is
 * signed. Checking the checksum here turns that into a form error.
 */
export function isValidEd25519PublicKey(address: string): boolean {
  try {
    StrKey.decodeEd25519PublicKey(address);
    return true;
  } catch {
    return false;
  }
}
