ALTER TABLE "agreements" ADD CONSTRAINT "agreements_to_guarantor_non_negative" CHECK ("agreements"."to_guarantor" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_to_landlord_non_negative" CHECK ("agreements"."to_landlord" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_fee_within_guarantor_share" CHECK ("agreements"."fee_amount" >= 0 and "agreements"."fee_amount" <= "agreements"."to_guarantor") NOT VALID;
--> statement-breakpoint
ALTER TABLE "blockchain_transactions" ADD CONSTRAINT "blockchain_transactions_amount_non_negative" CHECK ("blockchain_transactions"."amount" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "extensions" ADD CONSTRAINT "extensions_new_amount_positive" CHECK ("extensions"."proposed_new_amount" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "extensions" ADD CONSTRAINT "extensions_top_up_non_negative" CHECK ("extensions"."top_up_amount" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "extensions" ADD CONSTRAINT "extensions_refund_non_negative" CHECK ("extensions"."refund_amount" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "guarantees" ADD CONSTRAINT "guarantees_amount_positive" CHECK ("guarantees"."amount" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "guarantees" ADD CONSTRAINT "guarantees_locked_non_negative" CHECK ("guarantees"."locked_amount" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "guarantees" ADD CONSTRAINT "guarantees_funded_non_negative" CHECK ("guarantees"."funded_amount" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "guarantees" ADD CONSTRAINT "guarantees_locked_within_funded" CHECK ("guarantees"."locked_amount" is null or "guarantees"."funded_amount" is null or "guarantees"."locked_amount" <= "guarantees"."funded_amount") NOT VALID;
--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_to_guarantor_non_negative" CHECK ("proposals"."to_guarantor" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_to_landlord_non_negative" CHECK ("proposals"."to_landlord" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "rental_contracts" ADD CONSTRAINT "rental_contracts_guarantee_amount_positive" CHECK ("rental_contracts"."guarantee_amount" > 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "rental_contracts" ADD CONSTRAINT "rental_contracts_rent_amount_non_negative" CHECK ("rental_contracts"."rent_amount" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "rental_contracts" ADD CONSTRAINT "rental_contracts_agency_fee_non_negative" CHECK ("rental_contracts"."agency_fee_amount" >= 0) NOT VALID;
--> statement-breakpoint
ALTER TABLE "rental_contracts" ADD CONSTRAINT "rental_contracts_period_valid" CHECK ("rental_contracts"."end_date" > "rental_contracts"."start_date") NOT VALID;
--> statement-breakpoint
-- Rows written from now on must satisfy every constraint (NOT VALID still
-- enforces inserts and updates). Existing rows are validated here; if a legacy
-- row violates one, that constraint stays NOT VALID and a warning is logged
-- instead of failing the deploy.
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conrelid::regclass AS tbl, conname
    FROM pg_constraint
    WHERE NOT convalidated AND conname IN ('agreements_to_guarantor_non_negative', 'agreements_to_landlord_non_negative', 'agreements_fee_within_guarantor_share', 'blockchain_transactions_amount_non_negative', 'extensions_new_amount_positive', 'extensions_top_up_non_negative', 'extensions_refund_non_negative', 'guarantees_amount_positive', 'guarantees_locked_non_negative', 'guarantees_funded_non_negative', 'guarantees_locked_within_funded', 'proposals_to_guarantor_non_negative', 'proposals_to_landlord_non_negative', 'rental_contracts_guarantee_amount_positive', 'rental_contracts_rent_amount_non_negative', 'rental_contracts_agency_fee_non_negative', 'rental_contracts_period_valid')
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE %s VALIDATE CONSTRAINT %I', c.tbl, c.conname);
    EXCEPTION WHEN check_violation THEN
      RAISE WARNING 'constraint % left NOT VALID: existing rows violate it', c.conname;
    END;
  END LOOP;
END $$;
