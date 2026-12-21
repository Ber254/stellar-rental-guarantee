import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const contractStatusEnum = pgEnum("contract_status", [
  "DRAFT",
  "PENDING_ACCEPTANCE",
  "AWAITING_FUNDING",
  "ACTIVE",
  "RETURN_REQUESTED",
  "NEGOTIATION",
  "AGREED",
  "RELEASED",
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
  "EXPIRED",
]);

export const partyRoleEnum = pgEnum("party_role", ["GUARANTOR", "LANDLORD"]);

export const proposalKindEnum = pgEnum("proposal_kind", [
  "SETTLEMENT",
  "UNILATERAL_RETURN",
]);

export const proposalStatusEnum = pgEnum("proposal_status", [
  "PENDING",
  "ACCEPTED",
  "REJECTED",
  "SUPERSEDED",
]);

export const proposalActionEnum = pgEnum("proposal_action", [
  "PROPOSE",
  "ACCEPT",
  "REJECT",
  "COUNTER",
]);

export const extensionStatusEnum = pgEnum("extension_status", [
  "PENDING",
  "ACCEPTED",
  "CANCELLED",
]);

export const txKindEnum = pgEnum("tx_kind", [
  "CREATE_GUARANTEE",
  "FUND_GUARANTEE",
  "CANCEL_GUARANTEE",
  "PROPOSE_SETTLEMENT",
  "ACCEPT_SETTLEMENT",
  "REJECT_SETTLEMENT",
  "EXECUTE_SETTLEMENT",
  "RETURN_TO_GUARANTOR",
  "PROPOSE_EXTENSION",
  "ACCEPT_EXTENSION",
  "CANCEL_EXTENSION",
]);

export const txStatusEnum = pgEnum("tx_status", [
  "PENDING",
  "SUCCESS",
  "FAILED",
]);

export const guaranteeStatusEnum = pgEnum("guarantee_status", [
  "CREATED",
  "LOCKED",
  "RELEASED",
  "CANCELLED",
]);

export const notificationKindEnum = pgEnum("notification_kind", [
  "GUARANTEE_RECEIVED",
  "GUARANTEE_ACCEPTED",
  "GUARANTEE_REJECTED_BY_LANDLORD",
  "GUARANTEE_WITHDRAWN",
  "GUARANTEE_CANCELLED_UNFUNDED",
  "GUARANTEE_EXPIRED",
  "GUARANTEE_FUNDED",
  "RETURN_REQUESTED",
  "RETURN_APPROVED",
  "RETURN_REJECTED",
  "RETURN_EXECUTED",
  "RETURN_UNILATERAL",
  "EXTENSION_PROPOSED",
  "EXTENSION_ACCEPTED",
  "EXTENSION_CANCELLED",
]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    lastName: text("last_name"),
    photoUrl: text("photo_url"),
    alias: text("alias"),
    passwordHash: text("password_hash").notNull(),
    stellarAddress: text("stellar_address"),
    /**
     * The partner that manages this user through the Safexy Core API, if any.
     * NULL = self-registered web user. Partner API keys may only act as users
     * of their own partner (security review 2026-12-21, finding A2).
     */
    partnerId: uuid("partner_id").references(() => partners.id, {
      onDelete: "set null",
    }),
    /**
     * Bumped on logout. Session tokens carry the version they were issued
     * with, so bumping it revokes every token issued before (including a
     * stolen one).
     */
    sessionVersion: integer("session_version").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("users_email_unique").on(table.email),
    uniqueIndex("users_alias_unique").on(table.alias),
  ],
);

export const userAliasHistory = pgTable(
  "user_alias_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("user_alias_history_user_idx").on(table.userId)],
);

