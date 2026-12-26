ALTER TABLE "commerce"."sellers" ALTER COLUMN "commission_percent" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "commerce"."sellers" ALTER COLUMN "commission_percent" DROP NOT NULL;--> statement-breakpoint
UPDATE "commerce"."sellers" SET "commission_percent" = NULL WHERE "commission_percent" = 10;