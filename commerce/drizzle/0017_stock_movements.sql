CREATE TYPE "commerce"."stock_movement_kind" AS ENUM('RESERVATION', 'CANCEL', 'RETURN', 'MANUAL_ADJUST');--> statement-breakpoint
CREATE TYPE "commerce"."stock_movement_source" AS ENUM('STOREFRONT', 'MERCHANT_PANEL', 'PAYMENT_CALLBACK', 'SYSTEM');--> statement-breakpoint
CREATE TABLE "commerce"."stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"variant_id" uuid NOT NULL,
	"order_id" uuid,
	"movement_kind" "commerce"."stock_movement_kind" NOT NULL,
	"quantity_delta" integer NOT NULL,
	"resulting_stock" integer NOT NULL,
	"source" "commerce"."stock_movement_source" NOT NULL,
	"reason" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movements_resulting_stock_non_negative" CHECK ("commerce"."stock_movements"."resulting_stock" >= 0),
	CONSTRAINT "stock_movements_quantity_delta_non_zero" CHECK ("commerce"."stock_movements"."quantity_delta" <> 0),
	CONSTRAINT "stock_movements_reason_length" CHECK (char_length("commerce"."stock_movements"."reason") between 1 and 64)
);
--> statement-breakpoint
ALTER TABLE "commerce"."stock_movements" ADD CONSTRAINT "stock_movements_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "commerce"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."stock_movements" ADD CONSTRAINT "stock_movements_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "commerce"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movements_order_driven_unique" ON "commerce"."stock_movements" USING btree ("order_id","variant_id","movement_kind") WHERE "commerce"."stock_movements"."order_id" is not null and "commerce"."stock_movements"."movement_kind" in ('RESERVATION', 'CANCEL', 'RETURN');--> statement-breakpoint
CREATE INDEX "stock_movements_variant_created_idx" ON "commerce"."stock_movements" USING btree ("variant_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_movements_order_created_idx" ON "commerce"."stock_movements" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_movements_created_idx" ON "commerce"."stock_movements" USING btree ("created_at");