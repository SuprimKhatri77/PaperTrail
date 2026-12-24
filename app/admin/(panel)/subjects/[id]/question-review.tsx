"use client";

import { CheckCircle, EyeSlash } from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { StatusBadge } from "@/components/admin/resources/status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { DataTable, EmptyState, NumTd, NumTh, Td, Th, Tr } from "@/components/ui/table";
import { Tab, TabCount, Tabs, TabsList } from "@/components/ui/tabs";
import type { AdminQuestion } from "@/lib/admin/questions";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { cn } from "@/lib/utils";
import { deleteSubjectQuestions, saveQuestion, setQuestionsStatus } from "./question-actions";

type Kind = AdminQuestion["kind"];
type StatusFilter = "draft" | "published" | "all";

const kindLabels: Record<Kind, string> = { repeated: "Repeated", practice: "Practice" };
const statusFilters: { value: StatusFilter; label: string }[] = [
  { value: "draft", label: "Drafts" },
  { value: "published", label: "Published" },
  { value: "all", label: "All" },
];

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** "6 exams · 2023–2026", or "1 exam · 2025" for a question asked once. */
function askedInSummary(question: AdminQuestion) {
  if (!question.sources.length) return "—";
  const years = question.sources.map((source) => source.year);
  const from = Math.min(...years);
  const to = Math.max(...years);
  return `${plural(question.sources.length, "exam")} · ${from === to ? from : `${from}–${to}`}`;
}

/**
 * A subject's questions for review: what the agent drafted from the papers
 * (repeated) and the syllabus (practice). Tick any number and publish, move
 * back to drafts or delete them at once; open one to edit its wording.
 */
