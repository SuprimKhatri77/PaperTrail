"use client";

import {
  ArrowCounterClockwise,
  ArrowDown,
  ArrowsInLineVertical,
  ArrowsOutLineVertical,
  CheckCircle,
  DotsThree,
  DownloadSimple,
  FilePdf,
  FileText,
  FolderOpen,
  PresentationChart,
  Warning,
  SidebarSimple,
} from "@phosphor-icons/react";
import type { Route } from "next";
import Link from "next/link";
import { AlertDialog, DropdownMenu } from "radix-ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";

import { FormGroup } from "@/components/admin/form";
import { Corners } from "@/components/landing/frame";
import { LogoMark } from "@/components/logo";
import { ThemeSwitcher, typing } from "@/components/theme-switcher";
import { Tip } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Textarea } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { applyFills, drawFills, type Fill, fillText, revertFills } from "@/lib/project-docs/agent";
import { findGaps, type Gap } from "@/lib/project-docs/checks";
import { type DecodedDraft, decodeDraft, draftFileName, encodeDraft } from "@/lib/project-docs/draft-file";
import { documentCss, documentHtml, numberContents, pageCounterCss, type PreviewImage } from "@/lib/project-docs/html";
import { mimeOf, type StoredImage } from "@/lib/project-docs/images";
import { findBlock, patchBlock, sectionIdOfBlock } from "@/lib/project-docs/edit";
import { ganttEdits } from "@/lib/project-docs/gantt";
import { listStylesOf } from "@/lib/project-docs/list-style";
import { type Details, type DocKind, type ListStyle, newId, type ProjectDoc } from "@/lib/project-docs/model";
import { headingLabel, type NumberedSection, numberSections } from "@/lib/project-docs/numbering";
import {
  isUniversityLogo,
  logoSourceOf,
  type UniversityLogo,
  universityLogoId,
  universityLogos,
} from "@/lib/project-docs/logos";
import {
  carryDetails,
  defaultDetails,
  newDoc,
  type OutlineKey,
  outlineChoices,
  switchFormat,
} from "@/lib/project-docs/outlines";
import {
  formatLabel,
  parseFormat,
  textWidthInches,
  type UniversityKey,
  universityOf,
} from "@/lib/project-docs/universities";
import { plainText } from "@/lib/project-docs/markup";
import { parseAbbreviations } from "@/lib/project-docs/report-pages";
import {
  imageFromFile,
  imagesInDrafts,
  loadDeck,
  loadDraft,
  loadImages,
  loadLastKind,
  pruneImages,
  putImage,
  saveDeck,
  saveDraft,
  saveLastKind,
} from "@/lib/project-docs/storage";
import { cn } from "@/lib/utils";
import { AgentChat } from "./agent-chat";
import { AgentMenu, PastePanel } from "./agent-menu";
import { TextEditor } from "./block-editors";
import { DetailsForm } from "./details-form";
import { drawSkeleton } from "./draw-diagram";
import { FormatButton, FormatMenu } from "./format-picker";
import { StartScreen } from "./start-screen";
import { ToolFrame, useFramed } from "./tool-frame";
import { type NavGroup, type NavItem, Navigator } from "./navigator";
import { usePartsList } from "./use-parts-list";
import { scrollToTarget } from "./scroll";
import { fieldOf, nextStop, type Stop, stopsIn } from "./next-gap";
import { useSaveOnLeave } from "./save-on-leave";
import { changedSince, useLatest } from "./undo";
import { useAutoFold } from "./use-auto-fold";
import { useCollapsed } from "./use-collapsed";
import { OutlineEditor } from "./outline-editor";
import { type FigureResize, PagedPreview, type PagedPreviewHandle, pagedPreviewGlobalCss } from "./paged-preview";

/*
 * The proposal and report editor, filling the window: a top bar (home, the
 * kind, saving, downloads), then the document's parts on the left, the form
 * in the middle and the A4 pages on the right, each scrolling on its own.
 * Narrower screens drop the parts list and show the form or the pages (tabs).
 * The draft saves itself in this browser; a draft file carries it to another
 * device.
 */

type SaveState = "idle" | "saving" | "saved" | "error";

function otherKind(kind: DocKind): DocKind {
  return kind === "proposal" ? "report" : "proposal";
}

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

/** The images for the Word file: the document's own, plus the built-in university logo its cover uses (fetched now). */
async function withUniversityLogo(
  doc: ProjectDoc,
  images: ReadonlyMap<string, StoredImage>,
): Promise<ReadonlyMap<string, StoredImage>> {
  const source = logoSourceOf(doc.details);
  if (!isUniversityLogo(source)) return images;
  const logo = universityLogos[source];
  const response = await fetch(logo.url);
  if (!response.ok) throw new Error(`Couldn't load the ${logo.name} logo (${response.status}).`);
  const id = universityLogoId(source);
  const data = new Uint8Array(await response.arrayBuffer());
  return new Map(images).set(id, { id, type: "png", width: logo.width, height: logo.height, data });
}

function withUrl(image: StoredImage): LoadedImage {
  const blob = new Blob([image.data as Uint8Array<ArrayBuffer>], { type: mimeOf(image.type) });
  return { ...image, url: URL.createObjectURL(blob) };
}

export function ProjectDocsEditor({ fontClassName }: { fontClassName?: string }) {
  // Reading the link's query (useSearchParams) suspends while the page is prerendered: it opens as it does in the
  // browser, before the drafts load.
  return (
    <Suspense fallback={<Opening />}>
      <Editor fontClassName={fontClassName} />
    </Suspense>
  );
}

/** While the drafts are read from this browser. */
function Opening() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TopBar />
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-ink-muted">
        <Spinner /> Opening your draft…
      </div>
    </div>
  );
}

