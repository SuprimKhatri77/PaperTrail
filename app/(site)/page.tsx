import { CaretRight, DownloadSimple, FilePdf } from "@phosphor-icons/react/ssr";

import { Frame } from "@/components/ui/frame";
import { Mark } from "@/components/ui/mark";

const trail = ["Pokhara University", "BCA", "Semester 1", "Microprocessor"];

const papers = [
  { year: 2025, label: "Fall regular", pages: 4 },
  { year: 2024, label: "Fall regular", pages: 4 },
  { year: 2023, label: "Fall regular", pages: 3 },
  { year: 2023, label: "Spring back", pages: 3 },
];

export default function HomePage() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-14 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-16">
      <section className="animate-rise">
        <h1 className="text-[40px] leading-[1.05] font-medium tracking-[-0.03em] text-ink sm:text-[56px]">
          <Mark>Past papers</Mark> and notes for your course, sorted
        </h1>
        <p className="mt-6 max-w-[34rem] text-lg leading-[1.65] text-ink-soft">
          Pick your university and course, or your school class. Every question
          paper by year and every note by unit, readable in the browser or
          ready to download.
        </p>
      </section>

      <Frame
        className="animate-rise bg-surface [animation-delay:80ms]"
        aria-label="Preview of a subject page"
      >
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-5 py-3.5 text-[13px] text-ink-muted">
          {trail.map((step, index) => (
            <span key={step} className="inline-flex items-center gap-1.5">
              {index > 0 ? <CaretRight size={11} aria-hidden /> : null}
              <span className={index === trail.length - 1 ? "text-ink" : undefined}>
                {step}
              </span>
            </span>
          ))}
        </div>
        <div className="px-5 pt-5 pb-2">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-medium tracking-[-0.01em]">Microprocessor</h2>
            <span className="font-mono text-xs text-ink-muted">CMP 214</span>
          </div>
          <p className="mt-1 text-sm text-ink-soft">4 question papers · 6 unit notes</p>
        </div>
        <ul className="px-2 pb-3">
          {papers.map((paper) => (
            <li
              key={`${paper.year}-${paper.label}`}
              className="flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-sunken"
            >
              <FilePdf size={18} className="text-ink-muted" aria-hidden />
              <span className="font-mono text-sm tabular text-ink">{paper.year}</span>
              <span className="text-sm text-ink-soft">{paper.label}</span>
              <span className="ml-auto font-mono text-xs text-ink-muted">
                {paper.pages} pp
              </span>
              <DownloadSimple size={16} className="text-ink-muted" aria-hidden />
            </li>
          ))}
        </ul>
      </Frame>
    </div>
  );
}
