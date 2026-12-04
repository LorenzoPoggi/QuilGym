CREATE TABLE "store_delivery_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"local_radius_km" double precision DEFAULT 5 NOT NULL,
	"local_fee_ars" integer DEFAULT 0 NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_delivery_settings_singleton_check" CHECK ("store_delivery_settings"."id" = 1),
	CONSTRAINT "store_delivery_settings_radius_check" CHECK ("store_delivery_settings"."local_radius_km" > 0 and "store_delivery_settings"."local_radius_km" <= 30),
	CONSTRAINT "store_delivery_settings_fee_check" CHECK ("store_delivery_settings"."local_fee_ars" >= 0)
);
