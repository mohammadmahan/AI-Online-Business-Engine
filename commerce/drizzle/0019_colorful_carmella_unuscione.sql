CREATE TABLE "commerce"."social_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"channel" "commerce"."social_channel" NOT NULL,
	"caption" text DEFAULT '' NOT NULL,
	"telegram_text" text DEFAULT '' NOT NULL,
	"hashtags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"meta_description" text DEFAULT '' NOT NULL,
	"seo_keywords" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"image_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"aspect_ratio" text DEFAULT '4:5' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"staged_bundle_id" text,
	"staged_slot" timestamp with time zone,
	"staged_revision" integer,
	"approved_revision" integer,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	"created_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "social_drafts_channel_phase1" CHECK ("commerce"."social_drafts"."channel" in ('TELEGRAM', 'INSTAGRAM')),
	CONSTRAINT "social_drafts_revision_positive" CHECK ("commerce"."social_drafts"."revision" >= 1),
	CONSTRAINT "social_drafts_aspect_ratio_closed" CHECK ("commerce"."social_drafts"."aspect_ratio" in ('1:1', '4:5', '16:9')),
	CONSTRAINT "social_drafts_caption_length" CHECK (char_length("commerce"."social_drafts"."caption") <= 2200),
	CONSTRAINT "social_drafts_telegram_length" CHECK (char_length("commerce"."social_drafts"."telegram_text") <= 1024),
	CONSTRAINT "social_drafts_meta_length" CHECK (char_length("commerce"."social_drafts"."meta_description") <= 160),
	CONSTRAINT "social_drafts_staging_consistent" CHECK (("commerce"."social_drafts"."staged_bundle_id" is null) = ("commerce"."social_drafts"."staged_slot" is null) and ("commerce"."social_drafts"."staged_bundle_id" is null) = ("commerce"."social_drafts"."staged_revision" is null)),
	CONSTRAINT "social_drafts_staged_revision_current" CHECK ("commerce"."social_drafts"."staged_revision" is null or "commerce"."social_drafts"."staged_revision" <= "commerce"."social_drafts"."revision"),
	CONSTRAINT "social_drafts_approval_consistent" CHECK (("commerce"."social_drafts"."approved_at" is null) = ("commerce"."social_drafts"."approved_revision" is null)),
	CONSTRAINT "social_drafts_approved_revision_current" CHECK ("commerce"."social_drafts"."approved_revision" is null or "commerce"."social_drafts"."approved_revision" <= "commerce"."social_drafts"."revision"),
	CONSTRAINT "social_drafts_hashtags_is_array" CHECK (jsonb_typeof("commerce"."social_drafts"."hashtags") = 'array'),
	CONSTRAINT "social_drafts_seo_keywords_is_array" CHECK (jsonb_typeof("commerce"."social_drafts"."seo_keywords") = 'array'),
	CONSTRAINT "social_drafts_image_ids_is_array" CHECK (jsonb_typeof("commerce"."social_drafts"."image_ids") = 'array')
);
--> statement-breakpoint
ALTER TABLE "commerce"."social_drafts" ADD CONSTRAINT "social_drafts_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "commerce"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "social_drafts_product_channel_unique" ON "commerce"."social_drafts" USING btree ("product_id","channel");--> statement-breakpoint
CREATE INDEX "social_drafts_channel_updated_idx" ON "commerce"."social_drafts" USING btree ("channel","updated_at");