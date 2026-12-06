import { randomBytes } from "node:crypto";

import { config } from "dotenv";
import { describe, expect, it } from "vitest";

config({ path: ".env.local" });
config({ path: ".env" });

/**
 * Session revocation (audit M4) against a real Postgres database. Skipped
 * automatically when no database is reachable.
 */

let dbAvailable = true;
let db: (typeof import("@/lib/db"))["db"];
let schema: typeof import("@/lib/db/schema");
let auth: typeof import("./auth");

try {
  ({ db } = await import("@/lib/db"));
  schema = await import("@/lib/db/schema");
  auth = await import("./auth");
  await db.select().from(schema.users).limit(1);
} catch {
  dbAvailable = false;
}

async function makeUser() {
  const suffix = randomBytes(4).toString("hex");
  const [user] = await db
    .insert(schema.users)
    .values({
      name: "Session",
      alias: `session.${suffix}`,
      email: `session+${suffix}@test.local`,
      passwordHash: "unused",
    })
    .returning();
  return user;
}

describe.skipIf(!dbAvailable)("session revocation (integration)", () => {
  it("accepts a fresh token and rejects it after the user's sessions are revoked", async () => {
    const user = await makeUser();
    const token = await auth.issueSessionToken(user.id);
    expect((await auth.userFromSessionToken(token))?.id).toBe(user.id);

    await auth.revokeSessions(user.id);
    expect(await auth.userFromSessionToken(token)).toBeNull();

    const newToken = await auth.issueSessionToken(user.id);
    expect((await auth.userFromSessionToken(newToken))?.id).toBe(user.id);
  });

  it("only revokes the sessions of the user who logs out", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const aliceToken = await auth.issueSessionToken(alice.id);
    const bobToken = await auth.issueSessionToken(bob.id);

    await auth.revokeSessions(alice.id);
    expect(await auth.userFromSessionToken(aliceToken)).toBeNull();
    expect((await auth.userFromSessionToken(bobToken))?.id).toBe(bob.id);
  });

  it("rejects tampered tokens", async () => {
    const user = await makeUser();
    const token = await auth.issueSessionToken(user.id);
    expect(await auth.userFromSessionToken(`${token}x`)).toBeNull();
  });
});
