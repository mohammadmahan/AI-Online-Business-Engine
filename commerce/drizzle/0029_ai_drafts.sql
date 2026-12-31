CREATE TYPE "commerce"."ai_draft_mode" AS ENUM('deterministic', 'ai', 'fallback');--> statement-breakpoint
CREATE TYPE "commerce"."ai_draft_status" AS ENUM('DRAFT', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TABLE "commerce"."ai_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"text" text NOT NULL,
	"mode" "commerce"."ai_draft_mode" NOT NULL,
	"facts" jsonb NOT NULL,
	"model" text DEFAULT '' NOT NULL,
	"status" "commerce"."ai_draft_status" DEFAULT 'DRAFT' NOT NULL,
	"created_by" text NOT NULL,
	"approved_by" text,
	"approved_at" timestamp with time zone,
	"rejected_by" text,
	"rejected_at" timestamp with time zone,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_drafts_text_length" CHECK (char_length("commerce"."ai_drafts"."text") between 1 and 4096),
	CONSTRAINT "ai_drafts_facts_object" CHECK (jsonb_typeof("commerce"."ai_drafts"."facts") = 'object'),
	CONSTRAINT "ai_drafts_created_by_nonempty" CHECK (btrim("commerce"."ai_drafts"."created_by") <> ''),
	CONSTRAINT "ai_drafts_decision_fields" CHECK (("commerce"."ai_drafts"."status" = 'DRAFT' and "commerce"."ai_drafts"."approved_by" is null and "commerce"."ai_drafts"."approved_at" is null and "commerce"."ai_drafts"."rejected_by" is null and "commerce"."ai_drafts"."rejected_at" is null and "commerce"."ai_drafts"."rejection_reason" is null) or ("commerce"."ai_drafts"."status" = 'APPROVED' and "commerce"."ai_drafts"."approved_by" is not null and btrim("commerce"."ai_drafts"."approved_by") <> '' and "commerce"."ai_drafts"."approved_at" is not null and "commerce"."ai_drafts"."rejected_by" is null and "commerce"."ai_drafts"."rejected_at" is null and "commerce"."ai_drafts"."rejection_reason" is null) or ("commerce"."ai_drafts"."status" = 'REJECTED' and "commerce"."ai_drafts"."approved_by" is null and "commerce"."ai_drafts"."approved_at" is null and "commerce"."ai_drafts"."rejected_by" is not null and btrim("commerce"."ai_drafts"."rejected_by") <> '' and "commerce"."ai_drafts"."rejected_at" is not null and "commerce"."ai_drafts"."rejection_reason" is not null and char_length(btrim("commerce"."ai_drafts"."rejection_reason")) between 1 and 500)),
	CONSTRAINT "ai_drafts_updated_after_created" CHECK ("commerce"."ai_drafts"."updated_at" >= "commerce"."ai_drafts"."created_at"),
	CONSTRAINT "ai_drafts_model_honest" CHECK (("commerce"."ai_drafts"."mode" = 'deterministic' and "commerce"."ai_drafts"."model" = '') or ("commerce"."ai_drafts"."mode" <> 'deterministic' and btrim("commerce"."ai_drafts"."model") <> ''))
);
--> statement-breakpoint
ALTER TABLE "commerce"."ai_drafts" ADD CONSTRAINT "ai_drafts_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "commerce"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_drafts_product_created_idx" ON "commerce"."ai_drafts" USING btree ("product_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ai_drafts_status_created_idx" ON "commerce"."ai_drafts" USING btree ("status","created_at" DESC NULLS LAST);--> statement-breakpoint
COMMENT ON TABLE "commerce"."ai_drafts" IS 'Batch-5b offline-AI drafts for human approval only. Draft-only: DRAFT -> APPROVED | REJECTED once; APPROVED and REJECTED are terminal and inert. No publication consumer exists for this table.';--> statement-breakpoint
COMMENT ON COLUMN "commerce"."ai_drafts"."facts" IS 'Immutable snapshot of the exact database display strings (productName, priceText, stockText, sku); approval never recalculates it.';--> statement-breakpoint
COMMENT ON COLUMN "commerce"."ai_drafts"."status" IS 'DRAFT is the only initial state; APPROVED and REJECTED are terminal and inert (no social_post_outbox, notification_outbox, social_publish_jobs or scheduler consumer).';--> statement-breakpoint
COMMENT ON COLUMN "commerce"."ai_drafts"."mode" IS 'Honest provenance: deterministic (no model call, model empty), ai (model paraphrase passed all deterministic guards) or fallback (model attempted, clean deterministic text retained).'