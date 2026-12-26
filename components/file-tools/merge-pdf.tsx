"use client";

import { WarningCircle } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

import {
  DropZone,
  FileThumb,
  move,
  OptionLabel,
  primaryButton,
  Problem,
  Progress,
  ResultBar,
  RowControls,
  sortFiles,
  Workspace,
  unhurried,
  Outcome,
} from "@/components/file-tools/parts";
import { PdfPreview } from "@/components/file-tools/pdf-preview";
import { SortableList } from "@/components/file-tools/sortable-list";
import { Input } from "@/components/ui/input";
import { formatBytes, parsePageRanges, pdfAccept } from "@/lib/file-tools/files";
import { takeHandoff } from "@/lib/file-tools/handoff";
import { mergePdfs, openForDrawing, pageThumbnail, pdfPageCount } from "@/lib/file-tools/pdf";
import type { Made } from "@/lib/file-tools/save";
import { cn } from "@/lib/utils";

/*
 * Join PDFs in list order, each optionally cut to some pages ("1-3, 5"). Page counts and a first-page picture are
 * read when a file is added.
 */

type Item = {
  id: string;
  file: File;
  count?: number;
  error?: string;
  thumb?: string;
  range: string;
};

const MIN = 2;
const MAX = 30;

let counter = 0;
const newId = () => `m${++counter}`;

/** The pages a row keeps: null when the range can't be read, [] when none exist. */
function pagesOf(item: Item) {
  return item.count ? parsePageRanges(item.range, item.count) : [];
}

function rangeProblem(item: Item) {
  if (!item.count || !item.range.trim()) return null;
  const pages = pagesOf(item);
  if (pages === null) return "Write pages like 1-3, 5";
  if (pages.length === 0) return "None of those pages exist";
  return null;
}

