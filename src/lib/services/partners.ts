import { and, eq, isNull } from "drizzle-orm";

import { generateApiKey } from "@/lib/api-keys";
import { db } from "@/lib/db";
import {
  apiKeys,
  partners,
  webhookSubscriptions,
  type ApiKey,
  type Partner,
  type WebhookSubscription,
} from "@/lib/db/schema";
import { badRequest, notFound } from "@/lib/services/errors";
import { cancelPendingDeliveries, generateWebhookSecret } from "@/lib/services/webhooks";

/**
 * Platform-side administration of Safexy Core partners: API keys are issued
 * here (the secret is returned once and never stored in clear) and webhook
 * subscriptions are created per partner with their own signing secret.
 */

export const SCOPE_VOCABULARY = [
  "users:read",
  "users:write",
  "guarantees:read",
  "guarantees:write",
  "webhooks:read",
  "webhooks:write",
] as const;

export function validateScopes(scopes: string[]): void {
  for (const scope of scopes) {
    if (scope === "*") continue;
    if (!(SCOPE_VOCABULARY as readonly string[]).includes(scope)) {
      throw badRequest(`Unknown scope: ${scope}`, "invalidInput");
    }
  }
}

/** Creates the partner when it does not exist yet, then issues its key. */
export async function issueApiKey(input: {
  partnerName: string;
  keyName: string;
  scopes: string[];
}): Promise<{ partner: Partner; key: ApiKey; secret: string }> {
  if (!input.partnerName.trim()) {
    throw badRequest("The partner needs a name", "invalidInput");
  }
  validateScopes(input.scopes);

  let [partner] = await db
    .select()
    .from(partners)
    .where(eq(partners.name, input.partnerName));
  if (!partner) {
    [partner] = await db.insert(partners).values({ name: input.partnerName }).returning();
  }

  const generated = generateApiKey();
  const [key] = await db
    .insert(apiKeys)
    .values({
      partnerId: partner.id,
      name: input.keyName,
      keyPrefix: generated.prefix,
      keyHash: generated.hash,
      scopes: input.scopes,
    })
    .returning();

  return { partner, key, secret: generated.secret };
}

/** Keys are listed by prefix and scope; the secret never leaves issuance. */
export async function listApiKeys(partnerId: string): Promise<ApiKey[]> {
  return db.select().from(apiKeys).where(eq(apiKeys.partnerId, partnerId));
}

export async function revokeApiKey(keyId: string): Promise<void> {
  const [updated] = await db
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiKeys.id, keyId), isNull(apiKeys.revokedAt)))
    .returning();
  if (!updated) throw notFound("No active API key with that id", "invalidApiKey");
}

export async function createWebhookSubscription(input: {
  partnerId: string;
  url: string;
  events: string[];
}): Promise<{ subscription: WebhookSubscription; secret: string }> {
  const url = input.url.trim();
  if (!/^https?:\/\//.test(url)) {
    throw badRequest("The webhook URL must be http(s)", "invalidInput");
  }
  const secret = generateWebhookSecret();
  const [subscription] = await db
    .insert(webhookSubscriptions)
    .values({
      partnerId: input.partnerId,
      url,
      secret,
      events: input.events,
    })
    .returning();
  return { subscription, secret };
}

/** The secret is only shown at creation; listing never returns it. */
export async function listWebhookSubscriptions(
  partnerId: string,
): Promise<Omit<WebhookSubscription, "secret">[]> {
  const rows = await db
    .select()
    .from(webhookSubscriptions)
    .where(eq(webhookSubscriptions.partnerId, partnerId));
  // The secret is dropped on purpose: it is only shown at creation.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return rows.map(({ secret, ...rest }) => rest);
}

/**
 * Deactivating (not deleting) keeps the delivery log intact: an audit of what
 * a partner received must survive the subscription itself.
 */
export async function deactivateWebhookSubscription(
  partnerId: string,
  subscriptionId: string,
): Promise<void> {
  const [updated] = await db
    .update(webhookSubscriptions)
    .set({ active: false })
    .where(
      and(
        eq(webhookSubscriptions.id, subscriptionId),
        eq(webhookSubscriptions.partnerId, partnerId),
      ),
    )
    .returning();
  if (!updated) throw notFound("No webhook subscription with that id", "invalidInput");
  await cancelPendingDeliveries(subscriptionId);
}
