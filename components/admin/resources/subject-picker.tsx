"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { SubjectSearch } from "@/components/ui/subject-search";
import { resourceContextLabel } from "@/lib/admin/format";
import type { PickerSubject } from "@/lib/admin/queries";

async function fetchSubjects(query: { q?: string; id?: string }): Promise<PickerSubject[]> {
  const params = new URLSearchParams();
  if (query.id) params.set("id", query.id);
  else if (query.q) params.set("q", query.q);
  const response = await fetch(`/api/admin/subjects?${params}`, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load subjects");
  return (await response.json()).subjects;
}

/** The subject a link preselected (?subject=<id>), loaded once and shared by the picker and the upload summary. */
export function usePresetSubject(id: string | undefined) {
  return useQuery({
    queryKey: ["admin", "subject", id],
    queryFn: () => fetchSubjects({ id }),
    enabled: Boolean(id),
    staleTime: Infinity,
    select: (subjects) => subjects[0] ?? null,
  });
}

/** "PU · BCA · Semester 1" or "Class 10". */
export function placeOf(subject: PickerSubject) {
  return resourceContextLabel({ ...subject, subject: { name: "", term: subject.term } }) || "—";
}

/**
 * Picks the subject a paper or note belongs to by searching: type a few
 * words from the subject and its place ("bca sem 1 micro") and pick from up
 * to 12 matches. The server searches (debounced while typing), so nothing
 * loads the whole catalog. Empty, it lists the subjects you uploaded to
 * last. Calls onChange with the subject (or null).
 */
export function SubjectPicker({
  initialSubjectId,
  initialSubject = null,
  onChange,
  error,
}: {
  initialSubjectId?: string;
  /** A subject already loaded (the last upload's, when the form starts over for the next one). */
  initialSubject?: PickerSubject | null;
  onChange: (subject: PickerSubject | null) => void;
  error?: string;
}) {
  const [chosen, setChosen] = useState<PickerSubject | null>(initialSubject);
  const [cleared, setCleared] = useState(false);
  const preset = usePresetSubject(initialSubjectId);
  const selected = chosen ?? (cleared ? null : (preset.data ?? null));

  if (initialSubjectId && preset.isPending && !chosen && !cleared) {
    return <span className="skeleton block h-14 w-full max-w-md" aria-busy />;
  }

  if (selected) {
    return (
      <div className="grid grid-cols-1 gap-1.5">
        <p className="text-xs text-ink-muted">Subject</p>
        <div className="flex items-center gap-3 border-b border-ink py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">
              {selected.name}
              {selected.code ? (
                <span className="ml-2 font-mono text-[11px] font-normal text-ink-muted">{selected.code}</span>
              ) : null}
            </p>
            <p className="truncate text-xs text-ink-muted">{placeOf(selected)}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setChosen(null);
              setCleared(true);
              onChange(null);
            }}
            className="shrink-0 text-xs text-ink-muted underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink"
          >
            Change
          </button>
        </div>
      </div>
    );
  }

  return (
    <SubjectSearch
      queryKey={["admin", "subjects"]}
      fetchSubjects={(q) => fetchSubjects({ q })}
      placeOf={placeOf}
      idleLabel="recently uploaded to"
      idleHint="Type a few words from the subject or where it's taught."
      noMatch="No subject matches. Try fewer words, or add the subject from its program or class first."
      error={error}
      onPick={(subject) => {
        setChosen(subject);
        onChange(subject);
      }}
    />
  );
}
