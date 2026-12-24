"use client";

import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { Panel } from "@/components/site/page";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Button } from "@/components/ui/button";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { classHref, resourceHref, subjectHref, termHref } from "@/lib/catalog/paths";
import type { SemesterSubject, SubjectPath } from "@/lib/catalog/queries";
import { termLabel, termSlug } from "@/lib/catalog/terms";
import type { TermSystem } from "@/lib/db/schema";

/*
 * "My semester": the visitor picks a university program and semester (or a school class) once, and sees its
 * subjects with their papers, syllabus and questions one tap away. The pick, and the papers opened lately
 * (RememberPaper), stay in this device's localStorage: no account, nothing about the visitor sent to the server.
 */

export type PickerProgram = {
  id: string;
  slug: string;
  label: string;
  termSystem: TermSystem;
  termCount: number;
};
export type PickerUniversity = { slug: string; name: string; shortName: string | null; programs: PickerProgram[] };
export type PickerClass = { id: string; slug: string; name: string };
/** A one-tap start for the most-used programs: "PU BCA". */
export type PickerShortcut = { university: string; programId: string; label: string };

type Choice =
  { kind: "program"; university: string; programId: string; term: number } | { kind: "class"; classId: string };

const CHOICE_KEY = "my-semester";
const RECENT_KEY = "recent-papers";
const RECENT_MAX = 6;

// ------------------------------------------------------------ device storage

const listeners = new Set<() => void>();

function subscribeStorage(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked (private mode): the pick lasts for this page view only.
  }
  listeners.forEach((listener) => listener());
}

/** The stored string, or null; undefined on the server and the first client render (not known yet). */
function useStored(key: string) {
  return useSyncExternalStore(
    subscribeStorage,
    () => read(key),
    () => undefined,
  );
}

function parseChoice(raw: string | null | undefined): Choice | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Choice> & { kind?: string };
    if (value.kind === "class" && typeof value.classId === "string") return { kind: "class", classId: value.classId };
    if (
      value.kind === "program" &&
      typeof value.university === "string" &&
      typeof value.programId === "string" &&
      Number.isInteger(value.term)
    ) {
      return { kind: "program", university: value.university, programId: value.programId, term: value.term! };
    }
  } catch {}
  return null;
}

// ------------------------------------------------------------ My semester

type Place =
  | {
      kind: "program";
      university: PickerUniversity;
      program: PickerProgram;
      term: number;
      title: string;
      href: Route;
      pathOf: (subject: string) => SubjectPath;
    }
  | { kind: "class"; schoolClass: PickerClass; title: string; href: Route; pathOf: (subject: string) => SubjectPath };

/** The stored pick, checked against today's catalog (a program or class may have gone). */
function resolve(choice: Choice | null, universities: PickerUniversity[], classes: PickerClass[]): Place | null {
  if (!choice) return null;
  if (choice.kind === "class") {
    const schoolClass = classes.find((item) => item.id === choice.classId);
    if (!schoolClass) return null;
    return {
      kind: "class",
      schoolClass,
      title: schoolClass.name,
      href: classHref(schoolClass.slug),
      pathOf: (subject) => ({ kind: "class", schoolClass: schoolClass.slug, subject }),
    };
  }
  const university = universities.find((item) => item.slug === choice.university);
  const program = university?.programs.find((item) => item.id === choice.programId);
  if (!university || !program || choice.term < 1 || choice.term > program.termCount) return null;
  return {
    kind: "program",
    university,
    program,
    term: choice.term,
    title: `${university.shortName ?? university.name} ${program.label} ${termLabel(program.termSystem, choice.term)}`,
    href: termHref(university.slug, program.slug, program.termSystem, choice.term),
    pathOf: (subject) => ({
      kind: "program",
      university: university.slug,
      program: program.slug,
      term: termSlug(program.termSystem, choice.term),
      subject,
    }),
  };
}

export function MySemester({
  universities,
  classes,
  shortcuts,
}: {
  universities: PickerUniversity[];
  classes: PickerClass[];
  shortcuts: PickerShortcut[];
}) {
  const raw = useStored(CHOICE_KEY);
  const place = useMemo(() => resolve(parseChoice(raw), universities, classes), [raw, universities, classes]);
  const [changing, setChanging] = useState(false);

  if (raw === undefined) {
    return (
      <Panel title="My semester">
        <div aria-busy className="h-40" />
      </Panel>
    );
  }
  if (!place || changing) {
    return (
      <Picker
        universities={universities}
        classes={classes}
        shortcuts={shortcuts}
        initial={parseChoice(raw)}
        onPick={(choice) => {
          write(CHOICE_KEY, JSON.stringify(choice));
          setChanging(false);
        }}
        onCancel={place ? () => setChanging(false) : undefined}
      />
    );
  }
  return <SemesterSubjects place={place} onChange={() => setChanging(true)} />;
}

const UNIVERSITY_PREFIX = "u:";
const SCHOOL = "school";

