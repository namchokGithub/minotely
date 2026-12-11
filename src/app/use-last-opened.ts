import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { useUid } from "@/features/auth/auth-context";
import { useBooks } from "@/features/books/api";
import { useAllNotes } from "@/features/notes/api";
import { bookPath, notePath } from "@/lib/routes";
import { useUiStore } from "@/stores/ui-store";

/**
 * Once per page load: did this tab start at "/"? Only then is the last book
 * or page reopened; a direct link, or returning to "/" later (the phone
 * Library), is left alone (D56).
 */
let decided = false;

/**
 * Remembers the open book and page on this device (per account), and when a
 * new tab starts at "/", reopens the last page, or its book when the page is
 * gone, once the books and notes have loaded (D56).
 */
export function useLastOpened(
  bookId: string | undefined,
  noteId: string | undefined,
) {
  const uid = useUid();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const lastOpened = useUiStore((state) => state.lastOpened);
  const setLastOpened = useUiStore((state) => state.setLastOpened);
  const { data: books } = useBooks();
  const { data: notes } = useAllNotes();

  useEffect(() => {
    if (decided) return;
    if (pathname !== "/") {
      decided = true;
      return;
    }
    if (!books || !notes) return;
    decided = true;
    if (!lastOpened || lastOpened.uid !== uid) return;
    const note = lastOpened.noteId
      ? notes.find((n) => n.id === lastOpened.noteId)
      : undefined;
    const book = books.find(
      (b) => b.id === (note ? note.bookId : lastOpened.bookId),
    );
    if (note && book) {
      navigate(notePath(book, note), { replace: true });
    } else if (book) {
      navigate(bookPath(book), { replace: true });
    }
  }, [pathname, books, notes, lastOpened, uid, navigate]);

  useEffect(() => {
    if (bookId) setLastOpened({ uid, bookId, noteId: noteId ?? null });
  }, [uid, bookId, noteId, setLastOpened]);
}
