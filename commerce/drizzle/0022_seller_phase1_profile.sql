ALTER TABLE "commerce"."sellers" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "commerce"."sellers" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "commerce"."sellers" ADD COLUMN "image_path" text;--> statement-breakpoint
ALTER TABLE "commerce"."sellers" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "commerce"."sellers" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."sellers" ADD CONSTRAINT "sellers_image_reference_complete" CHECK (("commerce"."sellers"."image_path" is null and "commerce"."sellers"."image_url" is null) or ("commerce"."sellers"."image_path" is not null and "commerce"."sellers"."image_path" <> '' and "commerce"."sellers"."image_url" is not null and "commerce"."sellers"."image_url" <> ''));