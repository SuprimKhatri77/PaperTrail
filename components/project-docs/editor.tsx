"use client";

import { ArrowCounterClockwise, CheckCircle, DownloadSimple, FilePdf, FileText, FolderOpen, Warning } from "@phosphor-icons/react";
import { AlertDialog } from "radix-ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { FormGroup } from "@/components/admin/form";
import { Corners } from "@/components/landing/frame";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Spinner } from "@/components/ui/spinner";
import { findGaps } from "@/lib/project-docs/checks";
import { decodeDraft, draftFileName, encodeDraft } from "@/lib/project-docs/draft-file";
import { bodyPageCounterCss, numberContents, proposalCss, proposalHtml, type PreviewImage } from "@/lib/project-docs/html";
import { mimeOf, type StoredImage } from "@/lib/project-docs/images";
import { patchBlock } from "@/lib/project-docs/edit";
import { imageIdsOf, newId, type ProjectDoc } from "@/lib/project-docs/model";
import { numberSections } from "@/lib/project-docs/numbering";
import { newProposal, type OutlineKey, outlineChoices } from "@/lib/project-docs/outlines";
import { imageFromFile, loadDraft, loadImages, pruneImages, putImage, saveDraft } from "@/lib/project-docs/storage";
import { cn } from "@/lib/utils";
import { TextEditor } from "./block-editors";
import { DetailsForm } from "./details-form";
import { OutlineEditor } from "./outline-editor";
import { PagedPreview, type PagedPreviewHandle, pagedPreviewGlobalCss } from "./paged-preview";

/*
 * The proposal editor: the form on the left, the A4 pages on the right (a
 * tab of their own on small screens). The draft saves itself in this
 * browser; a draft file carries it to another device.
 */

type SaveState = "idle" | "saving" | "saved" | "error";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Give the download a moment to start before the URL goes.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A stored image plus the object URL the preview shows it with. */
type LoadedImage = StoredImage & { url: string };

function withUrl(image: StoredImage): LoadedImage {
  const blob = new Blob([image.data as Uint8Array<ArrayBuffer>], { type: mimeOf(image.type) });
  return { ...image, url: URL.createObjectURL(blob) };
}

