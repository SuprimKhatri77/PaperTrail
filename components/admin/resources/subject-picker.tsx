"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { CatalogTree } from "@/lib/admin/resource-queries";
import { termLabel, termNumbers } from "@/lib/catalog/terms";
import { cn } from "@/lib/utils";

async function fetchTree(): Promise<CatalogTree> {
  const response = await fetch("/api/admin/catalog-tree", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load the catalog");
  return response.json();
}

type Track = "university" | "school";

/**
 * Picks where a paper or note belongs: University → Program → term → Subject,
 * or School class → Subject. Calls onChange with the subject id (or "").
 */
export function SubjectPicker({
  initialSubjectId,
  onChange,
  error,
}: {
  initialSubjectId?: string;
  onChange: (subjectId: string) => void;
  error?: string;
}) {
  const tree = useQuery({ queryKey: ["admin", "catalog-tree"], queryFn: fetchTree });

  const [track, setTrack] = useState<Track>("university");
  const [universityId, setUniversityId] = useState("");
  const [programId, setProgramId] = useState("");
  const [term, setTerm] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [initialised, setInitialised] = useState(false);

  // Pre-select the path to an initial subject once the tree has loaded.
  useEffect(() => {
    if (initialised || !tree.data) return;
    setInitialised(true);
    const subject = tree.data.subjects.find((item) => item.id === initialSubjectId);
    if (!subject) return;
    if (subject.classId) {
      setTrack("school");
      setClassId(subject.classId);
    } else if (subject.programId) {
      const university = tree.data.universities.find((item) =>
        item.programs.some((program) => program.id === subject.programId),
      );
      setUniversityId(university?.id ?? "");
      setProgramId(subject.programId);
      setTerm(String(subject.term ?? ""));
    }
    setSubjectId(subject.id);
    onChange(subject.id);
  }, [tree.data, initialSubjectId, initialised, onChange]);

  const university = tree.data?.universities.find((item) => item.id === universityId);
  const program = university?.programs.find((item) => item.id === programId);

  const subjectOptions = useMemo(() => {
    if (!tree.data) return [];
    if (track === "school") return tree.data.subjects.filter((item) => item.classId === classId && classId);
    return tree.data.subjects.filter(
      (item) => item.programId === programId && programId && String(item.term) === term,
    );
  }, [tree.data, track, classId, programId, term]);

  function choose(next: string) {
    setSubjectId(next);
    onChange(next);
  }

  if (tree.isPending) {
    return (
      <div className="grid gap-3" aria-busy>
        <span className="skeleton h-9 w-64" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <span key={index} className="skeleton h-10" />
          ))}
        </div>
      </div>
    );
  }
  if (tree.isError) {
    return (
      <p role="alert" className="text-sm text-danger">
        Could not load universities and classes. Reload the page to try again.
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <div role="radiogroup" aria-label="Where it belongs" className="inline-flex w-fit gap-0.5 rounded-md border border-line bg-paper p-0.5">
        {(["university", "school"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={track === value}
            onClick={() => {
              setTrack(value);
              choose("");
            }}
            className={cn(
              "h-8 rounded-sm px-3 text-sm transition-colors",
              track === value ? "bg-surface-raised font-medium text-ink shadow-sm" : "text-ink-soft hover:text-ink",
            )}
          >
            {value === "university" ? "University" : "School class"}
          </button>
        ))}
      </div>

      {track === "university" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="University" htmlFor="pick-university">
            <Select
              id="pick-university"
              value={universityId}
              onChange={(event) => {
                setUniversityId(event.target.value);
                setProgramId("");
                setTerm("");
                choose("");
              }}
            >
              <option value="">Choose a university</option>
              {tree.data.universities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Program" htmlFor="pick-program">
            <Select
              id="pick-program"
              value={programId}
              disabled={!university}
              onChange={(event) => {
                setProgramId(event.target.value);
                setTerm("");
                choose("");
              }}
            >
              <option value="">Choose a program</option>
              {university?.programs.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.shortName ? `${item.shortName} · ${item.name}` : item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={program?.termSystem === "annual" ? "Year" : "Semester"} htmlFor="pick-term">
            <Select
              id="pick-term"
              value={term}
              disabled={!program}
              onChange={(event) => {
                setTerm(event.target.value);
                choose("");
              }}
            >
              <option value="">{program?.termSystem === "annual" ? "Choose a year" : "Choose a semester"}</option>
              {program
                ? termNumbers(program.termCount).map((number) => (
                    <option key={number} value={number}>
                      {termLabel(program.termSystem, number)}
                    </option>
                  ))
                : null}
            </Select>
          </Field>
          <SubjectSelect options={subjectOptions} value={subjectId} disabled={!term} onChange={choose} error={error} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Class" htmlFor="pick-class">
            <Select
              id="pick-class"
              value={classId}
              onChange={(event) => {
                setClassId(event.target.value);
                choose("");
              }}
            >
              <option value="">Choose a class</option>
              {tree.data.classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <SubjectSelect options={subjectOptions} value={subjectId} disabled={!classId} onChange={choose} error={error} />
        </div>
      )}
    </div>
  );
}

function SubjectSelect({
  options,
  value,
  disabled,
  onChange,
  error,
}: {
  options: { id: string; name: string; code: string | null }[];
  value: string;
  disabled: boolean;
  onChange: (id: string) => void;
  error?: string;
}) {
  const empty = !disabled && options.length === 0;
  return (
    <Field
      label="Subject"
      htmlFor="pick-subject"
      error={error}
      hint={empty ? "No subjects here yet. Add one from the catalog pages first." : undefined}
    >
      <Select
        id="pick-subject"
        value={value}
        disabled={disabled || empty}
        aria-invalid={Boolean(error) || undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Choose a subject</option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.code ? `${item.name} (${item.code})` : item.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}
