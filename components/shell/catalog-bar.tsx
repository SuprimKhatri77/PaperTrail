import {
  classesHref,
  classHref,
  programHref,
  subjectHref,
  termHref,
  universitiesHref,
  universityHref,
} from "@/lib/catalog/paths";
import { listSchoolClasses, listSubjectCounts, listSubjectsInPlace, listUniversities } from "@/lib/catalog/queries";
import { termLabel, termNumbers, termSlug } from "@/lib/catalog/terms";
import { type BarItem, type BarMenu, type BarSegment, CatalogBarView } from "./catalog-bar-view";

/**
 * Where a catalog page is, for its bar. `below`: the page sits under the last
 * step (a paper's page under its subject), so that step isn't the page.
 */
export type CatalogPlace =
  | { kind: "university"; university: string; program?: string; term?: number; subject?: string; below?: boolean }
  | { kind: "class"; schoolClass: string; subject?: string; below?: boolean };

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
const itemsLabel = (items: number) => (items === 0 ? "No papers yet" : plural(items, "item"));

/**
 * The catalog's navigation for everyone who hasn't picked the sidebar tree:
 * the page's place as University / Program / Semester / Subject in its top
 * bar, each step a menu of the others at its level, and after the deepest a
 * menu of what's inside ("Semester", on a program's page). Built from the
 * tree's own cached queries; the menus' lists render only when opened.
 */
export async function CatalogBar({ place, className }: { place: CatalogPlace; className?: string }) {
  const [universities, classes, counts] = await Promise.all([
    listUniversities(),
    listSchoolClasses(),
    listSubjectCounts(),
  ]);

  // The first step's menu is the whole library: universities, then school classes.
  const root: BarMenu = {
    groups: [
      {
        label: "universities",
        items: universities.map((university) => ({
          href: universityHref(university.slug),
          label: university.name,
          meta: itemsLabel(university.items),
          dim: university.items === 0,
          current: place.kind === "university" && place.university === university.slug,
        })),
      },
      {
        label: "school",
        items: classes.map((schoolClass) => ({
          href: classHref(schoolClass.slug),
          label: schoolClass.name,
          meta: itemsLabel(schoolClass.items),
          dim: schoolClass.items === 0,
          current: place.kind === "class" && place.schoolClass === schoolClass.slug,
        })),
      },
    ].filter((group) => group.items.length > 0),
    more: [
      { href: universitiesHref, label: "All universities" },
      { href: classesHref, label: "All school classes" },
    ],
  };
  const subjectMenu = (label: string, items: BarItem[]): BarMenu => ({ groups: [{ label, items }] });
  const segments: BarSegment[] = [];

  if (place.kind === "class") {
    const schoolClass = classes.find((row) => row.slug === place.schoolClass);
    if (!schoolClass) return null;
    segments.push({
      label: schoolClass.name,
      href: classHref(schoolClass.slug),
      current: !place.subject && !place.below,
      menuLabel: "Switch class",
      menu: root,
    });
    const subjects = schoolClass.subjectCount > 0 ? await listSubjectsInPlace({ classId: schoolClass.id }) : [];
    const items = subjects.map((subject) => ({
      href: subjectHref({ kind: "class", schoolClass: schoolClass.slug, subject: subject.slug }),
      label: subject.name,
      current: subject.slug === place.subject,
    }));
    const menu = subjectMenu(`subjects · ${schoolClass.name.toLowerCase()}`, items);
    const subject = items.find((item) => item.current);
    if (place.subject && subject) {
      segments.push({ ...subject, current: !place.below, menuLabel: "Switch subject", menu });
    } else if (!place.subject && items.length > 0) {
      segments.push({ label: "Subject", menuLabel: "Choose a subject", menu });
    }
    return <CatalogBarView segments={segments} className={className} />;
  }

  const university = universities.find((row) => row.slug === place.university);
  if (!university) return null;
  segments.push({
    label: university.name,
    short: university.shortName ?? undefined,
    href: universityHref(university.slug),
    current: !place.program && !place.below,
    menuLabel: "Switch university",
    menu: root,
  });

  const subjectCount = (programId: string, term?: number) =>
    counts
      .filter((row) => row.programId === programId && (term === undefined || row.term === term))
      .reduce((sum, row) => sum + row.count, 0);
  const programMenu: BarMenu = {
    groups: [
      {
        label: `programs · ${(university.shortName ?? university.name).toLowerCase()}`,
        items: university.programs.map((program) => {
          const subjects = subjectCount(program.id);
          return {
            href: programHref(university.slug, program.slug),
            label: program.shortName ?? program.name,
            meta: plural(subjects, "subject"),
            dim: subjects === 0,
            current: program.slug === place.program,
          };
        }),
      },
    ],
  };
  const program = university.programs.find((row) => row.slug === place.program);
  if (!program) {
    if (university.programs.length > 0) {
      segments.push({ label: "Program", menuLabel: "Choose a program", menu: programMenu });
    }
    return <CatalogBarView segments={segments} className={className} />;
  }
  segments.push({
    label: program.shortName ?? program.name,
    href: programHref(university.slug, program.slug),
    current: !place.term && !place.below,
    menuLabel: "Switch program",
    menu: programMenu,
  });

  const unit = program.termSystem === "semester" ? "Semester" : "Year";
  const termMenu: BarMenu = {
    groups: [
      {
        label: `${unit.toLowerCase()}s · ${(program.shortName ?? program.name).toLowerCase()}`,
        items: termNumbers(program.termCount).map((term) => {
          const subjects = subjectCount(program.id, term);
          return {
            href: termHref(university.slug, program.slug, program.termSystem, term),
            label: termLabel(program.termSystem, term),
            meta: subjects === 0 ? "No subjects yet" : plural(subjects, "subject"),
            dim: subjects === 0,
            current: term === place.term,
          };
        }),
      },
    ],
  };
  const term = place.term;
  if (term === undefined || term < 1 || term > program.termCount) {
    segments.push({ label: unit, menuLabel: `Choose a ${unit.toLowerCase()}`, menu: termMenu });
    return <CatalogBarView segments={segments} className={className} />;
  }
  segments.push({
    label: termLabel(program.termSystem, term),
    href: termHref(university.slug, program.slug, program.termSystem, term),
    current: !place.subject && !place.below,
    menuLabel: `Switch ${unit.toLowerCase()}`,
    menu: termMenu,
  });

  const subjects = subjectCount(program.id, term) > 0 ? await listSubjectsInPlace({ programId: program.id, term }) : [];
  const items = subjects.map((subject) => ({
    href: subjectHref({
      kind: "program",
      university: university.slug,
      program: program.slug,
      term: termSlug(program.termSystem, term),
      subject: subject.slug,
    }),
    label: subject.name,
    current: subject.slug === place.subject,
  }));
  const menu = subjectMenu(`subjects · ${termLabel(program.termSystem, term).toLowerCase()}`, items);
  const subject = items.find((item) => item.current);
  if (place.subject && subject) {
    segments.push({ ...subject, current: !place.below, menuLabel: "Switch subject", menu });
  } else if (!place.subject && items.length > 0) {
    segments.push({ label: "Subject", menuLabel: "Choose a subject", menu });
  }
  return <CatalogBarView segments={segments} className={className} />;
}