export const properties = pgTable("properties", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: text("label").notNull(),
  address: text("address").notNull(),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const rentalContracts = pgTable(
  "rental_contracts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull(),
    propertyId: uuid("property_id").references(() => properties.id, {
      onDelete: "restrict",
    }),
    guarantorId: uuid("guarantor_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    landlordId: uuid("landlord_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    guarantorWallet: text("guarantor_wallet").notNull(),
    landlordWallet: text("landlord_wallet"),
    guaranteeAmount: numeric("guarantee_amount", {
      precision: 20,
      scale: 7,
    }).notNull(),
    rentAmount: numeric("rent_amount", { precision: 20, scale: 7 }),
    /**
     * Real-estate agency management fee. It is informational only: the agency
     * bills it outside the escrow, Safexy never custodies or moves this money.
     */
    agencyFeeAmount: numeric("agency_fee_amount", {
      precision: 20,
      scale: 7,
    }),
    agencyFeeLabel: text("agency_fee_label"),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }).notNull(),
    notes: text("notes"),
    status: contractStatusEnum("status").notNull().default("DRAFT"),
    rejectionReason: text("rejection_reason"),
    /** Legacy invitation link, no longer generated: guarantees are sent by alias. */
    inviteToken: text("invite_token"),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("rental_contracts_reference_unique").on(table.reference),
    uniqueIndex("rental_contracts_invite_token_unique").on(table.inviteToken),
    index("rental_contracts_guarantor_idx").on(table.guarantorId),
    index("rental_contracts_landlord_idx").on(table.landlordId),
    check("rental_contracts_guarantee_amount_positive", sql`${table.guaranteeAmount} > 0`),
    check("rental_contracts_rent_amount_non_negative", sql`${table.rentAmount} >= 0`),
    check("rental_contracts_agency_fee_non_negative", sql`${table.agencyFeeAmount} >= 0`),
    check("rental_contracts_period_valid", sql`${table.endDate} > ${table.startDate}`),
  ],
);

export const guarantees = pgTable(
  "guarantees",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => rentalContracts.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 20, scale: 7 }).notNull(),
    lockedAmount: numeric("locked_amount", { precision: 20, scale: 7 }),
    fundedAmount: numeric("funded_amount", { precision: 20, scale: 7 }),
    assetCode: text("asset_code").notNull().default("USDC"),
    onChainId: text("on_chain_id").notNull(),
    sorobanContractId: text("soroban_contract_id"),
    status: guaranteeStatusEnum("status").notNull().default("CREATED"),
    simulated: boolean("simulated").notNull().default(false),
    fundedAt: timestamp("funded_at", { withTimezone: true }),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("guarantees_contract_unique").on(table.contractId),
    uniqueIndex("guarantees_on_chain_id_unique").on(table.onChainId),
    check("guarantees_amount_positive", sql`${table.amount} > 0`),
    check("guarantees_locked_non_negative", sql`${table.lockedAmount} >= 0`),
    check("guarantees_funded_non_negative", sql`${table.fundedAmount} >= 0`),
    check(
      "guarantees_locked_within_funded",
      sql`${table.lockedAmount} is null or ${table.fundedAmount} is null or ${table.lockedAmount} <= ${table.fundedAmount}`,
    ),
  ],
);

export const proposals = pgTable(
  "proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => rentalContracts.id, { onDelete: "cascade" }),
    kind: proposalKindEnum("kind").notNull().default("SETTLEMENT"),
    proposedBy: uuid("proposed_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    proposedByRole: partyRoleEnum("proposed_by_role").notNull(),
    toGuarantor: numeric("to_guarantor", { precision: 20, scale: 7 }).notNull(),
    toLandlord: numeric("to_landlord", { precision: 20, scale: 7 }).notNull(),
    reason: text("reason"),
    status: proposalStatusEnum("status").notNull().default("PENDING"),
    round: integer("round").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("proposals_contract_idx").on(table.contractId),
    check("proposals_to_guarantor_non_negative", sql`${table.toGuarantor} >= 0`),
    check("proposals_to_landlord_non_negative", sql`${table.toLandlord} >= 0`),
  ],
);

export const proposalActions = pgTable(
  "proposal_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    actorRole: partyRoleEnum("actor_role").notNull(),
    action: proposalActionEnum("action").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("proposal_actions_proposal_idx").on(table.proposalId)],
);

export const agreements = pgTable(
  "agreements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => rentalContracts.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "restrict" }),
    toGuarantor: numeric("to_guarantor", { precision: 20, scale: 7 }).notNull(),
    toLandlord: numeric("to_landlord", { precision: 20, scale: 7 }).notNull(),
    feeAmount: numeric("fee_amount", { precision: 20, scale: 7 }),
    guarantorAcceptedAt: timestamp("guarantor_accepted_at", {
      withTimezone: true,
    }),
    landlordAcceptedAt: timestamp("landlord_accepted_at", {
      withTimezone: true,
    }),
    executedAt: timestamp("executed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("agreements_contract_idx").on(table.contractId),
    check("agreements_to_guarantor_non_negative", sql`${table.toGuarantor} >= 0`),
    check("agreements_to_landlord_non_negative", sql`${table.toLandlord} >= 0`),
    check(
      "agreements_fee_within_guarantor_share",
      sql`${table.feeAmount} >= 0 and ${table.feeAmount} <= ${table.toGuarantor}`,
    ),
  ],
);

