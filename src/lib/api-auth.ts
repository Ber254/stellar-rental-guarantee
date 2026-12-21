import { eq } from "drizzle-orm";

import { apiKeyMatches, apiKeyPrefix, hasScope } from "@/lib/api-keys";
import { db } from "@/lib/db";
import {
  apiKeys,
  partners,
  users,
  type ApiKey,
  type Partner,
  type User,
} from "@/lib/db/schema";
import {
  badRequest,
  forbidden,
  notFound,
  unauthorized,
} from "@/lib/services/errors";

export type AuthenticatedPartner = {
  key: ApiKey;
  partner: Partner;
};

/**
 * Authenticates a Safexy Core request from its `Authorization: Bearer` header.
 *
 * The lookup goes by the key **prefix** (public) and the secret is compared in
 * constant time against the stored SHA-256 digest — the key itself is never
 * stored or logged. A revoked key is rejected even when the secret is right,
 * and the scope check happens only after the key proved genuine, so probing for
 * scopes tells an attacker nothing about which keys exist.
 */
export async function authenticateApiKey(
  request: Request,
  scope: string,
): Promise<AuthenticatedPartner> {
  const header = request.headers.get("authorization") ?? "";
  const presented = header.startsWith("Bearer ")
    ? header.slice("Bearer ".length).trim()
    : "";
  if (!presented) throw unauthorized("Missing API key", "missingApiKey");

  const prefix = apiKeyPrefix(presented);
  if (!prefix) throw unauthorized("Invalid API key", "invalidApiKey");

  const [row] = await db
    .select({ key: apiKeys, partner: partners })
    .from(apiKeys)
    .innerJoin(partners, eq(apiKeys.partnerId, partners.id))
    .where(eq(apiKeys.keyPrefix, prefix))
    .limit(1);

  if (!row || row.key.revokedAt) {
    throw unauthorized("Invalid API key", "invalidApiKey");
  }
  if (!apiKeyMatches(presented, row.key.keyHash)) {
    throw unauthorized("Invalid API key", "invalidApiKey");
  }
  if (!hasScope(row.key.scopes ?? [], scope)) {
    throw forbidden(`This API key cannot ${scope}`, "insufficientScope");
  }

  return row;
}

/**
 * The end user a partner is acting for, from the `x-safexy-user-id` header.
 * Only users managed by the calling partner qualify: a key can never act as
 * another partner's user nor as a self-registered web user (security review
 * 2026-12-21, finding A2).
 */
export async function apiActor(request: Request, partner: Partner): Promise<User> {
  const userId = request.headers.get("x-safexy-user-id")?.trim();
  if (!userId) {
    throw badRequest("Missing x-safexy-user-id header", "invalidInput");
  }
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || user.partnerId !== partner.id) {
    throw notFound("No user with that id", "aliasNotFound");
  }
  return user;
}
