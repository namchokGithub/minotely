import { mergeAttributes, Node } from "@tiptap/core";
import {
  ReactNodeViewRenderer,
  type Editor,
  type JSONContent,
} from "@tiptap/react";
import { NoteEmbedView } from "./note-embed-view";

/**
 * Embedded note (D125): another note, or one block of it, shown read only and
 * live inside this note. Stores only the note id, the block id and a title
 * snapshot (Markdown, shared pages); the content is never copied in, so it is
 * not part of this note's search text, statistics or Markdown.
 */

export type NoteEmbedAttrs = {
  noteId: string | null;
  blockId: string | null;
  title: string;
};

/** Asks the note editor to pick a page to embed (D125); sent on the editor's DOM. */
export const NOTE_EMBED_EVENT = "minotely:note-embed";

export function requestNoteEmbed(editor: Editor) {
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return;
    editor.view.dom.dispatchEvent(
      new CustomEvent(NOTE_EMBED_EVENT, { bubbles: true }),
    );
  });
}

/** Puts an embed on the caret's line (replacing it when empty) or after it. */
export function insertNoteEmbed(editor: Editor, attrs: NoteEmbedAttrs) {
  const { $from } = editor.state.selection;
  const node = { type: "noteEmbed", attrs };
  const line = $from.depth > 0 ? $from.node($from.depth) : null;
  if (line?.isTextblock && line.content.size === 0 && $from.depth === 1) {
    return editor
      .chain()
      .focus()
      .insertContentAt({ from: $from.before(), to: $from.after() }, node)
      .run();
  }
  // After the top-level block holding the caret.
  const after =
    $from.depth > 0 ? $from.after(1) : editor.state.doc.content.size;
  return editor.chain().focus().insertContentAt(after, node).run();
}

/** A note link of this app (`…/books/{book}/notes/{note}#block-{id}`): note param and block id. */
export function noteLinkParts(
  href: string,
): { note: string; blockId: string | null } | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (typeof window !== "undefined" && url.origin !== window.location.origin) {
    return null;
  }
  const note = /\/books\/[^/]+\/notes\/([^/?#]+)/.exec(url.pathname)?.[1];
  if (!note) return null;
  const block = /^#block-([\w-]+)$/.exec(url.hash)?.[1] ?? null;
  return { note: decodeURIComponent(note), blockId: block };
}

const ITEMS = new Set(["listItem", "taskItem"]);

const levelOf = (node: JSONContent) =>
  node.type === "heading"
    ? Number(node.attrs?.level) || 1
    : node.type === "details"
      ? Number(node.attrs?.heading) || 0
      : 0;

/**
 * The part of a note an embed shows: the block with `blockId` and what belongs
 * to it (a list line with its sub-lines, a heading with its section, D120), or
 * null when it is gone. Without a block id: the whole note.
 */
export function embeddedPart(
  doc: JSONContent,
  blockId: string | null,
): JSONContent | null {
  if (!blockId) return doc;
  let found: JSONContent[] | null = null;
  const visit = (node: JSONContent, parent: JSONContent | null) => {
    const children = node.content ?? [];
    for (let i = 0; i < children.length && !found; i++) {
      const child = children[i];
      if (child.attrs?.id === blockId) {
        // A list line's id is on its first paragraph: take the whole item.
        if (node.type && ITEMS.has(node.type) && i === 0 && parent?.type) {
          // In its own list, so its bullet, number or checkbox shows.
          found = [{ type: parent.type, attrs: parent.attrs, content: [node] }];
        } else if (levelOf(child) > 0 && child.type === "heading") {
          const section = [child];
          const level = levelOf(child);
          for (let j = i + 1; j < children.length; j++) {
            const next = levelOf(children[j]);
            if (next && next <= level) break;
            section.push(children[j]);
          }
          found = section;
        } else {
          found = [child];
        }
        return;
      }
      visit(child, node);
    }
  };
  visit(doc, null);
  if (!found) return null;
  return { type: "doc", content: found };
}

export const NoteEmbed = Node.create({
  name: "noteEmbed",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      noteId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-note-id"),
        renderHTML: (attrs) =>
          attrs.noteId ? { "data-note-id": attrs.noteId } : {},
      },
      blockId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-block-id"),
        renderHTML: (attrs) =>
          attrs.blockId ? { "data-block-id": attrs.blockId } : {},
      },
      title: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-title") ?? "",
        renderHTML: (attrs) => ({ "data-title": attrs.title }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-note-embed]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-note-embed": "" }),
      `Embedded page: ${String(node.attrs.title || "Untitled")}`,
    ];
  },

  // The embedded text belongs to the other note: none of it counts here.
  renderText: () => "",

  // Obsidian's embed syntax; Markdown brings it back as text.
  renderMarkdown: (node) =>
    `![[${String(node.attrs?.title || "Untitled").replace(/[[\]]/g, "")}]]`,

  addNodeView() {
    return ReactNodeViewRenderer(NoteEmbedView, {
      // The embedded page is its own read-only editor: its clicks and
      // selection stay inside it.
      stopEvent: () => true,
    });
  },
});
