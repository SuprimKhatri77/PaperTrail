import { PageTitle, SitePage, SitePageSkeleton } from "@/components/site/page";
import { SubjectRail } from "@/components/site/rail";
import {
  filesSummary,
  formatDate,
  plural,
  type SubjectData,
  subjectCrumbs,
} from "@/components/site/resource-meta";
import { type ResourceRow, ResourceTable } from "@/components/site/resource-table";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/table";
import { resourceHref } from "@/lib/catalog/paths";
import type { SubjectPath } from "@/lib/catalog/queries";
import { termLabel } from "@/lib/catalog/terms";

type Item = SubjectData["papers"][number];

export function SubjectView({ subject, path }: { subject: SubjectData; path: SubjectPath }) {
  const { papers, notes } = subject;

  const toRow = (item: Item, lead: string, label: string): ResourceRow => ({
    id: item.id,
    key: item.slug,
    slug: item.slug,
    href: resourceHref(path, item.slug),
    title: item.title,
    subjectName: subject.name,
    lead,
    label,
    filesSummary: filesSummary(item.files),
    published: formatDate(item.publishedAt),
    files: item.files.map((file) => ({
      id: file.id,
      kind: file.kind,
      url: file.url,
      name: file.name,
      sizeBytes: file.sizeBytes,
      width: file.width,
      height: file.height,
    })),
  });

  return (
    <SitePage crumbs={subjectCrumbs(subject, path, true)} rail={<SubjectRail path={path} />}>
      <PageTitle
        title={subject.name}
        description={
          subject.description ??
          `${plural(papers.length, "question paper")} and ${plural(notes.length, "note")}`
        }
        meta={
          <>
            {subject.code ? <Badge mono>{subject.code}</Badge> : null}
            {contextBadges(subject).map((label) => (
              <Badge key={label}>{label}</Badge>
            ))}
            <Badge>{plural(papers.length, "paper")}</Badge>
            <Badge>{plural(notes.length, "note")}</Badge>
          </>
        }
      />
      <ResourceTable
        subjectName={subject.name}
        papers={papers.map((item) =>
          toRow(item, item.year ? String(item.year) : "—", item.examLabel || item.title),
        )}
        notes={notes.map((item) =>
          toRow(item, item.unitNumber ? `Unit ${item.unitNumber}` : "—", item.title),
        )}
      />
    </SitePage>
  );
}

/** "PU", "BCA", "Semester 1" or "Class 10". */
function contextBadges(subject: SubjectData) {
  if (subject.parent === "class") return subject.schoolClass ? [subject.schoolClass.name] : [];
  const { university, program } = subject;
  if (!university || !program) return [];
  return [
    university.shortName ?? university.name,
    program.shortName ?? program.name,
    termLabel(program.termSystem, subject.term ?? 1),
  ];
}

export function SubjectViewSkeleton() {
  return (
    <SitePageSkeleton rail>
      <TableSkeleton rows={5} columns={4} />
    </SitePageSkeleton>
  );
}
