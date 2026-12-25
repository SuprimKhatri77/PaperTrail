import { CatalogBar } from "@/components/shell/catalog-bar";
import { FeedIndex } from "@/components/site/feed-client";
import { PageTitle, SitePage } from "@/components/site/page";
import { placeOfSubject, RailSection, SubjectRail } from "@/components/site/rail";
import {
  plural,
  type SubjectContext,
  type SubjectData,
  subjectCrumbs,
  subjectPlace,
} from "@/components/site/resource-meta";
import { SendPaper } from "@/components/site/send-paper";
import { feedIndex, SubjectFeed } from "@/components/site/subject-feed";
import { Badge } from "@/components/ui/badge";
import type { SubjectPath } from "@/lib/catalog/queries";
import { termLabel } from "@/lib/catalog/terms";

export function SubjectView({ subject, path }: { subject: SubjectData; path: SubjectPath }) {
  const { papers, notes, syllabi } = subject;
  const index = feedIndex(subject);

  return (
    <SitePage
      crumbs={subjectCrumbs(subject, path, true)}
      bar={<CatalogBar place={subjectPlace(subject, path, false)} />}
      rail={
        <>
          {index.length ? (
            <RailSection title="On this page">
              <FeedIndex sections={index} />
            </RailSection>
          ) : null}
          <SubjectRail path={path} place={placeOfSubject(subject)} />
        </>
      }
    >
      <PageTitle
        title={subject.name}
        description={
          subject.description ?? `${plural(papers.length, "question paper")} and ${plural(notes.length, "note")}`
        }
        meta={
          <>
            {subject.code ? <Badge mono>{subject.code}</Badge> : null}
            {contextBadges(subject).map((label) => (
              <Badge key={label}>{label}</Badge>
            ))}
            {streamBadges(subject).map((label) => (
              <Badge key={`stream:${label}`}>{label}</Badge>
            ))}
            <Badge>{plural(papers.length, "paper")}</Badge>
            <Badge>{plural(notes.length, "note")}</Badge>
            {syllabi.length ? <Badge>Syllabus</Badge> : null}
          </>
        }
        actions={<SendPaper subject={sendPaperSubject(subject)} />}
      />
      <SubjectFeed subject={subject} path={path} />
    </SitePage>
  );
}

/** The subject as the "send it in" panel names it. */
export function sendPaperSubject(subject: SubjectContext & { id: string }) {
  return { id: subject.id, name: subject.name, place: contextBadges(subject).join(" · ") };
}

/** A class 11 or 12 subject's streams: "Science", "Management", or "Common to all streams". */
function streamBadges({ streams }: SubjectData) {
  if (!streams) return [];
  return streams.common ? ["Common to all streams"] : streams.names;
}

/** "PU", "BCA", "Semester 1" or "Class 10". */
function contextBadges(subject: SubjectContext) {
  if (subject.parent === "class") return subject.schoolClass ? [subject.schoolClass.name] : [];
  const { university, program } = subject;
  if (!university || !program) return [];
  return [
    university.shortName ?? university.name,
    program.shortName ?? program.name,
    termLabel(program.termSystem, subject.term ?? 1),
  ];
}
