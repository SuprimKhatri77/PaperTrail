CREATE TYPE "public"."code_document_kind" AS ENUM('proposal', 'report', 'internship');--> statement-breakpoint
CREATE TYPE "public"."code_status" AS ENUM('active', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."code_tier" AS ENUM('manual', 'ai_prompt');--> statement-breakpoint
CREATE TABLE "access_code_devices" (
	"code_id" uuid NOT NULL,
	"device_hash" text NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "access_code_devices_code_id_device_hash_pk" PRIMARY KEY("code_id","device_hash")
);
--> statement-breakpoint
CREATE TABLE "access_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code_hash" text NOT NULL,
	"code_tail" text NOT NULL,
	"document_kind" "code_document_kind" NOT NULL,
	"tier" "code_tier" NOT NULL,
	"status" "code_status" DEFAULT 'active' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"first_used_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"identity_hash" text,
	"identity_changes" integer DEFAULT 0 NOT NULL,
	"anchor" integer[],
	"downloads" integer DEFAULT 0 NOT NULL,
	"max_downloads" integer DEFAULT 10 NOT NULL,
	CONSTRAINT "access_codes_codeHash_unique" UNIQUE("code_hash"),
	CONSTRAINT "access_codes_downloads_range" CHECK ("access_codes"."downloads" >= 0 and "access_codes"."downloads" <= "access_codes"."max_downloads"),
	CONSTRAINT "access_codes_identity_changes_positive" CHECK ("access_codes"."identity_changes" >= 0)
);
--> statement-breakpoint
ALTER TABLE "access_code_devices" ADD CONSTRAINT "access_code_devices_code_id_access_codes_id_fk" FOREIGN KEY ("code_id") REFERENCES "public"."access_codes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_codes_created_at_idx" ON "access_codes" USING btree ("created_at" DESC NULLS LAST);