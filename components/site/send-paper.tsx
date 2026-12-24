"use client";

import { ArrowRight, UploadSimple } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";

import { Sheet } from "@/components/ui/sheet";

// The form (the uploader, its checks and validation) loads when the panel
// first opens, or earlier when the pointer or focus reaches the button, so
// subject and paper pages don't ship it to everyone.
const loadForm = () => import("./send-paper-form");
const SendPaperForm = dynamic(() => loadForm().then((module) => module.SendPaperForm), {
  ssr: false,
  loading: () => <p className="text-[13px] text-ink-muted">Loading the form…</p>,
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

/**
 * "Have a paper or notes we're missing?" on subject and paper pages: opens a
 * panel where a student sends one in for this subject, no account needed.
 * It lands in the admin's review queue, not on the site.
 */
export function SendPaper({
  subject,
  defaultKind = "question_paper",
}: {
  subject: SendPaperSubject;
  defaultKind?: Kind;
}) {
  const [open, setOpen] = useState(false);
  // A sent form starts over the next time the panel opens; an unsent one keeps its draft.
  const [round, setRound] = useState(0);
  const sent = useRef(false);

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
      <Sheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next && sent.current) {
            sent.current = false;
            setRound((value) => value + 1);
          }
        }}
        title="Got one we don't? Send it in"
        description={`${subject.name} · ${subject.place}`}
      >
        <SendPaperForm
          key={round}
          subject={subject}
          defaultKind={defaultKind}
          onSent={() => (sent.current = true)}
          onAnother={() => {
            sent.current = false;
            setRound((value) => value + 1);
          }}
          onClose={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}
