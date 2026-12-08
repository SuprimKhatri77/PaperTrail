import { LandingNav } from "@/components/landing/landing-nav";
import { getCatalogCounts, listSchoolClasses, listUniversities, noCounts, sumCounts } from "@/lib/catalog/queries";

/** The top navigation for the landing and every public page, with menus filled from the catalog. */
export async function SiteNav() {
  const [universities, classes, counts] = await Promise.all([
    listUniversities(),
    listSchoolClasses(),
    getCatalogCounts(),
  ]);
  return (
    <LandingNav
      universities={universities.map((university) => {
        const place = sumCounts(university.programs.map((program) => counts.programs[program.id]));
        return {
          slug: university.slug,
          name: university.name,
          shortName: university.shortName,
          items: place.papers + place.notes,
          programs: university.programs.map((program) => {
            const programCounts = counts.programs[program.id] ?? noCounts;
            return {
              slug: program.slug,
              label: program.shortName ?? program.name,
              items: programCounts.papers + programCounts.notes,
            };
          }),
        };
      })}
      classes={classes.map((schoolClass) => {
        const place = counts.classes[schoolClass.id] ?? noCounts;
        return { slug: schoolClass.slug, name: schoolClass.name, items: place.papers + place.notes };
      })}
    />
  );
}
