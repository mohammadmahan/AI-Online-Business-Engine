CREATE TYPE "commerce"."seller_payout_request_status" AS ENUM('REQUESTED', 'COMPLETED', 'REJECTED');--> statement-breakpoint
CREATE TABLE "commerce"."seller_payout_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"settlement_id" uuid NOT NULL,
	"seller_id" uuid NOT NULL,
	"iban" varchar(26) NOT NULL,
	"note" text,
	"status" "commerce"."seller_payout_request_status" DEFAULT 'REQUESTED' NOT NULL,
	"reviewed_by" varchar(255),
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"completed_by" varchar(255),
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_payout_requests_iban_format" CHECK ("commerce"."seller_payout_requests"."iban" ~ '^IR[0-9]{24}$'),
	CONSTRAINT "seller_payout_requests_note_valid" CHECK ("commerce"."seller_payout_requests"."note" is null or (btrim("commerce"."seller_payout_requests"."note") <> '' and char_length("commerce"."seller_payout_requests"."note") <= 500)),
	CONSTRAINT "seller_payout_requests_status_consistent" CHECK (("commerce"."seller_payout_requests"."status" = 'REQUESTED' and "commerce"."seller_payout_requests"."reviewed_by" is null and "commerce"."seller_payout_requests"."reviewed_at" is null and "commerce"."seller_payout_requests"."rejection_reason" is null and "commerce"."seller_payout_requests"."completed_by" is null and "commerce"."seller_payout_requests"."completed_at" is null) or ("commerce"."seller_payout_requests"."status" = 'REJECTED' and "commerce"."seller_payout_requests"."reviewed_by" is not null and "commerce"."seller_payout_requests"."reviewed_at" is not null and "commerce"."seller_payout_requests"."rejection_reason" is not null and btrim("commerce"."seller_payout_requests"."rejection_reason") <> '' and char_length("commerce"."seller_payout_requests"."rejection_reason") <= 1000 and "commerce"."seller_payout_requests"."completed_by" is null and "commerce"."seller_payout_requests"."completed_at" is null) or ("commerce"."seller_payout_requests"."status" = 'COMPLETED' and "commerce"."seller_payout_requests"."completed_by" is not null and "commerce"."seller_payout_requests"."completed_at" is not null and "commerce"."seller_payout_requests"."reviewed_by" is null and "commerce"."seller_payout_requests"."reviewed_at" is null and "commerce"."seller_payout_requests"."rejection_reason" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "seller_settlements_id_seller_unique" ON "commerce"."seller_settlements" USING btree ("id","seller_id");--> statement-breakpoint
ALTER TABLE "commerce"."seller_payout_requests" ADD CONSTRAINT "seller_payout_requests_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "commerce"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."seller_payout_requests" ADD CONSTRAINT "seller_payout_requests_settlement_seller_fk" FOREIGN KEY ("settlement_id","seller_id") REFERENCES "commerce"."seller_settlements"("id","seller_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "seller_payout_requests_one_active" ON "commerce"."seller_payout_requests" USING btree ("settlement_id") WHERE "commerce"."seller_payout_requests"."status" = 'REQUESTED';--> statement-breakpoint
CREATE INDEX "seller_payout_requests_settlement_created_idx" ON "commerce"."seller_payout_requests" USING btree ("settlement_id","created_at");--> statement-breakpoint
CREATE INDEX "seller_payout_requests_seller_created_idx" ON "commerce"."seller_payout_requests" USING btree ("seller_id","created_at");--> statement-breakpoint
CREATE INDEX "seller_payout_requests_status_idx" ON "commerce"."seller_payout_requests" USING btree ("status");