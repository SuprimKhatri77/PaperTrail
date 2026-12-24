-- First: subject_streams' (subject, class) foreign key needs this unique key to exist.
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_id_class_key" UNIQUE("id","class_id");--> statement-breakpoint
CREATE TABLE "class_streams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_streams_id_class_key" UNIQUE("id","class_id")
);
--> statement-breakpoint
CREATE TABLE "subject_streams" (
	"subject_id" uuid NOT NULL,
	"stream_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	CONSTRAINT "subject_streams_subject_id_stream_id_pk" PRIMARY KEY("subject_id","stream_id")
);
--> statement-breakpoint
ALTER TABLE "class_streams" ADD CONSTRAINT "class_streams_class_id_school_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."school_classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subject_streams" ADD CONSTRAINT "subject_streams_subject_fk" FOREIGN KEY ("subject_id","class_id") REFERENCES "public"."subjects"("id","class_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subject_streams" ADD CONSTRAINT "subject_streams_stream_fk" FOREIGN KEY ("stream_id","class_id") REFERENCES "public"."class_streams"("id","class_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "class_streams_class_slug_key" ON "class_streams" USING btree ("class_id","slug");--> statement-breakpoint
CREATE INDEX "subject_streams_stream_idx" ON "subject_streams" USING btree ("stream_id");
