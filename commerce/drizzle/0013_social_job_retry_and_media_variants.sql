ALTER TYPE "commerce"."social_publish_job_status" ADD VALUE 'DEAD_LETTER';--> statement-breakpoint
ALTER TABLE "commerce"."product_images" ADD COLUMN "thumbnail_path" text;--> statement-breakpoint
ALTER TABLE "commerce"."product_images" ADD COLUMN "thumbnail_url" text;--> statement-breakpoint
ALTER TABLE "commerce"."social_publish_jobs" ADD COLUMN "last_error_stack" text;--> statement-breakpoint
ALTER TABLE "commerce"."social_publish_jobs" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "commerce"."social_publish_jobs" ADD CONSTRAINT "social_publish_jobs_attempts_non_negative" CHECK ("commerce"."social_publish_jobs"."attempts" >= 0);