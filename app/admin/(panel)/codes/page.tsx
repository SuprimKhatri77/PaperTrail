import type { Metadata } from "next";
import { Suspense } from "react";

import { ListEmpty, shortDate } from "@/components/admin/list";
import { AdminPage, PageTitle } from "@/components/admin/page";
import { ButtonSkeleton, type ColumnSkeleton, PageSkeleton, TableSkeleton } from "@/components/admin/skeletons";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { DataTable, NumTd, NumTh, Td, Th, Tr } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/session";
import { listCodes } from "@/lib/codes/admin";
import { maxDevices } from "@/lib/codes/rules";
import { pageParam, type SearchParams } from "@/lib/list-params";
import { documentNames, tierNames } from "@/lib/pricing";
import { CodeActions } from "./code-actions";
import { MakeCodeButton } from "./create-code-form";

export const metadata: Metadata = { title: "Codes" };

const pathname = "/admin/codes";
const crumbs = [{ label: "Codes" }];
const head = {
  title: "Codes",
  description:
    "Paid codes for the writer's downloads. Each code is for one document of one type: make one after a student pays, and send it to them. A code is shown once, when it's made.",
};
const columns: ColumnSkeleton[] = [
  { label: "Code", bar: "w-24" },
  { label: "Document", bar: "w-28" },
  { label: "Tier", bar: "w-16" },
  { label: "Note", bar: "w-32" },
  { label: "Status", bar: "w-14" },
  { label: "Downloads", num: true, bar: "w-8" },
  { label: "Devices", num: true, bar: "w-8" },
  { label: "First used", bar: "w-20" },
  { label: "Created", bar: "w-20" },
  { label: "", bar: "w-24" },
];

export default function CodesPage({ searchParams }: PageProps<"/admin/codes">) {
  return (
    <Suspense
      fallback={
        <PageSkeleton crumbs={crumbs} {...head} actions={<ButtonSkeleton>Make code</ButtonSkeleton>}>
          <TableSkeleton minWidth={880} rows={8} columns={columns} />
        </PageSkeleton>
      }
    >
      <Codes searchParams={searchParams} />
    </Suspense>
  );
}

async function Codes({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const params = await searchParams;
  const page = pageParam(params);
  const { rows, total } = await listCodes({ page });

  return (
    <AdminPage crumbs={crumbs}>
      <PageTitle {...head} actions={<MakeCodeButton />} />
      {rows.length === 0 ? (
        <ListEmpty
          filtered={false}
          pathname={pathname}
          noun="codes"
          title="No codes yet"
          description="Make one with “Make code” above after a student pays."
        />
      ) : (
        <DataTable minWidth={880}>
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Document</Th>
              <Th>Tier</Th>
              <Th>Note</Th>
              <Th>Status</Th>
              <NumTh>Downloads</NumTh>
              <NumTh>Devices</NumTh>
              <Th>First used</Th>
              <Th>Created</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.id}>
                <Td className="font-mono text-[12px] whitespace-nowrap text-ink">HH-…-{row.codeTail}</Td>
                <Td className="whitespace-nowrap text-ink">{documentNames[row.documentKind]}</Td>
                <Td>
                  {row.tier === "ai_prompt" ? <Badge tone="accent">{tierNames.ai_prompt}</Badge> : tierNames[row.tier]}
                </Td>
                <Td className="max-w-48 truncate text-ink-soft">{row.note || "—"}</Td>
                <Td className={row.status === "cancelled" ? "text-danger" : "text-ink-soft"}>
                  {row.status === "cancelled" ? "Cancelled" : "Active"}
                </Td>
                <NumTd>
                  {row.downloads} / {row.maxDownloads}
                </NumTd>
                <NumTd>
                  {row.devices} / {maxDevices}
                </NumTd>
                <Td className="whitespace-nowrap text-ink-soft">
                  {row.firstUsedAt ? shortDate(row.firstUsedAt) : "Not yet"}
                </Td>
                <Td className="whitespace-nowrap text-ink-soft">{shortDate(row.createdAt)}</Td>
                <Td>
                  <CodeActions id={row.id} status={row.status} devices={row.devices} tied={row.tied} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pagination pathname={pathname} params={params} page={page} total={total} />
    </AdminPage>
  );
}
