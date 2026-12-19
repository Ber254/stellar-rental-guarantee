import { randomUUID } from "node:crypto";

import { config } from "dotenv";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

config({ path: ".env.local" });
config({ path: ".env" });
// Keep chain execution simulated even when .env.local points at testnet.
process.env.SOROBAN_CONTRACT_ID = "";

const wallets = {
  guarantor: "GCKMGALLPD64ZMCQBQIO36AZGKMN3MC4A7KK6Q6SEDYGWLZNJGTYR4PX",
  landlord: "GCK2VCWIM74HGMQ7CMXNLJBJKUA5EL62IQFVLR4CXZ35TJOILK2XO6D2",
};

let dbAvailable = true;
let db: (typeof import("@/lib/db"))["db"];
let schema: typeof import("@/lib/db/schema");
let partners: typeof import("@/lib/services/partners");
let routes: {
  users: typeof import("./users/route");
  user: typeof import("./users/[id]/route");
  guarantees: typeof import("./guarantees/route");
  guarantee: typeof import("./guarantees/[id]/route");
  accept: typeof import("./guarantees/[id]/accept/route");
  steps: typeof import("./guarantees/[id]/steps/[step]/route");
  webhooks: typeof import("./webhooks/route");
  webhook: typeof import("./webhooks/[id]/route");
};

try {
  ({ db } = await import("@/lib/db"));
  schema = await import("@/lib/db/schema");
  partners = await import("@/lib/services/partners");
  routes = {
    users: await import("./users/route"),
    user: await import("./users/[id]/route"),
    guarantees: await import("./guarantees/route"),
    guarantee: await import("./guarantees/[id]/route"),
    accept: await import("./guarantees/[id]/accept/route"),
    steps: await import("./guarantees/[id]/steps/[step]/route"),
    webhooks: await import("./webhooks/route"),
    webhook: await import("./webhooks/[id]/route"),
  };
  await db.select().from(schema.webhookSubscriptions).limit(1);
} catch {
  dbAvailable = false;
}

