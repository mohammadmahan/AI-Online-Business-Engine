CREATE TYPE "commerce"."operational_alert_kind" AS ENUM('SOCIAL_JOB_DEAD_LETTER', 'NOTIFICATION_DELIVERY_FAILED', 'PAYMENT_VERIFICATION_FAILED');--> statement-breakpoint
CREATE TYPE "commerce"."operational_alert_severity" AS ENUM('WARNING', 'ERROR', 'CRITICAL');--> statement-breakpoint
CREATE TYPE "commerce"."operational_alert_status" AS ENUM('OPEN', 'RESOLVED');--> statement-breakpoint
CREATE TABLE "commerce"."operational_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "commerce"."operational_alert_kind" NOT NULL,
	"severity" "commerce"."operational_alert_severity" NOT NULL,
	"dedupe_key" varchar(200) NOT NULL,
	"status" "commerce"."operational_alert_status" DEFAULT 'OPEN' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurrences" integer DEFAULT 1 NOT NULL,
	"last_occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "operational_alerts_dedupe_key_length" CHECK (char_length("commerce"."operational_alerts"."dedupe_key") between 1 and 200),
	CONSTRAINT "operational_alerts_occurrences_positive" CHECK ("commerce"."operational_alerts"."occurrences" >= 1),
	CONSTRAINT "operational_alerts_resolution_consistent" CHECK (("commerce"."operational_alerts"."status" = 'RESOLVED') = ("commerce"."operational_alerts"."resolved_at" is not null)),
	CONSTRAINT "operational_alerts_metadata_is_object" CHECK (jsonb_typeof("commerce"."operational_alerts"."metadata") = 'object')
);
--> statement-breakpoint
CREATE UNIQUE INDEX "operational_alerts_open_dedupe_key_unique" ON "commerce"."operational_alerts" USING btree ("dedupe_key") WHERE "commerce"."operational_alerts"."status" = 'OPEN';--> statement-breakpoint
CREATE INDEX "operational_alerts_open_last_occurred_idx" ON "commerce"."operational_alerts" USING btree ("status","last_occurred_at");