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
/** Bounded redirect chain per delivery attempt (each hop re-validated). */
export const WEBHOOK_MAX_REDIRECTS = 3;

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(32).toString("hex")}`;
}

/** Highest 32-bit value of an IPv4 literal, as a plain number. */
function parseIPv4(host: string): number | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return null;
  const octets = match.slice(1).map(Number);
  if (octets.some((octet) => octet > 255)) return null;
  return octets[0] * 2 ** 24 + octets[1] * 2 ** 16 + octets[2] * 2 ** 8 + octets[3];
}

/** IPv4 ranges a webhook may never target: loopback, RFC 1918, link-local
 * (cloud metadata lives at 169.254.169.254), carrier-grade NAT, benchmarking,
 * documentation ranges, multicast and everything reserved/broadcast. */
const PRIVATE_V4_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x00000000, 8], // 0.0.0.0/8   "this network"
  [0x0a000000, 8], // 10.0.0.0/8
  [0x64400000, 10], // 100.64.0.0/10  carrier-grade NAT
  [0x7f000000, 8], // 127.0.0.0/8 loopback
  [0xa9fe0000, 16], // 169.254.0.0/16 link-local / metadata
  [0xac100000, 12], // 172.16.0.0/12
  [0xc0000000, 24], // 192.0.0.0/24  IETF protocol assignments
  [0xc0000200, 24], // 192.0.2.0/24  TEST-NET-1
  [0xc0a80000, 16], // 192.168.0.0/16
  [0xc6120000, 15], // 198.18.0.0/15 benchmarking
  [0xc6336400, 24], // 198.51.100.0/24 TEST-NET-2
  [0xcb007100, 24], // 203.0.113.0/24 TEST-NET-3
  [0xe0000000, 4], // 224.0.0.0/4  multicast
  [0xf0000000, 4], // 240.0.0.0/4  reserved + broadcast
];

function isPrivateIPv4(value: number): boolean {
  return PRIVATE_V4_RANGES.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : 2 ** 32 - 2 ** (32 - bits);
    return (value & mask) === (base & mask);
  });
}

/** The 8 groups of an IPv6 literal, with embedded IPv4 already folded in. */
function parseIPv6(host: string): number[] | null {
  let text = host.toLowerCase().replace(/^\[/, "").replace(/\]$/, "");
  const zone = text.indexOf("%");
  if (zone !== -1) text = text.slice(0, zone);
  const lastColon = text.lastIndexOf(":");
  if (text.slice(lastColon + 1).includes(".")) {
    const v4 = parseIPv4(text.slice(lastColon + 1));
    if (v4 === null) return null;
    text = `${text.slice(0, lastColon)}:${((v4 >>> 16) & 0xffff).toString(16)}:${(v4 & 0xffff).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const expand = (part: string) => (part === "" ? [] : part.split(":"));
  const head = expand(halves[0] ?? "");
  const tail = halves.length === 2 ? expand(halves[1] ?? "") : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 2 ? fill < 0 : fill !== 0) return null;
  const groups = [
    ...head,
    ...(halves.length === 2 ? Array(fill).fill("0") : []),
    ...tail,
  ];
  const values = groups.map((group) =>
    /^[0-9a-f]{1,4}$/.test(group) ? parseInt(group, 16) : NaN,
  );
  return values.every(Number.isInteger) ? values : null;
}

/**
 * True for loopback, link-local, private, reserved and otherwise
 * non-routable targets, plus the names that resolve to them (`localhost`
 * and its subdomains, mDNS `.local`). A literal in any spelling counts —
 * the WHATWG parser already folds `2130706433`, `0x7f000001` and `127.1`
 * into `127.0.0.1`, and a trailing dot (`localhost.`) is stripped here.
 */
function isPrivateHost(rawHostname: string): boolean {
  const host = rawHostname.toLowerCase().replace(/\.+$/, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    return true;
  }
  const v4 = parseIPv4(host);
  if (v4 !== null) return isPrivateIPv4(v4);
  const groups = parseIPv6(host);
  if (!groups) return false;
  const [g0, g1, g2, , , g5, g6, g7] = groups;
  if (groups.every((group) => group === 0)) return true; // ::  unspecified
  if (groups.slice(0, 7).every((group) => group === 0) && g7 === 1) return true; // ::1
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g0 & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
  if ((g0 & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  // Embeddings of a private IPv4: ::ffff:a.b.c.d, ::a.b.c.d (deprecated),
  // 6to4 (2002::/16) and NAT64 (64:ff9b::/96).
  let embedded: number | null = null;
  if (g0 === 0x2002) embedded = g1 * 2 ** 16 + g2;
  else if ((g5 === 0xffff && groups.slice(0, 5).every((group) => group === 0)) ||
    groups.slice(0, 6).every((group) => group === 0) ||
    (g0 === 0x64 && g1 === 0xff9b && groups.slice(2, 6).every((group) => group === 0))) {
    embedded = g6 * 2 ** 16 + g7;
  }
  return embedded !== null && isPrivateIPv4(embedded);
}

/**
 * Webhook receivers are fetched from the server, so a hostile URL would be a
 * blind SSRF pivot into our infrastructure (security review 2026-12-21,
 * finding M2). Only public https endpoints qualify; plain http is allowed
 * exclusively for local receivers outside production (dev testing).
 */
export function assertSafeWebhookUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw badRequest("The webhook URL must be a valid URL", "invalidInput");
  }
  const local = isPrivateHost(url.hostname);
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
  contractId: string;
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
 * every partner on the platform. The lookup reads committed state through
 * `db` (never `executor`), so it fails closed: an unknown contract enqueues
 * nothing and the reads never throw the caller's transaction away.
 */
export async function enqueueWebhooks(
  contractId: string,
  kind: string,
  data: Record<string, string>,
  executor: Pick<typeof db, "insert"> = db,
): Promise<void> {
  const subscriptions = await db
    .select()
    .from(webhookSubscriptions)
    .where(eq(webhookSubscriptions.active, true));
  if (subscriptions.length === 0) return;

  const [contract] = await db
    .select({
      guarantorId: rentalContracts.guarantorId,
      landlordId: rentalContracts.landlordId,
    })
    .from(rentalContracts)
    .where(eq(rentalContracts.id, contractId));

  const partnerIds = new Set<string>();
  if (contract) {
    const partyIds = [contract.guarantorId, contract.landlordId].filter(
      (id): id is string => id !== null,
    );
    const parties = await db
      .select({ partnerId: users.partnerId })
      .from(users)
      .where(inArray(users.id, partyIds));
    for (const party of parties) {
      if (party.partnerId) partnerIds.add(party.partnerId);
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
 * POSTs a delivery, following at most `WEBHOOK_MAX_REDIRECTS` hops. Every hop
 * re-passes `assertSafeWebhookUrl`: `fetch` would otherwise follow a 3xx into
 * private infrastructure silently (DNS rebinding aside, a redirect is the
 * easiest way around a URL-only SSRF guard).
 */
async function fetchWebhook(url: string, init: RequestInit): Promise<Response> {
  let target = assertSafeWebhookUrl(url);
  for (let hop = 0; ; hop += 1) {
    const response = await fetch(target.toString(), { ...init, redirect: "manual" });
    const location =
      response.status >= 300 && response.status < 400
        ? response.headers.get("location")
        : null;
    if (!location) return response;
    if (hop >= WEBHOOK_MAX_REDIRECTS) return new Response("Too many redirects", { status: 508 });
    target = assertSafeWebhookUrl(new URL(location, target).toString());
  }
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
    const response = await fetchWebhook(subscription.url, {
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
