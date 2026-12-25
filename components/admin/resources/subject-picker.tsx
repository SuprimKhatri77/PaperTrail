"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { useId, useState } from "react";

import { useFieldIds } from "@/components/ui/field";
import { HoverGlide } from "@/components/ui/hover-glide";
import { Bone } from "@/components/ui/skeletons";
import { Spinner } from "@/components/ui/spinner";
import { resourceContextLabel } from "@/lib/admin/format";
import type { PickerSubject } from "@/lib/admin/queries";
import { useDebouncedCallback } from "@/lib/use-debounce";
import { cn } from "@/lib/utils";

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
      error={error}
      onPick={(subject) => {
        setChosen(subject);
        onChange(subject);
      }}
    />
  );
}

function SubjectSearch({ error, onPick }: { error?: string; onPick: (subject: PickerSubject) => void }) {
  const ids = useFieldIds();
  const listId = useId();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const settle = useDebouncedCallback((value: string) => {
    setQuery(value.trim());
    setActive(0);
  }, 250);

  const results = useQuery({
    queryKey: ["admin", "subjects", query],
    queryFn: () => fetchSubjects({ q: query }),
    placeholderData: keepPreviousData,
  });
  const optionId = (index: number) => `${listId}-${index}`;
  const loading = results.isFetching || text.trim() !== query;
  // While new results load, shimmer rows stand in for the old ones (which no longer match what's typed), and Enter
  // can't pick one of those.
  const options = loading ? [] : (results.data ?? []);

  return (
    <div className="grid grid-cols-1 gap-1.5">
      <div className="field field-indent">
        <div className="relative">
          <input
            id={ids("pick-subject")}
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={options[active] ? optionId(active) : undefined}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? ids("pick-subject-error") : undefined}
            value={text}
            placeholder="e.g. bca sem 1 micro"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setText(event.target.value);
              settle.run(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((index) => Math.min(index + 1, options.length - 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((index) => Math.max(index - 1, 0));
              } else if (event.key === "Enter" && options[active]) {
                event.preventDefault();
                onPick(options[active]);
              } else if (event.key === "Escape" && text) {
                event.preventDefault();
                setText("");
                settle.cancel();
                setQuery("");
              }
            }}
            className={cn(
              "h-9 w-full rounded-none border-0 border-b border-line-strong bg-transparent pr-8 pl-6 text-sm text-ink outline-none",
              "bg-[linear-gradient(var(--color-ink),var(--color-ink))] bg-origin-border bg-[position:0_100%] bg-no-repeat bg-[length:0%_2px]",
              "transition-[background-size,border-color] duration-300 ease-out hover:border-ink/40 focus:bg-[length:100%_2px]",
              "aria-invalid:border-danger",
            )}
          />
          <MagnifyingGlass
            size={14}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 text-ink-faint"
          />
          <span className="absolute top-1/2 right-0 flex -translate-y-1/2 items-center">
            {loading ? (
              <Spinner className="size-3.5 text-ink-muted" />
            ) : text ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setText("");
                  settle.cancel();
                  setQuery("");
                }}
                className="text-ink-faint hover:text-ink"
              >
                <X size={12} />
              </button>
            ) : null}
          </span>
        </div>
        <label htmlFor={ids("pick-subject")} className="field-label">
          Find the subject
        </label>
      </div>
      {error ? (
        <p id={ids("pick-subject-error")} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}

      <p className="mt-2 font-mono text-[11px] text-ink-muted">{query ? "matches" : "recently uploaded to"}</p>
      {/* Messages sit outside the listbox, which may only hold options. */}
      {results.isError ? (
        <p className="py-3 text-[13px] text-danger">Could not load subjects. Check your connection and try again.</p>
      ) : options.length === 0 && !loading ? (
        <p className="py-3 text-[13px] text-ink-muted">
          {query
            ? "No subject matches. Try fewer words, or add the subject from its program or class first."
            : "Type a few words from the subject or where it's taught."}
        </p>
      ) : null}
      {loading && !results.isError ? <OptionSkeletons /> : null}
      <HoverGlide items='[role="option"]'>
        <ul id={listId} role="listbox" aria-label="Subjects" aria-busy={loading || undefined} className="grid">
          {results.isError
            ? null
            : options.map((subject, index) => (
                <li
                  key={subject.id}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onPick(subject)}
                  className={cn(
                    "flex min-w-0 cursor-pointer items-baseline justify-between gap-4 px-2 py-2 text-[13px]",
                    index === active ? "text-ink" : "text-ink-soft",
                  )}
                >
                  <span className="min-w-0 truncate">
                    <span className="font-medium">{subject.name}</span>
                    {subject.code ? (
                      <span className="ml-2 font-mono text-[11px] text-ink-muted">{subject.code}</span>
                    ) : null}
                  </span>
                  <span className="shrink-0 truncate text-xs text-ink-muted">{placeOf(subject)}</span>
                </li>
              ))}
        </ul>
      </HoverGlide>
    </div>
  );
}

const skeletonWidths = [
  ["w-44", "w-28"],
  ["w-32", "w-36"],
  ["w-52", "w-28"],
  ["w-36", "w-32"],
  ["w-40", "w-36"],
];

/** Rows shaped like the options (name and code on the left, where it's taught on the right), while they load. */
function OptionSkeletons() {
  return (
    <div aria-hidden className="grid" data-testid="subject-options-loading">
      {skeletonWidths.map(([name, place], index) => (
        <div key={index} className="flex items-center justify-between gap-4 px-2 py-2.5">
          <span className="flex min-w-0 items-center gap-2">
            <Bone className={name} />
            <Bone className="h-2.5 w-12" />
          </span>
          <Bone className={cn("h-2.5", place)} />
        </div>
      ))}
    </div>
  );
}
