CREATE TYPE "commerce"."product_approval_action" AS ENUM('CREATE', 'EDIT_PRICE', 'EDIT_STOCK');--> statement-breakpoint
CREATE TYPE "commerce"."product_approval_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "commerce"."seller_payout_status" AS ENUM('REQUESTED', 'APPROVED', 'PAID');--> statement-breakpoint
CREATE TYPE "commerce"."seller_status" AS ENUM('PENDING', 'ACTIVE', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "commerce"."user_role" AS ENUM('SELLER');--> statement-breakpoint
CREATE TABLE "commerce"."product_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"action" "commerce"."product_approval_action" NOT NULL,
	"status" "commerce"."product_approval_status" DEFAULT 'PENDING' NOT NULL,
	"reviewed_by" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_approvals_review_consistent" CHECK (("commerce"."product_approvals"."status" = 'PENDING' and "commerce"."product_approvals"."reviewed_by" is null) or ("commerce"."product_approvals"."status" <> 'PENDING' and "commerce"."product_approvals"."reviewed_by" is not null))
);
--> statement-breakpoint
CREATE TABLE "commerce"."seller_payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"status" "commerce"."seller_payout_status" DEFAULT 'REQUESTED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_payouts_amount_positive" CHECK ("commerce"."seller_payouts"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "commerce"."sellers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"shop_name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"phone" varchar(32) NOT NULL,
	"status" "commerce"."seller_status" DEFAULT 'PENDING' NOT NULL,
	"commission_percent" integer DEFAULT 10 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sellers_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "sellers_slug_unique" UNIQUE("slug"),
	CONSTRAINT "sellers_commission_percent_range" CHECK ("commerce"."sellers"."commission_percent" >= 0 and "commerce"."sellers"."commission_percent" <= 100)
);
--> statement-breakpoint
CREATE TABLE "commerce"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" "commerce"."user_role" DEFAULT 'SELLER' NOT NULL,
	"phone" varchar(32) NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
ALTER TABLE "commerce"."order_items" ADD COLUMN "seller_id" uuid;--> statement-breakpoint
ALTER TABLE "commerce"."products" ADD COLUMN "seller_id" uuid;--> statement-breakpoint
ALTER TABLE "commerce"."product_approvals" ADD CONSTRAINT "product_approvals_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "commerce"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."seller_payouts" ADD CONSTRAINT "seller_payouts_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "commerce"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."sellers" ADD CONSTRAINT "sellers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "commerce"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_approvals_product_id_idx" ON "commerce"."product_approvals" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "product_approvals_status_idx" ON "commerce"."product_approvals" USING btree ("status");--> statement-breakpoint
CREATE INDEX "seller_payouts_seller_id_idx" ON "commerce"."seller_payouts" USING btree ("seller_id");--> statement-breakpoint
CREATE INDEX "sellers_status_idx" ON "commerce"."sellers" USING btree ("status");--> statement-breakpoint
ALTER TABLE "commerce"."order_items" ADD CONSTRAINT "order_items_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "commerce"."sellers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commerce"."products" ADD CONSTRAINT "products_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "commerce"."sellers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_items_seller_id_idx" ON "commerce"."order_items" USING btree ("seller_id");--> statement-breakpoint
CREATE INDEX "products_seller_id_idx" ON "commerce"."products" USING btree ("seller_id");