export const extensions = pgTable(
  "extensions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => rentalContracts.id, { onDelete: "cascade" }),
    proposedNewEndDate: timestamp("proposed_new_end_date", {
      withTimezone: true,
    }).notNull(),
    proposedNewAmount: numeric("proposed_new_amount", {
      precision: 20,
      scale: 7,
    }).notNull(),
    topUpAmount: numeric("top_up_amount", { precision: 20, scale: 7 })
      .notNull()
      .default("0"),
    refundAmount: numeric("refund_amount", { precision: 20, scale: 7 })
      .notNull()
      .default("0"),
    status: extensionStatusEnum("status").notNull().default("PENDING"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    index("extensions_contract_idx").on(table.contractId),
    check("extensions_new_amount_positive", sql`${table.proposedNewAmount} > 0`),
    check("extensions_top_up_non_negative", sql`${table.topUpAmount} >= 0`),
    check("extensions_refund_non_negative", sql`${table.refundAmount} >= 0`),
  ],
);

export const blockchainTransactions = pgTable(
  "blockchain_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => rentalContracts.id, { onDelete: "cascade" }),
    kind: txKindEnum("kind").notNull(),
    status: txStatusEnum("status").notNull().default("PENDING"),
    txHash: text("tx_hash"),
    ledger: integer("ledger"),
    network: text("network").notNull().default("testnet"),
    simulated: boolean("simulated").notNull().default(false),
    amount: numeric("amount", { precision: 20, scale: 7 }),
    sourceAddress: text("source_address"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("blockchain_transactions_contract_idx").on(table.contractId),
    check("blockchain_transactions_amount_non_negative", sql`${table.amount} >= 0`),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    contractId: uuid("contract_id").references(() => rentalContracts.id, {
      onDelete: "cascade",
    }),
    kind: notificationKindEnum("kind").notNull(),
    /** Interpolation values for `notifications.bodies[kind]` in the dictionary. */
    data: jsonb("data").$type<Record<string, string>>(),
    // Legacy pre-rendered English text, kept only for notifications created
    // before the kind+data model — never written by new code.
    title: text("title"),
    body: text("body"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("notifications_user_idx").on(table.userId)],
);

export const contractCounters = pgTable("contract_counters", {
  year: integer("year").primaryKey(),
  lastNumber: integer("last_number").notNull().default(0),
});

/**
 * A partner is an institution (fintech, brokerage, property platform) that
 * embeds Safexy through the headless API. Each partner holds API keys and its
 * own end-user relationships; Safexy still never custodies funds.
 */
export const partners = pgTable("partners", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** First characters of the key: enough to list and revoke, useless to an attacker. */
    keyPrefix: text("key_prefix").notNull(),
    /** SHA-256 of the full key. The key itself is never stored. */
    keyHash: text("key_hash").notNull(),
    scopes: text("scopes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("api_keys_prefix_idx").on(table.keyPrefix),
    index("api_keys_partner_idx").on(table.partnerId),
  ],
);

export const webhookStatusEnum = pgEnum("webhook_status", [
  "PENDING",
  "DELIVERED",
  "FAILED",
]);

export const webhookSubscriptions = pgTable(
  "webhook_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    /** Per-subscription signing secret, shown once at creation. Never stored in logs. */
    secret: text("secret").notNull(),
    /** Notification kinds to receive; empty means every state transition. */
    events: text("events")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("webhook_subscriptions_partner_idx").on(table.partnerId)],
);

export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => webhookSubscriptions.id, { onDelete: "cascade" }),
    contractId: uuid("contract_id"),
    kind: text("kind").notNull(),
    payload: jsonb("payload").notNull(),
    status: webhookStatusEnum("status").notNull().default("PENDING"),
    attempts: integer("attempts").notNull().default(0),
    /** When the next retry is due; pending deliveries are picked up by the cron. */
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastError: text("last_error"),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("webhook_deliveries_status_idx").on(table.status, table.nextAttemptAt),
    index("webhook_deliveries_subscription_idx").on(table.subscriptionId),
  ],
);

export type User = typeof users.$inferSelect;
export type RentalContract = typeof rentalContracts.$inferSelect;
export type Guarantee = typeof guarantees.$inferSelect;
export type Proposal = typeof proposals.$inferSelect;
export type Agreement = typeof agreements.$inferSelect;
export type Extension = typeof extensions.$inferSelect;
export type BlockchainTransaction = typeof blockchainTransactions.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Property = typeof properties.$inferSelect;
export type Partner = typeof partners.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type WebhookSubscription = typeof webhookSubscriptions.$inferSelect;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type ContractStatus = RentalContract["status"];
export type PartyRole = Proposal["proposedByRole"];
