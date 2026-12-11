import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { useUid } from "@/features/auth/auth-context";
import { backfillBookPublicIds, useBooks } from "@/features/books/api";
import { backfillNotePublicIds, useAllNotes } from "@/features/notes/api";
import { isPermissionDenied } from "@/lib/firestore-error";
import { bookPath, notePath } from "@/lib/routes";
import { useRouteIds } from "./use-route-ids";

function normalizePathname(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/**
 * 1. Auto-backfills short `publicId` on existing books/notes in the background
 *    once per session when online (never touching `updatedAt`).
 * 2. Keeps the browser URL aligned with the canonical `{slug}-{publicId}` path
 *    after legacy docId URLs, renames, moves, or secret-page toggles (D93).
 */
export function useCanonicalUrl() {
  const uid = useUid();
  const location = useLocation();
  const navigate = useNavigate();
  const { data: books } = useBooks();
  const { data: allNotes } = useAllNotes();
  const { book, note, noteId } = useRouteIds();

  // Background backfill: runs once per account when online; stops silently on
  // permission-denied (e.g. before firestore.rules are deployed).
  const backfillAttempted = useRef<{ books: boolean; notes: boolean }>({
    books: false,
    notes: false,
  });

  useEffect(() => {
    if (!uid || !books || backfillAttempted.current.books || !navigator.onLine)
      return;
    if (!books.some((b) => !b.publicId)) return;
    backfillAttempted.current.books = true;
    void backfillBookPublicIds(uid, books).catch((error: unknown) => {
      if (!isPermissionDenied(error)) {
        console.error("Backfill book publicIds failed", error);
      }
    });
  }, [uid, books]);

  useEffect(() => {
    if (
      !uid ||
      !allNotes ||
      backfillAttempted.current.notes ||
      !navigator.onLine
    ) {
      return;
    }
    if (!allNotes.some((n) => !n.publicId)) return;
    backfillAttempted.current.notes = true;
    void backfillNotePublicIds(uid, allNotes).catch((error: unknown) => {
      if (!isPermissionDenied(error)) {
        console.error("Backfill note publicIds failed", error);
      }
    });
  }, [uid, allNotes]);

  // Canonical redirect: replace URL whenever slug/publicId/book differs.
  useEffect(() => {
    if (!book) return;
    const canonical =
      noteId && note ? notePath(book, note) : !noteId ? bookPath(book) : null;
    if (!canonical) return;

    if (normalizePathname(location.pathname) === normalizePathname(canonical)) {
      return;
    }

    // Debounce slightly so typing a title does not spam history.replaceState.
    const timer = setTimeout(() => {
      navigate(`${canonical}${location.search}${location.hash}`, {
        replace: true,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [
    book,
    note,
    noteId,
    location.pathname,
    location.search,
    location.hash,
    navigate,
  ]);
}
