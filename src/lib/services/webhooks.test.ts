import { config } from "dotenv";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

config({ path: ".env.local" });
config({ path: ".env" });

// Imported after the env is loaded: `@/lib/db` requires DATABASE_URL and ESM
// imports would otherwise run before `config()` above.
const {
  assertSafeWebhookUrl,
  generateWebhookSecret,
  signWebhook,
  verifyWebhookSignature,
  WEBHOOK_MAX_ATTEMPTS,
} = await import("./webhooks");

let dbAvailable = true;
let db: (typeof import("@/lib/db"))["db"];
let schema: typeof import("@/lib/db/schema");
let webhooks: typeof import("./webhooks");

try {
  ({ db } = await import("@/lib/db"));
  schema = await import("@/lib/db/schema");
  webhooks = await import("./webhooks");
  await db.select().from(schema.webhookSubscriptions).limit(1);
} catch {
  dbAvailable = false;
}

describe("webhook signatures", () => {
  it("signs and verifies a body with the t=,v1= scheme", () => {
    const secret = generateWebhookSecret();
    const body = JSON.stringify({ event: "GUARANTEE_FUNDED" });
    const now = Math.floor(Date.now() / 1000);
    const header = signWebhook(secret, body, now);
    expect(header).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(verifyWebhookSignature(secret, body, header, 300, now)).toBe(true);
  });

  it("rejects a tampered body", () => {
    const secret = generateWebhookSecret();
    const now = Math.floor(Date.now() / 1000);
    const header = signWebhook(secret, "original", now);
    expect(verifyWebhookSignature(secret, "tampered", header, 300, now)).toBe(false);
  });

  it("rejects the wrong secret", () => {
    const now = Math.floor(Date.now() / 1000);
    const header = signWebhook(generateWebhookSecret(), "body", now);
    expect(verifyWebhookSignature(generateWebhookSecret(), "body", header, 300, now)).toBe(false);
  });

  it("rejects a replayed signature outside the tolerance window", () => {
    const secret = generateWebhookSecret();
    const t = 1_000_000;
    const header = signWebhook(secret, "body", t);
    expect(verifyWebhookSignature(secret, "body", header, 300, t + 301)).toBe(false);
    expect(verifyWebhookSignature(secret, "body", header, 300, t + 299)).toBe(true);
  });

  it("rejects a malformed header", () => {
    const secret = generateWebhookSecret();
    expect(verifyWebhookSignature(secret, "body", "garbage", 300, 0)).toBe(false);
    expect(verifyWebhookSignature(secret, "body", "", 300, 0)).toBe(false);
  });
});

describe("webhook URL guard (anti-SSRF)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects anything that is not a valid http(s) URL", () => {
    for (const raw of [
      "not a url",
      "ftp://receiver.test/hooks",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "data:text/plain,hello",
    ]) {
      expect(() => assertSafeWebhookUrl(raw)).toThrow();
    }
  });

  it("rejects plain http except for local receivers outside production", () => {
    expect(() => assertSafeWebhookUrl("http://receiver.test/hooks")).toThrow(/https/);
    expect(assertSafeWebhookUrl("http://localhost:8787/hooks").port).toBe("8787");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => assertSafeWebhookUrl("http://localhost:8787/hooks")).toThrow(/public host/);
  });

  it("rejects private and reserved literal IPs in every spelling (production)", () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const raw of [
      "https://127.0.0.1/x",
      "https://127.1/x", // short form -> 127.0.0.1
      "https://2130706433/x", // decimal spelling
      "https://0x7f000001/x", // hex spelling
      "https://0177.0.0.1/x", // octal spelling
      "https://0.0.0.0/x",
      "https://10.1.2.3/x",
      "https://172.16.0.1/x",
      "https://192.168.1.1/x",
      "https://100.64.0.1/x", // carrier-grade NAT
      "https://169.254.169.254/latest/meta-data/", // cloud metadata
      "https://[::1]/x",
      "https://[::]/x",
      "https://[fd00::1]/x", // unique-local
      "https://[fe80::1]/x", // link-local
      "https://[::ffff:7f00:1]/x", // IPv4-mapped loopback
      "https://[64:ff9b::7f00:1]/x", // NAT64-embedded loopback
      "https://[2002:7f00:1::]/x", // 6to4-embedded loopback
    ]) {
      expect(() => assertSafeWebhookUrl(raw), raw).toThrow(/public host/);
    }
  });

  it("rejects internal host names, trailing dots included (production)", () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const raw of [
      "https://localhost/x",
      "https://LOCALHOST/x",
      "https://localhost./x", // trailing dot
      "https://app.localhost/x",
      "https://printer.local/x", // mDNS
    ]) {
      expect(() => assertSafeWebhookUrl(raw), raw).toThrow(/public host/);
    }
  });

  it("applies the private ranges to their exact boundaries", () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const raw of [
      "https://172.31.255.255/x",
      "https://100.64.0.0/x",
      "https://100.127.255.255/x",
    ]) {
      expect(() => assertSafeWebhookUrl(raw), raw).toThrow(/public host/);
    }
    for (const raw of [
      "https://172.32.0.0/x",
      "https://100.63.255.255/x",
      "https://100.128.0.0/x",
    ]) {
      expect(() => assertSafeWebhookUrl(raw), raw).not.toThrow();
    }
  });

  it("keeps public receivers working in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => assertSafeWebhookUrl("https://receiver.test/hooks")).not.toThrow();
    expect(() => assertSafeWebhookUrl("https://[2606:4700::1111]/hooks")).not.toThrow();
  });
});

