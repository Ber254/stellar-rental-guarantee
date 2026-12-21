import { createHmac } from "node:crypto";

import { and, desc, eq, inArray, lt, or } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { z } from "zod";

import { isValidAlias, normalizeAlias } from "@/lib/alias";
import { ACCEPTANCE_EXPIRY_DAYS, isPastAcceptanceDeadline } from "@/lib/business-rules";
import { isValidEd25519PublicKey } from "@/lib/stellar/strkey";
import { db } from "@/lib/db";
import {
  agreements,
  blockchainTransactions,
  contractCounters,
  extensions,
  guarantees,
  notifications,
  properties,
  proposals,
  rentalContracts,
  userAliasHistory,
  users,
  type ContractStatus,
  type PartyRole,
  type RentalContract,
  type User,
} from "@/lib/db/schema";
import { assertTransition } from "@/lib/contract-state";
import { onChainIdFromReference } from "@/lib/stellar/guarantee-contract";
import { badRequest, forbidden, notFound } from "./errors";
import { enqueueWebhooks } from "./webhooks";

const STELLAR_ADDRESS = /^G[A-Z2-7]{55}$/;

/** Shape regex plus StrKey checksum: a mistyped wallet is a form error, not a
 * failed signature later on. */
export const stellarAddressSchema = z
  .string()
  .regex(STELLAR_ADDRESS, "Invalid Stellar address")
  .refine(isValidEd25519PublicKey, "Invalid Stellar address");

export const createContractSchema = z
  .object({
    landlordAlias: z.string().min(3).max(30),
    propertyLabel: z.string().min(2).max(120).optional().or(z.literal("")),
    propertyAddress: z.string().min(4).max(240).optional().or(z.literal("")),
    guarantorWallet: stellarAddressSchema,
    guaranteeAmount: z
      .string()
      .regex(/^\d+(\.\d{1,7})?$/, "Invalid amount")
      .refine((value) => Number(value) > 0, "Amount must be greater than zero"),
    rentAmount: z
      .string()
      .regex(/^\d+(\.\d{1,7})?$/)
      .optional()
      .or(z.literal("")),
    agencyFeeAmount: z
      .string()
      .regex(/^\d+(\.\d{1,7})?$/)
      .optional()
      .or(z.literal("")),
    agencyFeeLabel: z.string().max(120).optional().or(z.literal("")),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    notes: z.string().max(2000).optional().or(z.literal("")),
  })
  .refine((value) => new Date(value.endDate) > new Date(value.startDate), {
    message: "End date must be after the start date",
    path: ["endDate"],
  });

export type CreateContractInput = z.infer<typeof createContractSchema>;

async function nextReference(): Promise<string> {
  const year = new Date().getFullYear();
  const [row] = await db
    .insert(contractCounters)
    .values({ year, lastNumber: 1 })
    .onConflictDoUpdate({
      target: contractCounters.year,
      set: { lastNumber: sql`${contractCounters.lastNumber} + 1` },
    })
    .returning();
  return `SFX-${year}-${String(row.lastNumber).padStart(6, "0")}`;
}

/** Public identity of a user found by alias, safe to show before a guarantee is sent. */
export async function lookupByAlias(alias: string) {
  const normalized = normalizeAlias(alias);
  if (!isValidAlias(normalized)) {
    throw badRequest("That alias is not valid", "invalidAlias");
  }
  const selectFields = {
    id: users.id,
    alias: users.alias,
    name: users.name,
    lastName: users.lastName,
    photoUrl: users.photoUrl,
  };
  const [user] = await db
    .select(selectFields)
    .from(users)
    .where(eq(users.alias, normalized));
  if (user) return user;

  // Fallback to historical alias so old shared links still resolve the user.
  const [historical] = await db
    .select({ userId: userAliasHistory.userId })
    .from(userAliasHistory)
    .where(eq(userAliasHistory.alias, normalized))
    .orderBy(desc(userAliasHistory.changedAt))
    .limit(1);
  if (historical) {
    const [current] = await db
      .select(selectFields)
      .from(users)
      .where(eq(users.id, historical.userId));
    if (current) return current;
  }

  throw notFound("No user with that alias", "aliasNotFound");
}