function Editor({ fontClassName }: { fontClassName?: string }) {
  // What the link that opened the page asks for, read once: e.g. ?format=tu-csit&kind=report (the site links here so).
  // Not window.location: on a link within the site the address changes after this page's first effects run.
  const query = useSearchParams();
  const router = useRouter();
  const link = useRef({ format: parseFormat(query.get("format")), kind: query.get("kind"), path: usePathname() });
  // The kind that is open; each kind has its own draft (null until one is started).
  const [kind, setKind] = useState<DocKind>("proposal");
  const [doc, setDoc] = useState<ProjectDoc | null>(null);
  /** The draft as it is now, for a toast's Undo that runs later. */
  const latestDoc = useLatest(doc);
  // When the open kind has no draft yet: the other kind's cover details it can start from.
  const [carryFrom, setCarryFrom] = useState<Details | null>(null);
  const [switching, setSwitching] = useState(false);
  // The format a link (?format=) asks for: the start screen starts on it.
  const [linkFormat, setLinkFormat] = useState<UniversityKey | null>(null);
  // A draft file waiting for the student's OK to replace the saved draft of the other kind.
  const [replacing, setReplacing] = useState<{ decoded: DecodedDraft; existing: ProjectDoc } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [images, setImages] = useState(new Map<string, LoadedImage>());
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [view, setView] = useState<"edit" | "preview">("edit");
  // The agent's chat (a demo with canned replies until there is an AI provider): in development, or with ?agent=demo.
  const [demoAgent] = useState(() => process.env.NODE_ENV !== "production" || query.get("agent") === "demo");
  // What takes the form's place beside the pages: the panel to paste an agent's reply into, or the agent's chat.
  const [aside, setAside] = useState<"paste" | "chat" | null>(null);
  // The paste panel was opened to copy the prompt by hand (the browser wouldn't).
  const [promptByHand, setPromptByHand] = useState(false);
  // The chat stays mounted once opened, so going back to the form keeps the conversation.
  const [chatShown, setChatShown] = useState(false);
  // New's dialog, which the More menu opens too (below md, where New folds into it).
  const [startingOver, setStartingOver] = useState(false);
  const [partsOpen, setPartsOpen] = usePartsList();
  const [collapsed, fold] = useCollapsed();

  // ⌘B (Ctrl+B) shows or hides the parts list, where there is one (lg and wider). Not while typing, where it makes
  // text bold, nor while a dialog or the canvas covers the page.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.repeat) return;
      if (event.key !== "b" && event.key !== "B") return;
      if (event.defaultPrevented || typing(event.target) || document.querySelector('[aria-modal="true"]')) return;
      if (!window.matchMedia("(min-width: 64rem)").matches) return;
      event.preventDefault();
      setPartsOpen(!partsOpen);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [partsOpen, setPartsOpen]);

  // ⌥N (Alt+N) goes to the next thing to fill in, even while typing: that's when it's wanted. By the key's place, as
  // on a Mac ⌥N types a character.
  const goNext = useRef(() => {});
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.code !== "KeyN") return;
      if (event.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      goNext.current();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const preview = useRef<PagedPreviewHandle>(null);
  const opener = useRef<HTMLInputElement>(null);
  const skipSave = useRef(true);
  // The document as it was last saved or loaded, so switching kinds doesn't re-save (and re-announce) an unchanged one.
  const savedDoc = useRef<ProjectDoc | null>(null);
  // Goes up whenever another document replaces the open one, so slow work (an image) started on the old one is dropped.
  const generation = useRef(0);
  // Another tab of this page saved the draft that's open here: this one is out of date and stops saving.
  const [stale, setStale] = useState(false);
  const channel = useRef<{ tab: string; channel: BroadcastChannel } | null>(null);
  const openKind = useRef(kind);
  useEffect(() => {
    openKind.current = kind;
  }, [kind]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    // Made here, not during render: the page is prerendered.
    const tab = newId();
    const opened = new BroadcastChannel("papertrail-project-docs");
    opened.onmessage = (event: MessageEvent<{ tab?: string; kind?: DocKind }>) => {
      // Only a save of the same kind makes this tab out of date (one without a kind is from before reports: the proposal).
      if (event.data?.tab && event.data.tab !== tab && (event.data.kind ?? "proposal") === openKind.current)
        setStale(true);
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
    (async () => {
      const { format: linked, kind: askedKind, path } = link.current;
      const lastKind = askedKind === "proposal" || askedKind === "report" ? askedKind : await loadLastKind();
      const [draft, stored] = await Promise.all([loadDraft(lastKind), loadImages()]);
      const other = draft ? null : await loadDraft(otherKind(lastKind));
      if (!live) return;
      // Followed once (and only by the run that opens the page): a reload goes by the drafts. Only once the address
      // is this page's, so the page linked from keeps its own.
      if (window.location.pathname === path && window.location.search) window.history.replaceState(null, "", path);
      // With Cache Components the writer stays alive, hidden, while another page shows, and its effects run again
      // when it's revealed, so this load can land after the student has typed. An open document of the same kind
      // that is at least as new as the stored one is what's on screen: keep it whole, and only finish loading.
      const open = latestDoc.current;
      if (open && open.kind === lastKind && (!draft || open.updatedAt >= draft.updatedAt)) return;
      savedDoc.current = draft;
      setKind(lastKind);
      setLinkFormat(linked);
      // A draft in another format stays as it is: offer to switch it rather than replace it.
      if (linked && draft && draft.details.university !== linked) {
        const opened = generation.current;
        toast(`Your ${lastKind} is in ${formatLabel(draft.details.university)}'s format.`, {
          action: {
            label: `Switch to ${formatLabel(linked)}`,
            // Only while that draft is still the one open.
            onClick: () => {
              if (generation.current === opened) changeFormat(draft.details.university, linked);
            },
          },
          duration: 10000,
        });
      }
      setDoc(draft);
      setCarryFrom(other?.details ?? null);
      setImages(new Map([...stored].map(([id, image]) => [id, withUrl(image)])));
      // Both kinds' drafts count: the other kind's images stay.
      imagesInDrafts()
        .then((keep) => keep && pruneImages(keep))
        .catch((error) => console.error(error));
    })()
      .catch((error) => {
        console.error(error);
        toast.error("This browser blocked saving drafts (private window?). You can still write and download.");
      })
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
    // Once, on opening. changeFormat (the link's toast) works through setDoc's updater and refs, so this render's
    // copy is as good as a later one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Saves a draft now and tells other tabs, so they know they're out of date. */
  async function persist(draft: ProjectDoc) {
    await saveDraft(draft);
    savedDoc.current = draft;
    if (channel.current) channel.current.channel.postMessage({ tab: channel.current.tab, kind: draft.kind });
  }

  const leaving = useRef<ProjectDoc | null>(null);
  // Save a moment after the last change.
  useEffect(() => {
    if (!doc || stale) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      if (doc === leaving.current) return;
      persist(doc)
        .then(() => setSaveState("saved"))
        .catch((error) => {
          console.error(error);
          setSaveState("error");
        });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [doc, stale]);

  // A reload, a closed tab or a hidden one inside that moment saves at once: they don't unmount the page, so the wait
  // would lose the last edit. `leaving` is the draft such a save wrote, so the second event of a reload, and the
  // moment's own save, don't write it again.
  const staleNow = useLatest(stale);
  useSaveOnLeave(() => {
    const draft = latestDoc.current;
    if (!draft || staleNow.current || draft === savedDoc.current || draft === leaving.current) return;
    leaving.current = draft;
    setSaveState("saving");
    persist(draft)
      .then(() => setSaveState("saved"))
      .catch((error) => {
        console.error(error);
        setSaveState("error");
      });
  });

  const previewImages = useMemo(
    () =>
      new Map<string, PreviewImage>([
        ...[...images].map(([id, image]): [string, PreviewImage] => [
          id,
          { url: image.url, width: image.width, height: image.height },
        ]),
        // The built-in university logos, served with the site.
        ...Object.entries(universityLogos).map(([key, logo]): [string, PreviewImage] => [
          universityLogoId(key as UniversityLogo),
          logo,
        ]),
      ]),
    [images],
  );
  const numbering = useMemo(() => (doc ? numberSections(doc.sections) : null), [doc]);
  const html = useMemo(() => (doc ? documentHtml(doc, previewImages) : ""), [doc, previewImages]);
  const gaps = useMemo(() => (doc ? findGaps(doc) : []), [doc]);
  const docLists = useMemo(() => (doc ? listStylesOf(doc) : null), [doc]);
  const abbreviationCount = useMemo(() => (doc ? parseAbbreviations(doc.abbreviations).length : 0), [doc]);
  const progress = useMemo(
    () => (doc && numbering ? fillProgress(doc, numbering.sections, gaps) : { done: 0, total: 0 }),
    [doc, numbering, gaps],
  );
  const toFill = useMemo(
    () => (numbering ? countsToFill(numbering.sections, gaps) : new Map<string, number>()),
    [numbering, gaps],
  );
  const chapters = useMemo(
    () =>
      doc && numbering
        ? numbering.sections.map((section) => ({
            id: section.id,
            label: headingLabel(section, doc.kind, doc.details.university),
          }))
        : [],
    [doc, numbering],
  );
  const navGroups = useMemo(
    () => (doc && numbering ? navigatorGroups(doc, numbering.sections, gaps, toFill) : []),
    [doc, numbering, gaps, toFill],
  );
  const editPane = useRef<HTMLDivElement>(null);
  // Counts drafts opened in this tab (started, switched to, opened from a file), and fills from an AI agent's reply.
  // The abstract and acknowledgement boxes start afresh with each one, so their undo history can't bring back another
  // draft's text; and what a fill completes isn't folded away (useAutoFold), since it's there to be read.
  const [opened, setOpened] = useState(0);
  useAutoFold({ chapters, toFill, draft: opened, pane: editPane, collapsed, fold });

  /** Opens the folded sections a part sits in (and the part), then scrolls the form to it (when it's showing). */
  function showInForm(id: string) {
    const path = numbering ? sectionPath(numbering.sections, id) : [];
    if (path.some((each) => collapsed.has(each))) flushSync(() => fold(path, false));
    const pane = editPane.current;
    const anchor = pane?.querySelector(`[id="edit-${CSS.escape(id)}"]`);
    if (pane && anchor && pane.offsetParent !== null) scrollToTarget(anchor);
  }

  /**
   * Goes to a thing still to fill in: opens the sections it's in, puts the cursor in its empty box (when it has one)
   * and scrolls the form there. The scroll waits a moment: leaving a chapter just completed folds it first (on focus
   * out), which would stop a glide already under way.
   */
  function goToStop(stop: Stop) {
    if (view !== "edit") flushSync(() => setView("edit"));
    const path = numbering ? sectionPath(numbering.sections, stop.target) : [];
    if (path.some((each) => collapsed.has(each))) flushSync(() => fold(path, false));
    const pane = editPane.current;
    if (!pane) return;
    const field = fieldOf(stop, pane);
    field?.focus({ preventScroll: true });
    window.setTimeout(() => {
      const anchor = pane.querySelector(`[id="edit-${CSS.escape(stop.target)}"]`);
      const at = field?.isConnected ? field : anchor;
      if (!at || pane.offsetParent === null) return;
      // A box: in sight with the lines above it (its label, its section's heading); a part: at the top.
      scrollToTarget(at, field ? 120 : 0);
      if (!field) follow(at);
    }, 0);
  }

  /** Goes to the next thing to fill in after the box the student is in (or the top of the form in view). */
  function goToNext() {
    // From the pages (on a narrower screen): back to the form first, so "where the student is" is measured in it.
    if (view !== "edit") flushSync(() => setView("edit"));
    const pane = editPane.current;
    if (!pane) return;
    const active = document.activeElement;
    // The Next button itself isn't a place in the form.
    const here = active && pane.contains(active) && !active.closest("[data-fill-bar]") ? active : null;
    const stop = nextStop(stopsIn(pane, gaps), pane, here);
    if (stop) goToStop(stop);
  }
  useEffect(() => {
    goNext.current = goToNext;
  });

  /** Scrolls the form and the pages to a part picked in the navigator. */
  function reveal(item: NavItem) {
    showInForm(item.id);
    preview.current?.reveal(item.preview);
  }

  // The part last brought into sight in the pages because the student started writing in it.
  const followed = useRef<string | null>(null);
  /** Writing in a part of the form shows that part in the pages (unless it's already in sight). */
  function follow(target: EventTarget) {
    const holder = target instanceof Element ? target.closest('[id^="edit-"]') : null;
    const id = holder?.id.slice("edit-".length);
    if (!id || id === followed.current) return;
    followed.current = id;
    const item = navGroups.flatMap((group) => group.items).find((entry) => entry.id === id);
    // Parts three levels deep aren't in the navigator; their heading is s-<id> like the others'.
    preview.current?.follow(item?.preview ?? `s-${id}`);
  }

  /** Applies a change to the document as it is now, so slow work (an image) can't undo newer typing. */
  function update(change: (doc: ProjectDoc) => ProjectDoc) {
    setDoc((current) => (current ? { ...change(current), updatedAt: new Date().toISOString() } : current));
  }

  /** The list style menus: one for the whole document, one for the Objectives (unset, they match the rest). */
  const pickListStyle = (key: "listStyle" | "objectivesListStyle") => (style: ListStyle | null) =>
    update((current) => ({ ...current, details: { ...current.details, [key]: style ?? undefined } }));
  const lists =
    doc && docLists
      ? {
          document: {
            style: docLists.document,
            picked: doc.details.listStyle ?? null,
            scope: "document" as const,
            onPick: pickListStyle("listStyle"),
          },
          objectives: {
            style: docLists.objectives,
            picked: doc.details.objectivesListStyle ?? null,
            scope: "objectives" as const,
            onPick: pickListStyle("objectivesListStyle"),
          },
          objectivesIds: docLists.objectivesIds,
        }
      : null;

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

  /** Adds the image to the document that was open when it was picked, or drops it if another one has been opened since. */
  async function placeImage(file: File, place: (current: ProjectDoc, imageId: string) => ProjectDoc) {
    const picked = generation.current;
    const imageId = await addImage(file);
    if (generation.current !== picked) {
      toast.error("Another document was opened before the image was ready, so it wasn't added. Add it again.");
      return;
    }
    update((current) => place(current, imageId));
  }

  const pickFigureImage = (sectionId: string, blockId: string, file: File) =>
    placeImage(file, (current, imageId) => ({
      ...current,
      sections: patchBlock(current.sections, sectionId, blockId, { imageId }),
    }));
  /** A Gantt chart task or step renamed in the preview. */
  const renameGanttTask = (blockId: string, taskId: string, name: string) =>
    update((current) => {
      const sectionId = sectionIdOfBlock(current.sections, blockId);
      const block = findBlock(current.sections, blockId);
      if (!sectionId || block?.type !== "figure" || !block.gantt) return current;
      const gantt = ganttEdits.setTask(block.gantt, taskId, { name });
      return { ...current, sections: patchBlock(current.sections, sectionId, blockId, { gantt }) };
    });
  /** A figure dragged to a new size in the preview. */
  /** A picture's share of the text width, or a drawn diagram's of its full size (paged-preview.tsx FigureResize). */
  const resizeFigure = (blockId: string, percent: number, resize: FigureResize) =>
    update((current) => {
      const sectionId = sectionIdOfBlock(current.sections, blockId);
      return sectionId
        ? { ...current, sections: patchBlock(current.sections, sectionId, blockId, { [resize]: percent }) }
        : current;
    });
  /**
   * Takes a figure's image out; the figure and its caption stay, ready for another. The image stays stored until
   * the next visit's clean-up, so Undo can put it back.
   */
  function removeFigureImage(blockId: string) {
    const block = doc ? findBlock(doc.sections, blockId) : undefined;
    if (block?.type !== "figure" || !block.imageId) return;
    const imageId = block.imageId;
    const opened = generation.current;
    const setImage = (value: string | null) =>
      update((current) => {
        const sectionId = sectionIdOfBlock(current.sections, blockId);
        return sectionId
          ? { ...current, sections: patchBlock(current.sections, sectionId, blockId, { imageId: value }) }
          : current;
      });
    setImage(null);
    toast("Image removed", {
      action: {
        label: "Undo",
        onClick: () => {
          if (generation.current === opened) setImage(imageId);
        },
      },
    });
  }
  const pickLogo = (file: File) =>
    placeImage(file, (current, logoId) => ({ ...current, details: { ...current.details, logoId } }));
  const pickLetterhead = (file: File) =>
    placeImage(file, (current, letterheadId) => ({ ...current, details: { ...current.details, letterheadId } }));

  /**
   * A fresh outline. On "New", the cover details (college, students, university) carry over and only the title is
   * cleared; a kind with no draft yet starts in `university`'s format, from the other kind's details if it has some.
   */
  function start(key: OutlineKey, university?: UniversityKey) {
    skipSave.current = false;
    generation.current += 1;
    setOpened((count) => count + 1);
    const details = doc
      ? { ...doc.details, title: "" }
      : carryFrom
        ? carryDetails(switchFormat(carryFrom, otherKind(kind), university ?? carryFrom.university), kind)
        : defaultDetails(kind, university);
    setDoc(newDoc(kind, key, details));
  }

  /** Moves the open document to another format; its writing stays (switchFormat). */
  function changeFormat(from: UniversityKey, to: UniversityKey) {
    if (from === to) return;
    const opened = generation.current;
    const move = (format: UniversityKey) =>
      update((current) => ({ ...current, details: switchFormat(current.details, current.kind, format) }));
    move(to);
    // Undo moves it back the same way, so what was typed since stays.
    toast(`Now in ${formatLabel(to)}'s format`, {
      duration: 8000,
      action: {
        label: "Undo",
        onClick: () => {
          if (generation.current === opened) move(from);
        },
      },
    });
  }

  /** Saves what is open right now (not after the 500 ms wait), then opens the other kind's draft or its start panel. */
  async function switchKind(next: DocKind) {
    if (next === kind || switching) return;
    setSwitching(true);
    try {
      if (doc && !stale && doc !== savedDoc.current) {
        try {
          await persist(doc);
        } catch (error) {
          console.error(error);
          toast.error(`Couldn't save the ${kind} in this browser, so it stays open. Download a draft file first.`);
          return;
        }
      }
      const target = await loadDraft(next);
      await saveLastKind(next);
      // A loaded draft isn't a change to save; starting one (start) is.
      skipSave.current = Boolean(target);
      savedDoc.current = target;
      generation.current += 1;
      setOpened((count) => count + 1);
      // Just read from this browser's storage, so it's current, whatever another tab did to the other kind.
      setStale(false);
      setKind(next);
      setDoc(target);
      setCarryFrom(target ? null : (doc?.details ?? null));
      setLinkFormat(null);
      setSaveState("idle");
      setView("edit");
    } catch (error) {
      console.error(error);
      toast.error(`Couldn't open the ${next}.`);
    } finally {
      setSwitching(false);
    }
  }

  /**
   * Fills parts from an AI agent's reply (agent-menu.tsx), its diagrams drawn first; Undo puts the draft back as it
   * was, if nothing changed since.
   */
  async function fillFromAgent(chosen: Fill[]) {
    const { fills, failed } = await drawFills(chosen, drawSkeleton);
    if (failed.length > 0) {
      toast.error(`Couldn't draw ${failed.length === 1 ? "a diagram" : `${failed.length} diagrams`} from the reply`, {
        description: `Left out: ${failed.map((fill) => fill.part.marker).join(", ")}. Draw ${failed.length === 1 ? "it" : "them"} on the canvas instead.`,
      });
    }
    // The draft as it is now: it may have changed while the diagrams were drawn.
    const before = latestDoc.current;
    if (!before || fills.length === 0) return;
    const filled = { ...applyFills(before, fills), updatedAt: new Date().toISOString() };
    setDoc(filled);
    setOpened((count) => count + 1);
    const placeholders = fills
      .map((fill) => fillText(fill.value))
      .join("\n")
      .match(/\[[^\]\n\d][^\]\n]{1,80}\]/g)?.length;
    toast(`Filled in ${fills.length} ${fills.length === 1 ? "part" : "parts"} from your agent`, {
      description: placeholders
        ? `Read it through, and replace the ${placeholders} [placeholders] in square brackets with your own facts.`
        : "Read it through and make it yours.",
      duration: 10_000,
      action: {
        label: "Undo",
        onClick: () => {
          if (latestDoc.current !== filled) return changedSince();
          setDoc(before);
          setOpened((count) => count + 1);
        },
      },
    });
  }

  /** Puts the paste panel or the agent's chat in the form's place, and shows it on a narrow screen too. */
  function openAside(which: "paste" | "chat", byHand = false) {
    setAside(which);
    setPromptByHand(byHand);
    if (which === "chat") setChatShown(true);
    setView("edit");
  }

  /** Puts in the parts the agent's chat finished, into the draft as it is now. */
  function applyFromChat(fills: Fill[]) {
    update((current) => applyFills(current, fills));
    // Like a fill from a pasted reply: nothing folds under the student while the agent writes.
    setOpened((count) => count + 1);
  }

  /** The chat's Undo: puts back what was there, except parts changed since. Returns how many of those stay. */
  function revertFromChat(fills: Fill[]) {
    const { kept } = latestDoc.current ? revertFills(latestDoc.current, fills) : { kept: 0 };
    update((current) => revertFills(current, fills).doc);
    setOpened((count) => count + 1);
    return kept;
  }

  /** The part the agent just wrote, in the pages; one the student picks in the chat is shown even on a narrow screen. */
  function showFromChat(anchor: string, pick?: boolean) {
    if (!pick) return preview.current?.follow(anchor);
    if (!window.matchMedia("(min-width: 80rem)").matches) flushSync(() => setView("preview"));
    preview.current?.reveal(anchor);
  }

  async function openDraft(file: File | undefined) {
    if (!file) return;
    try {
      const decoded = decodeDraft(await file.text());
      // A draft of the other kind would replace one that isn't on screen: ask first.
      const existing = decoded.doc.kind === kind ? null : await loadDraft(decoded.doc.kind);
      if (existing) setReplacing({ decoded, existing });
      else await applyDraft(decoded);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't open that draft.");
    }
  }

  /** Opens a draft file: what's open is saved first, the file's draft is saved in its kind's place, then unused images go. */
  async function applyDraft(decoded: DecodedDraft) {
    try {
      const opened = decoded.doc.kind;
      if (opened !== kind && doc && !stale && doc !== savedDoc.current) await persist(doc);
      for (const image of decoded.images) await putImage(image);
      const draft = { ...decoded.doc };
      await persist(draft);
      // The slides come with the report. A file without them leaves the saved deck alone: the "report changed" notice
      // (builtFrom against updatedAt) already tells when it is out of date.
      if (decoded.slides && opened === "report") await saveDeck(decoded.slides);
      await saveLastKind(opened);
      // Pruned only now that the opened draft is saved, so a failure can't leave it pointing at deleted images.
      const keep = await imagesInDrafts();
      if (keep) await pruneImages(keep);
      setImages((current) => {
        const next = new Map(keep ? [...current].filter(([id]) => keep.has(id)) : current);
        for (const image of decoded.images) next.set(image.id, withUrl(image));
        return next;
      });
      skipSave.current = true;
      generation.current += 1;
      setOpened((count) => count + 1);
      setStale(false);
      setKind(opened);
      setCarryFrom(null);
      setDoc(draft);
      setSaveState("saved");
      toast.success("Draft opened");
    } catch (error) {
      console.error(error);
      toast.error("Couldn't open that draft in this browser (out of space, or a private window?).");
    }
  }

  async function downloadDraft() {
    if (!doc) return;
    // A report's slides go in the file, so they follow it to another device.
    const deck = doc.kind === "report" ? await loadDeck().catch(() => null) : null;
    download(new Blob([encodeDraft(doc, images, deck)], { type: "application/json" }), draftFileName(doc, "json"));
  }

  async function exportWord() {
    if (!doc) return;
    setExporting(true);
    try {
      const { documentDocxBlob } = await import("@/lib/project-docs/docx");
      const { withDiagramImages } = await import("./diagram-images");
      const drawn = await withDiagramImages(doc, await withUniversityLogo(doc, images));
      download(await documentDocxBlob(doc, drawn.images), draftFileName(doc, "docx"));
      toast.success("Word file downloaded", {
        description:
          doc.kind === "report"
            ? "When Word asks to update fields, choose Yes: that fills in the page numbers of the contents and of the lists of figures and tables."
            : "When Word asks to update fields, choose Yes: that fills in the contents page numbers.",
      });
      if (drawn.failed > 0) {
        toast.warning(
          drawn.failed === 1
            ? "A diagram couldn't be drawn into Word"
            : `${drawn.failed} diagrams couldn't be drawn into Word`,
          { description: "The Word file says where each one goes. Try the download again, or add a picture there." },
        );
      }
    } catch (error) {
      console.error(error);
      toast.error("Couldn't make the Word file.");
    } finally {
      setExporting(false);
    }
  }

  /** Opens the defense slides, saving the report first: they're made from the saved draft. */
  async function openSlides() {
    if (doc && !stale && savedDoc.current !== doc) {
      try {
        await persist(doc);
        setSaveState("saved");
      } catch (error) {
        console.error(error);
      }
    }
    router.push("/tools/project-docs/slides");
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

  if (!loaded) return <Opening />;

  const fileInput = (
    <>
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
      <ReplaceDraft
        pending={replacing}
        onCancel={() => setReplacing(null)}
        onConfirm={() => {
          if (replacing) void applyDraft(replacing.decoded);
          setReplacing(null);
        }}
      />
    </>
  );

  if (!doc || !numbering) {
    return (
      <StartPanel
        kind={kind}
        carriesFrom={carryFrom ? otherKind(kind) : null}
        university={linkFormat ?? carryFrom?.university ?? "pu"}
        onStart={start}
        onKind={switchKind}
        onOpen={() => opener.current?.click()}
        fileInput={fileInput}
        switcher={<KindSwitch kind={kind} disabled={switching} onChange={switchKind} />}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <style>{pagedPreviewGlobalCss + pageCounterCss}</style>
      {fileInput}

      <TopBar parts={{ open: partsOpen, onToggle: () => setPartsOpen(!partsOpen) }}>
        <KindSwitch kind={kind} disabled={switching} onChange={switchKind} />
        {/* Below sm it sits in the Edit / Preview row, where there's room. */}
        <FormatMenu
          current={doc.details.university}
          onSwitch={(to) => changeFormat(doc.details.university, to)}
          trigger={<FormatButton current={doc.details.university} className="max-sm:hidden" />}
        />
        {stale ? null : <SaveStatus state={saveState} />}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <AgentMenu
            doc={doc}
            onPaste={() => openAside("paste")}
            onShowPrompt={() => openAside("paste", true)}
            onChat={demoAgent ? () => openAside("chat") : undefined}
          />
          {/* Below md, Open, Draft file and New fold into More, so Word and Save as PDF stay on a phone's screen. */}
          <MoreMenu
            kind={kind}
            onOpen={() => opener.current?.click()}
            onDownload={() => void downloadDraft()}
            onStartOver={() => setStartingOver(true)}
            onSlides={kind === "report" ? openSlides : undefined}
          />
          {kind === "report" ? (
            <Tip label="Make defense slides from this report" side="bottom">
              <Button
                variant="ghost"
                size="sm"
                onClick={openSlides}
                aria-label="Slides"
                className={cn(iconBelowXl, "max-md:hidden")}
              >
                <PresentationChart size={14} aria-hidden /> <span className="hidden xl:inline">Slides</span>
              </Button>
            </Tip>
          ) : null}
          <Tip label="Open a draft file" side="bottom">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => opener.current?.click()}
              aria-label="Open"
              className={cn(iconBelowXl, "max-md:hidden")}
            >
              <FolderOpen size={14} aria-hidden /> <span className="hidden xl:inline">Open</span>
            </Button>
          </Tip>
          <Tip label="Download a draft file to continue on another device" side="bottom">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void downloadDraft()}
              aria-label="Draft file"
              className={cn(iconBelowXl, "max-md:hidden")}
            >
              <DownloadSimple size={14} aria-hidden /> <span className="hidden xl:inline">Draft file</span>
            </Button>
          </Tip>
          <StartOver
            kind={kind}
            university={doc.details.university}
            open={startingOver}
            onOpenChange={setStartingOver}
            onConfirm={(key) => start(key)}
          />
          <span aria-hidden className="mx-1 hidden h-5 w-px bg-line sm:block" />
          <Tip label="Download as a Word file" side="bottom">
            <Button
              variant="secondary"
              size="sm"
              onClick={exportWord}
              pending={exporting}
              aria-label="Word"
              className="max-sm:w-7 max-sm:px-0"
            >
              <FileText size={14} aria-hidden /> <span className="hidden sm:inline">Word</span>
            </Button>
          </Tip>
          {/* Under 360px (the smallest phones) the bar has room for its icon only. */}
          <Button
            size="sm"
            onClick={exportPdf}
            pending={printing}
            aria-label="Save as PDF"
            className="max-[22.5rem]:w-7 max-[22.5rem]:px-0"
          >
            <FilePdf size={14} aria-hidden /> <span className="max-[22.5rem]:hidden sm:hidden">PDF</span>
            <span className="hidden sm:inline">Save as PDF</span>
          </Button>
        </div>
      </TopBar>

      {stale ? (
        <p
          role="alert"
          className="flex shrink-0 items-center gap-2 border-b border-line bg-danger-soft px-4 py-2 text-xs text-danger"
        >
          Changed in another tab; this tab no longer saves.
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="font-medium underline underline-offset-4"
          >
            Reload
          </button>
        </p>
      ) : null}

      <div className="flex h-10 shrink-0 items-stretch border-b border-line px-1 xl:hidden">
        <div className="flex items-stretch" role="tablist" aria-label="View">
          {(["edit", "preview"] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={view === item}
              onClick={() => setView(item)}
              className={cn(
                "relative px-3 text-sm capitalize text-ink-muted transition-colors hover:text-ink",
                view === item && "text-ink after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-ink",
              )}
            >
              {item}
            </button>
          ))}
        </div>
        <FormatMenu
          current={doc.details.university}
          onSwitch={(to) => changeFormat(doc.details.university, to)}
          align="end"
          trigger={<FormatButton current={doc.details.university} className="ml-auto self-center sm:hidden" />}
        />
      </div>

      {/* The parts list slides shut to give the form and the pages its room: its column narrows to nothing. */}
      <div
        style={{ ["--pd-parts" as string]: partsOpen ? partsWidth : "0rem" }}
        className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] motion-safe:transition-[grid-template-columns] motion-safe:duration-300 motion-safe:ease-out lg:grid-cols-[var(--pd-parts)_minmax(0,1fr)] xl:grid-cols-[var(--pd-parts)_minmax(0,1fr)_minmax(0,1fr)]"
      >
        <div id="pd-parts" inert={!partsOpen} className="hidden min-h-0 overflow-hidden lg:block">
          {/* Its full width throughout, so nothing re-wraps while it slides. */}
          <div className="flex h-full w-60 flex-col border-r border-line">
            <Navigator groups={navGroups} pane={editPane} onSelect={reveal} className="flex-1" />
            {/* The writer has no site footer, so its theme switcher sits here (D flips it too). */}
            <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
              <span className="font-mono text-[11px] text-ink-muted">Theme</span>
              <ThemeSwitcher />
            </div>
          </div>
        </div>
        <div
          ref={editPane}
          onFocus={(event) => follow(event.target)}
          className={cn(
            "min-h-0 min-w-0 overflow-y-auto overscroll-contain xl:border-r xl:border-line",
            aside ? "hidden" : view === "preview" && "hidden xl:block",
          )}
        >
          <Gaps
            gaps={gaps}
            onGo={(gap) => {
              const [stop] = editPane.current ? stopsIn(editPane.current, [gap]) : [];
              if (stop) goToStop(stop);
            }}
          />
          <div id="edit-details" className="scroll-mt-2">
            <DetailsForm
              kind={doc.kind}
              details={doc.details}
              images={previewImages}
              onChange={(details) => update((current) => ({ ...current, details }))}
              onPickLogo={pickLogo}
              onPickLetterhead={pickLetterhead}
              onSwitchFormat={(to) => changeFormat(doc.details.university, to)}
            />
          </div>
          {doc.kind === "report" ? (
            <FormGroup
              title="Acknowledgement"
              description="Thanks to the people who helped, on its own page before the abstract."
              className="scroll-mt-2"
            >
              <div id="edit-acknowledgement" className="scroll-mt-2 sm:col-span-6">
                <TextEditor
                  key={opened}
                  block={{ text: doc.acknowledgement }}
                  label="Acknowledgement"
                  lists={lists?.document}
                  onChange={(acknowledgement) => update((current) => ({ ...current, acknowledgement }))}
                  placeholder="Thank your supervisor, the Head of Department, the college and anyone else who helped, in a few short paragraphs."
                />
              </div>
            </FormGroup>
          ) : null}
          <FormGroup
            title="Abstract"
            description={
              doc.kind === "report"
                ? "A short summary of the project and its results, on its own page."
                : "A short summary on its own page, before the contents."
            }
            className="scroll-mt-2"
          >
            <div id="edit-abstract" className="scroll-mt-2 sm:col-span-6">
              <TextEditor
                key={opened}
                block={{ text: doc.abstract }}
                label="Abstract"
                lists={lists?.document}
                onChange={(abstract) => update((current) => ({ ...current, abstract }))}
                placeholder={
                  doc.kind === "report"
                    ? "What the project is, how it was built and what it delivers, with the main results. About 250 words."
                    : "What the project is, the problem it solves, how it will be built and what it will deliver. About 150–250 words."
                }
              />
            </div>
          </FormGroup>
          {doc.kind === "report" ? (
            <FormGroup
              title="List of Abbreviations"
              description="One per line, e.g. API: Application Programming Interface. A tab or ' - ' between the two works too."
              className="scroll-mt-2"
            >
              <div id="edit-abbreviations" className="scroll-mt-2 grid gap-1 sm:col-span-6">
                <Textarea
                  aria-label="List of Abbreviations"
                  value={doc.abbreviations}
                  onChange={(event) => update((current) => ({ ...current, abbreviations: event.target.value }))}
                  placeholder={"API: Application Programming Interface\nUI: User Interface"}
                  rows={3}
                  className="min-h-20 resize-y font-mono text-[13px] [field-sizing:content] placeholder:text-ink-muted"
                />
                <p className="text-xs text-ink-muted">
                  Printed as a bulleted list with the short form in bold; left out when empty.
                  {abbreviationCount ? ` ${abbreviationCount} listed.` : ""}
                </p>
              </div>
            </FormGroup>
          ) : null}
          <div className="flex items-start gap-3 border-b border-line px-4 pt-5 pb-1">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-medium text-ink">Sections</h2>
              <p className="mt-0.5 text-[13px] text-ink-muted">
                Numbered for you. Rename, reorder, add or remove parts to match what your supervisor asks for.
              </p>
            </div>
            <FoldAll sections={numbering.sections} collapsed={collapsed} onFold={fold} />
          </div>
          <OutlineEditor
            kind={doc.kind}
            numbered={numbering.sections}
            captions={numbering.captions}
            images={previewImages}
            update={(change) => update((current) => ({ ...current, sections: change(current.sections) }))}
            onPickImage={pickFigureImage}
            onRemoveImage={removeFigureImage}
            lists={lists!}
            projectTitle={doc.details.title}
            collapsed={collapsed}
            onFold={fold}
            toFill={toFill}
          />
          <FillBar progress={progress} onNext={goToNext} />
        </div>
        {aside === "paste" ? (
          <PastePanel
            doc={doc}
            showPrompt={promptByHand}
            onFill={async (fills) => {
              await fillFromAgent(fills);
              setAside(null);
            }}
            onClose={() => setAside(null)}
            className={cn("xl:border-r xl:border-line", view === "preview" && "hidden xl:flex")}
          />
        ) : null}
        {chatShown ? (
          <AgentChat
            key={kind}
            doc={doc}
            onApply={applyFromChat}
            onRevert={revertFromChat}
            onFollow={showFromChat}
            onClose={() => setAside(null)}
            className={cn(
              "xl:border-r xl:border-line",
              aside !== "chat" ? "hidden" : view === "preview" && "hidden xl:flex",
            )}
          />
        ) : null}
        <div className={cn("min-h-0 min-w-0 overflow-y-auto overscroll-contain", view === "edit" && "hidden xl:block")}>
          <PagedPreview
            ref={preview}
            html={html}
            css={documentCss(doc.kind, doc.details.university)}
            textWidth={textWidthInches(universityOf(doc.details).layout)}
            fontClassName={fontClassName}
            onRendered={numberContents}
            onResizeFigure={resizeFigure}
            onRemoveFigureImage={removeFigureImage}
            onRenameGanttTask={renameGanttTask}
          />
        </div>
      </div>
    </div>
  );
}

