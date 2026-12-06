import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { feeForStroops } from "@/lib/business-rules";
import { assertTransition } from "@/lib/contract-state";
import { db } from "@/lib/db";
import {
  agreements,
  blockchainTransactions,
  extensions,
  guarantees,
  proposalActions,
  proposals,
  rentalContracts,
  type Extension,
  type Guarantee,
  type PartyRole,
  type Proposal,
  type RentalContract,
  type User,
} from "@/lib/db/schema";
import { isChainConfigured, serverEnv } from "@/lib/env";
import { amountsWithinLocked, formatUsdc, fromStroops, toStroops } from "@/lib/money";
import {
  assertMatchesCall,
  buildCallXdr,
  calls,
  platformSignAndSubmit,
  signAndSubmit,
  submitSignedXdr,
  type ContractCall,
  type SubmitResult,
} from "@/lib/stellar/guarantee-contract";
import { demoSecretFor } from "@/lib/stellar/demo-signer";
import { badRequest, forbidden, notFound } from "./errors";
import { notify, restingStatus, roleOf } from "./contracts";

export const CHAIN_STEPS = [
  "create",
  "fund",
  "cancel",
  "propose",
  "accept",
  "reject",
  "execute",
  "return-unilateral",
  "extend-propose",
  "extend-accept",
  "extend-cancel",
] as const;

export type ChainStep = (typeof CHAIN_STEPS)[number];

const AMOUNT = /^\d+(\.\d{1,7})?$/;

// toGuarantor/toLandlord are required for "propose" but irrelevant for
// "reject" (which only needs a reason), so both stay optional here and
// "propose" re-parses with settlementAmountsSchema to require them.
export const proposePayloadSchema = z.object({
  toGuarantor: z.string().regex(AMOUNT).optional(),
  toLandlord: z.string().regex(AMOUNT).optional(),
  reason: z.string().max(500).optional().or(z.literal("")),
});

const settlementAmountsSchema = z.object({
  toGuarantor: z.string().regex(AMOUNT),
  toLandlord: z.string().regex(AMOUNT),
});

const proposeWithReasonSchema = settlementAmountsSchema.extend({
  reason: z.string().max(500).optional().or(z.literal("")),
});

export const returnUnilateralPayloadSchema = z.object({
  amount: z.string().regex(/^\d+(\.\d{1,7})?$/),
});

export const extensionPayloadSchema = z.object({
  newEndDate: z.iso.date(),
  newAmount: z.string().regex(/^\d+(\.\d{1,7})?$/),
});

export type ProposePayload = z.infer<typeof proposePayloadSchema>;
export type ReturnUnilateralPayload = z.infer<typeof returnUnilateralPayloadSchema>;
export type ExtensionPayload = z.infer<typeof extensionPayloadSchema>;

export type StepPayload = {
  propose?: ProposePayload;
  returnUnilateral?: ReturnUnilateralPayload;
  extension?: ExtensionPayload;
};

type Context = {
  user: User;
  contract: RentalContract;
  guarantee: Guarantee;
  role: PartyRole;
  onChainId: bigint;
  wallet: string;
  openProposal: Proposal | null;
  pendingExtension: Extension | null;
};

export type StepOutcome =
  | { mode: "sign"; xdr: string; step: ChainStep }
  | { mode: "done"; step: ChainStep; txHash: string | null; simulated: boolean };

const TX_KIND: Record<ChainStep, (typeof blockchainTransactions.kind.enumValues)[number]> = {
  create: "CREATE_GUARANTEE",
  fund: "FUND_GUARANTEE",
  cancel: "CANCEL_GUARANTEE",
  propose: "PROPOSE_SETTLEMENT",
  accept: "ACCEPT_SETTLEMENT",
  reject: "REJECT_SETTLEMENT",
  execute: "EXECUTE_SETTLEMENT",
  "return-unilateral": "RETURN_TO_GUARANTOR",
  "extend-propose": "PROPOSE_EXTENSION",
  "extend-accept": "ACCEPT_EXTENSION",
  "extend-cancel": "CANCEL_EXTENSION",
};

