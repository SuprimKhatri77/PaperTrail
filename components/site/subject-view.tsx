import { Suspense } from "react";

import { CatalogBar } from "@/components/shell/catalog-bar";
import { FeedIndex } from "@/components/site/feed-client";
import { PageTitle, SitePage, TopBar } from "@/components/site/page";
import { placeOfSubject, RailSection, SubjectRail } from "@/components/site/rail";
import {
  plural,
  type SubjectContext,
  type SubjectData,
  subjectCrumbs,
  subjectPlace,
} from "@/components/site/resource-meta";
import { SendPaper } from "@/components/site/send-paper";
import {
  type PlaceKind,
  SubjectFeedSkeleton,
  SubjectRailSkeleton,
  SubjectTitleSkeleton,
  SubjectTopBarSkeleton,
} from "@/components/site/skeletons";
import { feedIndex, SubjectFeed } from "@/components/site/subject-feed";
import { Badge } from "@/components/ui/badge";
import type { SubjectPath } from "@/lib/catalog/queries";
import { termLabel } from "@/lib/catalog/terms";

/** A subject page's data: the subject and its address. */
export type SubjectPageData = { subject: SubjectData; path: SubjectPath };

/*
 * A subject page, in four parts that each stream in their own Suspense
 * boundary: the top bar, the title band, the feed and the rail. They await one
 * load (`page`, started by the route), but the title band no longer waits for
 * the feed. In one boundary React showed the h1 only once the whole page had
 * streamed, every paper's files and the rail's own queries (190–380 KB into
 * the HTML): on a slow phone that came after the first paint, and then waited
 * out React's 300 ms reveal throttle. The h1 is those pages' LCP.
 */
export function SubjectView({ page, kind }: { page: Promise<SubjectPageData>; kind: PlaceKind }) {
  return (
    <SitePage
      topBar={
        <Suspense fallback={<SubjectTopBarSkeleton kind={kind} />}>
          <SubjectTopBar page={page} />
        </Suspense>
      }
      rail={
        <Suspense fallback={<SubjectRailSkeleton />}>
          <SubjectViewRail page={page} />
        </Suspense>
      }
    >
      <Suspense fallback={<SubjectTitleSkeleton kind={kind} />}>
        <SubjectTitle page={page} />
      </Suspense>
      <Suspense fallback={<SubjectFeedSkeleton />}>
        <SubjectViewFeed page={page} />
      </Suspense>
    </SitePage>
  );
}

async function SubjectTopBar({ page }: { page: Promise<SubjectPageData> }) {
  const { subject, path } = await page;
  return (
    <TopBar
      crumbs={subjectCrumbs(subject, path, true)}
      bar={<CatalogBar place={subjectPlace(subject, path, false)} />}
    />
  );
}

async function SubjectTitle({ page }: { page: Promise<SubjectPageData> }) {
  const { subject } = await page;
  const { papers, notes, syllabi } = subject;
  return (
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
  );
}

async function SubjectViewFeed({ page }: { page: Promise<SubjectPageData> }) {
  const { subject, path } = await page;
  return <SubjectFeed subject={subject} path={path} />;
}

async function SubjectViewRail({ page }: { page: Promise<SubjectPageData> }) {
  const { subject, path } = await page;
  const index = feedIndex(subject);
  return (
    <>
      {index.length ? (
        <RailSection title="On this page">
          <FeedIndex sections={index} />
        </RailSection>
      ) : null}
      <SubjectRail path={path} place={placeOfSubject(subject)} />
    </>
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
export function contextBadges(subject: SubjectContext) {
  if (subject.parent === "class") return subject.schoolClass ? [subject.schoolClass.name] : [];
  const { university, program } = subject;
  if (!university || !program) return [];
  return [
    university.shortName ?? university.name,
    program.shortName ?? program.name,
    termLabel(program.termSystem, subject.term ?? 1),
  ];
}
