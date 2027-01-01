import { Link } from "react-router";
import { useBooks } from "@/features/books/api";
import { pageFamily, pathOf } from "@/features/notes/tree";
import type { Note } from "@/features/notes/types";
import { NoteIconView } from "@/features/notes/note-icon-view";
import { notePath } from "@/lib/routes";

const titleOf = (note: Note) => note.title.trim() || "Untitled";

function PageLink({ note }: { note: Note }) {
  const { data: books = [] } = useBooks();
  const book = books.find((b) => b.id === note.bookId);
  return (
    <Link
      to={notePath(book, note)}
      className="inline-flex min-w-0 items-center gap-1 rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <NoteIconView icon={note.icon} />
      <span className="truncate">{titleOf(note)}</span>
    </Link>
  );
}

/**
 * Ancestors of a sub-page above its title (D49); nothing for a top-level note.
 * Omits the parent already shown as the first tab in `PageTabs`, preventing a
 * duplicate parent label and vertical layout shift when switching tabs.
 */
export function PageBreadcrumb({ note, notes }: { note: Note; notes: Note[] }) {
  const family = pageFamily(note.id, notes, "custom");
  const path = pathOf(note.id, notes).filter(
    (ancestor) => ancestor.id !== family?.parent.id,
  );
  if (path.length === 0) return null;
  return (
    <nav
      aria-label="Page path"
      className="note-breadcrumb mb-1 flex min-w-0 items-center gap-1 text-sm text-muted-foreground"
    >
      {path.map((ancestor, index) => (
        <span key={ancestor.id} className="flex min-w-0 items-center gap-1">
          {index > 0 && <span aria-hidden="true">/</span>}
          <PageLink note={ancestor} />
        </span>
      ))}
    </nav>
  );
}
