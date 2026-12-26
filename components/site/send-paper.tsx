"use client";

import { ArrowRight, FileArrowUp, UploadSimple } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Sheet } from "@/components/ui/sheet";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// The form (the uploader, its checks and validation) loads when the panel
// first opens, or earlier when the pointer or focus reaches a button that
// opens it, so pages don't ship it to everyone.
const loadForm = () => import("./send-paper-form");
const SendPaperForm = dynamic(() => loadForm().then((module) => module.SendPaperForm), {
  ssr: false,
  loading: () => <p className="px-4 py-6 text-[13px] text-ink-muted">Loading the form…</p>,
});

function preloadForm() {
  void loadForm();
}

type Kind = "question_paper" | "note";

export type SendPaperSubject = {
  id: string;
  name: string;
  /** "PU · BCA · Semester 1" or "Class 10". */
  place: string;
};

/** Any link to this hash (the menus' "Send a paper") opens the panel instead of scrolling. */
export const sendPaperHash = "#send-paper";

/*
 * The subject of the page being read, if it's a subject or paper page (PageSubject sets it): the floating button
 * starts the form on it, with Change to pick another.
 */
let pageSubject: SendPaperSubject | null = null;
const pageSubjectListeners = new Set<() => void>();
function setPageSubject(subject: SendPaperSubject | null) {
  pageSubject = subject;
  pageSubjectListeners.forEach((listener) => listener());
}
function subscribePageSubject(listener: () => void) {
  pageSubjectListeners.add(listener);
  return () => pageSubjectListeners.delete(listener);
}

/** Tells the floating button which subject this page is about, while it's open. */
export function PageSubject({ subject }: { subject: SendPaperSubject }) {
  const { id, name, place } = subject;
  useEffect(() => {
    setPageSubject({ id, name, place });
    return () => setPageSubject(null);
  }, [id, name, place]);
  return null;
}

/**
 * The "Send it in" panel: a student sends a paper or notes, no account needed. It lands in the admin's review
 * queue, not on the site. `subject` fixed means the student can't change it (opened from that subject's page);
 * otherwise the form starts with a subject search, on `startSubject` when there is one.
 */
function SendPaperSheet({
  open,
  onOpenChange,
  subject,
  startSubject = null,
  defaultKind = "question_paper",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject?: SendPaperSubject;
  startSubject?: SendPaperSubject | null;
  defaultKind?: Kind;
}) {
  // A sent form starts over the next time the panel opens; an unsent one keeps its draft.
  const [round, setRound] = useState(0);
  const sent = useRef(false);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next && sent.current) {
          sent.current = false;
          setRound((value) => value + 1);
        }
      }}
      title="Got one we don't? Send it in"
      description={
        subject ? `${subject.name} · ${subject.place}` : "A past paper or notes, for any university or class"
      }
    >
      <SendPaperForm
        key={round}
        subject={subject ?? null}
        startSubject={startSubject}
        defaultKind={defaultKind}
        onSent={() => (sent.current = true)}
        onAnother={() => {
          sent.current = false;
          setRound((value) => value + 1);
        }}
        onClose={() => onOpenChange(false)}
      />
    </Sheet>
  );
}

/**
 * "Have a paper or notes we're missing?" on subject and paper pages: opens the panel for this subject. It also tells
 * the floating button the page's subject.
 */
export function SendPaper({
  subject,
  defaultKind = "question_paper",
}: {
  subject: SendPaperSubject;
  defaultKind?: Kind;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        onPointerEnter={preloadForm}
        onFocus={preloadForm}
        className="group inline-flex items-center gap-1.5 text-left text-[13px] font-medium text-ink"
      >
        <UploadSimple size={14} aria-hidden className="shrink-0 text-ink-muted" />
        <span className="underline decoration-ink/35 underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-transparent">
          Have a paper or notes we&rsquo;re missing?
        </span>
        <ArrowRight
          size={13}
          aria-hidden
          className="shrink-0 transition-transform duration-200 ease-out group-hover:translate-x-1"
        />
      </button>
      <SendPaperSheet open={open} onOpenChange={setOpen} subject={subject} defaultKind={defaultKind} />
      <PageSubject subject={subject} />
    </>
  );
}

/**
 * A round "Send a paper" button above the WhatsApp one on the public pages, so sending one in doesn't mean finding
 * its subject first. Links to #send-paper (the menus) open the same panel.
 */
export function SendPaperButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const current = useSyncExternalStore(
    subscribePageSubject,
    () => pageSubject,
    () => null,
  );
  // The subject the panel started on, kept while it's open so leaving the page behind it doesn't reset the form.
  const [startSubject, setStartSubject] = useState<SendPaperSubject | null>(null);

  useEffect(() => {
    function openPanel() {
      preloadForm();
      setStartSubject(pageSubject);
      setOpen(true);
    }
    // A shared link straight to the panel (hernehoraa.com/#send-paper).
    if (window.location.hash === sendPaperHash) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
      openPanel();
    }
    // Captured before Next's links see the click: they skip a click already handled.
    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link || !link.getAttribute("href")?.endsWith(sendPaperHash)) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      openPanel();
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return (
    <>
      <Tip label="Send a paper or notes" side="left">
        <button
          type="button"
          aria-label="Send a paper or notes"
          onClick={() => {
            setStartSubject(current);
            setOpen(true);
          }}
          onPointerEnter={preloadForm}
          onFocus={preloadForm}
          className={cn(
            "fixed right-4 bottom-[4.75rem] z-40 grid size-12 place-items-center rounded-full bg-ink text-paper shadow-float",
            "transition-transform duration-150 ease-out hover:scale-105 active:scale-95",
            "focus-visible:ring-4 focus-visible:ring-ink/25 focus-visible:outline-none",
            // Out of the way with the WhatsApp button while the install hint spans the bottom of a phone's screen.
            "max-sm:[body:has([data-install-hint])_&]:hidden print:hidden",
            className,
          )}
        >
          {/* Not the box-and-arrow upload icon: on a round button it reads as iOS's Share. */}
          <FileArrowUp size={22} weight="bold" aria-hidden />
        </button>
      </Tip>
      <SendPaperSheet open={open} onOpenChange={setOpen} startSubject={startSubject} />
    </>
  );
}
