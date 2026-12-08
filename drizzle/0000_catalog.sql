CREATE TYPE "public"."file_kind" AS ENUM('pdf', 'image');--> statement-breakpoint
CREATE TYPE "public"."program_level" AS ENUM('diploma', 'bachelor', 'master', 'mphil', 'phd');--> statement-breakpoint
CREATE TYPE "public"."resource_kind" AS ENUM('question_paper', 'note');--> statement-breakpoint
CREATE TYPE "public"."resource_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "public"."term_system" AS ENUM('semester', 'annual');--> statement-breakpoint
CREATE TABLE "programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"university_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text,
	"level" "program_level" NOT NULL,
	"term_system" "term_system" NOT NULL,
	"term_count" smallint NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "programs_term_count_range" CHECK ("programs"."term_count" between 1 and 12)
);
--> statement-breakpoint
CREATE TABLE "resource_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"resource_id" uuid NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"kind" "file_kind" NOT NULL,
	"storage_key" text NOT NULL,
	"url" text NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"width" integer,
	"height" integer,
	"page_count" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resource_files_storageKey_unique" UNIQUE("storage_key"),
	CONSTRAINT "resource_files_size_positive" CHECK ("resource_files"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE TABLE "resources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_id" uuid NOT NULL,
	"kind" "resource_kind" NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"year" smallint,
	"exam_label" text,
	"unit_number" smallint,
	"unit_title" text,
	"status" "resource_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"view_count" integer DEFAULT 0 NOT NULL,
	"download_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resources_paper_has_year" CHECK ("resources"."kind" <> 'question_paper' or "resources"."year" is not null),
	CONSTRAINT "resources_units_only_on_notes" CHECK ("resources"."kind" = 'note' or ("resources"."unit_number" is null and "resources"."unit_title" is null)),
	CONSTRAINT "resources_year_range" CHECK ("resources"."year" is null or "resources"."year" between 1950 and 2200),
	CONSTRAINT "resources_unit_positive" CHECK ("resources"."unit_number" is null or "resources"."unit_number" >= 1),
	CONSTRAINT "resources_published_has_date" CHECK ("resources"."status" = 'draft' or "resources"."published_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "school_classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"grade" smallint NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_classes_slug_unique" UNIQUE("slug"),
	CONSTRAINT "school_classes_grade_unique" UNIQUE("grade"),
	CONSTRAINT "school_classes_grade_range" CHECK ("school_classes"."grade" between 1 and 12)
);
--> statement-breakpoint
CREATE TABLE "subjects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"code" text,
	"description" text,
	"program_id" uuid,
	"term" smallint,
	"class_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subjects_single_parent" CHECK (("subjects"."program_id" is not null and "subjects"."term" is not null and "subjects"."class_id" is null)
        or ("subjects"."class_id" is not null and "subjects"."program_id" is null and "subjects"."term" is null)),
	CONSTRAINT "subjects_term_positive" CHECK ("subjects"."term" is null or "subjects"."term" >= 1)
);
--> statement-breakpoint
CREATE TABLE "universities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text,
	"location" text,
	"website" text,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "universities_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_files" ADD CONSTRAINT "resource_files_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_class_id_school_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."school_classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "programs_university_slug_key" ON "programs" USING btree ("university_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "resource_files_resource_position_key" ON "resource_files" USING btree ("resource_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "resources_subject_slug_key" ON "resources" USING btree ("subject_id","slug");--> statement-breakpoint
CREATE INDEX "resources_subject_kind_status_idx" ON "resources" USING btree ("subject_id","kind","status");--> statement-breakpoint
CREATE INDEX "resources_published_recent_idx" ON "resources" USING btree ("published_at" DESC NULLS LAST) WHERE "resources"."status" = 'published';--> statement-breakpoint
CREATE UNIQUE INDEX "subjects_program_term_slug_key" ON "subjects" USING btree ("program_id","term","slug") WHERE "subjects"."program_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "subjects_class_slug_key" ON "subjects" USING btree ("class_id","slug") WHERE "subjects"."class_id" is not null;