function Picker({
  universities,
  classes,
  shortcuts,
  initial,
  onPick,
  onCancel,
}: {
  universities: PickerUniversity[];
  classes: PickerClass[];
  shortcuts: PickerShortcut[];
  initial: Choice | null;
  onPick: (choice: Choice) => void;
  onCancel?: () => void;
}) {
  // "Where": a university, or school; then a program and its semester, or a class.
  const [where, setWhere] = useState(
    initial?.kind === "class" ? SCHOOL : initial ? `${UNIVERSITY_PREFIX}${initial.university}` : "",
  );
  const [programId, setProgramId] = useState(initial?.kind === "program" ? initial.programId : "");
  const [term, setTerm] = useState(initial?.kind === "program" ? String(initial.term) : "");
  const [classId, setClassId] = useState(initial?.kind === "class" ? initial.classId : "");

  const university = where.startsWith(UNIVERSITY_PREFIX)
    ? universities.find((item) => `${UNIVERSITY_PREFIX}${item.slug}` === where)
    : undefined;
  const program = university?.programs.find((item) => item.id === programId);
  const choice: Choice | null =
    where === SCHOOL
      ? classId
        ? { kind: "class", classId }
        : null
      : university && program && term
        ? { kind: "program", university: university.slug, programId: program.id, term: Number(term) }
        : null;

  return (
    <Panel
      title="Pick your semester"
      description="Once: it's remembered on this device, with no account."
      actions={
        onCancel ? (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null
      }
    >
      <div className="grid gap-4 p-4">
        {shortcuts.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-ink-muted">Most used</span>
            {shortcuts.map((shortcut) => (
              <Button
                key={shortcut.programId}
                variant="secondary"
                size="sm"
                onClick={() => {
                  setWhere(`${UNIVERSITY_PREFIX}${shortcut.university}`);
                  setProgramId(shortcut.programId);
                  setTerm("");
                }}
              >
                {shortcut.label}
              </Button>
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <DropdownSelect
            label="Where"
            allLabel="Pick one"
            value={where}
            onValueChange={(next) => {
              setWhere(next);
              setProgramId("");
              setTerm("");
              setClassId("");
            }}
            groups={[
              {
                label: "Universities",
                options: universities.map((item) => ({ value: `${UNIVERSITY_PREFIX}${item.slug}`, label: item.name })),
              },
              ...(classes.length ? [{ label: "School", options: [{ value: SCHOOL, label: "School (NEB)" }] }] : []),
            ]}
          />
          {university ? (
            <DropdownSelect
              label="Program"
              allLabel="Pick one"
              value={programId}
              onValueChange={(next) => {
                setProgramId(next);
                setTerm("");
              }}
              options={university.programs.map((item) => ({ value: item.id, label: item.label }))}
            />
          ) : null}
          {program ? (
            <DropdownSelect
              label={program.termSystem === "annual" ? "Year" : "Semester"}
              allLabel="Pick one"
              value={term}
              onValueChange={setTerm}
              options={Array.from({ length: program.termCount }, (_, index) => ({
                value: String(index + 1),
                label: termLabel(program.termSystem, index + 1),
              }))}
            />
          ) : null}
          {where === SCHOOL ? (
            <DropdownSelect
              label="Class"
              allLabel="Pick one"
              value={classId}
              onValueChange={setClassId}
              options={classes.map((item) => ({ value: item.id, label: item.name }))}
            />
          ) : null}
          <Button size="sm" disabled={!choice} onClick={() => choice && onPick(choice)}>
            Show my subjects
          </Button>
        </div>
      </div>
    </Panel>
  );
}

const phoneLink = "text-ink-soft underline underline-offset-2 hover:text-ink";

function SemesterSubjects({ place, onChange }: { place: Place; onChange: () => void }) {
  const search =
    place.kind === "class" ? `class=${place.schoolClass.id}` : `program=${place.program.id}&term=${place.term}`;
  const subjects = useQuery({
    queryKey: ["semester-subjects", search],
    queryFn: async (): Promise<SemesterSubject[]> => {
      const response = await fetch(`/api/catalog/semester?${search}`);
      if (!response.ok) throw new Error("Could not load the subjects");
      return (await response.json()).subjects;
    },
    staleTime: 60_000,
  });

  return (
    <Panel
      title={place.title}
      description={place.kind === "program" ? place.university.name : "School"}
      actions={
        <>
          <Button variant="ghost" size="sm" onClick={onChange}>
            Change
          </Button>
          <ArrowLink href={place.href}>Open</ArrowLink>
        </>
      }
    >
      {subjects.isPending ? (
        <div aria-busy className="h-40" />
      ) : subjects.isError ? (
        <div className="flex items-center justify-between gap-3 px-4 py-6 text-[13px] text-ink-muted">
          Couldn&rsquo;t load the subjects.
          <Button variant="secondary" size="sm" onClick={() => subjects.refetch()}>
            Retry
          </Button>
        </div>
      ) : subjects.data.length === 0 ? (
        <EmptyState title="No subjects yet" description="Its subjects show up here once they are added." />
      ) : (
        <>
          {/* Phones: one subject per row, its links underneath (six columns would scroll sideways). */}
          <ul className="divide-y divide-line sm:hidden">
            {subjects.data.map((subject) => {
              const path = place.pathOf(subject.slug);
              const href = subjectHref(path);
              return (
                <li key={subject.slug} className="px-4 py-3">
                  <Link href={href} className="text-[14px] font-medium text-ink hover:underline">
                    {subject.name}
                  </Link>
                  {subject.code ? <span className="ml-2 font-mono text-xs text-ink-muted">{subject.code}</span> : null}
                  <p className="tabular mt-1 font-mono text-[11px] text-ink-muted">
                    {subject.paperCount} papers · {subject.noteCount} notes
                  </p>
                  <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                    {subject.newestPaper ? (
                      <Link href={resourceHref(path, subject.newestPaper.slug)} className={phoneLink}>
                        Newest: {subject.newestPaper.title}
                      </Link>
                    ) : null}
                    {subject.syllabus ? (
                      <Link href={resourceHref(path, subject.syllabus)} className={phoneLink}>
                        Syllabus
                      </Link>
                    ) : null}
                    {subject.questionCount ? (
                      <Link href={`${href}#questions` as Route} className={phoneLink}>
                        {subject.questionCount} questions
                      </Link>
                    ) : null}
                  </p>
                </li>
              );
            })}
          </ul>
          <DataTable minWidth={640} className="max-sm:hidden">
            <thead>
              <tr>
                <Th>Subject</Th>
                <NumTh className="w-20">Papers</NumTh>
                <NumTh className="w-20">Notes</NumTh>
                <Th className="w-40">Newest paper</Th>
                <Th className="w-24">Syllabus</Th>
                <NumTh className="w-24">Questions</NumTh>
              </tr>
            </thead>
            <tbody>
              {subjects.data.map((subject) => {
                const path = place.pathOf(subject.slug);
                const href = subjectHref(path);
                return (
                  <Tr key={subject.slug}>
                    <Td>
                      <Link href={href} className={rowLinkClasses}>
                        {subject.name}
                      </Link>
                      {subject.code ? (
                        <span className="ml-2 font-mono text-xs text-ink-muted">{subject.code}</span>
                      ) : null}
                    </Td>
                    <NumTd>{subject.paperCount}</NumTd>
                    <NumTd>{subject.noteCount}</NumTd>
                    <Td>
                      {subject.newestPaper ? (
                        <Link
                          href={resourceHref(path, subject.newestPaper.slug)}
                          className="relative z-10 text-ink-soft underline underline-offset-2 hover:text-ink"
                        >
                          {subject.newestPaper.title}
                        </Link>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </Td>
                    <Td>
                      {subject.syllabus ? (
                        <Link
                          href={resourceHref(path, subject.syllabus)}
                          className="relative z-10 text-ink-soft underline underline-offset-2 hover:text-ink"
                        >
                          Syllabus
                        </Link>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </Td>
                    <NumTd>
                      {subject.questionCount ? (
                        <Link
                          href={`${href}#questions` as Route}
                          className="relative z-10 text-ink-soft underline underline-offset-2 hover:text-ink"
                        >
                          {subject.questionCount}
                        </Link>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </NumTd>
                  </Tr>
                );
              })}
            </tbody>
          </DataTable>
        </>
      )}
    </Panel>
  );
}

// ------------------------------------------------------------ Continue reading

type RecentPaper = { href: string; subject: string; title: string; place: string };

function parseRecent(raw: string | null | undefined): RecentPaper[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list)
      ? list
          .filter(
            (item): item is RecentPaper =>
              typeof item?.href === "string" &&
              item.href.startsWith("/") &&
              typeof item.subject === "string" &&
              typeof item.title === "string" &&
              typeof item.place === "string",
          )
          .slice(0, RECENT_MAX)
      : [];
  } catch {
    return [];
  }
}

/** Remembers a paper or note opened on this device, for Continue reading (newest first, no repeats). */
export function rememberPaper(paper: RecentPaper) {
  const list = parseRecent(read(RECENT_KEY)).filter((item) => item.href !== paper.href);
  write(RECENT_KEY, JSON.stringify([paper, ...list].slice(0, RECENT_MAX)));
}

/** On a paper's page: remembers it for Continue reading. Renders nothing. */
export function RememberPaper(paper: RecentPaper) {
  const { href, subject, title, place } = paper;
  useEffect(() => {
    rememberPaper({ href, subject, title, place });
  }, [href, subject, title, place]);
  return null;
}

export function ContinueReading() {
  const raw = useStored(RECENT_KEY);
  const recent = useMemo(() => parseRecent(raw), [raw]);
  if (recent.length === 0) return null;
  return (
    <Panel
      title="Continue reading"
      description="Papers and notes opened lately on this device."
      actions={
        <Button variant="ghost" size="sm" onClick={() => write(RECENT_KEY, null)}>
          Clear
        </Button>
      }
    >
      <ul className="divide-y divide-line">
        {recent.map((paper) => (
          <li key={paper.href}>
            <Link
              href={paper.href as Route}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5 text-[13px] text-ink-soft hover:text-ink"
            >
              <span className="font-medium text-ink">
                {paper.subject} · {paper.title}
              </span>
              <span className="font-mono text-[11px] text-ink-muted">{paper.place}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
