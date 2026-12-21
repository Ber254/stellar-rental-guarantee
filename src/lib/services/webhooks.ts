import { createHmac, randomBytes } from "node:crypto";

import { and, asc, eq, inArray, lte } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  rentalContracts,
  users,
  webhookDeliveries,
  webhookSubscriptions,
  type WebhookDelivery,
  type WebhookSubscription,
} from "@/lib/db/schema";
import { badRequest } from "@/lib/services/errors";

/**
 * Per-partner signed webhooks for every guarantee state transition.
 *
 * Each subscription has its own secret and receives the events it subscribed
 * to (all of them when `events` is empty). Deliveries are recorded first and
 * sent after, so a failed send is retried by the cron with backoff instead of
 * being dropped. The signature is `t=<unix>,v1=<hmac-sha256 of "t.body">`,
 * so a receiver can reject replays and verify the payload came from this
 * deployment and not from anyone who guessed its URL.
 */
export const WEBHOOK_MAX_ATTEMPTS = 6;
/** Minutes before retry n (0-indexed); after the last one the delivery fails. */
export const WEBHOOK_BACKOFF_MINUTES = [1, 5, 30, 120, 360, 1440];

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(32).toString("hex")}`;
}

const PRIVATE_HOST =
  /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[?::1\]?|\[?fc[0-9a-f]{2}:)$/i;

/**
 * Webhook receivers are fetched from the server, so a hostile URL would be a
 * blind SSRF pivot into our infrastructure (security review 2026-12-21,
 * finding M2). Only public https endpoints qualify; plain http is allowed
 * exclusively for localhost receivers outside production (dev testing).
 */
export function assertSafeWebhookUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw badRequest("The webhook URL must be a valid URL", "invalidInput");
  }
  const local = PRIVATE_HOST.test(url.hostname);
  if (local && process.env.NODE_ENV === "production") {
    throw badRequest("The webhook URL must point to a public host", "invalidInput");
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw badRequest("The webhook URL must use https", "invalidInput");
  }
  return url;
}

/** The raw HMAC for a body at a given timestamp. */
export function webhookMac(secret: string, body: string, timestamp: number): string {
  return createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
}

/** Signs a delivery body; the receiver compares against its own computation. */
export function signWebhook(secret: string, body: string, timestamp: number): string {
  return `t=${timestamp},v1=${webhookMac(secret, body, timestamp)}`;
}

/** Verifies a signature the way a receiver would; used by tests and docs. */
export function verifyWebhookSignature(
  secret: string,
  body: string,
  header: string,
  toleranceSeconds = 300,
  now = Math.floor(Date.now() / 1000),
): boolean {
  const match = header.match(/^t=(\d+),v1=([0-9a-f]+)$/);
  if (!match) return false;
  const [, t, v1] = match;
  const expected = webhookMac(secret, body, Number(t));
  if (v1.length !== expected.length) return false;
  // Constant-time-ish compare without extra dependencies.
  let diff = 0;
  for (let i = 0; i < v1.length; i += 1) {
    diff |= v1.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0 && Math.abs(now - Number(t)) <= toleranceSeconds;
}

function subscriptionMatches(
  subscription: Pick<WebhookSubscription, "events">,
  kind: string,
): boolean {
  return (subscription.events ?? []).length === 0 || (subscription.events ?? []).includes(kind);
}

export type WebhookPayload = {
  id: string;
  event: string;
  createdAt: string;
  contractId: string | null;
  data: Record<string, string>;
};

/**
 * Records one delivery per subscribed partner for a state transition. The
 * inserts go through `executor` so they commit atomically with the state
 * change that caused them; sending is attempted right after and retried by
 * `processPendingDeliveries`.
 *
 * Tenancy (security review 2026-12-21, finding M1): an event only goes to the
 * subscriptions of the partners that own the contract's parties — never to
 * every partner on the platform.
 */
export async function enqueueWebhooks(
  contractId: string | null,
  kind: string,
  data: Record<string, string>,
  executor: Pick<typeof db, "insert"> = db,
): Promise<void> {
  const subscriptions = await db
    .select()
    .from(webhookSubscriptions)
    .where(eq(webhookSubscriptions.active, true));
  if (subscriptions.length === 0) return;

  const partnerIds = new Set<string>();
  if (contractId) {
    const [contract] = await db
      .select()
      .from(rentalContracts)
      .where(eq(rentalContracts.id, contractId));
    if (contract) {
      const parties = await db
        .select({ partnerId: users.partnerId })
        .from(users)
        .where(inArray(users.id, [contract.guarantorId, contract.landlordId]));
      for (const party of parties) {
        if (party.partnerId) partnerIds.add(party.partnerId);
      }
    }
  }

  const matching = subscriptions.filter(
    (s) => subscriptionMatches(s, kind) && partnerIds.has(s.partnerId),
  );
  if (matching.length === 0) return;

  const createdAt = new Date().toISOString();
  const rows = matching.map((subscription) => {
    const payload: WebhookPayload = {
      id: randomBytes(16).toString("hex"),
      event: kind,
      createdAt,
      contractId,
      data,
    };
    return {
      subscriptionId: subscription.id,
      contractId,
      kind,
      payload,
      // The first attempt is immediate; if it is lost, the queue picks the
      // row up a minute later. The grace also keeps the sweep from racing the
      // in-flight first attempt and sending the event twice.
      nextAttemptAt: new Date(Date.now() + 60_000),
    };
  });

  const inserted = await executor.insert(webhookDeliveries).values(rows).returning();

  // Fire-and-forget the first attempt; failures land in the retry queue. The
  // same call sweeps retries that came due, so deliveries move even on plans
  // where the cron cannot run every few minutes.
  const byId = new Map(matching.map((s) => [s.id, s]));
  for (const delivery of inserted) {
    const subscription = byId.get(delivery.subscriptionId);
    if (subscription) void attemptDelivery(delivery, subscription).catch(() => {});
  }
  void processPendingDeliveries().catch(() => {});
}

/**
 * Sends one delivery. On 2xx it is marked delivered; on anything else it is
 * rescheduled with backoff until `WEBHOOK_MAX_ATTEMPTS`, then marked failed.
 */
export async function attemptDelivery(
  delivery: WebhookDelivery,
  subscription: WebhookSubscription,
): Promise<void> {
  const body = JSON.stringify(delivery.payload);
  const timestamp = Math.floor(Date.now() / 1000);
  try {
    const response = await fetch(subscription.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-safexy-event": delivery.kind,
        "x-safexy-delivery": delivery.id,
        "x-safexy-signature": signWebhook(subscription.secret, body, timestamp),
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      await db
        .update(webhookDeliveries)
        .set({
          status: "DELIVERED",
          attempts: delivery.attempts + 1,
          deliveredAt: new Date(),
          lastError: null,
        })
        .where(eq(webhookDeliveries.id, delivery.id));
      return;
    }
    await scheduleRetry(delivery, `HTTP ${response.status}`);
  } catch (error) {
    await scheduleRetry(
      delivery,
      error instanceof Error ? error.message : "delivery failed",
    );
  }
}

async function scheduleRetry(delivery: WebhookDelivery, reason: string) {
  const attempts = delivery.attempts + 1;
  const giveUp = attempts >= WEBHOOK_MAX_ATTEMPTS;
  const delayMinutes = WEBHOOK_BACKOFF_MINUTES[
    Math.min(attempts - 1, WEBHOOK_BACKOFF_MINUTES.length - 1)
  ];
  await db
    .update(webhookDeliveries)
    .set({
      status: giveUp ? "FAILED" : "PENDING",
      attempts,
      lastError: reason.slice(0, 500),
      nextAttemptAt: new Date(Date.now() + delayMinutes * 60_000),
    })
    .where(eq(webhookDeliveries.id, delivery.id));
}

/**
 * Picks up every due pending delivery and retries it. This is what the cron
 * (`/api/cron/webhooks`) runs: a webhook is never dropped just because the
 * receiver was down when the event happened.
 */
export async function processPendingDeliveries(
  limit = 25,
): Promise<{ attempted: number; delivered: number; failed: number }> {
  const due = await db
    .select({ delivery: webhookDeliveries, subscription: webhookSubscriptions })
    .from(webhookDeliveries)
    .innerJoin(
      webhookSubscriptions,
      eq(webhookDeliveries.subscriptionId, webhookSubscriptions.id),
    )
    .where(
      and(
        eq(webhookDeliveries.status, "PENDING"),
        lte(webhookDeliveries.nextAttemptAt, new Date()),
        eq(webhookSubscriptions.active, true),
      ),
    )
    .orderBy(asc(webhookDeliveries.nextAttemptAt))
    .limit(limit);

  let delivered = 0;
  let failed = 0;
  for (const { delivery, subscription } of due) {
    await attemptDelivery(delivery, subscription);
    const [after] = await db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.id, delivery.id));
    if (after?.status === "DELIVERED") delivered += 1;
    else if (after?.status === "FAILED") failed += 1;
  }
  return { attempted: due.length, delivered, failed };
}

/** Drops pending deliveries of a deactivated subscription (called on revoke). */
export async function cancelPendingDeliveries(subscriptionId: string) {
  await db
    .update(webhookDeliveries)
    .set({ status: "FAILED", lastError: "subscription deactivated" })
    .where(
      and(
        eq(webhookDeliveries.subscriptionId, subscriptionId),
        eq(webhookDeliveries.status, "PENDING"),
      ),
    );
}
