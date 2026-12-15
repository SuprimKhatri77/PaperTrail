"use client";

import {
  ArrowCounterClockwise,
  ArrowClockwise,
  ListBullets,
  ListNumbers,
  MagicWand,
  TextB,
  TextIndent,
  TextItalic,
  TextOutdent,
} from "@phosphor-icons/react";
import { type ChainedCommands, type Editor, EditorContent, Extension, InputRule, useEditor, useEditorState, wrappingInputRule } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { DropdownMenu } from "radix-ui";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { boldLeadIns, joinBrokenLines, textLines } from "@/lib/project-docs/markup";
import { docToMarkup, linesToNodes, listStyleOf, looksLikePdfText, markupToDoc, type RichNode } from "@/lib/project-docs/rich";
import { cn } from "@/lib/utils";
import { htmlToLines } from "./paste";

/*
 * The writing box: bold, italic, bullet and numbered lists (nested with Tab)
 * shown as they will print. It reads and writes the text format in
 * lib/project-docs/markup.ts, so drafts keep working without it.
 * Pasting from Word or Google Docs keeps bold, italic and lists; pasting
 * from a PDF joins the lines the PDF broke.
 */

/**
 * Lists the way students type them: "i. " and "a) " start a numbered list too
 * (Tiptap only knows "1. "), "• " a bullet list, and a numbered list keeps
 * "1)" rather than "1." when typed that way (its type "1", "i", "a" and its
 * start are Tiptap's own attributes).
 */
const StudentLists = Extension.create({
  name: "studentLists",
  addGlobalAttributes() {
    return [
      {
        types: ["orderedList"],
        attributes: {
          suffix: {
            default: ".",
            parseHTML: (element) => (element.getAttribute("data-suffix") === ")" ? ")" : "."),
            renderHTML: (attributes) => (attributes.suffix === ")" ? { "data-suffix": ")" } : {}),
          },
        },
      },
    ];
  },
  addInputRules() {
    const { orderedList, bulletList } = this.editor.schema.nodes;
    return [
      wrappingInputRule({
        find: /^((?:[ivx]{1,4}|[a-h])[.)]|\d{1,3}\))\s$/,
        type: orderedList,
        getAttributes: (match) => listStyleOf(match[1]),
      }),
      wrappingInputRule({ find: /^\s*•\s$/, type: bulletList }),
      // At the start of an item: "- " turns a numbered list into bullets, "1. " (or "i. ", "a) ") the other way.
      switchListRule(/^\s*[-+*•]\s$/, "orderedList", (chain) => chain.toggleBulletList()),
      switchListRule(/^((?:\d{1,3}|[ivx]{1,4}|[a-h])[.)])\s$/, "bulletList", (chain, match) =>
        chain.toggleOrderedList().updateAttributes("orderedList", listStyleOf(match[1])),
      ),
    ];
  },
});

/**
 * An input rule for the start of a list that has just begun (one empty item,
 * as Tab or Enter makes it) in a `from` list: swaps the list's kind. Further
 * down a list the marker is just typed, as in Word.
 */
function switchListRule(find: RegExp, from: "orderedList" | "bulletList", swap: (chain: ChainedCommands, match: RegExpMatchArray) => ChainedCommands) {
  return new InputRule({
    find,
    handler: ({ state, range, match, chain }) => {
      const { $from } = state.selection;
      const inFirstLine = $from.depth >= 3 && $from.node(-1).type.name === "listItem" && $from.index(-1) === 0;
      if (!inFirstLine || $from.node(-2).type.name !== from || $from.node(-2).childCount !== 1) return null;
      swap(chain().deleteRange(range), match).run();
    },
  });
}

const extensions = [
  StarterKit.configure({
    blockquote: false,
    code: false,
    codeBlock: false,
    heading: false,
    horizontalRule: false,
    link: false,
    strike: false,
    underline: false,
  }),
  StudentLists,
];

type Props = {
  value: string;
  onChange: (text: string) => void;
  /** Accessible name of the text box. */
  label: string;
  placeholder?: string;
};