async function loadContext(user: User, contractId: string): Promise<Context> {
  const [row] = await db
    .select({ contract: rentalContracts, guarantee: guarantees })
    .from(rentalContracts)
    .leftJoin(guarantees, eq(guarantees.contractId, rentalContracts.id))
    .where(eq(rentalContracts.id, contractId));

  if (!row?.contract) throw notFound("Contract not found", "contractNotFound");
  if (!row.guarantee) throw notFound("Guarantee not found for this contract", "guaranteeNotFound");

  const role = roleOf(row.contract, user.id);
  const [currentProposal, currentExtension] = await Promise.all([
    openProposal(contractId),
    pendingExtension(contractId),
  ]);
  return {
    user,
    contract: row.contract,
    guarantee: row.guarantee,
    role,
    onChainId: BigInt(row.guarantee.onChainId),
    wallet:
      role === "GUARANTOR" ? row.contract.guarantorWallet : (row.contract.landlordWallet ?? ""),
    openProposal: currentProposal,
    pendingExtension: currentExtension,
  };
}

async function openProposal(contractId: string) {
  const [proposal] = await db
    .select()
    .from(proposals)
    .where(
      and(eq(proposals.contractId, contractId), eq(proposals.status, "PENDING")),
    );
  return proposal ?? null;
}

async function lastProposalRound(contractId: string): Promise<number> {
  const [row] = await db
    .select({ round: proposals.round })
    .from(proposals)
    .where(eq(proposals.contractId, contractId))
    .orderBy(desc(proposals.round))
    .limit(1);
  return row?.round ?? 0;
}

async function pendingExtension(contractId: string) {
  const [row] = await db
    .select()
    .from(extensions)
    .where(and(eq(extensions.contractId, contractId), eq(extensions.status, "PENDING")));
  return row ?? null;
}

const lockedOf = (guarantee: Guarantee) => guarantee.lockedAmount ?? guarantee.amount;

/**
 * Validates the step against the off-chain state machine and returns a builder
 * for the matching contract call. The call itself is only built when the chain
 * is configured, so demo mode never needs on-chain addresses.
 */
