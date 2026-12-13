CREATE TYPE "commerce"."social_publish_job_status" AS ENUM('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'SKIPPED_OUT_OF_STOCK');--> statement-breakpoint
CREATE TABLE "commerce"."social_publish_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_job_id" uuid,
	"product_id" uuid NOT NULL,
	"channel" "commerce"."social_channel" NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"status" "commerce"."social_publish_job_status" DEFAULT 'PENDING' NOT NULL,
	"repeat_count" integer DEFAULT 1 NOT NULL,
	"current_iteration" integer DEFAULT 1 NOT NULL,
	"interval_hours" integer,
	"idempotency_key" text NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "social_publish_jobs_iteration_range" CHECK ("commerce"."social_publish_jobs"."current_iteration" between 1 and "commerce"."social_publish_jobs"."repeat_count"),
	CONSTRAINT "social_publish_jobs_repeat_range" CHECK ("commerce"."social_publish_jobs"."repeat_count" between 1 and 30),
	CONSTRAINT "social_publish_jobs_interval_consistent" CHECK (("commerce"."social_publish_jobs"."repeat_count" = 1) = ("commerce"."social_publish_jobs"."interval_hours" is null)),
	CONSTRAINT "social_publish_jobs_interval_range" CHECK ("commerce"."social_publish_jobs"."interval_hours" is null or "commerce"."social_publish_jobs"."interval_hours" between 1 and 720),
	CONSTRAINT "social_publish_jobs_failure_has_reason" CHECK ("commerce"."social_publish_jobs"."status" <> 'FAILED' or "commerce"."social_publish_jobs"."last_error" is not null)
);
--> statement-breakpoint
ALTER TABLE "commerce"."social_publish_jobs" ADD CONSTRAINT "social_publish_jobs_parent_job_id_social_publish_jobs_id_fk" FOREIGN KEY ("parent_job_id") REFERENCES "commerce"."social_publish_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."social_publish_jobs" ADD CONSTRAINT "social_publish_jobs_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "commerce"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "social_publish_jobs_idempotency_key_unique" ON "commerce"."social_publish_jobs" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "social_publish_jobs_status_scheduled_idx" ON "commerce"."social_publish_jobs" USING btree ("status","scheduled_at");--> statement-breakpoint
CREATE INDEX "social_publish_jobs_product_channel_scheduled_idx" ON "commerce"."social_publish_jobs" USING btree ("product_id","channel","scheduled_at");--> statement-breakpoint
CREATE INDEX "social_publish_jobs_parent_idx" ON "commerce"."social_publish_jobs" USING btree ("parent_job_id");