export function RichText({ value, onChange, label, placeholder }: Props) {
  // What this box last sent up; a different value coming down (undo, opening a draft) replaces the content.
  const sent = useRef(value);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  }, [onChange]);

  const emit = (editor: Editor) => {
    const text = docToMarkup(editor.getJSON() as RichNode);
    sent.current = text;
    change.current(text);
  };

  const editor = useEditor({
    extensions,
    content: markupToDoc(value),
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      // From the editor's own state, so the placeholder can't lag behind the content (as React state did after a reload).
      attributes: (state) => ({
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        "data-placeholder": placeholder ?? "",
        "data-empty": String(state.doc.childCount === 1 && state.doc.firstChild?.type.name === "paragraph" && state.doc.firstChild.content.size === 0),
        class: "pd-rich relative min-h-20 px-3 py-2.5 text-[13.5px] leading-relaxed text-ink outline-none",
      }),
      handlePaste: (view, event) => {
        const data = event.clipboardData;
        if (!data || !editorRef.current) return false;
        const html = data.getData("text/html");
        // Copied inside the editor: ProseMirror knows its own content.
        if (html && html.includes("data-pm-slice")) return false;
        const text = data.getData("text/plain");
        if (html) {
          const lines = htmlToLines(html);
          if (lines.length) {
            insertLines(editorRef.current, lines);
            return true;
          }
        }
        if (!text) return false;
        if (looksLikePdfText(text)) {
          const target = editorRef.current;
          insertLines(target, textLines(joinBrokenLines(text)));
          const joined = target.state.doc;
          toast("Joined the lines the PDF broke", {
            description: "Text copied from a PDF breaks at the end of every line.",
            action: {
              label: "Keep as pasted",
              onClick: () => {
                // Only straight after the paste: once there's more typing, Undo would take that back instead.
                if (!target.state.doc.eq(joined)) {
                  toast("The text has changed since the paste", { description: "Use Undo to step back to it." });
                  return;
                }
                target.commands.undo();
                insertLines(target, textLines(text));
              },
            },
          });
          return true;
        }
        // Several lines of plain text: "- " and "1. " lines become lists, tabs nest them.
        if (/\n/.test(text.trim())) {
          insertLines(editorRef.current, textLines(text));
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => emit(editor),
  });
  const editorRef = useRef<Editor | null>(null);
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // A value from outside (Undo of a removed block, a draft opened): show it.
  useEffect(() => {
    if (!editor || value === sent.current) return;
    sent.current = value;
    // Not a step the student took, so Undo mustn't step back into it.
    editor.chain().setMeta("addToHistory", false).setContent(markupToDoc(value), { emitUpdate: false }).run();
  }, [editor, value]);

  return (
    <div className="grid gap-1">
      <div className="relative border-b border-line-strong transition-colors focus-within:border-ink">
        <EditorContent editor={editor} />
      </div>
      {editor ? <Toolbar editor={editor} onTidy={(text) => editor.commands.setContent(markupToDoc(text), { emitUpdate: true })} /> : null}
    </div>
  );
}

/** Puts lines (from a paste) in at the cursor as paragraphs and lists. */
function insertLines(editor: Editor, lines: ReturnType<typeof textLines>) {
  const nodes = linesToNodes(lines);
  if (!nodes.length) return;
  editor.chain().focus().insertContent(nodes).run();
}

const tool =
  "grid size-7 place-items-center text-ink-muted transition-colors hover:bg-sunken hover:text-ink disabled:pointer-events-none disabled:opacity-30 aria-pressed:bg-sunken aria-pressed:text-ink";

function Toolbar({ editor, onTidy }: { editor: Editor; onTidy: (text: string) => void }) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      bullets: editor.isActive("bulletList"),
      numbered: editor.isActive("orderedList"),
      numberType: (editor.getAttributes("orderedList").type as string | null) ?? "1",
      canIndent: editor.can().sinkListItem("listItem"),
      canOutdent: editor.can().liftListItem("listItem"),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const key = mac ? "⌘" : "Ctrl+";

  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 text-ink-muted">
      <button type="button" className={tool} aria-pressed={state.bold} aria-label="Bold" title={`Bold (${key}B)`} onClick={() => editor.chain().focus().toggleBold().run()}>
        <TextB size={14} weight="bold" aria-hidden />
      </button>
      <button type="button" className={tool} aria-pressed={state.italic} aria-label="Italic" title={`Italic (${key}I)`} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <TextItalic size={14} aria-hidden />
      </button>
      <span aria-hidden className="mx-1 h-4 w-px bg-line" />
      <button type="button" className={tool} aria-pressed={state.bullets} aria-label="Bullet list" title="Bullet list (or start a line with “- ”)" onClick={() => editor.chain().focus().toggleBulletList().run()}>
        <ListBullets size={15} aria-hidden />
      </button>
      <button type="button" className={tool} aria-pressed={state.numbered} aria-label="Numbered list" title="Numbered list (or start a line with “1. ”, “i. ” or “a. ”)" onClick={() => editor.chain().focus().toggleOrderedList().run()}>
        <ListNumbers size={15} aria-hidden />
      </button>
      {state.numbered ? (
        <span className="ml-0.5 flex items-center border border-line" role="group" aria-label="Numbering style">
          {(
            [
              ["1", "1."],
              ["i", "i."],
              ["a", "a."],
            ] as const
          ).map(([type, text]) => (
            <button
              key={type}
              type="button"
              aria-pressed={state.numberType === type}
              aria-label={`Number as ${text.replace(".", "")}, ${text.replace(".", "")}…`}
              onClick={() => editor.chain().focus().updateAttributes("orderedList", { type }).run()}
              className="h-6 px-1.5 font-mono text-[11px] text-ink-muted transition-colors hover:text-ink aria-pressed:bg-sunken aria-pressed:text-ink"
            >
              {text}
            </button>
          ))}
        </span>
      ) : null}
      <button type="button" className={tool} disabled={!state.canOutdent} aria-label="Move out a level" title="Move out a level (Shift+Tab)" onClick={() => editor.chain().focus().liftListItem("listItem").run()}>
        <TextOutdent size={15} aria-hidden />
      </button>
      <button type="button" className={tool} disabled={!state.canIndent} aria-label="Move in a level" title="Make it a sub-item (Tab)" onClick={() => editor.chain().focus().sinkListItem("listItem").run()}>
        <TextIndent size={15} aria-hidden />
      </button>
      <span aria-hidden className="mx-1 h-4 w-px bg-line" />
      <button type="button" className={tool} disabled={!state.canUndo} aria-label="Undo" title={`Undo (${key}Z)`} onClick={() => editor.chain().focus().undo().run()}>
        <ArrowCounterClockwise size={14} aria-hidden />
      </button>
      <button type="button" className={tool} disabled={!state.canRedo} aria-label="Redo" title={`Redo (${key}${mac ? "⇧Z" : "Y"})`} onClick={() => editor.chain().focus().redo().run()}>
        <ArrowClockwise size={14} aria-hidden />
      </button>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button type="button" className="ml-auto inline-flex h-7 items-center gap-1 px-2 text-xs text-ink-muted transition-colors hover:bg-sunken hover:text-ink">
            <MagicWand size={14} aria-hidden />
            Tidy up
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={4} className="z-50 w-72 border border-line-strong bg-surface-raised p-1 text-sm shadow-float animate-fade">
            <TidyItem
              title="Join lines a PDF broke"
              detail="Text copied from a PDF breaks at the end of every printed line."
              onSelect={() => onTidy(joinBrokenLines(docToMarkup(editor.getJSON() as RichNode)))}
            />
            <TidyItem
              title="Bold headings and lead-ins"
              detail="“Usability:” at the start of a line, and short lines like “Hardware Requirements”."
              onSelect={() => onTidy(boldLeadIns(docToMarkup(editor.getJSON() as RichNode)))}
            />
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}

function TidyItem({ title, detail, onSelect }: { title: string; detail: string; onSelect: () => void }) {
  return (
    <DropdownMenu.Item onSelect={onSelect} className={cn("grid cursor-default gap-0.5 px-2.5 py-2 outline-none data-[highlighted]:bg-sunken")}>
      <span className="text-[13px] text-ink">{title}</span>
      <span className="text-xs leading-snug text-ink-muted">{detail}</span>
    </DropdownMenu.Item>
  );
}