function planStep(ctx: Context, step: ChainStep, payload: StepPayload): () => ContractCall {
  const { contract, guarantee, role, onChainId } = ctx;
  const amount = toStroops(contract.guaranteeAmount);
  const locked = lockedOf(guarantee);
  const inNegotiation = contract.status === "RETURN_REQUESTED" || contract.status === "NEGOTIATION";

  switch (step) {
    case "create": {
      if (role !== "GUARANTOR") throw forbidden("Only the guarantor registers the guarantee", "onlyGuarantorRegisters");
      if (contract.status !== "AWAITING_FUNDING") {
        throw badRequest("The guarantee is not waiting for the deposit", "notAwaitingDeposit");
      }
      if (guarantee.status !== "CREATED") {
        throw badRequest("The guarantee is already registered on Stellar", "guaranteeAlreadyRegistered");
      }
      if (!contract.landlordWallet) {
        throw badRequest("The landlord has not connected a wallet yet", "notAwaitingDeposit");
      }
      return () =>
        calls.createGuarantee({
          id: onChainId,
          guarantor: contract.guarantorWallet,
          landlord: contract.landlordWallet!,
          amount,
          endDate: BigInt(Math.floor(contract.endDate.getTime() / 1000)),
        });
    }
    case "fund": {
      if (role !== "GUARANTOR") throw forbidden("Only the guarantor can fund the guarantee", "onlyGuarantorFunds");
      if (contract.status !== "AWAITING_FUNDING") {
        throw badRequest("The guarantee is not waiting for the deposit", "notAwaitingDeposit");
      }
      return () => calls.fundGuarantee(onChainId);
    }
    case "cancel": {
      if (role !== "GUARANTOR") {
        throw forbidden("Only the guarantor can cancel the guarantee", "onlyGuarantorCancels");
      }
      if (contract.status !== "AWAITING_FUNDING") {
        throw badRequest("Only a guarantee that has not been funded yet can be cancelled", "notPending");
      }
      return () => calls.cancelGuarantee(onChainId, ctx.wallet);
    }
    case "propose": {
      if (ctx.pendingExtension) {
        throw badRequest(
          "Resolve or cancel the pending extension before requesting a return",
          "extensionAlreadyPending",
        );
      }
      const proposal = settlementAmountsSchema.parse(payload.propose);
      if (!amountsWithinLocked(proposal.toGuarantor, proposal.toLandlord, locked)) {
        throw badRequest(`The split cannot exceed ${formatUsdc(locked)}`, "exceedsLocked");
      }
      if (contract.status !== "ACTIVE" && contract.status !== "EXPIRED" && !inNegotiation) {
        throw badRequest("There is nothing to negotiate right now", "notActive");
      }
      return () =>
        calls.proposeSettlement({
          id: onChainId,
          proposer: ctx.wallet,
          toGuarantor: toStroops(proposal.toGuarantor),
          toLandlord: toStroops(proposal.toLandlord),
        });
    }
    case "accept": {
      if (!inNegotiation || !ctx.openProposal) {
        throw badRequest("There is no proposal to accept", "noSettlementToAccept");
      }
      if (ctx.openProposal.proposedBy === ctx.user.id) {
        throw forbidden("You cannot accept your own proposal", "cannotAcceptOwnProposal");
      }
      if (!amountsWithinLocked(ctx.openProposal.toGuarantor, ctx.openProposal.toLandlord, locked)) {
        throw badRequest(`The split cannot exceed ${formatUsdc(locked)}`, "exceedsLocked");
      }
      return () => calls.acceptSettlement(onChainId, ctx.wallet);
    }
    case "reject": {
      if (!inNegotiation || !ctx.openProposal) {
        throw badRequest("There is no proposal to reject", "noSettlementToReject");
      }
      if (ctx.openProposal.proposedBy === ctx.user.id) {
        throw forbidden("You cannot reject your own proposal", "cannotRejectOwnProposal");
      }
      if (!payload.propose?.reason?.trim()) {
        throw badRequest("A reason is required", "reasonRequired");
      }
      return () => calls.rejectSettlement(onChainId, ctx.wallet);
    }
    case "execute": {
      if (contract.status !== "AGREED") {
        throw badRequest("The parties have not agreed on a distribution yet", "noAgreementYet");
      }
      return () => calls.executeSettlement(onChainId);
    }
    case "return-unilateral": {
      if (role !== "LANDLORD") throw forbidden("Only the landlord can return funds unilaterally", "onlyLandlordReturns");
      if (contract.status !== "ACTIVE" && contract.status !== "EXPIRED") {
        throw badRequest("The guarantee is not active", "notActive");
      }
      if (ctx.pendingExtension) {
        throw badRequest(
          "Resolve or cancel the pending extension before returning funds",
          "extensionAlreadyPending",
        );
      }
      const { amount: returnAmount } = returnUnilateralPayloadSchema.parse(payload.returnUnilateral);
      if (!amountsWithinLocked(returnAmount, "0", locked)) {
        throw badRequest(`The amount cannot exceed ${formatUsdc(locked)}`, "exceedsLocked");
      }
      return () => calls.returnToGuarantor(onChainId, toStroops(returnAmount));
    }
    case "extend-propose": {
      if (role !== "GUARANTOR") throw forbidden("Only the guarantor can propose an extension", "onlyGuarantorExtends");
      if (contract.status !== "ACTIVE" && contract.status !== "EXPIRED") {
        throw badRequest("The guarantee is not active", "notActive");
      }
      const ext = extensionPayloadSchema.parse(payload.extension);
      if (toStroops(ext.newAmount) <= 0n) {
        throw badRequest("The new amount must be greater than zero", "invalidInput");
      }
      return () =>
        calls.proposeExtension({
          id: onChainId,
          newEndDate: BigInt(Math.floor(new Date(ext.newEndDate).getTime() / 1000)),
          newAmount: toStroops(ext.newAmount),
        });
    }
    case "extend-accept": {
      if (role !== "LANDLORD") throw forbidden("Only the landlord can accept an extension", "onlyLandlordAcceptsExtension");
      if (!ctx.pendingExtension) throw badRequest("There is no extension to accept", "noExtensionPending");
      return () => calls.acceptExtension(onChainId);
    }
    case "extend-cancel": {
      if (!ctx.pendingExtension) throw badRequest("There is no extension to cancel", "noExtensionPending");
      return () => calls.cancelExtension(onChainId, ctx.wallet);
    }
  }
}

