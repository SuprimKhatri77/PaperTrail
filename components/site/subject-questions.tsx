import type { Route } from "next";
import Link from "next/link";

import { plural } from "@/components/site/resource-meta";
import { EmptyState } from "@/components/ui/table";
import { ArrowLink } from "@/components/ui/arrow-link";
import { questionsHref, resourceHref } from "@/lib/catalog/paths";
import type { SubjectPath } from "@/lib/catalog/queries";
import type { PublicQuestion } from "@/lib/catalog/questions";
import { sessionLabel } from "@/lib/catalog/sessions";

/*
 * A subject's Questions tab: the questions its past papers ask again and
 * again, most asked first, each with the exams it was asked in (linked to
 * the paper), then practice questions suggested from the syllabus.
 */

export type SubjectQuestions = {
  repeated: PublicQuestion[];
  practice: PublicQuestion[];
  /** When a published question last changed (ISO), or null with none. */
  updated: string | null;
};

export const questionCount = ({ repeated, practice }: SubjectQuestions) => repeated.length + practice.length;

/** The rail index's entries for the tab: its two parts, without every question. */
export function questionIndex(questions: SubjectQuestions) {
  const groups = [];
  if (questions.repeated.length) groups.push({ id: "repeated", label: "Most repeated", items: [] });
  if (questions.practice.length) groups.push({ id: "practice", label: "Practice", items: [] });
  return groups;
}

export function SubjectQuestionsPanel({ questions, path }: { questions: SubjectQuestions; path: SubjectPath }) {
  const { repeated, practice } = questions;
  if (!repeated.length && !practice.length) {
    return (
      <EmptyState title="No questions yet" description="Questions worked out from the papers will show up here." />
    );
  }
  const years = repeated.flatMap((question) => question.exams.map((exam) => exam.year));
  const since = years.length ? Math.min(...years) : null;

  return (
    <>
      {repeated.length ? (
        <div id="repeated" className="scroll-mt-28">
          <h2 className="flex h-9 items-center gap-2 font-mono text-[13px] text-ink">
            Most repeated
            <span className="text-[11px] text-ink-muted">· {plural(repeated.length, "question")}</span>
          </h2>
          <p className="mb-4 max-w-2xl text-[13px] leading-relaxed text-ink-soft">
            Asked in two or more exams{since ? ` since ${since}` : ""}, most asked first. The wording varies a little
            from paper to paper; open a paper to see it as printed.
          </p>
          <ol className="grid gap-3">
            {repeated.map((question, index) => (
              <li key={question.id}>
                <QuestionCard question={question} number={index + 1} path={path} />
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {practice.length ? (
        <div id="practice" className="scroll-mt-28">
          <h2 className="flex h-9 items-center gap-2 font-mono text-[13px] text-ink">
            Practice
            <span className="text-[11px] text-ink-muted">· {plural(practice.length, "question")}</span>
          </h2>
          <p className="mb-4 max-w-2xl text-[13px] leading-relaxed text-ink-soft">
            Not from past papers: suggested from the syllabus for topics the papers ask little about, so nothing in it
            catches you out.
          </p>
          <ol className="grid gap-3">
            {practice.map((question, index) => (
              <li key={question.id}>
                <QuestionCard question={question} number={index + 1} path={path} />
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </>
  );
}

function QuestionCard({ question, number, path }: { question: PublicQuestion; number: number; path: SubjectPath }) {
  const facts = [question.topic, question.marks ? `${question.marks} marks` : null].filter(Boolean);
  return (
    <article id={`q-${question.id}`} className="scroll-mt-28 border border-line bg-surface">
      <div className="flex gap-3 px-4 py-3">
        <span className="tabular w-6 shrink-0 pt-px font-mono text-[12px] text-ink-muted">{number}.</span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] leading-relaxed whitespace-pre-line text-ink">{question.text}</p>
          {facts.length ? <p className="mt-1.5 text-[12px] text-ink-muted">{facts.join(" · ")}</p> : null}
        </div>
        {question.exams.length ? (
          <span className="tabular shrink-0 self-start font-mono text-[12px] whitespace-nowrap text-ink">
            {question.exams.length}×
          </span>
        ) : null}
      </div>
      {question.exams.length ? (
        <div className="border-t border-line px-4 py-2">
          <span className="sr-only">Asked in:</span>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 pl-9 font-mono text-[11.5px] text-ink-muted">
            {question.exams.map((exam) => (
              <li key={`${exam.year}:${exam.session}`}>
                <Link
                  href={resourceHref(path, exam.resourceSlug) as Route}
                  className="underline decoration-ink/20 underline-offset-4 hover:text-ink hover:decoration-ink"
                >
                  {exam.year} {sessionLabel(exam.session)}
                  {exam.label ? ` · Q${exam.label}` : ""}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}

/**
 * A question paper's page: the subject's repeated questions this paper asks, with their number in it and the other
 * exams that asked them, most asked first. Text a search engine can read beside the PDF it can't; links to the
 * subject's questions page.
 */
export function PaperQuestions({
  questions,
  resourceSlug,
  path,
}: {
  questions: SubjectQuestions;
  resourceSlug: string;
  path: SubjectPath;
}) {
  const asked = questions.repeated.filter((question) =>
    question.exams.some((exam) => exam.resourceSlug === resourceSlug),
  );
  if (!asked.length) return null;
  return (
    <section aria-labelledby="paper-questions" className="grid gap-3">
      <div>
        <h2 id="paper-questions" className="flex h-9 items-center gap-2 font-mono text-[13px] text-ink">
          Asked again from this paper
          <span className="text-[11px] text-ink-muted">· {plural(asked.length, "question")}</span>
        </h2>
        <p className="max-w-2xl text-[13px] leading-relaxed text-ink-soft">
          Questions in this paper that other exams asked too, most asked first, with each exam that asked them.
        </p>
      </div>
      <ol className="grid gap-3">
        {asked.map((question) => {
          const here = question.exams.find((exam) => exam.resourceSlug === resourceSlug);
          return (
            <li key={question.id} className="border border-line bg-surface">
              <div className="flex gap-3 px-4 py-3">
                <span className="tabular w-12 shrink-0 pt-px font-mono text-[12px] text-ink-muted">
                  {here?.label ? `Q${here.label}` : "·"}
                </span>
                <p className="min-w-0 flex-1 text-[14px] leading-relaxed whitespace-pre-line text-ink">
                  {question.text}
                </p>
                <span className="tabular shrink-0 self-start font-mono text-[12px] whitespace-nowrap text-ink">
                  {question.exams.length}×
                </span>
              </div>
              <div className="border-t border-line px-4 py-2">
                <span className="sr-only">Asked in:</span>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 pl-15 font-mono text-[11.5px] text-ink-muted">
                  {question.exams.map((exam) => {
                    const name = `${exam.year} ${sessionLabel(exam.session)}`;
                    return (
                      <li key={`${exam.year}:${exam.session}`}>
                        {exam.resourceSlug === resourceSlug ? (
                          <span className="text-ink">{name}</span>
                        ) : (
                          <Link
                            href={resourceHref(path, exam.resourceSlug) as Route}
                            className="underline decoration-ink/20 underline-offset-4 hover:text-ink hover:decoration-ink"
                          >
                            {name}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>
      <ArrowLink href={questionsHref(path)}>All of the subject&rsquo;s most repeated questions</ArrowLink>
    </section>
  );
}
