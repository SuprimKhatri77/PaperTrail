import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage, AdminPageSkeleton, PageTitle } from "@/components/admin/page";
import { ResourceList, resourceFilters, readResourceListParams } from "@/components/admin/resources/resource-list";
import { ButtonLink } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Pagination } from "@/components/ui/pagination";
import { listResourcesForAdmin } from "@/lib/admin/resource-queries";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Papers and notes" };

const pathname = "/admin/resources";

export default function ResourcesPage({ searchParams }: PageProps<"/admin/resources">) {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <Resources searchParams={searchParams} />
    </Suspense>
  );
}

async function Resources({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const filters = readResourceListParams(params);
  const { rows, total } = await listResourcesForAdmin(filters);

  return (
    <AdminPage crumbs={[{ label: "Papers and notes" }]}>
      <PageTitle
        title="Papers and notes"
        description="Everything uploaded, drafts included, most recently changed first."
        actions={
          <ButtonLink href="/admin/resources/new" shortcut="U">
            Upload
          </ButtonLink>
        }
      />
      <ListToolbar
        params={params}
        total={total}
        noun={["paper or note", "papers and notes"]}
        placeholder="Search, e.g. micro 2024"
        filters={resourceFilters}
      />
      <ResourceList rows={rows} pathname={pathname} filtered={Boolean(filters.q || filters.status || filters.kind)} />
      <Pagination pathname={pathname} params={params} page={filters.page} total={total} />
    </AdminPage>
  );
}
