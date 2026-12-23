import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage, PageTitle } from "@/components/admin/page";
import { PageSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/admin/skeletons";
import {
  readSubmissionListParams,
  SubmissionList,
  submissionFilters,
  submissionListColumns,
} from "@/components/admin/submissions/submission-list";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { listSubmissionsForAdmin } from "@/lib/admin/submission-queries";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Submissions" };

const pathname = "/admin/submissions";
const crumbs = [{ label: "Submissions" }];
const head = {
  title: "Submissions",
  description: "Papers and notes students sent in, oldest first. None of it is on the site until you approve it.",
};
const search = "Search by subject or place, e.g. bca micro";

export default function SubmissionsPage({ searchParams }: PageProps<"/admin/submissions">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton crumbs={crumbs} {...head}>
          <ToolbarSkeleton placeholder={search} filters={["Type"]} />
          <TableSkeleton minWidth={820} rows={8} columns={submissionListColumns()} />
        </PageSkeleton>
      }
    >
      <Submissions searchParams={searchParams} />
    </Suspense>
  );
}

async function Submissions({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const filters = readSubmissionListParams(params);
  const { rows, total } = await listSubmissionsForAdmin(filters);

  return (
    <AdminPage crumbs={crumbs}>
      <PageTitle {...head} />
      <ListToolbar
        params={params}
        total={total}
        noun={["submission", "submissions"]}
        placeholder={search}
        filters={submissionFilters}
      />
      <SubmissionList rows={rows} pathname={pathname} filtered={Boolean(filters.q || filters.kind)} />
      <Pagination pathname={pathname} params={params} page={filters.page} total={total} />
    </AdminPage>
  );
}
