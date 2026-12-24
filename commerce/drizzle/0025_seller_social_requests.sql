CREATE TYPE "commerce"."seller_social_request_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TABLE "commerce"."seller_social_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"channel" "commerce"."social_channel" DEFAULT 'TELEGRAM' NOT NULL,
	"status" "commerce"."seller_social_request_status" DEFAULT 'PENDING' NOT NULL,
	"reviewed_by" varchar(255),
	"reviewed_at" timestamp with time zone,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_social_requests_channel_telegram" CHECK ("commerce"."seller_social_requests"."channel" = 'TELEGRAM'),
	CONSTRAINT "seller_social_requests_review_consistent" CHECK (("commerce"."seller_social_requests"."status" = 'PENDING' and "commerce"."seller_social_requests"."reviewed_by" is null and "commerce"."seller_social_requests"."reviewed_at" is null) or ("commerce"."seller_social_requests"."status" <> 'PENDING' and "commerce"."seller_social_requests"."reviewed_by" is not null and "commerce"."seller_social_requests"."reviewed_at" is not null)),
	CONSTRAINT "seller_social_requests_rejection_reason" CHECK ("commerce"."seller_social_requests"."status" <> 'REJECTED' or ("commerce"."seller_social_requests"."reason" is not null and btrim("commerce"."seller_social_requests"."reason") <> '' and char_length("commerce"."seller_social_requests"."reason") <= 1000))
);
--> statement-breakpoint
ALTER TABLE "commerce"."seller_social_requests" ADD CONSTRAINT "seller_social_requests_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "commerce"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."seller_social_requests" ADD CONSTRAINT "seller_social_requests_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "commerce"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seller_social_requests_seller_created_idx" ON "commerce"."seller_social_requests" USING btree ("seller_id","created_at");--> statement-breakpoint
CREATE INDEX "seller_social_requests_product_channel_idx" ON "commerce"."seller_social_requests" USING btree ("product_id","channel");--> statement-breakpoint
CREATE INDEX "seller_social_requests_status_idx" ON "commerce"."seller_social_requests" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "seller_social_requests_one_pending" ON "commerce"."seller_social_requests" USING btree ("seller_id","product_id","channel") WHERE "commerce"."seller_social_requests"."status" = 'PENDING';