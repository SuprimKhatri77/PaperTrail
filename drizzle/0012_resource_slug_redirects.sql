CREATE TABLE "resource_slug_redirects" (
	"subject_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resource_slug_redirects_subject_id_slug_pk" PRIMARY KEY("subject_id","slug")
);
--> statement-breakpoint
ALTER TABLE "resource_slug_redirects" ADD CONSTRAINT "resource_slug_redirects_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_slug_redirects" ADD CONSTRAINT "resource_slug_redirects_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "resource_slug_redirects_resource_idx" ON "resource_slug_redirects" USING btree ("resource_id");