describe.skipIf(!dbAvailable)("webhook delivery queue (integration)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  /** A first attempt that never resolves keeps queue rows in PENDING. */
  function hangFetch() {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
  }

  async function makePartnerWithSubscription(events: string[], active = true) {
    const suffix = Math.random().toString(36).slice(2, 10);
    const [partner] = await db!
      .insert(schema!.partners)
      .values({ name: `Partner ${suffix}` })
      .returning();
    const [subscription] = await db!
      .insert(schema!.webhookSubscriptions)
      .values({
        partnerId: partner.id,
        url: `https://receiver.test/${suffix}`,
        secret: generateWebhookSecret(),
        events,
        active,
      })
      .returning();
    return { partner, subscription };
  }

  /** A contract whose guarantor/landlord belong to the given partners. */
  async function makeContractWithParties(guarantorPartner: string | null, landlordPartner: string | null) {
    const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const mk = (partnerId: string | null, tag: string) =>
      db!
        .insert(schema!.users)
        .values({
          email: `hook.${suffix}.${tag}@example.test`,
          name: "Hook",
          alias: `hook.${suffix}.${tag}`,
          passwordHash: "x",
          partnerId,
        })
        .returning();
    const [guarantor] = await mk(guarantorPartner, "g");
    const [landlord] = await mk(landlordPartner, "l");
    const [contract] = await db!
      .insert(schema!.rentalContracts)
      .values({
        reference: `SFX-2026-${suffix}`,
        guarantorId: guarantor.id,
        landlordId: landlord.id,
        guarantorWallet: "GCKMGALLPD64ZMCQBQIO36AZGKMN3MC4A7KK6Q6SEDYGWLZNJGTYR4PX",
        guaranteeAmount: "100",
        startDate: new Date(),
        endDate: new Date(Date.now() + 86_400_000),
        status: "PENDING_ACCEPTANCE",
      })
      .returning();
    return contract;
  }

  it("enqueues one delivery per matching subscription, scoped to the contract's partners", async () => {
    hangFetch();
    const all = await makePartnerWithSubscription([]);
    const fundedOnly = await makePartnerWithSubscription(["GUARANTEE_FUNDED"]);
    const outsider = await makePartnerWithSubscription([]); // no party in the contract
    await makePartnerWithSubscription([], false); // inactive: never receives
    const contract = await makeContractWithParties(all.partner.id, fundedOnly.partner.id);

    await webhooks!.enqueueWebhooks(contract.id, "GUARANTEE_RECEIVED", {
      reference: "SFX-2026-TEST",
    });

    // Scoped to this test's subscriptions: the DB is shared across test files.
    const rows = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(
        and(
          eq(schema!.webhookDeliveries.kind, "GUARANTEE_RECEIVED"),
          eq(schema!.webhookDeliveries.subscriptionId, all.subscription.id),
        ),
      );
    expect(rows).toHaveLength(1);
    // Event-kind filter: the funded-only partner is a party but did not subscribe.
    const otherRows = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(
        and(
          eq(schema!.webhookDeliveries.kind, "GUARANTEE_RECEIVED"),
          eq(schema!.webhookDeliveries.subscriptionId, fundedOnly.subscription.id),
        ),
      );
    expect(otherRows).toHaveLength(0);
    // Tenancy: a partner with no party in the contract never receives the event.
    const outsiderRows = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(eq(schema!.webhookDeliveries.subscriptionId, outsider.subscription.id));
    expect(outsiderRows).toHaveLength(0);
  });

  it("records the payload exactly as it will be sent", async () => {
    hangFetch();
    const { partner, subscription } = await makePartnerWithSubscription([]);
    const contract = await makeContractWithParties(partner.id, null);
    await webhooks!.enqueueWebhooks(contract.id, "GUARANTEE_FUNDED", {
      amount: "100",
    });
    const [row] = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(eq(schema!.webhookDeliveries.subscriptionId, subscription.id));
    expect(row.status).toBe("PENDING");
    expect(row.payload).toMatchObject({
      event: "GUARANTEE_FUNDED",
      contractId: contract.id,
      data: { amount: "100" },
    });
    expect((row.payload as { id: string }).id).toMatch(/^[0-9a-f]{32}$/);
  });

  it("marks a delivery as delivered when the receiver answers 2xx", async () => {
    const { subscription } = await makePartnerWithSubscription([]);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("ok", { status: 200 })));
    const [delivery] = await db!
      .insert(schema!.webhookDeliveries)
      .values({
        subscriptionId: subscription.id,
        kind: "GUARANTEE_FUNDED",
        payload: { id: "abc", event: "GUARANTEE_FUNDED" },
      })
      .returning();

    await webhooks!.attemptDelivery(delivery, subscription);

    const [after] = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(eq(schema!.webhookDeliveries.id, delivery.id));
    expect(after.status).toBe("DELIVERED");
    expect(after.attempts).toBe(1);
    expect(after.deliveredAt).not.toBeNull();
  });

  it("reschedules with backoff when the receiver is down", async () => {
    const { subscription } = await makePartnerWithSubscription([]);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const [delivery] = await db!
      .insert(schema!.webhookDeliveries)
      .values({
        subscriptionId: subscription.id,
        kind: "GUARANTEE_FUNDED",
        payload: { id: "def", event: "GUARANTEE_FUNDED" },
      })
      .returning();

    await webhooks!.attemptDelivery(delivery, subscription);

    const [after] = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(eq(schema!.webhookDeliveries.id, delivery.id));
    expect(after.status).toBe("PENDING");
    expect(after.attempts).toBe(1);
    expect(after.lastError).toContain("503");
    expect(after.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("gives up after WEBHOOK_MAX_ATTEMPTS", async () => {
    const { subscription } = await makePartnerWithSubscription([]);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 500 })));
    const [delivery] = await db!
      .insert(schema!.webhookDeliveries)
      .values({
        subscriptionId: subscription.id,
        kind: "GUARANTEE_FUNDED",
        payload: { id: "ghi", event: "GUARANTEE_FUNDED" },
        attempts: WEBHOOK_MAX_ATTEMPTS - 1,
      })
      .returning();

    await webhooks!.attemptDelivery(delivery, subscription);

    const [after] = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(eq(schema!.webhookDeliveries.id, delivery.id));
    expect(after.status).toBe("FAILED");
    expect(after.attempts).toBe(WEBHOOK_MAX_ATTEMPTS);
  });

  it("sends the signed headers a receiver needs to verify", async () => {
    const { subscription } = await makePartnerWithSubscription(["GUARANTEE_FUNDED"]);
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const [delivery] = await db!
      .insert(schema!.webhookDeliveries)
      .values({
        subscriptionId: subscription.id,
        kind: "GUARANTEE_FUNDED",
        payload: { id: "jkl", event: "GUARANTEE_FUNDED", data: {} },
      })
      .returning();

    await webhooks!.attemptDelivery(delivery, subscription);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(subscription.url);
    const headers = init.headers as Record<string, string>;
    expect(headers["x-safexy-event"]).toBe("GUARANTEE_FUNDED");
    expect(headers["x-safexy-delivery"]).toBe(delivery.id);
    expect(
      verifyWebhookSignature(subscription.secret, String(init.body), headers["x-safexy-signature"]),
    ).toBe(true);
  });

  it("refuses to follow a redirect into private infrastructure", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { subscription } = await makePartnerWithSubscription([]);
    const fetchMock = vi.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/latest/meta-data/" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const [delivery] = await db!
      .insert(schema!.webhookDeliveries)
      .values({
        subscriptionId: subscription.id,
        kind: "GUARANTEE_FUNDED",
        payload: { id: "mno", event: "GUARANTEE_FUNDED", data: {} },
      })
      .returning();

    await webhooks!.attemptDelivery(delivery, subscription);

    const [after] = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(eq(schema!.webhookDeliveries.id, delivery.id));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(after.status).toBe("PENDING");
    expect(after.lastError).toContain("public host");
  });

  it("follows redirects that stay on public https", async () => {
    const { subscription } = await makePartnerWithSubscription([]);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: "https://receiver.test/final" },
        }),
      )
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const [delivery] = await db!
      .insert(schema!.webhookDeliveries)
      .values({
        subscriptionId: subscription.id,
        kind: "GUARANTEE_FUNDED",
        payload: { id: "pqr", event: "GUARANTEE_FUNDED", data: {} },
      })
      .returning();

    await webhooks!.attemptDelivery(delivery, subscription);

    const [after] = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(eq(schema!.webhookDeliveries.id, delivery.id));
    expect(after.status).toBe("DELIVERED");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [secondUrl] = fetchMock.mock.calls[1] as unknown as [string];
    expect(secondUrl).toBe("https://receiver.test/final");
  });

  it("keeps events of web-user contracts away from every partner", async () => {
    hangFetch();
    const { subscription } = await makePartnerWithSubscription([]);
    const contract = await makeContractWithParties(null, null);

    await webhooks!.enqueueWebhooks(contract.id, "GUARANTEE_RECEIVED", {
      reference: "SFX-2026-TEST",
    });

    const rows = await db!
      .select()
      .from(schema!.webhookDeliveries)
      .where(eq(schema!.webhookDeliveries.subscriptionId, subscription.id));
    expect(rows).toHaveLength(0);
  });
});
