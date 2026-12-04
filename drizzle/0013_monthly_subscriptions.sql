CREATE TYPE "public"."subscription_status" AS ENUM('pending', 'authorized', 'paused', 'cancelled', 'payment_failed');--> statement-breakpoint
CREATE TABLE "monthly_subscription_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"subscription_id" uuid NOT NULL,
	"variant_id" integer NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"variant_label" text,
	"slug" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_ars" integer NOT NULL,
	CONSTRAINT "monthly_subscription_items_values_check" CHECK ("monthly_subscription_items"."quantity" > 0 and "monthly_subscription_items"."unit_price_ars" >= 0)
);
--> statement-breakpoint
CREATE TABLE "monthly_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"provider_id" text,
	"status" "subscription_status" DEFAULT 'pending' NOT NULL,
	"reason" text NOT NULL,
	"payer_email" text NOT NULL,
	"frequency" integer DEFAULT 1 NOT NULL,
	"frequency_type" text DEFAULT 'months' NOT NULL,
	"discount_percent" integer DEFAULT 10 NOT NULL,
	"subtotal_ars" integer NOT NULL,
	"discount_ars" integer NOT NULL,
	"total_ars" integer NOT NULL,
	"delivery" "delivery_method" NOT NULL,
	"address" jsonb,
	"next_payment_at" timestamp with time zone,
	"authorized_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "monthly_subscriptions_provider_id_unique" UNIQUE("provider_id"),
	CONSTRAINT "monthly_subscriptions_amount_check" CHECK ("monthly_subscriptions"."frequency" > 0 and "monthly_subscriptions"."discount_percent" between 0 and 100 and "monthly_subscriptions"."subtotal_ars" >= 0 and "monthly_subscriptions"."discount_ars" >= 0 and "monthly_subscriptions"."discount_ars" <= "monthly_subscriptions"."subtotal_ars" and "monthly_subscriptions"."total_ars" = "monthly_subscriptions"."subtotal_ars" - "monthly_subscriptions"."discount_ars")
);
--> statement-breakpoint
CREATE TABLE "subscription_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subscription_id" uuid NOT NULL,
	"cycle_date" date NOT NULL,
	"sent_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subscription_id" uuid NOT NULL,
	"provider_payment_id" text NOT NULL,
	"status" text NOT NULL,
	"amount_ars" integer NOT NULL,
	"order_id" uuid,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_payments_provider_payment_id_unique" UNIQUE("provider_payment_id")
);
--> statement-breakpoint
ALTER TABLE "monthly_subscription_items" ADD CONSTRAINT "monthly_subscription_items_subscription_id_monthly_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."monthly_subscriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monthly_subscription_items" ADD CONSTRAINT "monthly_subscription_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monthly_subscriptions" ADD CONSTRAINT "monthly_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_emails" ADD CONSTRAINT "subscription_emails_subscription_id_monthly_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."monthly_subscriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_subscription_id_monthly_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."monthly_subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "monthly_subscription_items_subscription_idx" ON "monthly_subscription_items" USING btree ("subscription_id");--> statement-breakpoint
CREATE INDEX "monthly_subscriptions_user_idx" ON "monthly_subscriptions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "monthly_subscriptions_status_idx" ON "monthly_subscriptions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "subscription_emails_cycle_idx" ON "subscription_emails" USING btree ("subscription_id","cycle_date");--> statement-breakpoint
CREATE INDEX "subscription_payments_subscription_idx" ON "subscription_payments" USING btree ("subscription_id","created_at");