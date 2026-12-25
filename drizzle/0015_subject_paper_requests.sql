CREATE TABLE "subject_paper_requests" (
	"subject_id" uuid PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"first_requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subject_paper_requests_count_positive" CHECK ("subject_paper_requests"."count" > 0)
);
--> statement-breakpoint
ALTER TABLE "subject_paper_requests" ADD CONSTRAINT "subject_paper_requests_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subject_paper_requests_most_wanted_idx" ON "subject_paper_requests" USING btree ("count" DESC NULLS LAST,"last_requested_at" DESC NULLS LAST);