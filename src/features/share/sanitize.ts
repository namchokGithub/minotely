import type { JSONContent } from "@tiptap/core";
import { EMPTY_SHARED_DOC } from "./types";

const INTERNAL_NOTE_LINK_RE =
  /^(?:https?:\/\/[^/\s]+)?\/books\/[^/\s]+(?:\/notes\/[^/\s]+)?(?:[?#].*)?$/i;

function isInternalAppLink(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/books/")) return true;
  if (typeof window !== "undefined") {
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (
        parsed.origin === window.location.origin &&
        parsed.pathname.startsWith("/books/")
      ) {
        return true;
      }
    } catch {
      return INTERNAL_NOTE_LINK_RE.test(trimmed);
    }
  }
  return INTERNAL_NOTE_LINK_RE.test(trimmed);
}

function sanitizeNode(node: JSONContent): JSONContent | null {
  const type = node.type ?? "";

  // Never expose hidden comments or sub-page references on shared pages.
  if (type === "htmlComment" || type === "pageLink") {
    return null;
  }

  // `@` mentions (D108) point at private pages: plain text with the stored title.
  if (type === "mention") {
    const label =
      typeof node.attrs?.label === "string" && node.attrs.label
        ? node.attrs.label
        : "Untitled";
    return { type: "text", text: `@${label}`, marks: node.marks };
  }

  // Embedded pages (D125) are private: the shared page only says one is there.
  if (type === "noteEmbed") {
    return {
      type: "noteEmbed",
      attrs: { noteId: null, blockId: null, title: "" },
    };
  }

  // A footnote to a page (D123) keeps its title as text, never the note id.
  if (type === "footnote" && node.attrs?.kind === "note") {
    return {
      type: "footnote",
      attrs: {
        kind: "text",
        href: null,
        noteId: null,
        label: typeof node.attrs.label === "string" ? node.attrs.label : "",
      },
    };
  }

  // Skip images still uploading or without a safe https URL.
  if (type === "image" || type === "inlineImage") {
    const src = typeof node.attrs?.src === "string" ? node.attrs.src : "";
    if (!src || node.attrs?.uploadId != null) return null;
    if (!/^https?:\/\//i.test(src) && !/^data:image\//i.test(src)) return null;
  }

  const next: JSONContent = { ...node };

  // Strip internal block ids (UniqueID) and upload metadata.
  if (next.attrs) {
    const cleaned = { ...next.attrs };
    delete cleaned.id;
    delete cleaned.uploadId;
    next.attrs = Object.keys(cleaned).length > 0 ? cleaned : undefined;
  }

  // Strip internal book/note links while keeping their visible text.
  if (next.marks?.length) {
    const keptMarks = next.marks.filter((mark) => {
      if (mark.type !== "link") return true;
      const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
      return !isInternalAppLink(href);
    });
    next.marks = keptMarks.length > 0 ? keptMarks : undefined;
  }

  if (next.content) {
    const children: JSONContent[] = [];
    for (const child of next.content) {
      const sanitized = sanitizeNode(child);
      if (sanitized) children.push(sanitized);
    }
    // A column left empty after stripping sub-page/comment nodes keeps an empty paragraph
    // so ProseMirror's column schema stays valid.
    if (type === "column" && children.length === 0) {
      children.push({ type: "paragraph" });
    }
    // Drop a columns row if every column became empty.
    if (
      type === "columns" &&
      children.every(
        (c) =>
          c.type === "column" &&
          (!c.content ||
            (c.content.length === 1 &&
              c.content[0].type === "paragraph" &&
              !c.content[0].content?.length)),
      )
    ) {
      return null;
    }
    next.content = children;
  }

  return next;
}

/**
 * Strips private/internal data from a Tiptap JSON string before publishing to
 * `sharedNotes/{shareToken}`: hidden comments, sub-page `pageLink` nodes, `@` mentions (as text),
 * embedded pages (only a "private page" box), note ids in footnotes, block `id`s, internal
 * `/books/...` links, and in-flight upload placeholders.
 */
export function sanitizeContentForShare(contentJson: string): string {
  if (!contentJson) return EMPTY_SHARED_DOC;
  try {
    const parsed = JSON.parse(contentJson) as JSONContent;
    if (!parsed || parsed.type !== "doc") return EMPTY_SHARED_DOC;
    const sanitized = sanitizeNode(parsed);
    if (!sanitized || sanitized.type !== "doc") return EMPTY_SHARED_DOC;
    return JSON.stringify(sanitized);
  } catch {
    return EMPTY_SHARED_DOC;
  }
}