/**
 * Minimal write executor: the plain `db` outside a transaction, or the `trx`
 * handle inside one. Every state write in a chain step must go through it so a
 * half-applied step can never be committed.
 */
type Executor = {
  insert: typeof db.insert;
  update: typeof db.update;
  delete: typeof db.delete;
};

async function setStatus(
  executor: Executor,
  contract: RentalContract,
  status: RentalContract["status"],
) {
  if (contract.status === status) return;
  assertTransition(contract.status, status);
  await executor
    .update(rentalContracts)
    .set({ status, updatedAt: new Date() })
    .where(eq(rentalContracts.id, contract.id));
}

async function applyStep(
  ctx: Context,
  step: ChainStep,
  payload: StepPayload,
  chain: { hash: string | null; ledger?: number; simulated: boolean },
) {
  const { contract, guarantee, user, role } = ctx;
  const now = new Date();
  const other =
    role === "GUARANTOR" ? contract.landlordId : contract.guarantorId;

  await db.transaction(async (trx) => {
  await trx.insert(blockchainTransactions).values({
    contractId: contract.id,
    kind: TX_KIND[step],
    status: "SUCCESS",
    txHash: chain.hash,
    ledger: chain.ledger ?? null,
    network: serverEnv.stellarNetwork(),
    simulated: chain.simulated,
    sourceAddress: ctx.wallet || null,
  });

  switch (step) {
    case "create": {
      await trx
        .update(guarantees)
        .set({
          sorobanContractId: serverEnv.sorobanContractId() || null,
          simulated: chain.simulated,
        })
        .where(eq(guarantees.id, guarantee.id));
      break;
    }
    case "fund": {
      await trx
        .update(guarantees)
        .set({
          status: "LOCKED",
          fundedAt: now,
          lockedAmount: contract.guaranteeAmount,
          fundedAmount: contract.guaranteeAmount,
          simulated: chain.simulated,
        })
        .where(eq(guarantees.id, guarantee.id));
      await setStatus(trx, contract, "ACTIVE");
      await notify(other, contract.id, "GUARANTEE_FUNDED", {
        amount: formatUsdc(contract.guaranteeAmount),
        reference: contract.reference,
      });
      break;
    }
    case "cancel": {
      await trx
        .update(guarantees)
        .set({ status: "CANCELLED", lockedAmount: "0" })
        .where(eq(guarantees.id, guarantee.id));
      await setStatus(trx, contract, "CANCELLED");
      await notify(other, contract.id, "GUARANTEE_CANCELLED_UNFUNDED", {
        name: user.name,
        reference: contract.reference,
      });
      break;
    }
    case "propose": {
      const proposal = proposeWithReasonSchema.parse(payload.propose);
      const current = await openProposal(contract.id);
      const previousRound = await lastProposalRound(contract.id);
      if (current) {
        await trx
          .update(proposals)
          .set({ status: "SUPERSEDED" })
          .where(eq(proposals.id, current.id));
      }
      const [created] = await db
        .insert(proposals)
        .values({
          contractId: contract.id,
          kind: "SETTLEMENT",
          proposedBy: user.id,
          proposedByRole: role,
          toGuarantor: proposal.toGuarantor,
          toLandlord: proposal.toLandlord,
          reason: proposal.reason || null,
          round: previousRound + 1,
        })
        .returning();
      await trx.insert(proposalActions).values({
        proposalId: created.id,
        actorId: user.id,
        actorRole: role,
        action: current ? "COUNTER" : "PROPOSE",
        note: proposal.reason || null,
      });
      const nextStatus =
        contract.status === "RETURN_REQUESTED" || contract.status === "NEGOTIATION"
          ? "NEGOTIATION"
          : "RETURN_REQUESTED";
      await setStatus(trx, contract, nextStatus);
      await notify(other, contract.id, "RETURN_REQUESTED", {
        name: user.name,
        toGuarantor: formatUsdc(proposal.toGuarantor),
        toLandlord: formatUsdc(proposal.toLandlord),
        reference: contract.reference,
      });
      break;
    }
    case "accept": {
      const current = await openProposal(contract.id);
      if (!current) throw badRequest("There is no proposal to accept", "noSettlementToAccept");
      if (current.proposedBy === user.id) {
        throw forbidden("You cannot accept your own proposal", "cannotAcceptOwnProposal");
      }
      await trx
        .update(proposals)
        .set({ status: "ACCEPTED" })
        .where(eq(proposals.id, current.id));
      await trx.insert(proposalActions).values({
        proposalId: current.id,
        actorId: user.id,
        actorRole: role,
        action: "ACCEPT",
      });
      const fee = feeForStroops(toStroops(current.toGuarantor));
      await trx.insert(agreements).values({
        contractId: contract.id,
        proposalId: current.id,
        toGuarantor: current.toGuarantor,
        toLandlord: current.toLandlord,
        feeAmount: fromStroops(fee),
        guarantorAcceptedAt: role === "GUARANTOR" || current.proposedByRole === "GUARANTOR" ? now : null,
        landlordAcceptedAt: role === "LANDLORD" || current.proposedByRole === "LANDLORD" ? now : null,
      });
      await setStatus(trx, contract, "AGREED");
      await notify(other, contract.id, "RETURN_APPROVED", {
        name: user.name,
        reference: contract.reference,
      });
      break;
    }
    case "reject": {
      const current = await openProposal(contract.id);
      if (!current) throw badRequest("There is no proposal to reject", "noSettlementToReject");
      const reason = proposePayloadSchema.shape.reason.optional().parse(payload.propose?.reason);
      await trx
        .update(proposals)
        .set({ status: "REJECTED" })
        .where(eq(proposals.id, current.id));
      await trx.insert(proposalActions).values({
        proposalId: current.id,
        actorId: user.id,
        actorRole: role,
        action: "REJECT",
        note: reason || null,
      });
      await setStatus(trx, contract, restingStatus(contract));
      await notify(other, contract.id, "RETURN_REJECTED", {
        name: user.name,
        reference: contract.reference,
        reason: reason ?? "",
      });
      break;
    }
    case "execute": {
      const [agreement] = await db
        .select()
        .from(agreements)
        .where(and(eq(agreements.contractId, contract.id), sql`${agreements.executedAt} is null`))
        .orderBy(desc(agreements.createdAt));
      const paidOut = toStroops(agreement?.toGuarantor ?? "0") + toStroops(agreement?.toLandlord ?? "0");
      const newLocked = lockedOf(guarantee) ? toStroops(lockedOf(guarantee)) - paidOut : 0n;

      await trx
        .update(guarantees)
        .set({
          lockedAmount: fromStroops(newLocked),
          status: newLocked <= 0n ? "RELEASED" : "LOCKED",
          releasedAt: newLocked <= 0n ? now : null,
        })
        .where(eq(guarantees.id, guarantee.id));

      if (agreement) {
        await trx
          .update(agreements)
          .set({ executedAt: now })
          .where(eq(agreements.id, agreement.id));
      }

      if (ctx.pendingExtension) {
        await trx
          .update(extensions)
          .set({ status: "CANCELLED", resolvedAt: now })
          .where(eq(extensions.id, ctx.pendingExtension.id));
      }

      await setStatus(trx, contract, newLocked <= 0n ? "COMPLETED" : restingStatus(contract));
      await notify(other, contract.id, "RETURN_EXECUTED", {
        reference: contract.reference,
      });
      break;
    }
    case "return-unilateral": {
      const { amount: returnAmount } = returnUnilateralPayloadSchema.parse(payload.returnUnilateral);
      const amountStroops = toStroops(returnAmount);
      const fee = feeForStroops(amountStroops);
      const newLocked = toStroops(lockedOf(guarantee)) - amountStroops;

      const [created] = await db
        .insert(proposals)
        .values({
          contractId: contract.id,
          kind: "UNILATERAL_RETURN",
          proposedBy: user.id,
          proposedByRole: "LANDLORD",
          toGuarantor: returnAmount,
          toLandlord: "0",
          status: "ACCEPTED",
        })
        .returning();
      await trx.insert(agreements).values({
        contractId: contract.id,
        proposalId: created.id,
        toGuarantor: returnAmount,
        toLandlord: "0",
        feeAmount: fromStroops(fee),
        landlordAcceptedAt: now,
        executedAt: now,
      });

      await trx
        .update(guarantees)
        .set({
          lockedAmount: fromStroops(newLocked),
          status: newLocked <= 0n ? "RELEASED" : "LOCKED",
          releasedAt: newLocked <= 0n ? now : null,
        })
        .where(eq(guarantees.id, guarantee.id));

      if (ctx.pendingExtension) {
        await trx
          .update(extensions)
          .set({ status: "CANCELLED", resolvedAt: now })
          .where(eq(extensions.id, ctx.pendingExtension.id));
      }

      await setStatus(trx, contract, newLocked <= 0n ? "COMPLETED" : restingStatus(contract));
      await notify(other, contract.id, "RETURN_UNILATERAL", {
        name: user.name,
        amount: formatUsdc(returnAmount),
        reference: contract.reference,
      });
      break;
    }
    case "extend-propose": {
      const ext = extensionPayloadSchema.parse(payload.extension);
      const newAmountStroops = toStroops(ext.newAmount);
      const lockedStroops = toStroops(lockedOf(guarantee));
      const topUp = newAmountStroops > lockedStroops ? newAmountStroops - lockedStroops : 0n;

      const existing = await pendingExtension(contract.id);
      if (existing) {
        await trx
          .update(extensions)
          .set({ status: "CANCELLED", resolvedAt: now })
          .where(eq(extensions.id, existing.id));
      }

      await trx.insert(extensions).values({
        contractId: contract.id,
        proposedNewEndDate: new Date(ext.newEndDate),
        proposedNewAmount: ext.newAmount,
        topUpAmount: fromStroops(topUp),
      });

      await notify(other, contract.id, "EXTENSION_PROPOSED", {
        name: user.name,
        reference: contract.reference,
        amount: ext.newAmount,
        date: ext.newEndDate,
      });
      break;
    }
    case "extend-accept": {
      const pending = await pendingExtension(contract.id);
      if (!pending) throw badRequest("There is no extension to accept", "noExtensionPending");

      const lockedStroops = toStroops(lockedOf(guarantee));
      const newAmountStroops = toStroops(pending.proposedNewAmount);
      const topUp = toStroops(pending.topUpAmount);
      const refund = newAmountStroops < lockedStroops ? lockedStroops - newAmountStroops : 0n;
      const newLocked = lockedStroops - refund + topUp;
      const newFunded = toStroops(guarantee.fundedAmount ?? guarantee.amount) + topUp;

      await trx
        .update(extensions)
        .set({ status: "ACCEPTED", refundAmount: fromStroops(refund), resolvedAt: now })
        .where(eq(extensions.id, pending.id));

      await trx
        .update(guarantees)
        .set({
          lockedAmount: fromStroops(newLocked),
          fundedAmount: fromStroops(newFunded),
          status: newLocked <= 0n ? "RELEASED" : "LOCKED",
        })
        .where(eq(guarantees.id, guarantee.id));

      await trx
        .update(rentalContracts)
        .set({
          endDate: pending.proposedNewEndDate,
          guaranteeAmount: pending.proposedNewAmount,
          updatedAt: now,
        })
        .where(eq(rentalContracts.id, contract.id));

      if (
        ctx.openProposal &&
        toStroops(ctx.openProposal.toGuarantor) +
          toStroops(ctx.openProposal.toLandlord) >
          newLocked
      ) {
        await trx
          .update(proposals)
          .set({ status: "SUPERSEDED" })
          .where(eq(proposals.id, ctx.openProposal.id));
      }

      await setStatus(trx, { ...contract }, newLocked <= 0n ? "COMPLETED" : "ACTIVE");
      await notify(other, contract.id, "EXTENSION_ACCEPTED", {
        name: user.name,
        reference: contract.reference,
      });
      break;
    }
    case "extend-cancel": {
      const pending = await pendingExtension(contract.id);
      if (!pending) throw badRequest("There is no extension to cancel", "noExtensionPending");
      await trx
        .update(extensions)
        .set({ status: "CANCELLED", resolvedAt: now })
        .where(eq(extensions.id, pending.id));
      await notify(other, contract.id, "EXTENSION_CANCELLED", {
        name: user.name,
        reference: contract.reference,
      });
      break;
    }
  }
  });
}

