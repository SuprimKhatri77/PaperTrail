-- Added by hand: drizzle-kit doesn't manage extensions. The trigram indexes
-- below need it; it ships with Postgres (contrib).
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
DROP INDEX "resources_published_recent_idx";--> statement-breakpoint
CREATE INDEX "resources_published_views_idx" ON "resources" USING btree ("view_count" DESC NULLS FIRST,"published_at" DESC NULLS FIRST) WHERE "resources"."status" = 'published';--> statement-breakpoint
CREATE INDEX "resources_published_downloads_idx" ON "resources" USING btree ("download_count" DESC NULLS FIRST,"published_at" DESC NULLS FIRST) WHERE "resources"."status" = 'published';--> statement-breakpoint
CREATE INDEX "resources_title_trgm_idx" ON "resources" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "resources_exam_label_trgm_idx" ON "resources" USING gin ("exam_label" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "subjects_name_trgm_idx" ON "subjects" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "subjects_code_trgm_idx" ON "subjects" USING gin ("code" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "resources_published_recent_idx" ON "resources" USING btree ("published_at" DESC NULLS FIRST) WHERE "resources"."status" = 'published';