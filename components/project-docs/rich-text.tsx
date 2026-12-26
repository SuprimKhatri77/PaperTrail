"use client";

import {
  ArrowCounterClockwise,
  ArrowClockwise,
  CaretDown,
  Check,
  ListBullets,
  MagicWand,
  TextB,
  TextIndent,
  TextItalic,
  TextOutdent,
} from "@phosphor-icons/react";
import {
  type ChainedCommands,
  type Editor,
  EditorContent,
  Extension,
  InputRule,
  useEditor,
  useEditorState,
  wrappingInputRule,
} from "@tiptap/react";
import { Plugin } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { DropdownMenu } from "radix-ui";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { Tip } from "@/components/ui/tooltip";
import { type ListStyle, listStyleNames, listStyles } from "@/lib/project-docs/list-style";
import { boldLeadIns, joinBrokenLines, textLines } from "@/lib/project-docs/markup";
import {
  docToMarkup,
  linesToNodes,
  listStyleOf,
  looksLikePdfText,
  markupToDoc,
  type RichNode,
} from "@/lib/project-docs/rich";
import { cn } from "@/lib/utils";
import { HoverGlide } from "@/components/ui/hover-glide";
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
  addProseMirrorPlugins() {
    return [joinTouchingLists];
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
function switchListRule(
  find: RegExp,
  from: "orderedList" | "bulletList",
  swap: (chain: ChainedCommands, match: RegExpMatchArray) => ChainedCommands,
) {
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

/**
 * Joins two lists that come to touch (typing "- " straight after a numbered list, a paste) into the first: they show
 * the same style, and the pages print them as one list. Follows the change that caused it into Undo, or out of it.
 */
const joinTouchingLists = new Plugin({
  appendTransaction(transactions, _old, state) {
    if (!transactions.some((transaction) => transaction.docChanged)) return null;
    const lists = new Set(["bulletList", "orderedList"]);
    const touching: number[] = [];
    state.doc.descendants((node, pos, parent, index) => {
      if (parent && index > 0 && lists.has(node.type.name) && lists.has(parent.child(index - 1).type.name))
        touching.push(pos);
    });
    if (!touching.length) return null;
    const tr = state.tr;
    // From the end, so each join leaves the earlier positions where they were.
    for (const pos of touching.reverse()) {
      const before = tr.doc.resolve(pos).nodeBefore;
      const list = tr.doc.nodeAt(pos);
      if (!before || !list) continue;
      if (list.type !== before.type) tr.setNodeMarkup(pos, before.type, before.attrs);
      tr.join(pos);
    }
    if (transactions.some((transaction) => transaction.getMeta("addToHistory") === false))
      tr.setMeta("addToHistory", false);
    return tr;
  },
});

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

/** How this box's lists look, and the choice behind it (one for the whole document, or the Objectives' own). */
export type ListsChoice = {
  style: ListStyle;
  /** The style picked; null while the document follows its first list (or the Objectives match the rest). */
  picked: ListStyle | null;
  scope: "document" | "objectives";
  onPick: (style: ListStyle | null) => void;
};

type Props = {
  lists?: ListsChoice;
  value: string;
  onChange: (text: string) => void;
  /** Accessible name of the text box. */
  label: string;
  placeholder?: string;
};

export function RichText({ value, onChange, label, placeholder, lists }: Props) {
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
        "data-empty": String(
          state.doc.childCount === 1 &&
            state.doc.firstChild?.type.name === "paragraph" &&
            state.doc.firstChild.content.size === 0,
        ),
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
      {/* Every list shows the document's style (globals.css), whatever it was typed as, as the pages print it. */}
      <div
        data-list-style={lists?.style ?? "disc"}
        className="relative border-b border-line-strong transition-colors focus-within:border-ink"
      >
        <EditorContent editor={editor} />
      </div>
      {editor ? (
        <Toolbar
          editor={editor}
          lists={lists}
          onTidy={(text) => editor.commands.setContent(markupToDoc(text), { emitUpdate: true })}
        />
      ) : null}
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

function Toolbar({ editor, lists, onTidy }: { editor: Editor; lists?: ListsChoice; onTidy: (text: string) => void }) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      list: editor.isActive("bulletList") || editor.isActive("orderedList"),
      numbered: editor.isActive("orderedList"),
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
      <Tip label="Bold" shortcut={`${key}B`}>
        <button
          type="button"
          className={tool}
          aria-pressed={state.bold}
          aria-label="Bold"
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <TextB size={14} weight="bold" aria-hidden />
        </button>
      </Tip>
      <Tip label="Italic" shortcut={`${key}I`}>
        <button
          type="button"
          className={tool}
          aria-pressed={state.italic}
          aria-label="Italic"
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <TextItalic size={14} aria-hidden />
        </button>
      </Tip>
      <span aria-hidden className="mx-1 h-4 w-px bg-line" />
      <Tip label="List, or start a line with “- ” or “1. ”">
        <button
          type="button"
          className={tool}
          aria-pressed={state.list}
          aria-label="List"
          // One kind of list: they all show the document's style. Pressed inside a numbered one, it ends that list.
          onClick={() =>
            state.numbered
              ? editor.chain().focus().toggleOrderedList().run()
              : editor.chain().focus().toggleBulletList().run()
          }
        >
          <ListBullets size={15} aria-hidden />
        </button>
      </Tip>
      {lists ? <ListStyleMenu lists={lists} /> : null}
      <Tip label="Move out a level" shortcut={mac ? "⇧Tab" : "Shift+Tab"}>
        <button
          type="button"
          className={tool}
          disabled={!state.canOutdent}
          aria-label="Move out a level"
          onClick={() => editor.chain().focus().liftListItem("listItem").run()}
        >
          <TextOutdent size={15} aria-hidden />
        </button>
      </Tip>
      <Tip label="Make it a sub-item" shortcut="Tab">
        <button
          type="button"
          className={tool}
          disabled={!state.canIndent}
          aria-label="Move in a level"
          onClick={() => editor.chain().focus().sinkListItem("listItem").run()}
        >
          <TextIndent size={15} aria-hidden />
        </button>
      </Tip>
      <span aria-hidden className="mx-1 h-4 w-px bg-line" />
      <Tip label="Undo" shortcut={`${key}Z`}>
        <button
          type="button"
          className={tool}
          disabled={!state.canUndo}
          aria-label="Undo"
          onClick={() => editor.chain().focus().undo().run()}
        >
          <ArrowCounterClockwise size={14} aria-hidden />
        </button>
      </Tip>
      <Tip label="Redo" shortcut={`${key}${mac ? "⇧Z" : "Y"}`}>
        <button
          type="button"
          className={tool}
          disabled={!state.canRedo}
          aria-label="Redo"
          onClick={() => editor.chain().focus().redo().run()}
        >
          <ArrowClockwise size={14} aria-hidden />
        </button>
      </Tip>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className="ml-auto inline-flex h-7 items-center gap-1 px-2 text-xs text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            <MagicWand size={14} aria-hidden />
            Tidy up
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            className="z-50 w-72 border border-line-strong bg-surface-raised p-1 text-sm shadow-float animate-fade"
          >
            <HoverGlide items='[role^="menuitem"]'>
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
            </HoverGlide>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}

/** The list style menu: every list in the document (or in the Objectives) changes at once. */
function ListStyleMenu({ lists }: { lists: ListsChoice }) {
  const objectives = lists.scope === "objectives";
  const current = listStyleNames[lists.style];
  const choices: { value: ListStyle | null; sample: string; name: string }[] = [
    ...(objectives ? [{ value: null, sample: "=", name: "Same as the other lists" }] : []),
    ...listStyles.map((style) => ({ value: style, ...listStyleNames[style] })),
  ];
  return (
    <DropdownMenu.Root>
      <Tip label={objectives ? "How the lists in the Objectives look" : "How every list in the document looks"}>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            aria-label={`List style${objectives ? " for the Objectives" : ""}: ${current.name}`}
            className="inline-flex h-7 items-center gap-0.5 px-1.5 font-mono text-[11px] text-ink-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            {current.sample}
            <CaretDown size={10} aria-hidden />
          </button>
        </DropdownMenu.Trigger>
      </Tip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-50 w-64 border border-line-strong bg-surface-raised p-1 text-sm shadow-float animate-fade"
        >
          <HoverGlide items='[role^="menuitem"]'>
            <DropdownMenu.Label className="px-2.5 pt-1.5 pb-1 text-xs leading-snug text-ink-muted">
              {objectives
                ? "Lists in the Objectives. They can differ from the rest of the document."
                : lists.picked
                  ? "Every list in the document looks like this, whatever it was typed as."
                  : "Every list follows your first list. Pick one to set it for the whole document."}
            </DropdownMenu.Label>
            {choices.map((choice) => (
              <DropdownMenu.Item
                key={choice.name}
                onSelect={() => lists.onPick(choice.value)}
                className="flex cursor-default items-center gap-2.5 px-2.5 py-1.5 outline-none"
              >
                <span className="w-5 font-mono text-[12px] text-ink-muted">{choice.sample}</span>
                <span className="flex-1 text-[13px] text-ink">{choice.name}</span>
                {choice.value === lists.picked || (choice.value === lists.style && !objectives && !lists.picked) ? (
                  <Check size={13} aria-hidden />
                ) : null}
              </DropdownMenu.Item>
            ))}
          </HoverGlide>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function TidyItem({ title, detail, onSelect }: { title: string; detail: string; onSelect: () => void }) {
  return (
    <DropdownMenu.Item onSelect={onSelect} className={cn("grid cursor-default gap-0.5 px-2.5 py-2 outline-none")}>
      <span className="text-[13px] text-ink">{title}</span>
      <span className="text-xs leading-snug text-ink-muted">{detail}</span>
    </DropdownMenu.Item>
  );
}
