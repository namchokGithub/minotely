import { Node, mergeAttributes, type Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  Plugin,
  PluginKey,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/**
 * Footnotes (D123): where a word came from. An inline atom after the word
 * (`Xmen¹`), stored in the note content like a mention (D108): a web page
 * (`href`), another note (`noteId`, title snapshot in `label`) or free text
 * (`label`). Numbers follow the order in the page and are drawn, not stored.
 */

export type FootnoteKind = "url" | "note" | "text";

export type FootnoteAttrs = {
  kind: FootnoteKind;
  href: string | null;
  noteId: string | null;
  label: string;
};

export type FootnoteEntry = {
  pos: number;
  n: number;
  attrs: FootnoteAttrs;
};

/** A click on a footnote number in an editor: sent on the editor's DOM. */
export const FOOTNOTE_EVENT = "minotely:footnote";
export type FootnoteEventDetail = { pos: number; attrs: FootnoteAttrs };

const KINDS = new Set<FootnoteKind>(["url", "note", "text"]);

export function footnoteAttrs(node: PMNode): FootnoteAttrs {
  const kind = node.attrs.kind as FootnoteKind;
  const text = (value: unknown) =>
    typeof value === "string" && value ? value : null;
  return {
    kind: KINDS.has(kind) ? kind : "text",
    href: text(node.attrs.href),
    noteId: text(node.attrs.noteId),
    label: typeof node.attrs.label === "string" ? node.attrs.label : "",
  };
}

/** One line for the source: the page title, the URL, or the text. */
export function footnoteSource(attrs: FootnoteAttrs): string {
  if (attrs.kind === "url") return attrs.label || attrs.href || "";
  if (attrs.kind === "note") return attrs.label || "Untitled";
  return attrs.label;
}

type FootnoteState = {
  entries: readonly FootnoteEntry[];
  decorations: DecorationSet;
};

export const footnoteKey = new PluginKey<FootnoteState>("footnote");

const EMPTY: FootnoteState = { entries: [], decorations: DecorationSet.empty };

function collect(doc: PMNode): FootnoteState {
  const entries: FootnoteEntry[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "footnote") {
      entries.push({ pos, n: entries.length + 1, attrs: footnoteAttrs(node) });
    }
  });
  if (entries.length === 0) return EMPTY;
  return {
    entries,
    decorations: DecorationSet.create(
      doc,
      entries.map(({ pos, n }) =>
        Decoration.node(pos, pos + 1, { "data-n": String(n) }),
      ),
    ),
  };
}

/** Whether a step of `tr` adds a footnote (pasting, undo, typing nothing else). */
function addsFootnote(tr: Transaction) {
  return tr.steps.some((step) => {
    const slice = (step as { slice?: { content: PMNode["content"] } }).slice;
    let found = false;
    slice?.content.descendants((node) => {
      if (node.type.name === "footnote") found = true;
      return !found;
    });
    return found;
  });
}

/** The footnotes of a page in order, with their numbers. */
export function footnoteEntries(state: EditorState): readonly FootnoteEntry[] {
  return footnoteKey.getState(state)?.entries ?? [];
}

/** Asks the note editor to add a footnote after the selection; its dialog picks the source. */
export function requestFootnote(editor: Editor) {
  const detail: FootnoteEventDetail = {
    pos: -1,
    attrs: { kind: "text", href: null, noteId: null, label: "" },
  };
  // After a menu that asked for it has closed and handed focus back.
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return;
    editor.view.dom.dispatchEvent(
      new CustomEvent(FOOTNOTE_EVENT, { detail, bubbles: true }),
    );
  });
}

/** Adds a footnote after the selection (the word it is for); the caret goes after it. */
export function insertFootnote(editor: Editor, attrs: FootnoteAttrs) {
  const { to } = editor.state.selection;
  return editor
    .chain()
    .focus()
    .insertContentAt(to, { type: "footnote", attrs })
    .run();
}

export function updateFootnote(
  editor: Editor,
  pos: number,
  attrs: FootnoteAttrs,
) {
  const node = editor.state.doc.nodeAt(pos);
  if (node?.type.name !== "footnote") return false;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, attrs));
  return true;
}

export function removeFootnote(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos);
  if (node?.type.name !== "footnote") return false;
  editor.view.dispatch(editor.state.tr.delete(pos, pos + node.nodeSize));
  return true;
}

/** The text just before a footnote in its line: the word it belongs to. */
export function footnoteContext(state: EditorState, pos: number, length = 32) {
  const $pos = state.doc.resolve(pos);
  const before = $pos.parent
    .textBetween(0, $pos.parentOffset, undefined, " ")
    .replace(/\s+/g, " ")
    .trimEnd();
  return before.length > length ? `…${before.slice(-length)}` : before;
}

export const Footnote = Node.create({
  name: "footnote",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      kind: {
        default: "text",
        parseHTML: (el) => el.getAttribute("data-kind") ?? "text",
        renderHTML: (attrs) => ({ "data-kind": attrs.kind }),
      },
      href: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-href"),
        renderHTML: (attrs) => (attrs.href ? { "data-href": attrs.href } : {}),
      },
      noteId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-note-id"),
        renderHTML: (attrs) =>
          attrs.noteId ? { "data-note-id": attrs.noteId } : {},
      },
      label: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-label") ?? "",
        renderHTML: (attrs) => ({ "data-label": attrs.label }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "sup[data-footnote]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "sup",
      mergeAttributes(HTMLAttributes, {
        "data-footnote": "",
        class: "footnote-ref",
        title: footnoteSource(footnoteAttrs(node)),
      }),
    ];
  },

  // Not part of the text (search, statistics, copy as text).
  renderText: () => "",

  addProseMirrorPlugins() {
    return [
      new Plugin<FootnoteState>({
        key: footnoteKey,
        state: {
          init: (_config, state) => collect(state.doc),
          apply: (tr, prev) => {
            if (!tr.docChanged) return prev;
            // Typing in a page without footnotes stays cheap.
            if (prev.entries.length === 0 && !addsFootnote(tr)) return prev;
            return collect(tr.doc);
          },
        },
        props: {
          decorations: (state) => footnoteKey.getState(state)?.decorations,
          handleClickOn: (view, _pos, node, nodePos, event) => {
            if (node.type.name !== "footnote") return false;
            const attrs = footnoteAttrs(node);
            // Read only, or Ctrl/⌘+click: open a web source right here.
            if (
              attrs.kind === "url" &&
              attrs.href &&
              (!view.editable || event.metaKey || event.ctrlKey)
            ) {
              window.open(attrs.href, "_blank", "noopener,noreferrer");
              return true;
            }
            const detail: FootnoteEventDetail = { pos: nodePos, attrs };
            view.dom.dispatchEvent(
              new CustomEvent(FOOTNOTE_EVENT, { detail, bubbles: true }),
            );
            return true;
          },
        },
      }),
    ];
  },
});
