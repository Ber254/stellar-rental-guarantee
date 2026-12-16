import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Safexy Core authenticates partner backends with API keys.
 *
 * A key looks like `sfk_<prefix>_<secret>`: the **prefix** identifies the row so
 * a lookup does not have to scan every hash, and the **secret** is only ever
 * stored as a SHA-256 digest. The plaintext exists once, in the response that
 * creates it — nobody can read it back afterwards, not even us.
 */
const PREFIX_LENGTH = 12;

export type GeneratedApiKey = {
  /** The full key. Shown to the partner exactly once. */
  secret: string;
  /** Stored so keys can be listed and revoked without holding secrets. */
  prefix: string;
  /** SHA-256 of the full key, stored instead of the key itself. */
  hash: string;
};

export function generateApiKey(): GeneratedApiKey {
  // Sliced so the prefix is exactly PREFIX_LENGTH characters: the lookup regex
  // and the stored column both depend on that width.
  const prefix = randomBytes(16).toString("base64url").slice(0, PREFIX_LENGTH);
  const secret = randomBytes(32).toString("base64url");
  const full = `sfk_${prefix}_${secret}`;
  return { secret: full, prefix, hash: hashApiKey(full) };
}

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** Reads the lookup prefix out of a key, or `null` when it is malformed. */
export function apiKeyPrefix(key: string): string | null {
  const match = /^sfk_([A-Za-z0-9_-]{12})_/.exec(key);
  return match ? match[1] : null;
}

/**
 * Constant-time check of a presented key against the stored digest. Comparing
 * digests (not the keys themselves) keeps the timing independent of how much of
 * the key the caller guessed right.
 */
export function apiKeyMatches(key: string, storedHash: string): boolean {
  const presented = Buffer.from(hashApiKey(key), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return presented.length === stored.length && timingSafeEqual(presented, stored);
}

/** Scopes are plain strings; a key only does what its scopes allow. */
export function hasScope(scopes: readonly string[], scope: string): boolean {
  return scopes.includes("*") || scopes.includes(scope);
}
