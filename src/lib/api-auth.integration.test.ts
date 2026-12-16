import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { generateApiKey } from "@/lib/api-keys";

config({ path: ".env.local" });
config({ path: ".env" });

let dbAvailable = true;
let db: (typeof import("@/lib/db"))["db"];
let schema: typeof import("@/lib/db/schema");
let auth: typeof import("./api-auth");

try {
  ({ db } = await import("@/lib/db"));
  schema = await import("@/lib/db/schema");
  auth = await import("./api-auth");
  await db.select().from(schema.users).limit(1);
} catch {
  dbAvailable = false;
}

function requestWith(key: string | null) {
  return new Request("https://core.safexy.test/api/core/v1/guarantees", {
    headers: key ? { authorization: `Bearer ${key}` } : {},
  });
}

describe.skipIf(!dbAvailable)("Safexy Core API authentication (integration)", () => {
  async function issueKey(scopes: string[]) {
    const suffix = Math.random().toString(36).slice(2, 10);
    const [partner] = await db!
      .insert(schema.partners)
      .values({ name: `Inmobiliaria ${suffix}` })
      .returning();
    const generated = generateApiKey();
    const [row] = await db!
      .insert(schema.apiKeys)
      .values({
        partnerId: partner.id,
        name: "production",
        keyPrefix: generated.prefix,
        keyHash: generated.hash,
        scopes,
      })
      .returning();
    return { partner, row, secret: generated.secret };
  }

  it("authenticates a valid key and reports its partner", async () => {
    const { partner, secret } = await issueKey(["guarantees:read"]);
    const result = await auth.authenticateApiKey(
      requestWith(secret),
      "guarantees:read",
    );
    expect(result.partner.id).toBe(partner.id);
  });

  it("rejects a missing, malformed or wrong key", async () => {
    const { secret } = await issueKey(["guarantees:read"]);
    await expect(
      auth.authenticateApiKey(requestWith(null), "guarantees:read"),
    ).rejects.toMatchObject({ code: "missingApiKey" });
    await expect(
      auth.authenticateApiKey(requestWith("not-a-key"), "guarantees:read"),
    ).rejects.toMatchObject({ code: "invalidApiKey" });
    await expect(
      auth.authenticateApiKey(
        requestWith(secret.slice(0, -2) + "zz"),
        "guarantees:read",
      ),
    ).rejects.toMatchObject({ code: "invalidApiKey" });
  });

  it("rejects a revoked key even with the right secret", async () => {
    const { row, secret } = await issueKey(["guarantees:read"]);
    await db!
      .update(schema.apiKeys)
      .set({ revokedAt: new Date() })
      .where(eq(schema.apiKeys.id, row.id));
    await expect(
      auth.authenticateApiKey(requestWith(secret), "guarantees:read"),
    ).rejects.toMatchObject({ code: "invalidApiKey" });
  });

  it("rejects a valid key that lacks the scope", async () => {
    const { secret } = await issueKey(["guarantees:read"]);
    await expect(
      auth.authenticateApiKey(requestWith(secret), "guarantees:write"),
    ).rejects.toMatchObject({ code: "insufficientScope" });
  });

  it("lets a wildcard key act on any scope", async () => {
    const { secret } = await issueKey(["*"]);
    const result = await auth.authenticateApiKey(
      requestWith(secret),
      "guarantees:write",
    );
    expect(result.partner).toBeTruthy();
  });
});
