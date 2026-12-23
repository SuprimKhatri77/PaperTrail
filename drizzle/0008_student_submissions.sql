CREATE TABLE "submission_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"kind" "file_kind" NOT NULL,
	"storage_key" text NOT NULL,
	"url" text NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submission_files_storageKey_unique" UNIQUE("storage_key"),
	CONSTRAINT "submission_files_size_positive" CHECK ("submission_files"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE TABLE "submission_uploads" (
	"storage_key" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_id" uuid NOT NULL,
	"kind" "resource_kind" NOT NULL,
	"year" smallint,
	"exam_label" text,
	"submitter_name" text,
	"submitter_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submissions_kind_sent_by_students" CHECK ("submissions"."kind" in ('question_paper', 'note')),
	CONSTRAINT "submissions_paper_has_year" CHECK ("submissions"."kind" <> 'question_paper' or "submissions"."year" is not null),
	CONSTRAINT "submissions_year_range" CHECK ("submissions"."year" is null or "submissions"."year" between 1950 and 2200),
	CONSTRAINT "submissions_exam_label_only_on_papers" CHECK ("submissions"."kind" = 'question_paper' or "submissions"."exam_label" is null),
	CONSTRAINT "submissions_text_lengths" CHECK (coalesce(char_length("submissions"."exam_label"), 0) <= 80
        and coalesce(char_length("submissions"."submitter_name"), 0) <= 80
        and coalesce(char_length("submissions"."submitter_email"), 0) <= 254)
);
--> statement-breakpoint
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "submission_files_submission_position_key" ON "submission_files" USING btree ("submission_id","position");--> statement-breakpoint
CREATE INDEX "submission_uploads_created_at_idx" ON "submission_uploads" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "submissions_created_at_idx" ON "submissions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "submissions_subject_id_idx" ON "submissions" USING btree ("subject_id");