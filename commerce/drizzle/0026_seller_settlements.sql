CREATE TYPE "commerce"."seller_settlement_status" AS ENUM('PENDING', 'APPROVED', 'PAID', 'REJECTED');--> statement-breakpoint
CREATE TABLE "commerce"."seller_settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_id" uuid NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"gross_amount" bigint NOT NULL,
	"commission_rate_percent" integer NOT NULL,
	"commission_amount" bigint NOT NULL,
	"payable_amount" bigint NOT NULL,
	"currency" varchar(3) DEFAULT 'IRT' NOT NULL,
	"status" "commerce"."seller_settlement_status" DEFAULT 'PENDING' NOT NULL,
	"reviewed_by" varchar(255),
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"paid_by" varchar(255),
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_settlements_period_valid" CHECK ("commerce"."seller_settlements"."period_end" > "commerce"."seller_settlements"."period_start"),
	CONSTRAINT "seller_settlements_gross_non_negative" CHECK ("commerce"."seller_settlements"."gross_amount" >= 0),
	CONSTRAINT "seller_settlements_rate_range" CHECK ("commerce"."seller_settlements"."commission_rate_percent" >= 0 and "commerce"."seller_settlements"."commission_rate_percent" <= 100),
	CONSTRAINT "seller_settlements_commission_non_negative" CHECK ("commerce"."seller_settlements"."commission_amount" >= 0),
	CONSTRAINT "seller_settlements_payable_non_negative" CHECK ("commerce"."seller_settlements"."payable_amount" >= 0),
	CONSTRAINT "seller_settlements_amounts_reconcile" CHECK ("commerce"."seller_settlements"."commission_amount" + "commerce"."seller_settlements"."payable_amount" = "commerce"."seller_settlements"."gross_amount"),
	CONSTRAINT "seller_settlements_currency_irt" CHECK ("commerce"."seller_settlements"."currency" = 'IRT'),
	CONSTRAINT "seller_settlements_status_consistent" CHECK (("commerce"."seller_settlements"."status" = 'PENDING' and "commerce"."seller_settlements"."reviewed_by" is null and "commerce"."seller_settlements"."reviewed_at" is null and "commerce"."seller_settlements"."rejection_reason" is null and "commerce"."seller_settlements"."paid_by" is null and "commerce"."seller_settlements"."paid_at" is null) or ("commerce"."seller_settlements"."status" = 'APPROVED' and "commerce"."seller_settlements"."reviewed_by" is not null and "commerce"."seller_settlements"."reviewed_at" is not null and "commerce"."seller_settlements"."rejection_reason" is null and "commerce"."seller_settlements"."paid_by" is null and "commerce"."seller_settlements"."paid_at" is null) or ("commerce"."seller_settlements"."status" = 'REJECTED' and "commerce"."seller_settlements"."reviewed_by" is not null and "commerce"."seller_settlements"."reviewed_at" is not null and "commerce"."seller_settlements"."rejection_reason" is not null and btrim("commerce"."seller_settlements"."rejection_reason") <> '' and char_length("commerce"."seller_settlements"."rejection_reason") <= 1000 and "commerce"."seller_settlements"."paid_by" is null and "commerce"."seller_settlements"."paid_at" is null) or ("commerce"."seller_settlements"."status" = 'PAID' and "commerce"."seller_settlements"."reviewed_by" is not null and "commerce"."seller_settlements"."reviewed_at" is not null and "commerce"."seller_settlements"."rejection_reason" is null and "commerce"."seller_settlements"."paid_by" is not null and "commerce"."seller_settlements"."paid_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "commerce"."seller_settlements" ADD CONSTRAINT "seller_settlements_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "commerce"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "seller_settlements_seller_period_unique" ON "commerce"."seller_settlements" USING btree ("seller_id","period_start","period_end");--> statement-breakpoint
CREATE INDEX "seller_settlements_seller_created_idx" ON "commerce"."seller_settlements" USING btree ("seller_id","created_at");--> statement-breakpoint
CREATE INDEX "seller_settlements_status_idx" ON "commerce"."seller_settlements" USING btree ("status");