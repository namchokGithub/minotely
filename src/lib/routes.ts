import type { Book } from "@/features/books/types";
import type { Note } from "@/features/notes/types";
import { buildSegment, extractPublicId, slugifyTitle } from "./slug";

type BookRef = Pick<Book, "id" | "name" | "publicId">;
type NoteRef = Pick<Note, "id" | "bookId" | "title" | "publicId" | "secret">;

/** Canonical URL segment for a book (`{slug}-{publicId}`). */
export function bookSegment(book: BookRef): string {
  const slug = slugifyTitle(book.name, "book");
  return buildSegment(slug, book.publicId, book.id);
}

/**
 * Canonical URL segment for a note (`{slug}-{publicId}`).
 * Secret pages NEVER expose their title in the URL (even when unlocked).
 */
export function noteSegment(note: NoteRef): string {
  const slug = note.secret ? "secret" : slugifyTitle(note.title, "untitled");
  return buildSegment(slug, note.publicId, note.id);
}

/** Canonical path for a book. Accepts a Book object or a raw id fallback. */
export function bookPath(book: BookRef | string): string {
  if (typeof book === "string") return `/books/${encodeURIComponent(book)}`;
  return `/books/${encodeURIComponent(bookSegment(book))}`;
}

/** Canonical path for a note inside its book. */
export function notePath(
  book: BookRef | string | undefined,
  note: NoteRef | string,
): string {
  const bookPart =
    typeof book === "string"
      ? book
      : book
        ? bookSegment(book)
        : typeof note === "string"
          ? ""
          : note.bookId;
  const notePart = typeof note === "string" ? note : noteSegment(note);
  return `/books/${encodeURIComponent(bookPart)}/notes/${encodeURIComponent(notePart)}`;
}

/**
 * Resolves a URL book segment (legacy `docId`, `{slug}-{docId}`, or
 * `{slug}-{publicId}`) to the matching Book, or undefined when not found.
 */
export function resolveBookParam(
  param: string | undefined,
  books: Book[],
): Book | undefined {
  if (!param) return undefined;
  // 1. Exact Firestore docId match (legacy URLs).
  const byDocId = books.find((b) => b.id === param);
  if (byDocId) return byDocId;
  // 2. Trailing publicId match (`{slug}-{publicId}` or `{publicId}`).
  const pid = extractPublicId(param);
  if (pid) {
    const byPublicId = books.find((b) => b.publicId === pid);
    if (byPublicId) return byPublicId;
  }
  // 3. Fallback `{slug}-{docId}` (before backfill finished).
  const dash = param.lastIndexOf("-");
  if (dash > 0) {
    const tail = param.slice(dash + 1);
    const byTailDocId = books.find((b) => b.id === tail);
    if (byTailDocId) return byTailDocId;
  }
  return undefined;
}

/**
 * Resolves a URL note segment (legacy `docId`, `{slug}-{docId}`, or
 * `{slug}-{publicId}`) to the matching Note, or undefined when not found.
 */
export function resolveNoteParam(
  param: string | undefined,
  notes: Note[],
): Note | undefined {
  if (!param) return undefined;
  const byDocId = notes.find((n) => n.id === param);
  if (byDocId) return byDocId;
  const pid = extractPublicId(param);
  if (pid) {
    const byPublicId = notes.find((n) => n.publicId === pid);
    if (byPublicId) return byPublicId;
  }
  const dash = param.lastIndexOf("-");
  if (dash > 0) {
    const tail = param.slice(dash + 1);
    const byTailDocId = notes.find((n) => n.id === tail);
    if (byTailDocId) return byTailDocId;
  }
  return undefined;
}
