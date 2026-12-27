import { useMemo, type MouseEvent } from "react";
import { useNavigate } from "react-router";
import { FileText, Link2 } from "lucide-react";
import type { JSONContent } from "@tiptap/react";
import { useAllNotes } from "@/features/notes/api";
import { useBooks } from "@/features/books/api";
import { NoteIconView } from "@/features/notes/note-icon-view";
import type { Note } from "@/features/notes/types";
import { notePath } from "@/lib/routes";
import { parseContent } from "./extensions";

type Backlink = { note: Note; snippet: string };

/**
 * Pages that link to this one with `@` or `[[ ]]` (D114), under the page.
 * Worked out on this device from the notes already loaded: no extra reads.
 * Closed Secret pages have no content here, so they never show.
 */
export function Backlinks({
  noteId,
  title,
}: {
  noteId: string;
  title: string;
}) {
  const navigate = useNavigate();
  const { data: notes } = useAllNotes();
  const { data: books = [] } = useBooks();
  const label = title.trim() || "Untitled";
  const links = useMemo(
    () => (notes ? findBacklinks(noteId, label, notes) : []),
    [notes, noteId, label],
  );
  if (links.length === 0) return null;

  return (
    <section
      aria-label="Backlinks"
      data-backlinks=""
      className="mt-12 border-t border-border/60 pt-4"
    >
      <h2 className="mb-2 flex items-center gap-1.5 px-2 text-xs font-medium text-muted-foreground">
        <Link2 className="size-3.5" aria-hidden />
        Linked from {links.length} {links.length === 1 ? "page" : "pages"}
      </h2>
      <ul className="flex flex-col gap-0.5">
        {links.map(({ note, snippet }) => {
          const book = books.find((item) => item.id === note.bookId);
          const path = notePath(book, note);
          const open = (event: MouseEvent) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            void navigate(path);
          };
          return (
            <li key={note.id}>
              <a
                href={path}
                onClick={open}
                className="block rounded-md px-2 py-1.5 transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
              >
                <span className="flex min-w-0 items-baseline gap-1.5 text-sm font-medium">
                  {note.icon ? (
                    <NoteIconView icon={note.icon} className="shrink-0" />
                  ) : (
                    <FileText
                      aria-hidden="true"
                      className="size-[1em] shrink-0 self-center text-muted-foreground"
                    />
                  )}
                  <span className="truncate">
                    {note.title.trim() || "Untitled"}
                  </span>
                  {book && (
                    <span className="shrink-0 text-xs font-normal text-muted-foreground">
                      {book.name}
                    </span>
                  )}
                </span>
                {snippet && (
                  <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                    {snippet}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Notes with a mention of `noteId`, newest first, each with the text of its first linking block. */
function findBacklinks(noteId: string, label: string, notes: Note[]) {
  const links: Backlink[] = [];
  for (const other of notes) {
    // Cheap check first: only notes that hold the id are parsed.
    if (other.id === noteId || !other.content.includes(noteId)) continue;
    const snippet = linkingText(parseContent(other.content), noteId, label);
    if (snippet !== null) links.push({ note: other, snippet });
  }
  return links.sort(
    (a, b) => b.note.updatedAt.getTime() - a.note.updatedAt.getTime(),
  );
}

/** A mention (D108) or a footnote whose source is the note (D123). */
const isMentionOf = (node: JSONContent, noteId: string) =>
  (node.type === "mention" && node.attrs?.id === noteId) ||
  (node.type === "footnote" &&
    node.attrs?.kind === "note" &&
    node.attrs.noteId === noteId) ||
  (node.type === "noteEmbed" && node.attrs?.noteId === noteId);

/** Text of the first block that mentions `noteId`, or null when none does. */
function linkingText(
  node: JSONContent,
  noteId: string,
  label: string,
): string | null {
  const children = node.content ?? [];
  if (children.some((child) => isMentionOf(child, noteId))) {
    return children
      .map((child) =>
        child.type === "text"
          ? (child.text ?? "")
          : child.type === "mention"
            ? `${isMentionOf(child, noteId) ? label : String(child.attrs?.label ?? "") || "Untitled"}`
            : child.type === "footnote"
              ? ""
              : " ",
      )
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  }
  for (const child of children) {
    const found = linkingText(child, noteId, label);
    if (found !== null) return found;
  }
  return null;
}
