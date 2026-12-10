import type { Route } from "next";
import Link from "next/link";

import { ListEmpty, shortDate } from "@/components/admin/list";
import { StatusBadge } from "@/components/admin/resources/status-badge";
import type { ColumnSkeleton } from "@/components/admin/skeletons";
import { ButtonLink } from "@/components/ui/button";
import type { ListFilter } from "@/components/ui/list-toolbar";
import { DataTable, NumTd, NumTh, rowLinkClasses, Td, Th, Tr } from "@/components/ui/table";
import { resourceContextLabel } from "@/lib/admin/format";
import type { AdminResourceRow } from "@/lib/admin/resource-queries";
import { resourceKindLabel } from "@/lib/catalog/resources";
import { oneOf, pageParam, param, type SearchParams } from "@/lib/list-params";

export const resourceFilters: ListFilter[] = [
  {
    key: "status",
    label: "Status",
    allLabel: "Any status",
    options: [
      { value: "published", label: "Published" },
      { value: "draft", label: "Draft" },
    ],
  },
  {
    key: "kind",
    label: "Type",
    allLabel: "All types",
    options: [
      { value: "question_paper", label: "Question papers" },
      { value: "note", label: "Notes" },
      { value: "syllabus", label: "Syllabus" },
    ],
  },
];

export function readResourceListParams(params: SearchParams) {
  return {
    q: param(params, "q"),
    status: oneOf(["draft", "published"] as const, param(params, "status")),
    kind: oneOf(["question_paper", "note", "syllabus"] as const, param(params, "kind")),
    page: pageParam(params),
  };
}

/** The table's columns, for its loading state (TableSkeleton). */
export function resourceListColumns(showPlace = true): ColumnSkeleton[] {
  return [
    { label: "Title", bar: "w-36" },
    ...(showPlace ? [{ label: "Where", bar: "w-44" }] : []),
    { label: "Type", bar: "w-20" },
    { label: "Status", bar: "w-16" },
    { label: "Views", num: true },
    { label: "Files", num: true, bar: "w-4" },
    { label: "Changed", num: true, bar: "w-20" },
  ];
}

/** One page of papers and notes as a table (the papers list and a subject's uploads). */
export function ResourceList({
  rows,
  pathname,
  filtered,
  showPlace = true,
  uploadHref = "/admin/resources/new" as Route,
}: {
  rows: AdminResourceRow[];
  pathname: string;
  filtered: boolean;
  /** Hide the "Where" column when every row is in the same subject. */
  showPlace?: boolean;
  uploadHref?: Route;
}) {
  if (rows.length === 0) {
    return (
      <ListEmpty
        filtered={filtered}
        pathname={pathname}
        noun="papers or notes"
        title="Nothing uploaded yet"
        description="Upload past question papers by year, notes for a whole subject or one unit, or the syllabus."
        action={<ButtonLink href={uploadHref}>Upload</ButtonLink>}
      />
    );
  }
  return (
    <DataTable minWidth={showPlace ? 760 : 560}>
      <thead>
        <tr>
          <Th>Title</Th>
          {showPlace ? <Th>Where</Th> : null}
          <Th>Type</Th>
          <Th>Status</Th>
          <NumTh>Views</NumTh>
          <NumTh>Files</NumTh>
          <NumTh>Changed</NumTh>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <Tr key={row.id}>
            <Td className="max-w-80 truncate">
              <Link href={`/admin/resources/${row.id}`} className={rowLinkClasses}>
                {row.title}
              </Link>
            </Td>
            {showPlace ? <Td className="max-w-72 truncate text-ink-soft">{resourceContextLabel(row)}</Td> : null}
            <Td className="text-ink-soft">{resourceKindLabel[row.kind]}</Td>
            <Td>
              <StatusBadge status={row.status} />
            </Td>
            <NumTd>{row.viewCount.toLocaleString("en")}</NumTd>
            <NumTd>{row.fileCount}</NumTd>
            <NumTd className="whitespace-nowrap">{shortDate(row.updatedAt)}</NumTd>
          </Tr>
        ))}
      </tbody>
    </DataTable>
  );
}
