import type { MouseEvent } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useNavigate } from "react-router";
import { useAllNotes, isSecretClosed } from "@/features/notes/api";
import { useBooks } from "@/features/books/api";
import { notePath, resolveNoteParam } from "@/lib/routes";

/**
 * One `@` mention (D108): the note's live title; a click opens it, Ctrl/⌘+click
 * in a new tab. A deleted note shows its stored title faded, marked Deleted; a
 * closed Secret page shows "🔒 Secret page".
 */
export function NoteMentionView({ node }: NodeViewProps) {
  const navigate = useNavigate();
  const { data: allNotes, isPending } = useAllNotes();
  const { data: books = [] } = useBooks();
  const id = String(node.attrs.id ?? "");
  const stored = String(node.attrs.label ?? "") || "Untitled";
  const page = allNotes ? resolveNoteParam(id, allNotes) : undefined;
  const missing = !isPending && !page;
  const closed = page ? isSecretClosed(page) : false;
  const title = closed
    ? "🔒 Secret page"
    : page
      ? page.title.trim() || "Untitled"
      : stored;

  const open = (event: MouseEvent) => {
    if (!page || closed) return;
    event.preventDefault();
    const path = notePath(
      books.find((book) => book.id === page.bookId),
      page,
    );
    if (event.metaKey || event.ctrlKey) {
      window.open(path, "_blank", "noopener");
    } else {
      void navigate(path);
    }
  };

  return (
    <NodeViewWrapper
      as="span"
      className="note-mention"
      data-missing={missing ? "" : undefined}
      contentEditable={false}
    >
      <a
        href={page && !closed ? "#" : undefined}
        role="link"
        aria-disabled={missing || closed}
        title={missing ? "This page was deleted" : `Open ${title}`}
        onClick={open}
        className="note-mention-link"
      >
        @{title}
      </a>
      {missing && <span className="note-mention-badge">Deleted</span>}
    </NodeViewWrapper>
  );
}
