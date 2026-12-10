ALTER TABLE "resources" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Start every subject's lists in the order they show today (notes by unit,
-- papers and syllabi newest year first), so nothing moves until an admin drags.
UPDATE "resources" AS r SET "position" = o.position
FROM (
  SELECT id, (row_number() OVER (
    PARTITION BY subject_id, kind
    ORDER BY unit_number ASC NULLS FIRST, year DESC NULLS LAST, title ASC, id ASC
  ) - 1)::integer AS position
  FROM "resources"
) AS o
WHERE r.id = o.id;