export function QuestionReview({ subjectId, questions }: { subjectId: string; questions: AdminQuestion[] }) {
  const router = useRouter();
  const counts = useMemo(() => {
    const draft = (kind: Kind) => questions.filter((q) => q.kind === kind && q.status === "draft").length;
    return {
      repeated: questions.filter((q) => q.kind === "repeated").length,
      practice: questions.filter((q) => q.kind === "practice").length,
      repeatedDraft: draft("repeated"),
      practiceDraft: draft("practice"),
    };
  }, [questions]);
  const [kind, setKind] = useState<Kind>(counts.repeated || !counts.practice ? "repeated" : "practice");
  // Drafts first while there are any to review; otherwise everything.
  const [status, setStatus] = useState<StatusFilter>(counts.repeatedDraft + counts.practiceDraft ? "draft" : "all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo(
    () => questions.filter((q) => q.kind === kind && (status === "all" || q.status === status)),
    [questions, kind, status],
  );
  // Only rows on screen stay selected: switching tab or filter never acts on hidden ones.
  const visibleSelected = rows.filter((row) => selected.has(row.id)).map((row) => row.id);
  const open = questions.find((q) => q.id === openId) ?? null;

  const done = () => {
    setSelected(new Set());
    router.refresh();
  };
  const statusChange = useActionMutation(setQuestionsStatus, {
    onSuccess: ({ changed }, input) => {
      toast.success(
        input.status === "published"
          ? `Published ${plural(changed, "question")}`
          : `Moved ${plural(changed, "question")} to drafts`,
      );
      done();
    },
    onError: (error) => toast.error(error.message),
  });

  if (!questions.length) {
    return (
      <EmptyState
        title="No questions yet"
        description="Ask your agent (through the MCP server) to read this subject's papers: it saves the repeated and practice questions here as drafts for you to review."
      />
    );
  }

  const allChecked = rows.length > 0 && visibleSelected.length === rows.length;
  const toggleAll = () =>
    setSelected((current) => {
      const next = new Set(current);
      for (const row of rows) {
        if (allChecked) next.delete(row.id);
        else next.add(row.id);
      }
      return next;
    });
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Tabs value={kind} onValueChange={(value) => setKind(value as Kind)}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 border-b border-line">
        <TabsList className="border-b-0">
          {(["repeated", "practice"] as const).map((value) => (
            <Tab key={value} value={value}>
              {kindLabels[value]}
              <TabCount>{counts[value]}</TabCount>
            </Tab>
          ))}
        </TabsList>
        <div role="group" aria-label="Show" className="flex items-center gap-1 px-4 pb-1.5">
          {statusFilters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              aria-pressed={status === filter.value}
              onClick={() => setStatus(filter.value)}
              className={cn(
                "h-7 rounded-md px-2 text-xs text-ink-muted transition-colors hover:bg-sunken hover:text-ink",
                status === filter.value && "bg-sunken font-medium text-ink",
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {visibleSelected.length ? (
        <div
          role="toolbar"
          aria-label="Selected questions"
          className="flex flex-wrap items-center gap-2 border-b border-line bg-sunken/60 px-4 py-2"
        >
          <span className="mr-auto text-xs font-medium text-ink">{visibleSelected.length} selected</span>
          <Button
            size="sm"
            pending={statusChange.isPending && statusChange.variables?.status === "published"}
            disabled={statusChange.isPending}
            onClick={() => statusChange.mutate({ subjectId, ids: visibleSelected, status: "published" })}
          >
            <CheckCircle size={14} aria-hidden />
            Publish {visibleSelected.length}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            pending={statusChange.isPending && statusChange.variables?.status === "draft"}
            disabled={statusChange.isPending}
            onClick={() => statusChange.mutate({ subjectId, ids: visibleSelected, status: "draft" })}
          >
            <EyeSlash size={14} aria-hidden />
            Move to drafts
          </Button>
          <ConfirmDelete
            compact
            title={`Delete ${plural(visibleSelected.length, "question")}?`}
            description="They are removed for good, published or not. Your agent can draft them again from the papers."
            action={() => deleteSubjectQuestions({ subjectId, ids: visibleSelected })}
            onDeleted={done}
          />
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          title={
            status === "draft"
              ? "No drafts left"
              : status === "published"
                ? "Nothing published yet"
                : `No ${kindLabels[kind].toLowerCase()} questions`
          }
          description={
            status === "draft"
              ? "Everything here has been reviewed. Show all to see the published ones."
              : status === "published"
                ? "Show the drafts, tick the ones that are right and publish them."
                : "Your agent hasn't drafted any of this kind for the subject."
          }
        />
      ) : (
        <DataTable minWidth={720}>
          <thead>
            <tr>
              <Th className="w-8">
                <input
                  type="checkbox"
                  aria-label={allChecked ? "Unselect all" : "Select all"}
                  checked={allChecked}
                  ref={(box) => {
                    if (box) box.indeterminate = visibleSelected.length > 0 && !allChecked;
                  }}
                  onChange={toggleAll}
                  className="size-3.5 cursor-pointer accent-ink align-middle"
                />
              </Th>
              <Th>Question</Th>
              <Th>Topic</Th>
              <NumTh>Marks</NumTh>
              {kind === "repeated" ? <Th>Asked in</Th> : null}
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id} className={cn(selected.has(row.id) && "bg-sunken/50")}>
                <Td className="w-8 align-top pt-2.5">
                  <input
                    type="checkbox"
                    aria-label={`Select: ${row.text.slice(0, 60)}`}
                    checked={selected.has(row.id)}
                    onChange={() => toggle(row.id)}
                    className="size-3.5 cursor-pointer accent-ink align-middle"
                  />
                </Td>
                <Td className="h-auto max-w-[28rem] py-2">
                  <button
                    type="button"
                    onClick={() => setOpenId(row.id)}
                    className="line-clamp-2 text-left text-[13px] leading-snug text-ink underline-offset-4 hover:underline"
                  >
                    {row.text}
                  </button>
                </Td>
                <Td className="max-w-56 truncate text-ink-soft">{row.topic ?? "—"}</Td>
                <NumTd>{row.marks ?? "—"}</NumTd>
                {kind === "repeated" ? (
                  <Td className={cn("whitespace-nowrap", row.sources.length < 2 ? "text-ink-muted" : "text-ink-soft")}>
                    {askedInSummary(row)}
                  </Td>
                ) : null}
                <Td>
                  <StatusBadge status={row.status} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}

      <Sheet
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) setOpenId(null);
        }}
        title={open ? `${kindLabels[open.kind]} question` : "Question"}
        description={open ? (open.topic ?? undefined) : undefined}
      >
        {open ? (
          <QuestionEditor
            key={open.id}
            subjectId={subjectId}
            question={open}
            onChanged={() => router.refresh()}
            onDeleted={() => {
              setOpenId(null);
              done();
            }}
          />
        ) : null}
      </Sheet>
    </Tabs>
  );
}

