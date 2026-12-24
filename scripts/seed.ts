/**
 * Seeds the catalog structure for local development. Idempotent: existing
 * rows (matched by slug) are left as they are. Refuses to run in production.
 */
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "../lib/db/schema";

if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
  console.error("[seed] Refusing to seed a production database.");
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("[seed] DATABASE_URL is not set");
  process.exit(1);
}

const client = postgres(url, { max: 1, onnotice: () => {} });
const db = drizzle(client, { schema, casing: "snake_case" });
const { universities, programs, schoolClasses, classStreams, subjects } = schema;

async function upsertUniversity() {
  await db
    .insert(universities)
    .values({
      slug: "pokhara-university",
      name: "Pokhara University",
      shortName: "PU",
      location: "Pokhara, Nepal",
      website: "https://pu.edu.np",
    })
    .onConflictDoNothing({ target: universities.slug });
  const [row] = await db.select().from(universities).where(eq(universities.slug, "pokhara-university"));
  return row!;
}

async function upsertProgram(universityId: string) {
  await db
    .insert(programs)
    .values({
      universityId,
      slug: "bca",
      name: "Bachelor of Computer Application",
      shortName: "BCA",
      level: "bachelor",
      termSystem: "semester",
      termCount: 8,
    })
    .onConflictDoNothing();
  const [row] = await db
    .select()
    .from(programs)
    .where(and(eq(programs.universityId, universityId), eq(programs.slug, "bca")));
  return row!;
}

async function main() {
  const university = await upsertUniversity();
  const bca = await upsertProgram(university.id);

  await db
    .insert(subjects)
    .values({ programId: bca.id, term: 1, slug: "microprocessor", name: "Microprocessor" })
    .onConflictDoNothing();

  await db
    .insert(schoolClasses)
    .values([
      { slug: "class-12", name: "Class 12", grade: 12 },
      { slug: "class-11", name: "Class 11", grade: 11 },
      { slug: "class-10", name: "Class 10", grade: 10 },
      { slug: "class-8", name: "Class 8", grade: 8 },
    ])
    .onConflictDoNothing();

  // The NEB streams of classes 11 and 12, in the order schools usually list them.
  const streams = ["Science", "Management", "Humanities", "Education", "Law", "Hotel Management"];
  const upper = await db
    .select({ id: schoolClasses.id })
    .from(schoolClasses)
    .where(inArray(schoolClasses.grade, [11, 12]));
  for (const { id } of upper) {
    await db
      .insert(classStreams)
      .values(
        streams.map((name, position) => ({
          classId: id,
          name,
          slug: name.toLowerCase().replaceAll(" ", "-"),
          position,
        })),
      )
      .onConflictDoNothing();
  }

  console.log(
    `[seed] Pokhara University → BCA → Semester 1 → Microprocessor; Classes 8, 10, 11, 12; streams: ${streams.join(", ")}`,
  );
}

try {
  await main();
} catch (error) {
  console.error("[seed] Failed:", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