export function MergePdfTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(Made & { pages: number }) | null>(null);

  useEffect(() => {
    const handed = takeHandoff();
    if (handed.length) add(handed);
    // Only on arrival from another tool.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function patch(id: string, change: Partial<Item>) {
    setItems((current) => current.map((row) => (row.id === id ? { ...row, ...change } : row)));
  }

  function add(files: File[]) {
    const { kept, problem: skipped } = sortFiles(files, "pdf");
    setProblem(skipped);
    if (!kept.length) return;
    const fresh = kept.map((file) => ({ id: newId(), file, range: "" }));
    setItems((current) => [...current, ...fresh]);
    setResult(null);
    fresh.forEach(async (item) => {
      try {
        patch(item.id, { count: await pdfPageCount(item.file) });
      } catch (error) {
        return patch(item.id, {
          error: error instanceof Error ? error.message : "This file couldn't be read as a PDF.",
        });
      }
      // A small picture of the first page; the PDF icon stays if it can't be drawn.
      try {
        const { doc, close } = await openForDrawing(item.file);
        try {
          patch(item.id, { thumb: await pageThumbnail(doc, 1, 96) });
        } finally {
          await close();
        }
      } catch {
        // keep the icon
      }
    });
  }

  const usable = items.filter((item) => !item.error && item.count !== undefined);
  const loading = items.some((item) => !item.error && item.count === undefined);
  const invalid = usable.some((item) => rangeProblem(item));
  const total = usable.reduce((sum, item) => sum + (pagesOf(item)?.length ?? 0), 0);
  const tooMany = usable.length > MAX;
  const canRun = usable.length >= MIN && !loading && !invalid && !tooMany;

  async function run() {
    const started = performance.now();
    setProblem(null);
    setResult(null);
    setBusy(true);
    try {
      const blob = await mergePdfs(usable.map((item) => ({ file: item.file, pages: pagesOf(item)! })));
      setResult({ blob, name: "merged.pdf", pages: total });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The PDFs couldn't be merged.");
    }
    await unhurried(started);
    setBusy(false);
  }

  if (items.length === 0) {
    return (
      <>
        <DropZone
          accept={pdfAccept}
          onFiles={add}
          title="Choose PDFs"
          hint="Two or more PDFs, up to 30. You can change their order next."
        />
        {problem ? (
          <div className="border-t border-lp-line p-4">
            <Problem>{problem}</Problem>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <Workspace
      main={
        <div className="grid gap-4">
          <Problem>{problem}</Problem>
          {result ? <PdfPreview blob={result.blob} title="The merged PDF" /> : null}
          <SortableList
            items={items}
            name={(item) => item.file.name}
            disabled={busy}
            onMove={(from, to) => {
              setItems((current) => move(current, from, to));
              setResult(null);
            }}
            className="border-y border-lp-line"
            rowClassName="items-start border-b border-lp-line py-3 last:border-b-0"
          >
            {(item) => {
              const issue = rangeProblem(item);
              return (
                <>
                  {item.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a small data URL
                    <img src={item.thumb} alt="" className="ml-1 h-12 w-auto shrink-0 border border-lp-line bg-paper" />
                  ) : (
                    <FileThumb file={item.file} />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] text-ink">{item.file.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 font-mono text-[11.5px] text-ink-muted">
                      {item.count ? (
                        <span>
                          {item.count} {item.count === 1 ? "page" : "pages"}
                        </span>
                      ) : null}
                      <span>{formatBytes(item.file.size)}</span>
                    </p>
                    {item.error ? (
                      <p className="mt-1 flex items-start gap-1 text-[12.5px] text-danger">
                        <WarningCircle size={13} className="mt-0.5 shrink-0" aria-hidden /> {item.error} It won&rsquo;t
                        be added.
                      </p>
                    ) : item.count ? (
                      <div className="mt-2 max-w-48">
                        <Input
                          aria-label={`Pages to keep from ${item.file.name}`}
                          aria-invalid={issue ? true : undefined}
                          placeholder="all"
                          value={item.range}
                          disabled={busy}
                          className="h-8 font-mono text-[12.5px]"
                          onChange={(event) => {
                            patch(item.id, { range: event.target.value.slice(0, 60) });
                            setResult(null);
                          }}
                        />
                        {issue ? (
                          <p className="mt-1 text-xs text-danger" role="alert">
                            {issue}
                          </p>
                        ) : (
                          <p className="mt-1 font-mono text-[10.5px] text-ink-muted">pages to keep</p>
                        )}
                      </div>
                    ) : null}
                  </div>
                  <RowControls
                    name={item.file.name}
                    disabled={busy}
                    onRemove={() => {
                      setItems((current) => current.filter((row) => row.id !== item.id));
                      setResult(null);
                    }}
                  />
                </>
              );
            }}
          </SortableList>
          <DropZone accept={pdfAccept} onFiles={add} title="Add PDFs" hint="Add more PDFs" compact disabled={busy} />
        </div>
      }
      aside={
        <>
          <div>
            <OptionLabel>Total</OptionLabel>
            <p className="font-mono text-[13px] text-ink">
              {total} {total === 1 ? "page" : "pages"}
              <span className="text-ink-muted">
                {" "}
                from {usable.length} {usable.length === 1 ? "PDF" : "PDFs"}
              </span>
            </p>
            <p className="mt-2 text-[12.5px] text-ink-muted">
              {tooMany
                ? `Up to ${MAX} PDFs at once. Remove ${usable.length - MAX}.`
                : usable.length < MIN
                  ? "Add at least two PDFs."
                  : "They are joined in the order shown. To keep only some pages, write them under a file."}
            </p>
          </div>

          <div className="grid gap-3 border-t border-lp-line pt-5">
            {busy ? (
              <Progress label="Merging" />
            ) : result ? (
              <>
                <Outcome
                  title={`Merged into one PDF of ${result.pages} ${result.pages === 1 ? "page" : "pages"}.`}
                  detail={formatBytes(result.blob.size)}
                />
                <ResultBar
                  items={[result]}
                  zipName="merged.zip"
                  next={["compress-pdf"]}
                  onReset={() => {
                    setItems([]);
                    setResult(null);
                  }}
                />
              </>
            ) : (
              <button type="button" className={cn(primaryButton, "w-full")} onClick={run} disabled={!canRun}>
                Merge {usable.length >= MIN ? `${usable.length} PDFs` : "PDFs"}
              </button>
            )}
          </div>
        </>
      }
    />
  );
}
