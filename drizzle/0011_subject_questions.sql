CREATE TYPE "public"."catalog_edit_target" AS ENUM('resource', 'subject');--> statement-breakpoint
CREATE TYPE "public"."subject_question_kind" AS ENUM('repeated', 'practice');--> statement-breakpoint
CREATE TABLE "catalog_edits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target" "catalog_edit_target" NOT NULL,
	"target_id" uuid NOT NULL,
	"changes" jsonb NOT NULL,
	"reason" text NOT NULL,
	"made_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_edits_reason_present" CHECK (length(trim("catalog_edits"."reason")) > 0)
);
--> statement-breakpoint
CREATE TABLE "paper_texts" (
	"resource_id" uuid PRIMARY KEY NOT NULL,
	"text" text NOT NULL,
	"read_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subject_question_sources" (
	"question_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"session" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"label" text,
	CONSTRAINT "subject_question_sources_question_id_year_session_pk" PRIMARY KEY("question_id","year","session"),
	CONSTRAINT "subject_question_sources_year_range" CHECK ("subject_question_sources"."year" between 1950 and 2200),
	CONSTRAINT "subject_question_sources_session_present" CHECK (length(trim("subject_question_sources"."session")) > 0)
);
--> statement-breakpoint
CREATE TABLE "subject_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_id" uuid NOT NULL,
	"kind" "subject_question_kind" NOT NULL,
	"text" text NOT NULL,
	"topic" text,
	"marks" smallint,
	"status" "resource_status" DEFAULT 'draft' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subject_questions_text_present" CHECK (length(trim("subject_questions"."text")) > 0),
	CONSTRAINT "subject_questions_published_has_date" CHECK ("subject_questions"."status" = 'draft' or "subject_questions"."published_at" is not null),
	CONSTRAINT "subject_questions_marks_range" CHECK ("subject_questions"."marks" is null or "subject_questions"."marks" between 1 and 100)
);
--> statement-breakpoint
ALTER TABLE "paper_texts" ADD CONSTRAINT "paper_texts_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subject_question_sources" ADD CONSTRAINT "subject_question_sources_question_id_subject_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."subject_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subject_question_sources" ADD CONSTRAINT "subject_question_sources_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subject_questions" ADD CONSTRAINT "subject_questions_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_edits_target_idx" ON "catalog_edits" USING btree ("target","target_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "catalog_edits_created_idx" ON "catalog_edits" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "subject_question_sources_resource_idx" ON "subject_question_sources" USING btree ("resource_id");--> statement-breakpoint
CREATE INDEX "subject_questions_subject_idx" ON "subject_questions" USING btree ("subject_id","kind","status","position");