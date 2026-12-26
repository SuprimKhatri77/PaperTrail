"use client";

import { WarningCircle } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState } from "react";

import {
  DownloadOne,
  DropZone,
  FileThumb,
  primaryButton,
  Problem,
  Progress,
  quietButton,
  ResultBar,
  RowControls,
  SizeChange,
  sortFiles,
  Workspace,
  unhurried,
  Outcome,
} from "@/components/file-tools/parts";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { outputName, pdfAccept } from "@/lib/file-tools/files";
import { takeHandoff } from "@/lib/file-tools/handoff";
import { compressPdf, openForDrawing, pdfStrengths, type PdfStrength } from "@/lib/file-tools/pdf";
import type { Made } from "@/lib/file-tools/save";
import { cn } from "@/lib/utils";

/*
 * Compress one PDF: every page is redrawn as a picture at the chosen strength. When that isn't smaller (a PDF that
 * is small already), the copy isn't offered as the main download.
 */

export function CompressPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [strength, setStrength] = useState<PdfStrength>("balanced");
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<Made | null>(null);
  const abort = useRef<AbortController | null>(null);
  const latest = useRef<File | null>(null);
  const ids = useId();

  useEffect(() => {
    const handed = takeHandoff();
    if (handed.length) add(handed);
    // Only on arrival from another tool.
  }, []);

  function add(files: File[]) {
    const { kept, problem: skipped } = sortFiles(files, "pdf");
    setProblem(skipped);
    const next = kept[0];
    if (!next) return;
    setFile(next);
    setResult(null);
    setPages(null);
    setError(null);
    latest.current = next;
    openForDrawing(next).then(
      async ({ doc, close }) => {
        const count = doc.numPages;
        await close();
        // A PDF dropped in the meantime replaced this one: its count no longer applies.
        if (latest.current === next) setPages(count);
      },
      (reason) => {
        if (latest.current === next)
          setError(reason instanceof Error ? reason.message : "This file couldn't be read as a PDF.");
      },
    );
  }

  async function run(chosen: PdfStrength) {
    const started = performance.now();
    if (!file) return;
    setProblem(null);
    setResult(null);
    setStrength(chosen);
    const controller = new AbortController();
    abort.current = controller;
    setBusy({ done: 0, total: pages ?? 0 });
    try {
      const blob = await compressPdf(file, chosen, (done, total) => setBusy({ done, total }), controller.signal);
      setResult({ blob, name: outputName(file.name, "compressed", "pdf") });
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === "AbortError")) {
        setProblem(reason instanceof Error ? reason.message : "This PDF couldn't be compressed.");
      }
    }
    abort.current = null;
    await unhurried(started);
    setBusy(null);
  }

  if (!file) {
    return (
      <>
        <DropZone
          accept={pdfAccept}
          multiple={false}
          onFiles={add}
          title="Choose a PDF"
          hint="A scanned assignment, a certificate or a form. One PDF at a time."
        />
        {problem ? (
          <div className="border-t border-lp-line p-4">
            <Problem>{problem}</Problem>
          </div>
        ) : null}
      </>
    );
  }

  const smaller = result ? result.blob.size < file.size : false;

  return (
    <Workspace
      main={
        <div className="grid gap-4">
          <Problem>{problem}</Problem>
          <ol className="border-y border-lp-line">
            <li className="flex items-center gap-3 py-3">
              <FileThumb file={file} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] text-ink">{file.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <SizeChange before={file.size} after={result && smaller ? result.blob.size : undefined} />
                  {pages ? (
                    <span className="font-mono text-[11.5px] text-ink-muted">
                      {pages} {pages === 1 ? "page" : "pages"}
                    </span>
                  ) : null}
                </p>
                {error ? (
                  <p className="mt-1 flex items-center gap-1 text-[12.5px] text-danger">
                    <WarningCircle size={13} aria-hidden /> {error}
                  </p>
                ) : null}
              </div>
              {result && smaller ? <DownloadOne item={result} /> : null}
              <RowControls
                name={file.name}
                disabled={Boolean(busy)}
                onRemove={() => {
                  setFile(null);
                  setResult(null);
                  setError(null);
                  setPages(null);
                }}
              />
            </li>
          </ol>
          <DropZone
            accept={pdfAccept}
            multiple={false}
            onFiles={add}
            title="Replace PDF"
            hint="Choose a different PDF"
            compact
            disabled={Boolean(busy)}
          />
        </div>
      }
      aside={
        <>
          <ChoiceGroup<PdfStrength>
            name={`${ids}strength`}
            legend="How small"
            value={strength}
            onChange={(value) => {
              setStrength(value);
              setResult(null);
            }}
            options={(Object.keys(pdfStrengths) as PdfStrength[]).map((key) => ({
              value: key,
              label: pdfStrengths[key].label,
              hint: pdfStrengths[key].hint,
            }))}
          />
          <p className="border-l-2 border-lp-line pl-3 text-[12.5px] leading-relaxed text-ink-soft">
            Each page is saved as a picture, so text in the copy can&rsquo;t be selected or searched. Best for scans and
            photos of pages.
          </p>

          <div className="grid gap-3 border-t border-lp-line pt-5">
            {busy ? (
              <>
                <Progress label="Compressing page" done={busy.done} total={busy.total || undefined} />
                <button
                  type="button"
                  onClick={() => abort.current?.abort()}
                  className="justify-self-start font-mono text-[12px] text-ink-muted underline underline-offset-4 hover:text-ink"
                >
                  stop
                </button>
              </>
            ) : result && smaller ? (
              <>
                <Outcome
                  title={
                    result.blob.size < file.size
                      ? `Your PDF is ${Math.round((1 - result.blob.size / file.size) * 100)}% smaller.`
                      : "It didn’t get smaller."
                  }
                  before={file.size}
                  after={result.blob.size}
                />
                <ResultBar
                  items={[result]}
                  zipName="compressed.zip"
                  next={["merge-pdf"]}
                  onReset={() => {
                    setFile(null);
                    setResult(null);
                  }}
                />
              </>
            ) : result ? (
              <div className="grid gap-3">
                <p className="flex items-start gap-1.5 text-[13.5px] text-ink">
                  <WarningCircle size={16} className="mt-0.5 shrink-0 text-ink-muted" aria-hidden />
                  This PDF is already as small as this can make it.
                </p>
                <div className="flex flex-wrap gap-2">
                  {strength !== "strong" ? (
                    <button type="button" className={cn(quietButton, "h-10")} onClick={() => run("strong")}>
                      Try Strong
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={cn(quietButton, "h-10")}
                    onClick={() => {
                      setFile(null);
                      setResult(null);
                    }}
                  >
                    Keep the original
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={cn(primaryButton, "w-full")}
                onClick={() => run(strength)}
                disabled={Boolean(error)}
              >
                Compress PDF
              </button>
            )}
          </div>
        </>
      }
    />
  );
}
