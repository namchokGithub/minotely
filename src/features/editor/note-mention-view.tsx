import { useEffect, type MouseEvent } from "react";
import { FileText } from "lucide-react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useNavigate } from "react-router";
import { useAllNotes, isSecretClosed } from "@/features/notes/api";
import { useBooks } from "@/features/books/api";
import { notePath, resolveNoteParam } from "@/lib/routes";
import { NoteIconView } from "@/features/notes/note-icon-view";
import { ghostSuggestKey } from "./ghost-suggest";
import { SECRET_TITLE } from "@/features/vault/secret-notes";

/**
 * One `@` mention (D108): the page's icon and live title; a click opens it,
 * Ctrl/⌘+click in a new tab. A deleted note shows its stored title faded, marked Deleted; a
 * closed Secret page shows "🔒 Secret page".
 */
export function NoteMentionView({ node, editor, getPos }: NodeViewProps) {
  const navigate = useNavigate();
  const { data: allNotes, isPending } = useAllNotes();
  const { data: books = [] } = useBooks();
  const id = String(node.attrs.id ?? "");
  const stored = String(node.attrs.label ?? "") || "Untitled";
  const page = allNotes ? resolveNoteParam(id, allNotes) : undefined;
  const missing = !isPending && !page;
  const closed = page ? isSecretClosed(page) : false;
  const title = closed
    ? SECRET_TITLE
    : page
      ? page.title.trim() || "Untitled"
      : stored;

  // A mention made before its page became secret still stores the old title.
  // Replace it, so the title never stays in this note (search, Markdown, shared
  // pages). Not an edit of this note: saved with its next real change.
  const secret = Boolean(page?.secret);
  useEffect(() => {
    if (!secret || !editor.isEditable) return;
    if (node.attrs.label === SECRET_TITLE) return;
    const pos = getPos();
    if (typeof pos !== "number") return;
    editor.view.dispatch(
      editor.state.tr
        .setNodeMarkup(pos, undefined, {
          ...node.attrs,
          label: SECRET_TITLE,
        })
        .setMeta("addToHistory", false)
        .setMeta(ghostSuggestKey, { dismiss: true }),
    );
  }, [secret, node.attrs, editor, getPos]);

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
        {closed ? (
          <span aria-hidden="true" className="note-mention-icon">
            🔒
          </span>
        ) : page?.icon ? (
          <NoteIconView icon={page.icon} className="note-mention-icon" />
        ) : (
          <FileText aria-hidden="true" className="note-mention-icon" />
        )}
        {title}
      </a>
      {missing && <span className="note-mention-badge">Deleted</span>}
    </NodeViewWrapper>
  );
}