function QuestionEditor({
  subjectId,
  question,
  onChanged,
  onDeleted,
}: {
  subjectId: string;
  question: AdminQuestion;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const ids = useFieldIds();
  const [text, setText] = useState(question.text);
  const [topic, setTopic] = useState(question.topic ?? "");
  const [marks, setMarks] = useState(question.marks?.toString() ?? "");
  const dirty =
    text !== question.text || topic !== (question.topic ?? "") || marks !== (question.marks?.toString() ?? "");
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => textRef.current?.focus(), []);

  const save = useActionMutation(saveQuestion, {
    onSuccess: () => {
      toast.success("Saved");
      onChanged();
    },
  });
  const status = useActionMutation(setQuestionsStatus, {
    onSuccess: (_, input) => {
      toast.success(input.status === "published" ? "Published" : "Moved to drafts");
      onChanged();
    },
    onError: (error) => toast.error(error.message),
  });
  const marksValue = marks.trim() === "" ? null : Number(marks);
  const submit = () =>
    save.mutate({
      subjectId,
      id: question.id,
      text,
      topic,
      marks: marksValue !== null && Number.isFinite(marksValue) ? marksValue : null,
    });

  return (
    <form
      className="grid gap-8 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_18rem]"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="grid content-start gap-6">
        {formMessage(save.error) ? <Alert>{formMessage(save.error)}</Alert> : null}
        <Field label="Question" htmlFor={ids("text")} error={fieldError(save.error, "text")}>
          <Textarea
            ref={textRef}
            id={ids("text")}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="min-h-40"
            maxLength={4000}
          />
        </Field>
        <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_8rem]">
          <Field
            label="Topic"
            htmlFor={ids("topic")}
            hint="The syllabus unit, e.g. Unit 3: Boolean algebra"
            error={fieldError(save.error, "topic")}
          >
            <Input id={ids("topic")} value={topic} onChange={(event) => setTopic(event.target.value)} maxLength={200} />
          </Field>
          <Field label="Marks" htmlFor={ids("marks")} error={fieldError(save.error, "marks")}>
            <Input
              id={ids("marks")}
              inputMode="numeric"
              value={marks}
              onChange={(event) => setMarks(event.target.value.replace(/[^0-9]/g, ""))}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" pending={save.isPending} disabled={!dirty}>
            Save changes
          </Button>
          <Button
            variant="secondary"
            pending={status.isPending}
            onClick={() =>
              status.mutate({
                subjectId,
                ids: [question.id],
                status: question.status === "published" ? "draft" : "published",
              })
            }
          >
            {question.status === "published" ? "Move to drafts" : "Publish"}
          </Button>
          <span className="ml-auto">
            <ConfirmDelete
              title="Delete this question?"
              description="It is removed for good. Your agent can draft it again from the papers."
              action={() => deleteSubjectQuestions({ subjectId, ids: [question.id] })}
              onDeleted={onDeleted}
            />
          </span>
        </div>
      </div>

      <aside className="grid content-start gap-5 text-[13px]">
        <div>
          <h3 className="text-xs text-ink-muted">Status</h3>
          <div className="mt-1.5">
            <StatusBadge status={question.status} />
          </div>
        </div>
        {question.kind === "repeated" ? (
          <div>
            <h3 className="text-xs text-ink-muted">Asked in {plural(question.sources.length, "exam")}</h3>
            <ul className="mt-2 grid gap-1.5">
              {question.sources.map((source) => (
                <li key={`${source.year}:${source.session}`} className="flex min-w-0 items-baseline gap-2">
                  <span className="tabular font-mono text-xs text-ink">{source.year}</span>
                  <span className="whitespace-nowrap text-ink-soft">{source.session}</span>
                  {source.label ? (
                    <span className="font-mono text-xs whitespace-nowrap text-ink-muted">Q{source.label}</span>
                  ) : null}
                  <Link
                    href={`/admin/resources/${source.resourceId}` as Route}
                    className="ml-auto min-w-0 truncate text-xs text-ink-muted underline decoration-ink/25 underline-offset-4 hover:text-ink"
                    title={source.paperTitle}
                  >
                    {source.paperTitle}
                  </Link>
                </li>
              ))}
            </ul>
            {question.sources.length < 2 ? (
              <p className="mt-2 text-xs text-ink-muted">
                Asked once: the subject&apos;s page lists repeated questions asked in 2 or more exams.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-ink-muted">
            Suggested from the syllabus for a topic the papers cover little; not from a past paper.
          </p>
        )}
      </aside>
    </form>
  );
}