/** Saving, in the top bar; below md only the icon (and a short note when saving fails). */
function SaveStatus({ state }: { state: SaveState }) {
  return (
    <p role="status" className="flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
      {state === "saving" ? (
        <>
          <Spinner className="size-3" /> <span className="hidden md:inline">Saving…</span>
        </>
      ) : state === "error" ? (
        <Tip label="Couldn't save in this browser. Download a draft file to keep your work." side="bottom">
          <span className="truncate text-danger">
            <span className="md:hidden">Not saved</span>
            <span className="hidden md:inline">
              Couldn&apos;t save in this browser. Download a draft file to keep your work.
            </span>
          </span>
        </Tip>
      ) : state === "saved" ? (
        <>
          <CheckCircle size={13} aria-hidden className="shrink-0" />{" "}
          <span className="sr-only truncate md:not-sr-only">Saved in this browser</span>
        </>
      ) : (
        <span className="hidden truncate md:inline">Saves in this browser as you type</span>
      )}
    </p>
  );
}

/** The writer's top bar: home, the page's name, then whatever the screen adds (the kind, saving, downloads). */
/** The parts list's width (w-60); the top of the bar above it matches. */
const partsWidth = "15rem";

/**
 * The writer's top bar: home and the page's name, then whatever the screen adds (the kind, saving, downloads).
 * With `parts` (from lg up), home and the name head the parts list: as wide as it, its border running up
 * through the bar, and the button that opens and closes it. Closed, only the logo and the button stay.
 */