export async function createRentalContract(
  guarantor: User,
  input: CreateContractInput,
) {
  const landlordAlias = normalizeAlias(input.landlordAlias);
  const landlord = await lookupByAlias(landlordAlias);
  if (landlord.id === guarantor.id) {
    throw badRequest("You cannot create a guarantee for yourself", "cannotGuaranteeYourself");
  }

  let propertyId: string | null = null;
  if (input.propertyLabel && input.propertyAddress) {
    const [property] = await db
      .insert(properties)
      .values({
        label: input.propertyLabel,
        address: input.propertyAddress,
        createdBy: guarantor.id,
      })
      .returning();
    propertyId = property.id;
  }

  const reference = await nextReference();

  const [landlordRow] = await db
    .select({ stellarAddress: users.stellarAddress })
    .from(users)
    .where(eq(users.id, landlord.id));

  const [contract] = await db
    .insert(rentalContracts)
    .values({
      reference,
      propertyId,
      guarantorId: guarantor.id,
      landlordId: landlord.id,
      guarantorWallet: input.guarantorWallet,
      landlordWallet: landlordRow?.stellarAddress ?? null,
      guaranteeAmount: input.guaranteeAmount,
      rentAmount: input.rentAmount || null,
      agencyFeeAmount: input.agencyFeeAmount || null,
      agencyFeeLabel: input.agencyFeeLabel || null,
      startDate: new Date(input.startDate),
      endDate: new Date(input.endDate),
      notes: input.notes || null,
      status: "PENDING_ACCEPTANCE",
    })
    .returning();

  await db.insert(guarantees).values({
    contractId: contract.id,
    amount: input.guaranteeAmount,
    onChainId: onChainIdFromReference(reference).toString(),
  });

  if (!guarantor.stellarAddress) {
    await db
      .update(users)
      .set({ stellarAddress: input.guarantorWallet })
      .where(eq(users.id, guarantor.id));
  }

  await notify(landlord.id, contract.id, "GUARANTEE_RECEIVED", {
    name: guarantor.name,
    reference,
    amount: input.guaranteeAmount,
  });

  return contract;
}

export const updateContractSchema = z
  .object({
    propertyLabel: z.string().min(2).max(120).optional().or(z.literal("")),
    propertyAddress: z.string().min(4).max(240).optional().or(z.literal("")),
    guaranteeAmount: z
      .string()
      .regex(/^\d+(\.\d{1,7})?$/, "Invalid amount")
      .refine((value) => Number(value) > 0, "Amount must be greater than zero"),
    rentAmount: z
      .string()
      .regex(/^\d+(\.\d{1,7})?$/)
      .optional()
      .or(z.literal("")),
    agencyFeeAmount: z
      .string()
      .regex(/^\d+(\.\d{1,7})?$/)
      .optional()
      .or(z.literal("")),
    agencyFeeLabel: z.string().max(120).optional().or(z.literal("")),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    notes: z.string().max(2000).optional().or(z.literal("")),
  })
  .refine((value) => new Date(value.endDate) > new Date(value.startDate), {
    message: "End date must be after the start date",
    path: ["endDate"],
  });

export type UpdateContractInput = z.infer<typeof updateContractSchema>;

/** Only the guarantor can edit, and only while nobody has responded yet. */
export async function updatePendingContract(
  guarantor: User,
  contractId: string,
  input: UpdateContractInput,
) {
  const { contract } = await requireContractParty(contractId, guarantor.id);
  if (contract.guarantorId !== guarantor.id) {
    throw forbidden("Only the guarantor can edit this guarantee", "onlyGuarantorEdits");
  }
  if (contract.status !== "PENDING_ACCEPTANCE") {
    throw badRequest("This guarantee can no longer be edited", "notAwaitingAcceptance");
  }

  if (input.propertyLabel && input.propertyAddress) {
    if (contract.propertyId) {
      await db
        .update(properties)
        .set({ label: input.propertyLabel, address: input.propertyAddress })
        .where(eq(properties.id, contract.propertyId));
    } else {
      const [property] = await db
        .insert(properties)
        .values({
          label: input.propertyLabel,
          address: input.propertyAddress,
          createdBy: guarantor.id,
        })
        .returning();
      await db
        .update(rentalContracts)
        .set({ propertyId: property.id })
        .where(eq(rentalContracts.id, contract.id));
    }
  }

  const [updated] = await db
    .update(rentalContracts)
    .set({
      guaranteeAmount: input.guaranteeAmount,
      rentAmount: input.rentAmount || null,
      ...(input.agencyFeeAmount !== undefined
        ? { agencyFeeAmount: input.agencyFeeAmount || null }
        : {}),
      ...(input.agencyFeeLabel !== undefined
        ? { agencyFeeLabel: input.agencyFeeLabel || null }
        : {}),
      startDate: new Date(input.startDate),
      endDate: new Date(input.endDate),
      notes: input.notes || null,
      updatedAt: new Date(),
    })
    .where(eq(rentalContracts.id, contract.id))
    .returning();

  await db
    .update(guarantees)
    .set({ amount: input.guaranteeAmount })
    .where(eq(guarantees.contractId, contract.id));

  return updated;
}

