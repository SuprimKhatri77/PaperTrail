import { ArrowRight } from "@phosphor-icons/react/ssr";
import type { Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import {
  type BarItem,
  BarList,
  CardLink,
  ColumnChart,
  DashCard,
  DashCardSkeleton,
  formatCompact,
  MetricCard,
  MetricCardSkeleton,
} from "@/components/site/dashboard";
import { JsonLd } from "@/components/site/json-ld";
import { PageBody, PageTitle, Panel, SitePage } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, TableSkeleton, Td, Th, Tr } from "@/components/ui/table";
import { papersHref } from "@/lib/catalog/explore";
import { classesHref, classHref, resourceHref, subjectPathOf, universitiesHref, universityHref } from "@/lib/catalog/paths";
import { getDashboard, listRecentResources } from "@/lib/catalog/queries";
import { termLabel } from "@/lib/catalog/terms";
import { absoluteUrl } from "@/lib/site";

// Lets search engines offer a search box for the site in results.
const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "PaperTrail",
  url: absoluteUrl("/"),
  potentialAction: {
    "@type": "SearchAction",
    target: `${absoluteUrl("/search")}?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

export default function HomePage() {
  return (
    <SitePage crumbs={[{ label: "Overview" }]}>
      <JsonLd data={websiteJsonLd} />
      <PageTitle
        title="Overview"
        description="Past question papers and notes for university courses and school classes, free to view and download."
        actions={
          <ButtonLink href={papersHref} variant="secondary" size="sm">
            Browse all papers
            <ArrowRight size={14} aria-hidden />
          </ButtonLink>
        }
      />
      <PageBody className="gap-3">
        <Suspense fallback={<DashboardSkeleton />}>
          <Dashboard />
        </Suspense>
      </PageBody>
    </SitePage>
  );
}

type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
type Ranked = Dashboard["topViewed"][number];

const monthShort = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });

const metricsGrid = "grid grid-cols-2 gap-3 lg:grid-cols-4";
const row = "grid items-stretch gap-3 lg:grid-cols-3";

function plural(value: number, one: string, many: string) {
  return `${formatCompact(value)} ${value === 1 ? one : many}`;
}

/** "PU · BCA · Semester 1" or "Class 10". */
function placeOf(item: Pick<Ranked, "university" | "program" | "schoolClass" | "subject">) {
  if (item.schoolClass) return item.schoolClass.name;
  return [
    item.university?.shortName,
    item.program?.shortName ?? item.program?.name,
    item.program && item.subject.term !== null ? termLabel(item.program.termSystem, item.subject.term) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function rankedItems(rows: Ranked[], value: (row: Ranked) => number): BarItem[] {
  return rows.flatMap((item) => {
    const path = subjectPathOf(item);
    if (!path) return [];
    return [
      {
        key: item.id,
        label: `${item.subject.name} · ${item.title}`,
        detail: placeOf(item),
        href: resourceHref(path, item.slug) as Route,
        value: value(item),
      },
    ];
  });
}

async function Dashboard() {
  const { totals, months, years, places, classes, topViewed, topDownloaded } = await getDashboard();

  return (
    <>
      <div className={metricsGrid}>
        <MetricCard label="Question papers" value={totals.papers} hint={`+${formatCompact(totals.papersRecent)} in the last 30 days`} />
        <MetricCard label="Notes" value={totals.notes} hint={`+${formatCompact(totals.notesRecent)} in the last 30 days`} />
        <MetricCard
          label="Subjects"
          value={totals.subjects}
          hint={`${plural(totals.universities, "university", "universities")} · ${plural(totals.classes, "class", "classes")}`}
        />
        <MetricCard label="Views" value={totals.views} hint={`${plural(totals.downloads, "download", "downloads")}`} />
      </div>

      <div className={row}>
        <DashCard
          title="Added per month"
          description="Papers and notes published over the last 12 months"
          className="lg:col-span-2"
        >
          <ColumnChart
            caption="Papers and notes published per month"
            series={[
              { key: "papers", label: "Papers", className: "bg-chart-1" },
              { key: "notes", label: "Notes", className: "bg-chart-2" },
            ]}
            data={months.map((month) => {
              const date = new Date(`${month.month}-01T00:00:00Z`);
              return {
                key: month.month,
                label: monthShort.format(date),
                title: monthLong.format(date),
                values: [month.papers, month.notes],
              };
            })}
          />
        </DashCard>
        <DashCard title="Papers by exam year" description="Question papers for each year's exams">
          <ColumnChart
            caption="Question papers per exam year"
            series={[{ key: "papers", label: "Papers", className: "bg-chart-1" }]}
            data={years.map((year) => ({
              key: String(year.year),
              label: `’${String(year.year).slice(2)}`,
              title: String(year.year),
              values: [year.papers],
            }))}
          />
        </DashCard>
      </div>

      <div className={row}>
        <DashCard title="Most viewed" description="Papers and notes opened most often">
          <BarList unit="Views" items={rankedItems(topViewed, (item) => item.viewCount)} />
        </DashCard>
        <DashCard title="Most downloaded" description="Saved for offline study">
          <BarList unit="Downloads" items={rankedItems(topDownloaded, (item) => item.downloadCount)} />
        </DashCard>
        <DashCard title="Universities" description="Papers and notes per university" action={<CardLink href={universitiesHref}>View all</CardLink>}>
          <BarList
            unit="Items"
            empty="No universities yet"
            items={places.map((place) => ({
              key: place.slug,
              label: place.name,
              detail: `${place.papers} papers · ${place.notes} notes`,
              href: universityHref(place.slug) as Route,
              value: place.papers + place.notes,
            }))}
          />
        </DashCard>
      </div>

      <div className={row}>
        <Panel
          title="Recently added"
          description="The newest papers and notes"
          className="lg:col-span-2"
          actions={<CardLink href={papersHref}>View all</CardLink>}
        >
          <Suspense fallback={<TableSkeleton rows={6} columns={4} />}>
            <Recent />
          </Suspense>
        </Panel>
        <DashCard title="School" description="Papers and notes per class" action={<CardLink href={classesHref}>View all</CardLink>}>
          <BarList
            unit="Items"
            empty="No school papers yet"
            items={classes.map((schoolClass) => ({
              key: schoolClass.slug,
              label: schoolClass.name,
              detail: `${schoolClass.papers} papers · ${schoolClass.notes} notes`,
              href: classHref(schoolClass.slug) as Route,
              value: schoolClass.papers + schoolClass.notes,
            }))}
          />
        </DashCard>
      </div>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className={metricsGrid}>
        {Array.from({ length: 4 }, (_, index) => (
          <MetricCardSkeleton key={index} />
        ))}
      </div>
      <div className={row}>
        <DashCardSkeleton className="lg:col-span-2" height={268} />
        <DashCardSkeleton height={268} />
      </div>
      <div className={row}>
        <DashCardSkeleton />
        <DashCardSkeleton />
        <DashCardSkeleton />
      </div>
    </>
  );
}

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

async function Recent() {
  const rows = await listRecentResources(8);
  const items = rows.flatMap((item) => {
    const path = subjectPathOf(item);
    return path ? [{ item, href: resourceHref(path, item.slug) }] : [];
  });
  if (items.length === 0) {
    return <EmptyState title="Nothing published yet" description="New papers and notes will appear here." />;
  }

  return (
    <DataTable minWidth={560}>
      <thead>
        <tr>
          <Th>Title</Th>
          <Th className="hidden md:table-cell">Where</Th>
          <Th className="w-16">Kind</Th>
          <NumTh className="w-28">Added</NumTh>
        </tr>
      </thead>
      <tbody>
        {items.map(({ item, href }) => (
          <Tr key={item.id}>
            <Td className="max-w-72">
              <Link href={href} className={rowLinkClasses}>
                <span className="block truncate">
                  {item.subject.name} <span className="font-normal text-ink-muted">· {item.title}</span>
                </span>
              </Link>
            </Td>
            <Td className="hidden max-w-60 text-ink-muted md:table-cell">
              <span className="block truncate">{placeOf(item)}</span>
            </Td>
            <Td>
              <Badge tone={item.kind === "note" ? "accent" : "neutral"}>{item.kind === "note" ? "Note" : "Paper"}</Badge>
            </Td>
            <NumTd className="whitespace-nowrap">
              {item.publishedAt ? <time dateTime={item.publishedAt.toISOString()}>{dateFormat.format(item.publishedAt)}</time> : "—"}
            </NumTd>
          </Tr>
        ))}
      </tbody>
    </DataTable>
  );
}