function TopBar({ children, parts }: { children?: React.ReactNode; parts?: { open: boolean; onToggle: () => void } }) {
  const label = parts?.open ? "Hide the parts list" : "Show the parts list";
  // The parts list's button shows only once a draft has loaded in the browser, never in the prerendered page.
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const logo = (
    <Tip label="Back to Hernehoraa" side="bottom">
      <Link href={"/" as Route} aria-label="Hernehoraa, home" className="inline-flex shrink-0 items-center text-ink">
        {/* Square, so a little smaller than the bar's other icons: with the gap it takes the old P mark's room and the
            name still fits the parts list's head. */}
        <LogoMark className="h-4" />
      </Link>
    </Tip>
  );
  const name = "Proposal & report writer";
  const framed = useFramed();
  return (
    <header className="flex h-12 shrink-0 items-stretch border-b border-line bg-paper">
      {parts ? (
        // The parts list's head, as wide as the list: the logo and the name go with it when it closes, leaving the
        // button that opens it again. Below lg there is no list beside the form, so they always show. Closed, its border
        // lines up with the form's sub-section tree line (outline-editor.tsx): change the two together.
        <div
          style={{ ["--pd-head" as string]: parts.open ? partsWidth : "3.25rem" }}
          className="flex shrink-0 items-center overflow-hidden pr-2 pl-3 sm:pl-4 lg:w-[var(--pd-head)] lg:border-r lg:border-line motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-out"
        >
          <div
            className={cn(
              "mr-2 flex min-w-0 flex-1 items-center gap-2 transition-[opacity,visibility,margin] duration-200",
              // Closed, the button takes the logo's place.
              !parts.open && "lg:invisible lg:mr-0 lg:opacity-0",
            )}
          >
            {logo}
            <h1 className="sr-only min-w-0 truncate text-sm font-medium text-ink lg:not-sr-only lg:overflow-hidden! lg:whitespace-nowrap!">
              {name}
            </h1>
          </div>
          <Tip label={label} side="bottom" shortcut={mac ? "⌘B" : "Ctrl+B"}>
            <Button
              variant="ghost"
              size="sm"
              onClick={parts.onToggle}
              aria-label={label}
              aria-expanded={parts.open}
              aria-controls="pd-parts"
              className="hidden w-7 shrink-0 px-0 lg:inline-flex"
            >
              <SidebarSimple size={16} aria-hidden />
            </Button>
          </Tip>
        </div>
      ) : framed ? (
        // Under the site's top bar (a start step): its logo is the way home.
        <div className="flex shrink-0 items-center pl-3 sm:pl-4">
          <h1 className="text-sm font-medium whitespace-nowrap text-ink max-sm:sr-only">{name}</h1>
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-1.5 pl-3 sm:gap-2.5 sm:pl-4">
          {logo}
          <span aria-hidden className="hidden h-5 w-px shrink-0 bg-line sm:block" />
          <h1 className="sr-only text-sm font-medium whitespace-nowrap text-ink xl:not-sr-only">{name}</h1>
        </div>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 px-3 sm:gap-3 sm:px-4">{children}</div>
    </header>
  );
}

/** The navigator's parts: the cover and the front pages the student writes, then the sections two levels deep. */
function navigatorGroups(
  doc: ProjectDoc,
  sections: NumberedSection[],
  gaps: Gap[],
  toFill: ReadonlyMap<string, number>,
): NavGroup[] {
  const targets = new Set(gaps.map((gap) => gap.target));
  const report = doc.kind === "report";
  const front = (id: string, label: string, preview: string): NavItem => ({
    id,
    label,
    depth: 1,
    gap: targets.has(id),
    preview,
  });
  const hasGap = (section: NumberedSection): boolean => targets.has(section.id) || section.children.some(hasGap);
  const part = (section: NumberedSection, depth: 1 | 2): NavItem => ({
    id: section.id,
    label: plainText(section.title).trim() || "Untitled section",
    number: section.number || undefined,
    depth,
    gap: hasGap(section),
    left: depth === 1 ? toFill.get(section.id) : undefined,
    preview: `s-${section.id}`,
  });
  return [
    {
      title: report ? "Cover and front pages" : "Cover and abstract",
      items: [
        front("details", "Cover details", "cover"),
        ...(report ? [front("acknowledgement", "Acknowledgement", "f-acknowledgement")] : []),
        front("abstract", "Abstract", "f-abstract"),
        ...(report ? [front("abbreviations", "List of Abbreviations", "f-abbreviations")] : []),
      ],
    },
    {
      title: report ? "Chapters" : "Sections",
      items: sections.flatMap((section) => [part(section, 1), ...section.children.map((child) => part(child, 2))]),
    },
  ];
}

/** The parts the student fills in (the cover details, the front pages they write, every section) and how many are done. */
function fillProgress(doc: ProjectDoc, sections: NumberedSection[], gaps: Gap[]) {
  const targets = new Set(gaps.map((gap) => gap.target));
  const report = doc.kind === "report";
  const ids = ["details", ...(report ? ["acknowledgement"] : []), "abstract", ...(report ? ["abbreviations"] : [])];
  const walk = (list: NumberedSection[]) => {
    for (const section of list) {
      ids.push(section.id);
      walk(section.children);
    }
  };
  walk(sections);
  return { done: ids.filter((id) => !targets.has(id)).length, total: ids.length };
}

/**
 * Pinned to the bottom of the form: how many parts are filled in, and a button to the next thing that isn't. It keeps
 * the cursor where it is when pressed (not on itself), so Next goes on from the box the student was in.
 */
function FillBar({ progress, onNext }: { progress: { done: number; total: number }; onNext: () => void }) {
  const { done, total } = progress;
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  if (total === 0) return null;
  const all = done === total;
  const text = `${done} of ${total} parts filled in`;
  return (
    <div
      data-fill-bar
      className="sticky bottom-0 z-10 flex items-center gap-3 border-t border-line bg-paper/95 px-4 py-2 backdrop-blur-sm"
    >
      <div className="min-w-0 flex-1">
        <p className="tabular text-[12.5px] text-ink-soft">{all ? "Every part is filled in" : text}</p>
        <div
          role="progressbar"
          aria-label="Parts filled in"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-valuetext={text}
          className="mt-1 h-0.5 bg-line"
        >
          <div
            className={cn(
              "h-full motion-safe:transition-[width] motion-safe:duration-300",
              all ? "bg-success" : "bg-ink",
            )}
            style={{ width: `${(done / total) * 100}%` }}
          />
        </div>
      </div>
      {all ? (
        <CheckCircle size={16} aria-hidden className="shrink-0 text-success" />
      ) : (
        <Tip label="Go to the next thing to fill in" shortcut={mac ? "⌥N" : "Alt+N"}>
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0 gap-1.5"
            onPointerDown={(event) => event.preventDefault()}
            onClick={onNext}
          >
            <ArrowDown size={14} aria-hidden /> Next to fill in
          </Button>
        </Tip>
      )}
    </div>
  );
}

/** How many things are left to fill in, by section id, counting its sub-sections'. */
function countsToFill(sections: NumberedSection[], gaps: Gap[]): Map<string, number> {
  const own = new Map<string, number>();
  for (const gap of gaps) own.set(gap.target, (own.get(gap.target) ?? 0) + 1);
  const counts = new Map<string, number>();
  const count = (section: NumberedSection): number => {
    const total = section.children.reduce((sum, child) => sum + count(child), own.get(section.id) ?? 0);
    counts.set(section.id, total);
    return total;
  };
  sections.forEach(count);
  return counts;
}

/** The ids of the sections from the top down to `id` (empty when no section has it). */
function sectionPath(sections: NumberedSection[], id: string): string[] {
  for (const section of sections) {
    if (section.id === id) return [id];
    const below = sectionPath(section.children, id);
    if (below.length) return [section.id, ...below];
  }
  return [];
}

/** Folds every chapter (top-level section) shut, or opens every section when they all are. */
function FoldAll({
  sections,
  collapsed,
  onFold,
}: {
  sections: NumberedSection[];
  collapsed: ReadonlySet<string>;
  onFold: (ids: readonly string[], shut: boolean) => void;
}) {
  const top = sections.map((section) => section.id);
  const allShut = top.length > 0 && top.every((id) => collapsed.has(id));
  const all = (list: NumberedSection[]): string[] => list.flatMap((section) => [section.id, ...all(section.children)]);
  return (
    <Button
      variant="ghost"
      size="sm"
      className="mt-0.5 h-7 shrink-0 gap-1 px-2 text-xs text-ink-muted"
      disabled={top.length === 0}
      onClick={() => (allShut ? onFold(all(sections), false) : onFold(top, true))}
    >
      {allShut ? <ArrowsOutLineVertical size={14} aria-hidden /> : <ArrowsInLineVertical size={14} aria-hidden />}
      {allShut ? "Expand all" : "Collapse all"}
    </Button>
  );
}

function Gaps({ gaps, onGo }: { gaps: ReturnType<typeof findGaps>; onGo: (gap: Gap) => void }) {
  const [open, setOpen] = useState(false);
  if (gaps.length === 0) {
    return (
      <p className="flex items-center gap-2 border-b border-line bg-success-soft/40 px-4 py-2.5 text-[13px] text-ink-soft">
        <CheckCircle size={15} aria-hidden className="text-success" /> Everything is filled in. Check the pages, then
        save as PDF.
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
              onClick={(event) => {
                event.preventDefault();
                onGo(gap);
              }}
              className="text-ink-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
            >
              {gap.message}
            </a>
          </li>
        ))}
      </ul>
      {gaps.length > 3 ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="mt-1 pl-6 text-xs text-ink-muted hover:text-ink"
        >
          {open ? "Show fewer" : `Show all ${gaps.length}`}
        </button>
      ) : null}
    </div>
  );
}

