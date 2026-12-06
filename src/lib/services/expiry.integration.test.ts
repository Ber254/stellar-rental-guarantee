import { randomBytes } from "node:crypto";

import { config } from "dotenv";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

config({ path: ".env.local" });
config({ path: ".env" });
process.env.SOROBAN_CONTRACT_ID = "";

/**
 * The single expiry rule (audit M5) against a real Postgres database: the
 * lazy check and the daily sweep apply it once, never twice, and never over a
 * guarantee that changed state in the meantime. Skipped automatically when no
 * database is reachable.
 */

const WALLET_A = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

let dbAvailable = true;
let db: (typeof import("@/lib/db"))["db"];
let schema: typeof import("@/lib/db/schema");
let contracts: typeof import("./contracts");

try {
  ({ db } = await import("@/lib/db"));
  schema = await import("@/lib/db/schema");
  contracts = await import("./contracts");
  await db.select().from(schema.users).limit(1);
} catch {
  dbAvailable = false;
}

const DAY = 24 * 60 * 60 * 1000;
const isoDate = (offsetDays: number) =>
  new Date(Date.now() + offsetDays * DAY).toISOString().slice(0, 10);

async function makeUser(label: string) {
  const suffix = randomBytes(4).toString("hex");
  const [user] = await db
    .insert(schema.users)
    .values({
      name: label,
      alias: `${label}.${suffix}`,
      email: `${label}+${suffix}@test.local`,
      passwordHash: "unused",
    })
    .returning();
  return user;
}

/** A pending guarantee whose 30-day acceptance window already closed. */
async function stalePendingContract() {
  const guarantor = await makeUser("guarantor");
  const landlord = await makeUser("landlord");
  const created = await contracts.createRentalContract(guarantor, {
    landlordAlias: landlord.alias!,
    guarantorWallet: WALLET_A,
    guaranteeAmount: "100",
    startDate: isoDate(-40),
    endDate: isoDate(300),
  });
  return { guarantor, landlord, created };
}

async function expiryNotifications(contractId: string) {
  return db
    .select()
    .from(schema.notifications)
    .where(
      and(
        eq(schema.notifications.contractId, contractId),
        eq(schema.notifications.kind, "GUARANTEE_EXPIRED"),
      ),
    );
}

describe.skipIf(!dbAvailable)("guarantee expiry (integration)", () => {
  it("cancels a stale pending guarantee once, even when the sweep and a page view race", async () => {
    const { guarantor, created } = await stalePendingContract();

    await Promise.all([
      contracts.expireStaleContracts(),
      contracts.expireStaleContracts(),
      contracts.getContractDetail(created.id, guarantor.id),
    ]);

    const detail = await contracts.getContractDetail(created.id, guarantor.id);
    expect(detail.contract.status).toBe("CANCELLED");
    // One notification per party, not one per caller.
    expect(await expiryNotifications(created.id)).toHaveLength(2);
  });

  it("never cancels a guarantee that was accepted in the meantime", async () => {
    const guarantor = await makeUser("guarantor");
    const landlord = await makeUser("landlord");
    const created = await contracts.createRentalContract(guarantor, {
      landlordAlias: landlord.alias!,
      guarantorWallet: WALLET_A,
      guaranteeAmount: "100",
      startDate: isoDate(-5),
      endDate: isoDate(300),
    });
    await contracts.acceptContract(landlord, created.id);
    // The acceptance window closes after the landlord accepted.
    await db
      .update(schema.rentalContracts)
      .set({ startDate: new Date(Date.now() - 40 * DAY) })
      .where(eq(schema.rentalContracts.id, created.id));

    await contracts.expireStaleContracts();

    const detail = await contracts.getContractDetail(created.id, guarantor.id);
    expect(detail.contract.status).toBe("AWAITING_FUNDING");
    expect(await expiryNotifications(created.id)).toHaveLength(0);
  });

  it("leaves pending guarantees inside the acceptance window alone", async () => {
    const guarantor = await makeUser("guarantor");
    const landlord = await makeUser("landlord");
    const created = await contracts.createRentalContract(guarantor, {
      landlordAlias: landlord.alias!,
      guarantorWallet: WALLET_A,
      guaranteeAmount: "100",
      startDate: isoDate(-5),
      endDate: isoDate(300),
    });

    await contracts.expireStaleContracts();

    const detail = await contracts.getContractDetail(created.id, guarantor.id);
    expect(detail.contract.status).toBe("PENDING_ACCEPTANCE");
  });
});