export function ProjectDocsEditor({ fontClassName }: { fontClassName?: string }) {
  const [doc, setDoc] = useState<ProjectDoc | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [images, setImages] = useState(new Map<string, LoadedImage>());
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const preview = useRef<PagedPreviewHandle>(null);
  const opener = useRef<HTMLInputElement>(null);
  const skipSave = useRef(true);
  // Another tab of this page saved the draft: this one is out of date and stops saving.
  const [stale, setStale] = useState(false);
  const channel = useRef<{ tab: string; channel: BroadcastChannel } | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    // Made here, not during render: the page is prerendered.
    const tab = newId();
    const opened = new BroadcastChannel("papertrail-project-docs");
    opened.onmessage = (event: MessageEvent<{ tab?: string }>) => {
      if (event.data?.tab && event.data.tab !== tab) setStale(true);
    };
    channel.current = { tab, channel: opened };
    return () => {
      opened.close();
      channel.current = null;
    };
  }, []);

  // Object URLs of images that are gone (replaced, a draft opened over them), and all of them on leaving.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const now = new Set([...images.values()].map((image) => image.url));
    for (const url of urls.current) {
      if (!now.has(url)) {
        URL.revokeObjectURL(url);
        urls.current.delete(url);
      }
    }
    for (const url of now) urls.current.add(url);
  }, [images]);
  useEffect(() => {
    const tracked = urls.current;
    return () => {
      for (const url of tracked) URL.revokeObjectURL(url);
      tracked.clear();
    };
  }, []);

  useEffect(() => {
    let live = true;
    Promise.all([loadDraft(), loadImages()])
      .then(([draft, stored]) => {
        if (!live) return;
        setDoc(draft);
        setImages(new Map([...stored].map(([id, image]) => [id, withUrl(image)])));
        if (draft) void pruneImages(new Set(imageIdsOf(draft)));
      })
      .catch((error) => {
        console.error(error);
        toast.error("This browser blocked saving drafts (private window?). You can still write and download.");
      })
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, []);

  // Save a moment after the last change.
  useEffect(() => {
    if (!doc || stale) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      saveDraft(doc)
        .then(() => {
          setSaveState("saved");
          if (channel.current) channel.current.channel.postMessage({ tab: channel.current.tab });
        })
        .catch((error) => {
          console.error(error);
          setSaveState("error");
        });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [doc, stale]);

  const previewImages = useMemo(
    () => new Map<string, PreviewImage>([...images].map(([id, image]) => [id, { url: image.url, width: image.width, height: image.height }])),
    [images],
  );
  const numbering = useMemo(() => (doc ? numberSections(doc.sections) : null), [doc]);
  const html = useMemo(() => (doc ? proposalHtml(doc, previewImages) : ""), [doc, previewImages]);
  const gaps = useMemo(() => (doc ? findGaps(doc) : []), [doc]);

  /** Applies a change to the document as it is now, so slow work (an image) can't undo newer typing. */
  function update(change: (doc: ProjectDoc) => ProjectDoc) {
    setDoc((current) => (current ? { ...change(current), updatedAt: new Date().toISOString() } : current));
  }

  /** Processes and stores an image; throws a message for the student when that fails. */
  async function addImage(file: File) {
    const image = await imageFromFile(file, newId());
    await putImage(image).catch((error) => {
      console.error(error);
      throw new Error("Couldn't save the image in this browser (out of space?). Try a smaller one.");
    });
    setImages((current) => new Map(current).set(image.id, withUrl(image)));
    return image.id;
  }

  async function pickFigureImage(sectionId: string, blockId: string, file: File) {
    const imageId = await addImage(file);
    update((current) => ({ ...current, sections: patchBlock(current.sections, sectionId, blockId, { imageId }) }));
  }

  async function pickLogo(file: File) {
    const logoId = await addImage(file);
    update((current) => ({ ...current, details: { ...current.details, logoId } }));
  }

  /** A fresh outline; on "New", the cover details (college, students) carry over and only the title is cleared. */
  function start(key: OutlineKey) {
    skipSave.current = false;
    setDoc(doc ? newProposal(key, { ...doc.details, title: "" }) : newProposal(key));
  }

  async function openDraft(file: File | undefined) {
    if (!file) return;
    try {
      const decoded = decodeDraft(await file.text());
      for (const image of decoded.images) await putImage(image);
      await pruneImages(new Set(decoded.images.map((image) => image.id)));
      setImages(new Map(decoded.images.map((image) => [image.id, withUrl(image)])));
      skipSave.current = false;
      setDoc({ ...decoded.doc });
      toast.success("Draft opened");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't open that draft.");
    }
  }

  async function exportWord() {
    if (!doc) return;
    setExporting(true);
    try {
      const { proposalDocxBlob } = await import("@/lib/project-docs/docx");
      download(await proposalDocxBlob(doc, images), draftFileName(doc, "docx"));
      toast.success("Word file downloaded", {
        description: "When Word asks to update fields, choose Yes: that fills in the contents page numbers.",
      });
    } catch (error) {
      console.error(error);
      toast.error("Couldn't make the Word file.");
    } finally {
      setExporting(false);
    }
  }

  async function exportPdf() {
    setView("preview");
    setPrinting(true);
    try {
      const result = (await preview.current?.print()) ?? "busy";
      if (result === "failed") toast.error("Couldn't lay out the latest pages. Change something and try again.");
      if (result === "busy") toast.error("The pages are taking long to lay out. Try again in a moment.");
    } finally {
      setPrinting(false);
    }
  }

  if (!loaded) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 py-24 text-sm text-ink-muted">
        <Spinner /> Opening your draft…
      </div>
    );
  }

  const fileInput = (
    <input
      ref={opener}
      type="file"
      accept="application/json,.json"
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(event) => {
        void openDraft(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );

  if (!doc || !numbering) {
    return <StartPanel onStart={start} onOpen={() => opener.current?.click()} fileInput={fileInput} />;
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <style>{pagedPreviewGlobalCss + bodyPageCounterCss}</style>
      {fileInput}

      <div className="sticky top-[6.25rem] z-20 flex flex-wrap items-center gap-2 border-b border-line bg-paper/90 px-4 py-2.5 backdrop-blur-md">
        <div className="flex xl:hidden" role="tablist" aria-label="View">
          {(["edit", "preview"] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={view === item}
              onClick={() => setView(item)}
              className={cn(
                "relative h-8 px-3 text-sm capitalize text-ink-muted transition-colors hover:text-ink",
                view === item && "text-ink after:absolute after:inset-x-3 after:-bottom-[11px] after:h-0.5 after:bg-ink",
              )}
            >
              {item}
            </button>
          ))}
        </div>
        {stale ? (
          <p role="alert" className="flex items-center gap-2 text-xs text-danger">
            Changed in another tab; this tab no longer saves.
            <button type="button" onClick={() => window.location.reload()} className="font-medium underline underline-offset-4">
              Reload
            </button>
          </p>
        ) : (
          <SaveStatus state={saveState} />
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => opener.current?.click()} title="Open a draft file">
            <FolderOpen size={14} aria-hidden /> Open
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => download(new Blob([encodeDraft(doc, images)], { type: "application/json" }), draftFileName(doc, "json"))}
            title="Download a draft file to continue on another device"
          >
            <DownloadSimple size={14} aria-hidden /> Draft file
          </Button>
          <StartOver onConfirm={(key) => start(key)} />
          <Button variant="secondary" size="sm" onClick={exportWord} pending={exporting}>
            <FileText size={14} aria-hidden /> Word
          </Button>
          <Button size="sm" onClick={exportPdf} pending={printing}>
            <FilePdf size={14} aria-hidden /> Save as PDF
          </Button>
        </div>
      </div>

      <div className="grid min-w-0 flex-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className={cn("min-w-0 xl:border-r xl:border-line", view === "preview" && "hidden xl:block")}>
          <Gaps gaps={gaps} />
          <div id="edit-details" className="scroll-mt-28">
            <DetailsForm
              details={doc.details}
              images={previewImages}
              onChange={(details) => update((current) => ({ ...current, details }))}
              onPickLogo={pickLogo}
            />
          </div>
          <FormGroup title="Abstract" description="A short summary on its own page, before the contents." className="scroll-mt-28">
            <div id="edit-abstract" className="sm:col-span-6">
              <TextEditor
                block={{ text: doc.abstract }}
                label="Abstract"
                onChange={(abstract) => update((current) => ({ ...current, abstract }))}
                placeholder="What the project is, the problem it solves, how it will be built and what it will deliver. About 150–250 words."
              />
            </div>
          </FormGroup>
          <div className="border-b border-line px-4 pt-5 pb-1">
            <h2 className="text-sm font-medium text-ink">Sections</h2>
            <p className="mt-0.5 text-[13px] text-ink-muted">
              Numbered for you. Rename, reorder, add or remove parts to match what your supervisor asks for.
            </p>
          </div>
          <OutlineEditor
            numbered={numbering.sections}
            captions={numbering.captions}
            images={previewImages}
            update={(change) => update((current) => ({ ...current, sections: change(current.sections) }))}
            onPickImage={pickFigureImage}
          />
        </div>
        <div className={cn("min-w-0", view === "edit" && "hidden xl:block")}>
          <div className="xl:sticky xl:top-[9.5rem] xl:max-h-[calc(100dvh-9.5rem)] xl:overflow-y-auto">
            <PagedPreview ref={preview} html={html} css={proposalCss} fontClassName={fontClassName} onRendered={numberContents} />
          </div>
        </div>
      </div>
    </div>
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  return (
    <p role="status" className="flex items-center gap-1.5 text-xs text-ink-muted">
      {state === "saving" ? (
        <>
          <Spinner className="size-3" /> Saving…
        </>
      ) : state === "error" ? (
        <span className="text-danger">Couldn&apos;t save in this browser. Download a draft file to keep your work.</span>
      ) : state === "saved" ? (
        <>
          <CheckCircle size={13} aria-hidden /> Saved in this browser
        </>
      ) : (
        "Saves in this browser as you type"
      )}
    </p>
  );
}

function Gaps({ gaps }: { gaps: ReturnType<typeof findGaps> }) {
  const [open, setOpen] = useState(false);
  if (gaps.length === 0) {
    return (
      <p className="flex items-center gap-2 border-b border-line bg-success-soft/40 px-4 py-2.5 text-[13px] text-ink-soft">
        <CheckCircle size={15} aria-hidden className="text-success" /> Everything is filled in. Check the pages, then save as PDF.
      </p>
    );
  }
  const shown = open ? gaps : gaps.slice(0, 3);
  return (
    <div className="border-b border-line px-4 py-3 text-[13px]">
      <p className="flex items-center gap-2 text-ink-soft">
        <Warning size={15} aria-hidden className="text-ink-muted" />
        {gaps.length} {gaps.length === 1 ? "thing" : "things"} still to fill in
      </p>
      <ul className="mt-1.5 grid gap-0.5 pl-6">
        {shown.map((gap) => (
          <li key={gap.id}>
            <a
              href={`#edit-${gap.target}`}
              className="text-ink-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
            >
              {gap.message}
            </a>
          </li>
        ))}
      </ul>
      {gaps.length > 3 ? (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 pl-6 text-xs text-ink-muted hover:text-ink">
          {open ? "Show fewer" : `Show all ${gaps.length}`}
        </button>
      ) : null}
    </div>
  );
}

function StartPanel({ onStart, onOpen, fileInput }: { onStart: (key: OutlineKey) => void; onOpen: () => void; fileInput: React.ReactNode }) {
  const [key, setKey] = useState<OutlineKey>("guidelines");
  return (
    <div className="px-4 py-8 sm:px-6">
      {fileInput}
      <div className="relative max-w-2xl border border-line bg-surface p-6">
        <Corners />
        <h2 className="text-lg font-medium tracking-[-0.01em] text-ink">Start a project proposal</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">
          Fill in the cover once and write each section; the pages come out in the university&apos;s format (A4, Times New Roman,
          1.5&quot; binding margin, numbered headings and captions). Your draft stays in this browser.
        </p>
        <ChoiceGroup<OutlineKey>
          name="outline"
          legend="Start from"
          options={outlineChoices}
          value={key}
          onChange={setKey}
          className="mt-6"
        />
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Button onClick={() => onStart(key)}>Start writing</Button>
          <Button variant="ghost" onClick={onOpen}>
            <FolderOpen size={14} aria-hidden /> Open a draft file
          </Button>
        </div>
      </div>
    </div>
  );
}

function StartOver({ onConfirm }: { onConfirm: (key: OutlineKey) => void }) {
  const [key, setKey] = useState<OutlineKey>("guidelines");
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <Button variant="ghost" size="sm" title="Start a new proposal">
          <ArrowCounterClockwise size={14} aria-hidden /> New
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2 border border-line-strong bg-surface p-6 shadow-float animate-fade">
          <Corners />
          <AlertDialog.Title className="text-lg font-medium tracking-[-0.01em]">Start a new proposal?</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
            The sections and the title start again; the college and the students stay. Download a draft file first if you want
            to keep this one.
          </AlertDialog.Description>
          <ChoiceGroup<OutlineKey> name="restart-outline" legend="Start from" options={outlineChoices} value={key} onChange={setKey} size="sm" className="mt-5" />
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">Keep my draft</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="danger" onClick={() => onConfirm(key)}>
                Start over
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