/** Top-bar buttons that show only their icon below lg: square, like the icon size. */
// Open, Draft file and New keep their words for xl: at lg the parts list's head takes the room.
const iconBelowXl = "max-xl:w-7 max-xl:px-0";

const kindLabels: Record<DocKind, string> = { proposal: "Proposal", report: "Report" };

/** Proposal and report each keep their own draft; this switches between them. */
function KindSwitch({
  kind,
  disabled,
  onChange,
}: {
  kind: DocKind;
  disabled: boolean;
  onChange: (kind: DocKind) => void;
}) {
  return (
    <div className="flex self-stretch" role="tablist" aria-label="Document">
      {(["proposal", "report"] as const).map((item) => (
        <button
          key={item}
          type="button"
          role="tab"
          aria-selected={kind === item}
          disabled={disabled}
          onClick={() => onChange(item)}
          className={cn(
            "relative px-2 text-sm text-ink-muted transition-colors hover:text-ink disabled:opacity-60 sm:px-3",
            kind === item &&
              "text-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:bg-ink sm:after:inset-x-3",
          )}
        >
          {kindLabels[item]}
        </button>
      ))}
    </div>
  );
}

function StartPanel({
  fileInput,
  switcher,
  ...screen
}: React.ComponentProps<typeof StartScreen> & {
  fileInput: React.ReactNode;
  switcher: React.ReactNode;
}) {
  return (
    <ToolFrame>
      <div className="flex min-h-0 flex-1 flex-col">
        {fileInput}
        <TopBar>{switcher}</TopBar>
        <div className="lp-hatch min-h-0 flex-1 overflow-y-auto">
          <StartScreen {...screen} />
        </div>
      </div>
    </ToolFrame>
  );
}

