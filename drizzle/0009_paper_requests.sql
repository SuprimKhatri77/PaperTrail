CREATE TABLE "paper_requests" (
	"subject_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"first_requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "paper_requests_subject_id_year_pk" PRIMARY KEY("subject_id","year"),
	CONSTRAINT "paper_requests_year_range" CHECK ("paper_requests"."year" between 1950 and 2200),
	CONSTRAINT "paper_requests_count_positive" CHECK ("paper_requests"."count" > 0)
);
--> statement-breakpoint
ALTER TABLE "paper_requests" ADD CONSTRAINT "paper_requests_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "paper_requests_most_wanted_idx" ON "paper_requests" USING btree ("count" DESC NULLS LAST,"last_requested_at" DESC NULLS LAST);