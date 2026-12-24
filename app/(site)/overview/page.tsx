import type { Route } from "next";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import {
  type BarItem,
  BarList,
  BarListSkeleton,
  CardLink,
  ColumnChart,
  ColumnChartSkeleton,
  DashCard,
  formatCompact,
  MetricCard,
  MetricCardSkeleton,
} from "@/components/site/dashboard";
import { PageBody, PageTitle, Panel, SitePage } from "@/components/site/page";
import { Badge } from "@/components/ui/badge";
import { ArrowLink } from "@/components/ui/arrow-link";
import { TableSkeleton } from "@/components/ui/skeletons";
import { DataTable, EmptyState, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { pageUrls } from "@/components/site/page-meta";
import { papersHref } from "@/lib/catalog/explore";
import {
  classesHref,
  classHref,
  resourceHref,
  subjectPathOf,
  universitiesHref,
  universityHref,
} from "@/lib/catalog/paths";
import { getDashboard, listRecentResources } from "@/lib/catalog/queries";
import { termLabel } from "@/lib/catalog/terms";

export const metadata: Metadata = {
  title: "Overview",
  description:
    "What is in the Hernehoraa library: papers and notes per month, per exam year and per university, and the most viewed and downloaded.",
  ...pageUrls("/overview"),
};

export default function OverviewPage() {
  return (
    <SitePage crumbs={[{ label: "Overview" }]}>
      <PageTitle
        title="Overview"
        description="Past question papers and notes for university courses and school classes, free to view and download."
        actions={<ArrowLink href={papersHref}>Browse all papers</ArrowLink>}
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
        <MetricCard
          label="Question papers"
          value={totals.papers}
          hint={`+${formatCompact(totals.papersRecent)} in the last 30 days`}
        />
        <MetricCard
          label="Notes"
          value={totals.notes}
          hint={`+${formatCompact(totals.notesRecent)} in the last 30 days`}
        />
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
        <DashCard
          title="Universities"
          description="Papers and notes per university"
          action={<CardLink href={universitiesHref}>View all</CardLink>}
        >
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
          <Suspense fallback={<RecentSkeleton />}>
            <Recent />
          </Suspense>
        </Panel>
        <DashCard
          title="School"
          description="Papers and notes per class"
          action={<CardLink href={classesHref}>View all</CardLink>}
        >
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

/** The dashboard's cards with their titles, the numbers and charts loading. */
function DashboardSkeleton() {
  return (
    <>
      <div className={metricsGrid}>
        {["Question papers", "Notes", "Subjects", "Views"].map((label) => (
          <MetricCardSkeleton key={label} label={label} />
        ))}
      </div>

      <div className={row}>
        <DashCard
          title="Added per month"
          description="Papers and notes published over the last 12 months"
          className="lg:col-span-2"
        >
          <ColumnChartSkeleton
            series={[
              { label: "Papers", className: "bg-chart-1" },
              { label: "Notes", className: "bg-chart-2" },
            ]}
          />
        </DashCard>
        <DashCard title="Papers by exam year" description="Question papers for each year's exams">
          <ColumnChartSkeleton series={[{ label: "Papers", className: "bg-chart-1" }]} />
        </DashCard>
      </div>

      <div className={row}>
        <DashCard title="Most viewed" description="Papers and notes opened most often">
          <BarListSkeleton unit="Views" />
        </DashCard>
        <DashCard title="Most downloaded" description="Saved for offline study">
          <BarListSkeleton unit="Downloads" />
        </DashCard>
        <DashCard
          title="Universities"
          description="Papers and notes per university"
          action={<CardLink href={universitiesHref}>View all</CardLink>}
        >
          <BarListSkeleton unit="Items" rows={4} />
        </DashCard>
      </div>

      <div className={row}>
        <Panel
          title="Recently added"
          description="The newest papers and notes"
          className="lg:col-span-2"
          actions={<CardLink href={papersHref}>View all</CardLink>}
        >
          <RecentSkeleton />
        </Panel>
        <DashCard
          title="School"
          description="Papers and notes per class"
          action={<CardLink href={classesHref}>View all</CardLink>}
        >
          <BarListSkeleton unit="Items" rows={4} />
        </DashCard>
      </div>
    </>
  );
}

function RecentSkeleton() {
  return (
    <TableSkeleton
      columns={[
        { label: "Title", bar: "w-48" },
        { label: "Where", className: "hidden md:table-cell", cellClassName: "hidden md:table-cell", bar: "w-28" },
        { label: "Kind", className: "w-16", bar: "w-10" },
        { label: "Added", num: true, className: "w-28", bar: "w-20" },
      ]}
      rows={8}
      minWidth={560}
    />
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
              <Badge tone={item.kind === "note" ? "accent" : "neutral"}>
                {item.kind === "note" ? "Note" : "Paper"}
              </Badge>
            </Td>
            <NumTd className="whitespace-nowrap">
              {item.publishedAt ? (
                <time dateTime={item.publishedAt.toISOString()}>{dateFormat.format(item.publishedAt)}</time>
              ) : (
                "—"
              )}
            </NumTd>
          </Tr>
        ))}
      </tbody>
    </DataTable>
  );
}