function StartOver({
  kind,
  university,
  open,
  onOpenChange,
  onConfirm,
}: {
  kind: DocKind;
  university: UniversityKey;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (key: OutlineKey) => void;
}) {
  const outlines = outlineChoices(university, kind);
  const [key, setKey] = useState<OutlineKey>(outlines[0].value);
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <Tip label={`Start a new ${kind}`} side="bottom">
        <AlertDialog.Trigger asChild>
          <Button variant="ghost" size="sm" aria-label="New" className={cn(iconBelowXl, "max-md:hidden")}>
            <ArrowCounterClockwise size={14} aria-hidden /> <span className="hidden xl:inline">New</span>
          </Button>
        </AlertDialog.Trigger>
      </Tip>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2 border border-line-strong bg-surface p-6 shadow-float animate-fade">
          <Corners />
          <AlertDialog.Title className="text-lg font-medium tracking-[-0.01em]">Start a new {kind}?</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
            The sections and the title start again; the college and the students stay. Download a draft file first if
            you want to keep this one.
          </AlertDialog.Description>
          <ChoiceGroup<OutlineKey>
            name="restart-outline"
            legend="Start from"
            options={outlines}
            value={key}
            onChange={setKey}
            size="sm"
            className="mt-5"
          />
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

const menuItem =
  "flex cursor-default items-center gap-2.5 px-2.5 py-2 text-[13px] text-ink outline-none data-[highlighted]:bg-sunken";

/** Below md, where the bar has no room for them: Slides (for a report), Open, Draft file and New, in one menu. */
function MoreMenu({
  kind,
  onOpen,
  onDownload,
  onStartOver,
  onSlides,
}: {
  kind: DocKind;
  onOpen: () => void;
  onDownload: () => void;
  onStartOver: () => void;
  onSlides?: () => void;
}) {
  // Starting over opens a dialog, which takes the focus: the menu doesn't hand it back to its button.
  const toDialog = useRef(false);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" size="sm" aria-label="More" className="w-7 px-0 md:hidden">
          <DotsThree size={16} weight="bold" aria-hidden />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          className="z-50 w-60 border border-line bg-surface p-1 shadow-float animate-fade"
          onCloseAutoFocus={(event) => {
            if (!toDialog.current) return;
            toDialog.current = false;
            event.preventDefault();
          }}
        >
          {onSlides ? (
            <>
              <DropdownMenu.Item className={menuItem} onSelect={onSlides}>
                <PresentationChart size={16} aria-hidden className="shrink-0 text-ink-soft" /> Make defense slides
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1 h-px bg-line" />
            </>
          ) : null}
          <DropdownMenu.Item className={menuItem} onSelect={onOpen}>
            <FolderOpen size={16} aria-hidden className="shrink-0 text-ink-soft" /> Open a draft file
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItem} onSelect={onDownload}>
            <DownloadSimple size={16} aria-hidden className="shrink-0 text-ink-soft" /> Download a draft file
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item
            className={menuItem}
            onSelect={() => {
              toDialog.current = true;
              onStartOver();
            }}
          >
            <ArrowCounterClockwise size={16} aria-hidden className="shrink-0 text-ink-soft" /> Start a new {kind}…
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Asks before a draft file replaces the saved draft of the other kind (the one not on screen). */
function ReplaceDraft({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: { decoded: DecodedDraft; existing: ProjectDoc } | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const kind = pending?.existing.kind ?? "report";
  const title = pending ? plainText(pending.existing.details.title).trim() : "";
  const saved = pending ? new Date(pending.existing.updatedAt) : null;
  return (
    <AlertDialog.Root open={pending !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-[2px] animate-fade" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2 border border-line-strong bg-surface p-6 shadow-float animate-fade">
          <Corners />
          <AlertDialog.Title className="text-lg font-medium tracking-[-0.01em]">
            Replace your saved {kind}?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
            This file is a {kind}, and this browser already has one{title ? ` ("${title}")` : ""}
            {saved && !Number.isNaN(saved.getTime()) ? `, last changed ${saved.toLocaleString()}` : ""}. Opening the
            file replaces it. Switch to the {kind} and download a draft file first if you want to keep it.
          </AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">Keep my {kind}</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="danger" onClick={onConfirm}>
                Replace it
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
