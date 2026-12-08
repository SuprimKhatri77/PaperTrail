import { CaretRight, FilePdf, MagnifyingGlass, Notebook } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { PageHeading, SitePage } from "@/components/site/page";
import { SubjectListSkeleton } from "@/components/site/subject-list";
import { buttonClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/input";
import { Mark } from "@/components/ui/mark";
import { searchCatalog } from "@/lib/catalog/search";
import { normalizeSearch } from "@/lib/catalog/search-query";
import { toSearchHits } from "@/lib/catalog/search-results";
import { cn } from "@/lib/utils";

const examples = ["bca semester 1", "microprocessor", "2024 fall", "cmp 214"];

async function readQuery(searchParams: PageProps<"/search">["searchParams"]) {
  const { q } = await searchParams;
  return (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 200) ?? "";
}

export async function generateMetadata({ searchParams }: PageProps<"/search">): Promise<Metadata> {
  const q = await readQuery(searchParams);
  return {
    title: q ? `“${q}” · Search` : "Search",
    robots: { index: false, follow: true },
  };
}

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <SitePage>
      <Suspense
        fallback={
          <>
            <PageHeading title="Search" />
            <SubjectListSkeleton rows={4} />
          </>
        }
      >
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </SitePage>
  );
}

async function SearchContent({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const q = await readQuery(searchParams);
  const hits = q ? toSearchHits(await searchCatalog(q)) : null;
  const words = normalizeSearch(q).split(" ").filter(Boolean);
  const total = hits ? hits.subjects.length + hits.resources.length : 0;

  return (
    <>
      <PageHeading
        title="Search"
        description={
          hits && total > 0
            ? `${total} ${total === 1 ? "result" : "results"} for “${q}”`
            : "Find a subject, past paper or note by name, course code or year."
        }
      />

      <form action="/search" role="search" className="mb-10 flex gap-2">
        <label htmlFor="search-q" className="sr-only">
          Search papers and notes
        </label>
        <input
          id="search-q"
          type="search"
          name="q"
          defaultValue={q}
          autoFocus={!q}
          autoComplete="off"
          placeholder="Subject, course code or year"
          className={cn(inputClasses, "flex-1")}
        />
        <button type="submit" className={buttonClasses({ className: "h-10" })}>
          <MagnifyingGlass size={16} aria-hidden />
          Search
        </button>
      </form>

      {!hits ? (
        <Examples intro="Try a search like" />
      ) : total === 0 ? (
        <div className="rounded-lg border border-dashed border-line-strong px-5 py-8">
          <p className="text-[15px] font-medium text-ink">No matches for “{q}”</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-soft">
            <li>Check the spelling.</li>
            <li>Try the course code, like CMP 214.</li>
            <li>Search fewer words.</li>
          </ul>
          <Examples intro="Or try" className="mt-6" />
        </div>
      ) : (
        <div className="grid gap-10">
          {hits.subjects.length ? (
            <Section title="Subjects">
              {hits.subjects.map((subject) => (
                <Row key={subject.id} href={subject.href}>
                  <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="text-[15px] font-medium text-ink">
                      <Highlight text={subject.name} words={words} />
                    </span>
                    {subject.code ? (
                      <span className="font-mono text-xs text-ink-muted">{subject.code}</span>
                    ) : null}
                  </span>
                  {subject.context ? (
                    <span className="mt-0.5 block text-sm text-ink-soft">{subject.context}</span>
                  ) : null}
                  <span className="tabular mt-0.5 block font-mono text-xs text-ink-muted">
                    {subject.paperCount} {subject.paperCount === 1 ? "paper" : "papers"}
                    {" · "}
                    {subject.noteCount} {subject.noteCount === 1 ? "note" : "notes"}
                  </span>
                </Row>
              ))}
            </Section>
          ) : null}
          {hits.resources.length ? (
            <Section title="Papers and notes">
              {hits.resources.map((resource) => {
                const Icon = resource.kind === "note" ? Notebook : FilePdf;
                return (
                  <Row
                    key={resource.id}
                    href={resource.href}
                    icon={<Icon size={18} className="shrink-0 text-ink-muted" aria-hidden />}
                  >
                    <span className="block text-[15px] font-medium text-ink">
                      <Highlight text={resource.title} words={words} />
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-soft">
                      {[resource.subject, resource.context].filter(Boolean).join(" · ")}
                    </span>
                  </Row>
                );
              })}
            </Section>
          ) : null}
        </div>
      )}
    </>
  );
}

function Examples({ intro, className }: { intro: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-sm text-ink-soft">{intro}</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {examples.map((example) => (
          <li key={example}>
            <Link
              href={`/search?q=${encodeURIComponent(example)}` as Route}
              className="inline-block rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-xs text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
            >
              {example}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 font-mono text-xs text-ink-muted">{title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface-raised">
        {children}
      </ul>
    </section>
  );
}

function Row({ href, icon, children }: { href: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <li>
      <Link
        href={href as Route}
        className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-sunken"
      >
        {icon}
        <span className="min-w-0 flex-1">{children}</span>
        <CaretRight
          size={14}
          className="shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </Link>
    </li>
  );
}

/** Marks words that start with one of the searched words (the search is prefix-based). */
function Highlight({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return text;
  const out: ReactNode[] = [];
  let plain = "";
  text.split(/([\p{L}\p{M}\p{N}]+)/u).forEach((part, index) => {
    if (index % 2 === 1 && words.some((word) => part.toLowerCase().startsWith(word))) {
      if (plain) out.push(plain);
      plain = "";
      out.push(<Mark key={index}>{part}</Mark>);
    } else {
      plain += part;
    }
  });
  if (plain) out.push(plain);
  return out;
}
