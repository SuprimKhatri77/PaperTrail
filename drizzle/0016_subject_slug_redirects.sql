CREATE TABLE "subject_slug_redirects" (
	"subject_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subject_slug_redirects_subject_id_slug_pk" PRIMARY KEY("subject_id","slug")
);
--> statement-breakpoint
ALTER TABLE "subject_slug_redirects" ADD CONSTRAINT "subject_slug_redirects_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subject_slug_redirects_slug_idx" ON "subject_slug_redirects" USING btree ("slug");