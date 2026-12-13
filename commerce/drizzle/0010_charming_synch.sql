CREATE TYPE "commerce"."social_channel" AS ENUM('INSTAGRAM', 'TELEGRAM');--> statement-breakpoint
CREATE TYPE "commerce"."social_post_status" AS ENUM('DRAFT', 'QUEUED', 'SENT_MOCK');--> statement-breakpoint
CREATE TABLE "commerce"."social_post_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"channel" "commerce"."social_channel" NOT NULL,
	"status" "commerce"."social_post_status" DEFAULT 'DRAFT' NOT NULL,
	"content" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "social_post_outbox_content_length" CHECK (char_length("commerce"."social_post_outbox"."content") between 1 and 4096),
	CONSTRAINT "social_post_outbox_delivery_consistent" CHECK (("commerce"."social_post_outbox"."status" = 'SENT_MOCK') = ("commerce"."social_post_outbox"."sent_at" is not null)),
	CONSTRAINT "social_post_outbox_payload_is_object" CHECK (jsonb_typeof("commerce"."social_post_outbox"."payload") = 'object')
);
--> statement-breakpoint
ALTER TABLE "commerce"."social_post_outbox" ADD CONSTRAINT "social_post_outbox_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "commerce"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "social_post_outbox_product_channel_unique" ON "commerce"."social_post_outbox" USING btree ("product_id","channel");--> statement-breakpoint
CREATE INDEX "social_post_outbox_status_created_idx" ON "commerce"."social_post_outbox" USING btree ("status","created_at");