CREATE TYPE "commerce"."order_payment_method" AS ENUM('ONLINE', 'CASH_ON_DELIVERY');--> statement-breakpoint
ALTER TYPE "commerce"."order_status" ADD VALUE 'DELIVERED';--> statement-breakpoint
ALTER TYPE "commerce"."order_status" ADD VALUE 'RETURNED';--> statement-breakpoint
ALTER TYPE "commerce"."order_status" ADD VALUE 'REFUNDED';--> statement-breakpoint
ALTER TABLE "commerce"."orders" ADD COLUMN "payment_method" "commerce"."order_payment_method" DEFAULT 'ONLINE' NOT NULL;