/**
 * Runs a step. When the acting wallet is not server-held, the caller gets an
 * XDR to sign in their wallet and finishes through {@link completeStep}.
 */
export async function startStep(
  user: User,
  contractId: string,
  step: ChainStep,
  payload: StepPayload = {},
): Promise<StepOutcome> {
  const ctx = await loadContext(user, contractId);
  const buildCall = planStep(ctx, step, payload);

  if (!isChainConfigured()) {
    await applyStep(ctx, step, payload, { hash: null, simulated: true });
    return { mode: "done", step, txHash: null, simulated: true };
  }

  const call = buildCall();

  if (step === "execute") {
    const result = await platformSignAndSubmit(call);
    await applyStep(ctx, step, payload, {
      hash: result.hash,
      ledger: result.ledger,
      simulated: false,
    });
    return { mode: "done", step, txHash: result.hash, simulated: false };
  }

  const demoSecret = demoSecretFor(ctx.wallet);
  if (demoSecret) {
    const result = await signAndSubmit(demoSecret, call);
    await applyStep(ctx, step, payload, {
      hash: result.hash,
      ledger: result.ledger,
      simulated: false,
    });
    return { mode: "done", step, txHash: result.hash, simulated: false };
  }

  const xdr = await buildCallXdr(ctx.wallet, call);
  return { mode: "sign", xdr, step };
}

/** Submits a transaction signed by the user's wallet and records the result. */
export async function completeStep(
  user: User,
  contractId: string,
  step: ChainStep,
  payload: StepPayload,
  signedXdr: string,
): Promise<StepOutcome> {
  const ctx = await loadContext(user, contractId);
  assertMatchesCall(signedXdr, planStep(ctx, step, payload)(), ctx.wallet);

  let result: SubmitResult;
  try {
    result = await submitSignedXdr(signedXdr);
  } catch (error) {
    await db.insert(blockchainTransactions).values({
      contractId: ctx.contract.id,
      kind: TX_KIND[step],
      status: "FAILED",
      network: serverEnv.stellarNetwork(),
      sourceAddress: ctx.wallet,
      errorMessage: error instanceof Error ? error.message : "Unknown error",
    });
    throw error;
  }

  await applyStep(ctx, step, payload, {
    hash: result.hash,
    ledger: result.ledger,
    simulated: false,
  });
  return { mode: "done", step, txHash: result.hash, simulated: false };
}