function call<P extends Record<string, string>>(
  handler: (req: Request, ctx: { params: Promise<P> }) => Promise<Response>,
  options: {
    method?: string;
    key: string | null;
    body?: unknown;
    actorId?: string;
    params?: P;
  },
): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (options.key) headers.authorization = `Bearer ${options.key}`;
  if (options.actorId) headers["x-safexy-user-id"] = options.actorId;
  const request = new Request("https://core.safexy.test/api/v1", {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return handler(request, { params: Promise.resolve((options.params ?? {}) as P) });
}

describe.skipIf(!dbAvailable)("Safexy Core API v1 (integration)", () => {
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  async function issue(scopes: string[]) {
    const suffix = randomUUID().slice(0, 8);
    const { secret } = await partners!.issueApiKey({
      partnerName: `Inmobiliaria ${suffix}`,
      keyName: "sandbox",
      scopes,
    });
    return secret;
  }

  async function makeUser(alias: string, wallet: string) {
    const res = await call(routes!.users.POST, {
      method: "POST",
      key: fullKey,
      body: { alias, name: alias, wallet },
    });
    const { user } = await res.json();
    return user as { id: string; alias: string };
  }

  let fullKey = "";
  let guarantor: { id: string; alias: string };
  let landlord: { id: string; alias: string };

  it("rejects a missing or wrong API key", async () => {
    const missing = await call(routes!.guarantees.GET, { key: null });
    expect(missing.status).toBe(401);
    const wrong = await call(routes!.guarantees.GET, { key: "sfk_deadbeef_nope" });
    expect(wrong.status).toBe(401);
  });

  it("enforces scopes before anything else", async () => {
    const readOnly = await issue(["guarantees:read"]);
    const res = await call(routes!.guarantees.POST, {
      method: "POST",
      key: readOnly,
      body: {},
      actorId: randomUUID(),
    });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("insufficientScope");
  });

  it("creates managed users idempotently by alias", async () => {
    fullKey = await issue(["*"]);
    const suffix = randomUUID().slice(0, 8);
    guarantor = await makeUser(`ana${suffix}`, wallets.guarantor);
    landlord = await makeUser(`beto${suffix}`, wallets.landlord);

    const again = await call(routes!.users.POST, {
      method: "POST",
      key: fullKey,
      body: { alias: guarantor.alias, name: "Ana", wallet: wallets.guarantor },
    });
    expect(again.status).toBe(200);
    expect((await again.json()).created).toBe(false);

    const read = await call(routes!.user.GET, {
      key: fullKey,
      params: { id: guarantor.id },
    });
    expect(read.status).toBe(200);
  });

  it("runs the whole guarantee lifecycle through the API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("ok", { status: 200 })),
    );

    // A partner webhook watching every event, scoped to this test.
    const hookRes = await call(routes!.webhooks.POST, {
      method: "POST",
      key: fullKey,
      body: { url: `https://receiver.test/${randomUUID().slice(0, 8)}`, events: [] },
    });
    const hookBody = await hookRes.json();
    const subscriptionId = hookBody.webhook.id as string;

    // 1. The guarantor requests a guarantee.
    const created = await call(routes!.guarantees.POST, {
      method: "POST",
      key: fullKey,
      actorId: guarantor.id,
      body: {
        landlordAlias: landlord.alias,
        guarantorWallet: wallets.guarantor,
        guaranteeAmount: "1000",
        startDate: "2026-12-01",
        endDate: "2027-11-30",
      },
    });
    expect(created.status).toBe(201);
    const { contract } = await created.json();
    const id = (contract as { id: string }).id;

    // 2. The landlord accepts.
    const accepted = await call(routes!.accept.POST, {
      method: "POST",
      key: fullKey,
      actorId: landlord.id,
      params: { id },
    });
    expect(accepted.status).toBe(200);

    // 3. Chain movements: register the escrow and fund it (simulated chain).
    for (const step of ["create", "fund"]) {
      const res = await call(routes!.steps.POST, {
        method: "POST",
        key: fullKey,
        actorId: guarantor.id,
        params: { id, step },
      });
      expect(res.status).toBe(200);
      const { outcome } = await res.json();
      expect(outcome).toMatchObject({ mode: "done", step, simulated: true });
    }

    // 4. Settlement: propose, accept, execute.
    const proposed = await call(routes!.steps.POST, {
      method: "POST",
      key: fullKey,
      actorId: landlord.id,
      params: { id, step: "propose" },
      body: { propose: { toGuarantor: "900", toLandlord: "100" } },
    });
    expect(proposed.status).toBe(200);

    const acceptedSettlement = await call(routes!.steps.POST, {
      method: "POST",
      key: fullKey,
      actorId: guarantor.id,
      params: { id, step: "accept" },
    });
    expect(acceptedSettlement.status).toBe(200);

    const executed = await call(routes!.steps.POST, {
      method: "POST",
      key: fullKey,
      actorId: guarantor.id,
      params: { id, step: "execute" },
    });
    expect(executed.status).toBe(200);
    const { outcome } = await executed.json();
    expect(outcome).toMatchObject({ mode: "done", step: "execute", simulated: true });

    // 5. Every movement is on the guarantee's transaction log.
    const detail = await call(routes!.guarantee.GET, {
      key: fullKey,
      actorId: guarantor.id,
      params: { id },
    });
    expect(detail.status).toBe(200);
    const body = (await detail.json()) as {
      transactions: { kind: string; status: string }[];
    };
    const kinds = body.transactions.map((t) => t.kind);
    expect(kinds).toContain("CREATE_GUARANTEE");
    expect(kinds).toContain("FUND_GUARANTEE");
    expect(kinds).toContain("EXECUTE_SETTLEMENT");

    // 6. The state transition fired a signed webhook to this test's own
    // subscription (the DB is shared with other test files).
    await vi.waitFor(
      async () => {
        const [delivery] = await db!
          .select()
          .from(schema!.webhookDeliveries)
          .where(
            and(
              eq(schema!.webhookDeliveries.kind, "GUARANTEE_FUNDED"),
              eq(schema!.webhookDeliveries.subscriptionId, subscriptionId),
            ),
          );
        expect(delivery).toBeDefined();
        expect(delivery.status).toBe("DELIVERED");
      },
      { timeout: 3000 },
    );
  });

  it("lists webhook subscriptions without ever returning the secret", async () => {
    const created = await call(routes!.webhooks.POST, {
      method: "POST",
      key: fullKey,
      body: { url: "https://partner.test/hooks", events: [] },
    });
    expect(created.status).toBe(201);
    const createdBody = await created.json();
    expect(createdBody.secret).toMatch(/^whsec_[0-9a-f]{64}$/);
    const subscriptionId = createdBody.webhook.id as string;

    const list = await call(routes!.webhooks.GET, { key: fullKey });
    const listBody = await list.json();
    expect(JSON.stringify(listBody)).not.toContain("whsec_");
    expect(listBody.webhooks.some((w: { id: string }) => w.id === subscriptionId)).toBe(true);

    const removed = await call(routes!.webhook.DELETE, {
      method: "DELETE",
      key: fullKey,
      params: { id: subscriptionId },
    });
    expect(removed.status).toBe(200);
    const [row] = await db!
      .select()
      .from(schema!.webhookSubscriptions)
      .where(eq(schema!.webhookSubscriptions.id, subscriptionId));
    expect(row.active).toBe(false);
  });
});
