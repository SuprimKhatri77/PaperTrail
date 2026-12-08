import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage, PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth/session";
import { getCatalogStats } from "@/lib/catalog/queries";

export const metadata: Metadata = { title: { absolute: "Overview · Admin · PaperTrail" } };

export default function AdminOverviewPage() {
  return (
    <AdminPage>
      <PageHeader title="Overview" description="What students can find on PaperTrail right now." />
      <Suspense fallback={<StatsSkeleton />}>
        <Stats />
      </Suspense>
    </AdminPage>
  );
}

async function Stats() {
  await requireAdmin();
  const stats = await getCatalogStats();
  const figures = [
    { label: "Universities", value: stats.universities },
    { label: "Subjects", value: stats.subjects },
    { label: "Published papers", value: stats.papers },
    { label: "Published notes", value: stats.notes },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {figures.map((figure) => (
        <div key={figure.label} className="rounded-md border border-line bg-surface-raised px-4 py-3.5">
          <dt className="text-xs font-medium text-ink-muted">{figure.label}</dt>
          <dd className="tabular mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-ink">
            {figure.value.toLocaleString("en")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="rounded-lg border border-line bg-surface-raised px-4 py-4">
          <span className="skeleton block h-3.5 w-24" />
          <span className="skeleton mt-3 block h-7 w-12" />
        </div>
      ))}
    </div>
  );
}