/** Only the guarantor can withdraw a guarantee nobody has responded to yet. */
export async function cancelPendingContract(guarantor: User, contractId: string) {
  const { contract } = await requireContractParty(contractId, guarantor.id);
  if (contract.guarantorId !== guarantor.id) {
    throw forbidden("Only the guarantor can cancel this guarantee", "onlyGuarantorCancels");
  }
  if (contract.status !== "PENDING_ACCEPTANCE") {
    throw badRequest("This guarantee can no longer be cancelled directly", "notPending");
  }

  assertTransition(contract.status, "CANCELLED");
  const [updated] = await db
    .update(rentalContracts)
    .set({ status: "CANCELLED", updatedAt: new Date() })
    .where(eq(rentalContracts.id, contract.id))
    .returning();

  await db
    .update(guarantees)
    .set({ status: "CANCELLED", lockedAmount: "0" })
    .where(eq(guarantees.contractId, contract.id));

  await notify(contract.landlordId, contract.id, "GUARANTEE_WITHDRAWN", {
    name: guarantor.name,
    reference: contract.reference,
  });

  return updated;
}

export async function acceptContract(landlord: User, contractId: string) {
  const { contract } = await requireContractParty(contractId, landlord.id);
  if (contract.landlordId !== landlord.id) {
    throw forbidden("Only the landlord can accept this guarantee", "onlyLandlordAccepts");
  }
  if (contract.status !== "PENDING_ACCEPTANCE") {
    throw badRequest("This guarantee is not awaiting acceptance", "notAwaitingAcceptance");
  }

  assertTransition(contract.status, "AWAITING_FUNDING");

  const landlordWallet = landlord.stellarAddress ?? contract.landlordWallet ?? null;

  const [updated] = await db
    .update(rentalContracts)
    .set({
      status: "AWAITING_FUNDING",
      landlordWallet,
      acceptedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(rentalContracts.id, contract.id))
    .returning();

  await notify(contract.guarantorId, contract.id, "GUARANTEE_ACCEPTED", {
    name: landlord.name,
    reference: contract.reference,
  });

  return updated;
}

export async function rejectContract(landlord: User, contractId: string, reason: string) {
  const { contract } = await requireContractParty(contractId, landlord.id);
  if (contract.landlordId !== landlord.id) {
    throw forbidden("Only the landlord can reject this guarantee", "onlyLandlordRejects");
  }
  if (contract.status !== "PENDING_ACCEPTANCE") {
    throw badRequest("This guarantee is not awaiting acceptance", "notAwaitingAcceptance");
  }
  if (!reason.trim()) throw badRequest("A reason is required", "reasonRequired");

  assertTransition(contract.status, "REJECTED");

  const [updated] = await db
    .update(rentalContracts)
    .set({
      status: "REJECTED",
      rejectionReason: reason,
      rejectedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(rentalContracts.id, contract.id))
    .returning();

  await notify(contract.guarantorId, contract.id, "GUARANTEE_REJECTED_BY_LANDLORD", {
    name: landlord.name,
    reference: contract.reference,
    reason,
  });

  return updated;
}

/**
 * The single expiry rule, shared by the lazy per-request check and the daily
 * sweep (`/api/cron/expire`):
 * - `PENDING_ACCEPTANCE` past the acceptance deadline -> `CANCELLED`, notifying
 *   both parties.
 * - `ACTIVE` past its end date -> `EXPIRED`.
 *
 * Both updates re-check the rule in SQL against the row's current values, in
 * one transaction. A guarantee accepted or edited a moment earlier is never
 * overwritten, and when two callers race (cron + a page view) only one of them
 * applies the change and sends the notifications.
 */
async function expireDue(ids?: string[]): Promise<RentalContract[]> {
  const now = new Date();
  const scope = ids ? inArray(rentalContracts.id, ids) : undefined;
  return db.transaction(async (trx) => {
    const cancelled = await trx
      .update(rentalContracts)
      .set({ status: "CANCELLED", updatedAt: now })
      .where(
        and(
          scope,
          eq(rentalContracts.status, "PENDING_ACCEPTANCE"),
          sql`${rentalContracts.startDate} + ${ACCEPTANCE_EXPIRY_DAYS} * interval '1 day' < ${now}`,
        ),
      )
      .returning();
    const expired = await trx
      .update(rentalContracts)
      .set({ status: "EXPIRED", updatedAt: now })
      .where(and(scope, eq(rentalContracts.status, "ACTIVE"), lt(rentalContracts.endDate, now)))
      .returning();

    for (const contract of cancelled) {
      const data = { reference: contract.reference };
      await notify(contract.guarantorId, contract.id, "GUARANTEE_EXPIRED", data, trx);
      await notify(contract.landlordId, contract.id, "GUARANTEE_EXPIRED", data, trx);
    }
    return [...cancelled, ...expired];
  });
}

function looksDue(contract: RentalContract): boolean {
  return (
    (contract.status === "PENDING_ACCEPTANCE" && isPastAcceptanceDeadline(contract.startDate)) ||
    (contract.status === "ACTIVE" && contract.endDate.getTime() < Date.now())
  );
}

/** Lazily applies the expiry rule to a guarantee that is being read. */
async function applyPendingExpiry(contract: RentalContract): Promise<RentalContract> {
  if (!looksDue(contract)) return contract;
  const [changed] = await expireDue([contract.id]);
  if (changed) return changed;
  // Someone else changed the row first: return what is actually stored.
  const [current] = await db
    .select()
    .from(rentalContracts)
    .where(eq(rentalContracts.id, contract.id));
  return current ?? contract;
}

/**
 * Applies the expiry rule to every stale guarantee, so a guarantee expires on
 * schedule even if nobody ever opens it again. Meant to be called from a
 * scheduled job (see `/api/cron/expire`), not from a request path.
 */
export async function expireStaleContracts(): Promise<{
  cancelled: number;
  expired: number;
}> {
  const changed = await expireDue();
  return {
    cancelled: changed.filter((contract) => contract.status === "CANCELLED").length,
    expired: changed.filter((contract) => contract.status === "EXPIRED").length,
  };
}

export async function listContracts(userId: string) {
  const rows = await db
    .select({
      contract: rentalContracts,
      property: properties,
      guarantee: guarantees,
    })
    .from(rentalContracts)
    .leftJoin(properties, eq(properties.id, rentalContracts.propertyId))
    .leftJoin(guarantees, eq(guarantees.contractId, rentalContracts.id))
    .where(
      or(
        eq(rentalContracts.guarantorId, userId),
        eq(rentalContracts.landlordId, userId),
      ),
    )
    .orderBy(desc(rentalContracts.createdAt));

  return Promise.all(
    rows.map(async (row) => ({ ...row, contract: await applyPendingExpiry(row.contract) })),
  );
}

export async function getContractForUser(contractId: string, userId: string) {
  const [row] = await db
    .select({
      contract: rentalContracts,
      property: properties,
      guarantee: guarantees,
    })
    .from(rentalContracts)
    .leftJoin(properties, eq(properties.id, rentalContracts.propertyId))
    .leftJoin(guarantees, eq(guarantees.contractId, rentalContracts.id))
    .where(eq(rentalContracts.id, contractId));

  if (!row) throw notFound("Contract not found", "contractNotFound");
  if (row.contract.guarantorId !== userId && row.contract.landlordId !== userId) {
    throw forbidden("You are not a party of this contract", "notAParty");
  }
  return { ...row, contract: await applyPendingExpiry(row.contract) };
}

export const PUBLIC_USER_COLUMNS = {
  id: users.id,
  name: users.name,
  lastName: users.lastName,
  alias: users.alias,
  photoUrl: users.photoUrl,
  stellarAddress: users.stellarAddress,
  createdAt: users.createdAt,
};

export async function getContractDetail(contractId: string, userId: string) {
  const row = await getContractForUser(contractId, userId);

  const [guarantor] = await db
    .select(PUBLIC_USER_COLUMNS)
    .from(users)
    .where(eq(users.id, row.contract.guarantorId));
  const landlord = row.contract.landlordId
    ? (
        await db
          .select(PUBLIC_USER_COLUMNS)
          .from(users)
          .where(eq(users.id, row.contract.landlordId))
      )[0]
    : null;

  const proposalRows = await db
    .select()
    .from(proposals)
    .where(eq(proposals.contractId, contractId))
    .orderBy(desc(proposals.createdAt));

  const [agreement] = await db
    .select()
    .from(agreements)
    .where(and(eq(agreements.contractId, contractId), sql`${agreements.executedAt} is null`))
    .orderBy(desc(agreements.createdAt));

  const [extension] = await db
    .select()
    .from(extensions)
    .where(and(eq(extensions.contractId, contractId), eq(extensions.status, "PENDING")));

  const transactions = await db
    .select()
    .from(blockchainTransactions)
    .where(eq(blockchainTransactions.contractId, contractId))
    .orderBy(desc(blockchainTransactions.createdAt));

  return {
    ...row,
    guarantor,
    landlord,
    proposals: proposalRows,
    agreement: agreement ?? null,
    pendingExtension: extension ?? null,
    transactions,
    role: roleOf(row.contract, userId),
  };
}

export function roleOf(contract: RentalContract, userId: string): PartyRole {
  if (contract.guarantorId === userId) return "GUARANTOR";
  if (contract.landlordId === userId) return "LANDLORD";
  throw forbidden("You are not a party of this contract", "notAParty");
}

export async function requireContractParty(contractId: string, userId: string) {
  const [contract] = await db
    .select()
    .from(rentalContracts)
    .where(eq(rentalContracts.id, contractId));
  if (!contract) throw notFound("Contract not found", "contractNotFound");
  const role = roleOf(contract, userId);
  return { contract, role };
}

/**
 * `data` holds the interpolation values for `notifications.bodies[kind]` in
 * the dictionary (see `src/lib/i18n/dictionaries.ts`) — the notification is
 * rendered in the viewer's language when it's read, not at write time.
 */
export async function notify(
  userId: string | null,
  contractId: string,
  kind: (typeof notifications.kind.enumValues)[number],
  data: Record<string, string>,
  executor: Pick<typeof db, "insert"> = db,
) {
  if (!userId) return;
  await executor.insert(notifications).values({ userId, contractId, kind, data });

  // Safexy Core: one recorded, signed, retried delivery per subscribed partner.
  await enqueueWebhooks(contractId, kind, data, executor).catch(() => {});

  const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL;
  if (webhookUrl) {
    const body = JSON.stringify({
      userId,
      contractId,
      kind,
      data,
      timestamp: new Date().toISOString(),
    });
    const headers: Record<string, string> = { "content-type": "application/json" };
    const secret = process.env.NOTIFICATION_WEBHOOK_SECRET;
    if (secret) {
      // Proves the payload came from this deployment: the receiver rejects
      // anything without a matching `x-safexy-signature`.
      headers["x-safexy-signature"] = createHmac("sha256", secret)
        .update(body)
        .digest("hex");
    }
    void fetch(webhookUrl, {
      method: "POST",
      headers,
      body,
    }).catch(() => {});
  }
}

export function counterpartyId(contract: RentalContract, userId: string) {
  return contract.guarantorId === userId ? contract.landlordId : contract.guarantorId;
}

export function restingStatus(contract: RentalContract): ContractStatus {
  return contract.endDate.getTime() < Date.now() ? "EXPIRED" : "ACTIVE";
}
