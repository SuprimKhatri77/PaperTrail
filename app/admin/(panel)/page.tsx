import { Plus, UploadSimple } from "@phosphor-icons/react/ssr";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { shortDate } from "@/components/admin/list";
import { AdminPage, AdminSection, PageTitle, StatStrip } from "@/components/admin/page";
import { Bone, PageSkeleton, TableSkeleton } from "@/components/admin/skeletons";
import { StatusBadge } from "@/components/admin/resources/status-badge";
import { formatCompact } from "@/components/site/dashboard";
import { ArrowLink } from "@/components/ui/arrow-link";
import { ButtonLink } from "@/components/ui/button";
import { HoverGlide } from "@/components/ui/hover-glide";
import { DataTable, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { resourceContextLabel } from "@/lib/admin/format";
import { getAdminOverview, listEmptyPrograms } from "@/lib/admin/queries";
import { listResourcesForAdmin } from "@/lib/admin/resource-queries";
import { countOpenPaperRequests } from "@/lib/admin/request-queries";
import { countSubmissions } from "@/lib/admin/submission-queries";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: { absolute: "Overview · Admin · Hernehoraa" } };

const description = "What students can find on Hernehoraa right now, and what still needs doing.";
const upload = (
  <ButtonLink href="/admin/resources/new" shortcut="U">
    <UploadSimple size={14} aria-hidden />
    Upload
  </ButtonLink>
);
const statLabels = ["Universities", "Programs", "School classes", "Subjects", "Papers", "Notes", "Views", "Downloads"];
const recentSection = {
  title: "Recently changed",
  description: "Uploads and edits, newest first.",
  actions: <ArrowLink href={"/admin/resources" as Route}>All papers and notes</ArrowLink>,
  className: "xl:border-r",
};
const recentColumns = [
  { label: "Title" },
  { label: "Where", bar: "w-40" },
  { label: "Status", bar: "w-16" },
  { label: "Changed", num: true, bar: "w-20" },
];

