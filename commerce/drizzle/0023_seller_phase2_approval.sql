ALTER TYPE "commerce"."product_approval_action" ADD VALUE 'DELETE';--> statement-breakpoint
ALTER TABLE "commerce"."product_approvals" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "commerce"."product_approvals" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "commerce"."product_approvals" ADD COLUMN "payload" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "product_approvals_one_pending" ON "commerce"."product_approvals" USING btree ("product_id") WHERE "commerce"."product_approvals"."status" = 'PENDING';--> statement-breakpoint
ALTER TABLE "commerce"."product_approvals" ADD CONSTRAINT "product_approvals_rejection_reason" CHECK ("commerce"."product_approvals"."status" <> 'REJECTED' or ("commerce"."product_approvals"."reason" is not null and btrim("commerce"."product_approvals"."reason") <> ''));