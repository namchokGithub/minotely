import { useMatch } from "react-router";
import { useBooks } from "@/features/books/api";
import { useAllNotes } from "@/features/notes/api";
import { resolveBookParam, resolveNoteParam } from "@/lib/routes";

function safeDecode(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Resolves the URL's book and note segments (human-readable `{slug}-{publicId}`
 * or legacy Firestore `docId`, D93) to internal Firestore document ids.
 * Also handles moved notes: if the note exists in another book, `bookId`
 * resolves to the note's real book while `useCanonicalUrl` redirects the URL.
 */
export function useRouteIds() {
  const noteMatch = useMatch("/books/:bookId/notes/:noteId");
  const bookMatch = useMatch("/books/:bookId");
  const trashMatch = useMatch("/trash");
  const starredMatch = useMatch("/starred");
  const notesHomeMatch = useMatch("/notes");
  const settingsMatch = useMatch("/settings");

  const { data: books = [] } = useBooks();
  const { data: allNotes = [] } = useAllNotes();

  const rawBook = safeDecode(
    noteMatch?.params.bookId ?? bookMatch?.params.bookId,
  );
  const rawNote = safeDecode(noteMatch?.params.noteId);

  const resolvedNote = resolveNoteParam(rawNote, allNotes);
  const resolvedBook =
    (resolvedNote
      ? books.find((b) => b.id === resolvedNote.bookId)
      : undefined) ?? resolveBookParam(rawBook, books);

  return {
    bookId: resolvedBook?.id ?? rawBook,
    noteId: resolvedNote?.id ?? rawNote,
    book: resolvedBook,
    note: resolvedNote,
    isTrash: Boolean(trashMatch),
    /** Starred notes from every book (D88). */
    isStarred: Boolean(starredMatch),
    /** Mobile Notes tab with no book chosen yet (D30). */
    isNotesHome: Boolean(notesHomeMatch),
    /** Mobile-only Settings screen (D30). */
    isSettings: Boolean(settingsMatch),
  };
}