export default function AdminOverviewPage() {
  return (
    <Suspense
      fallback={
        <PageSkeleton description={description} actions={upload} stats={statLabels}>
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <AdminSection {...recentSection}>
              <TableSkeleton rows={8} minWidth={620} columns={recentColumns} />
            </AdminSection>
            <div className="grid content-start">
              <AdminSection title="Needs attention" padded>
                <div aria-hidden className="grid gap-4 py-1">
                  {[0, 1].map((row) => (
                    <div key={row} className="grid gap-2">
                      <Bone className="w-48" />
                      <Bone className="h-2.5 w-32" />
                    </div>
                  ))}
                </div>
              </AdminSection>
              <AddToCatalog />
            </div>
          </div>
        </PageSkeleton>
      }
    >
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const { user } = await requireAdmin();
  const [stats, recent, emptyPrograms, submissions, requests] = await Promise.all([
    getAdminOverview(),
    listResourcesForAdmin({ limit: 8 }, { withTotal: false }),
    listEmptyPrograms(),
    countSubmissions(),
    countOpenPaperRequests(),
  ]);
  const firstName = user.name.trim().split(/\s+/)[0] || "there";

  const todo: { href: Route; count: number; label: string; hint: string }[] = [
    {
      href: "/admin/submissions" as Route,
      count: submissions,
      label: submissions === 1 ? "paper or note sent in by students" : "papers and notes sent in by students",
      hint: "Approve to publish, or reject.",
    },
    {
      href: "/admin/requests" as Route,
      count: requests.requests,
      label: requests.requests === 1 ? "paper students asked for" : "papers students asked for",
      hint: `Asked ${requests.asks.toLocaleString("en")} ${requests.asks === 1 ? "time" : "times"} in all. Most wanted first.`,
    },
    {
      href: "/admin/resources?status=draft" as Route,
      count: stats.drafts,
      label: stats.drafts === 1 ? "draft not published" : "drafts not published",
      hint: "Students can't see them yet.",
    },
    {
      href: "/admin/subjects?uploads=none" as Route,
      count: stats.emptySubjects,
      label: stats.emptySubjects === 1 ? "subject with nothing uploaded" : "subjects with nothing uploaded",
      hint: "Their pages are empty.",
    },
    {
      href: "/admin/programs" as Route,
      count: stats.emptyPrograms,
      label: stats.emptyPrograms === 1 ? "program without subjects" : "programs without subjects",
      hint: emptyPrograms.map((program) => program.shortName ?? program.name).join(", ") || "Add their subjects first.",
    },
  ];
  const openTodo = todo.filter((item) => item.count > 0);

  return (
    <AdminPage>
      <PageTitle title={`Hello, ${firstName}`} description={description} actions={upload} />
      <StatStrip
        items={[
          stats.universities,
          stats.programs,
          stats.classes,
          stats.subjects,
          stats.papers.toLocaleString("en"),
          stats.notes.toLocaleString("en"),
          formatCompact(stats.views),
          formatCompact(stats.downloads),
        ].map((value, index) => ({ label: statLabels[index], value }))}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <AdminSection {...recentSection}>
          {recent.rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-[13px] text-ink-muted">Nothing uploaded yet.</p>
          ) : (
            <DataTable minWidth={620}>
              <thead>
                <tr>
                  <Th>Title</Th>
                  <Th>Where</Th>
                  <Th>Status</Th>
                  <NumTh>Changed</NumTh>
                </tr>
              </thead>
              <tbody>
                {recent.rows.map((row) => (
                  <Tr key={row.id}>
                    <Td className="max-w-64 truncate">
                      <Link href={`/admin/resources/${row.id}`} className={rowLinkClasses}>
                        {row.title}
                      </Link>
                    </Td>
                    <Td className="max-w-56 truncate text-ink-soft">{resourceContextLabel(row)}</Td>
                    <Td>
                      <StatusBadge status={row.status} />
                    </Td>
                    <NumTd className="whitespace-nowrap">{shortDate(row.updatedAt)}</NumTd>
                  </Tr>
                ))}
              </tbody>
            </DataTable>
          )}
        </AdminSection>

        <div className="grid content-start">
          <AdminSection title="Needs attention" padded>
            {openTodo.length === 0 ? (
              <p className="text-[13px] text-ink-muted">
                Nothing waiting: no submissions or requests, every subject has uploads and nothing is in drafts.
              </p>
            ) : (
              <HoverGlide items="a[href]">
                <ul className="-mx-2 grid gap-1">
                  {openTodo.map((item) => (
                    <li key={item.href}>
                      <Link href={item.href} className="group block px-2 py-2">
                        <span className="flex items-baseline gap-2 text-[13px] text-ink">
                          <span className="tabular font-mono font-medium">{item.count.toLocaleString("en")}</span>
                          <span className="underline decoration-ink/20 underline-offset-4 group-hover:decoration-ink">
                            {item.label}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-ink-muted">{item.hint}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </HoverGlide>
            )}
          </AdminSection>
          <AddToCatalog />
        </div>
      </div>
    </AdminPage>
  );
}

/** Links to add things, the same while the page loads. */
function AddToCatalog() {
  return (
    <AdminSection title="Add to the catalog" padded>
      <HoverGlide items="a[href]">
        <ul className="-mx-2 grid gap-1 text-[13px]">
          {[
            { href: "/admin/resources/new", label: "Upload a paper, note or syllabus", Icon: UploadSimple },
            { href: "/admin/universities/new", label: "Add a university", Icon: Plus },
            { href: "/admin/classes/new", label: "Add a school class", Icon: Plus },
          ].map(({ href, label, Icon }) => (
            <li key={href}>
              <Link href={href as Route} className="flex items-center gap-2 px-2 py-1.5 text-ink-soft hover:text-ink">
                <Icon size={14} aria-hidden className="text-ink-muted" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </HoverGlide>
      <p className="mt-3 text-xs leading-relaxed text-ink-muted">
        Programs are added from their university, subjects from their program or class.
      </p>
    </AdminSection>
  );
}
