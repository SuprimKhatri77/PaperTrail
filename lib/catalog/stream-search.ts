import { sql } from "drizzle-orm";

import { classStreams, subjects, subjectStreams } from "@/lib/db/schema";

/**
 * A subject's stream names as a search vector, so "science physics" finds
 * Physics in class 11 Science. A class subject in no stream is common to all
 * of them, so it gets every stream of its class; other subjects get none.
 * Correlated on the outer `subjects` row.
 */
export const subjectStreamsVector = sql`to_tsvector('simple'::regconfig, coalesce(
  (select string_agg(${classStreams.name}, ' ') from ${subjectStreams}
    join ${classStreams} on ${classStreams.id} = ${subjectStreams.streamId}
    where ${subjectStreams.subjectId} = ${subjects.id}),
  (select string_agg(${classStreams.name}, ' ') from ${classStreams}
    where ${classStreams.classId} = ${subjects.classId}),
  ''))`;
