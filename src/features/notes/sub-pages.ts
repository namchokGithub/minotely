import { useNavigate } from "react-router";
import { toast } from "sonner";
import { allowAction, CREATE_GAP_MS } from "@/lib/action-gate";
import { useUid } from "@/features/auth/auth-context";
import { useUiStore } from "@/stores/ui-store";
import {
  appendPageLink,
  createSubPage,
  isSecretClosed,
  useAllNotes,
} from "./api";
import { requestPageLink } from "./page-link-request";
import { BOOK_PAGE_LIMIT_MESSAGE, bookPageRoom } from "./tree";
import type { Note } from "./types";

export const parentWriteFailed = (action: string) => (error: unknown) => {
  console.error(`${action} failed`, error);
  toast.error(
    `Could not ${action.toLowerCase()}. If this keeps happening, the Security Rules may need publishing.`,
  );
};

/** A Page line for `child` at the end of `parent` (D50); the open editor adds it if it is open. */
export function linkFromParent(
  uid: string,
  parent: Note,
  child: Pick<Note, "id" | "bookId" | "title"> & { secret?: Note["secret"] },
) {
  if (
    parent.isLocked ||
    isSecretClosed(parent) ||
    requestPageLink(parent.id, child.id)
  ) {
    return;
  }
  appendPageLink(uid, parent, child).catch((error: unknown) =>
    console.error("Adding the Page line failed", error),
  );
}

/**
 * Adds an empty sub-page under `parent` with a Page line at its end and opens
 * it (D49, D50). Used by the Notes column and the page tabs (D127).
 */
export function useAddSubPage() {
  const uid = useUid();
  const navigate = useNavigate();
  const { data: allNotes = [] } = useAllNotes();
  const collapsedNotes = useUiStore((state) => state.collapsedNotes);
  const toggleNoteCollapsed = useUiStore((state) => state.toggleNoteCollapsed);
  return (parent: Note) => {
    if (bookPageRoom(parent.bookId, allNotes) === 0) {
      toast.error(BOOK_PAGE_LIMIT_MESSAGE);
      return;
    }
    if (!allowAction("create", CREATE_GAP_MS)) return;
    const { id, written } = createSubPage(uid, parent);
    // If the parent is currently open, add the Page line before navigating so
    // unmount flushes both unsynced edits and the new link in one transaction.
    const linkedInEditor =
      !parent.isLocked &&
      !isSecretClosed(parent) &&
      requestPageLink(parent.id, id);
    written
      .then(() => {
        if (!linkedInEditor) {
          linkFromParent(uid, parent, {
            id,
            bookId: parent.bookId,
            title: "",
          });
        }
      })
      .catch(parentWriteFailed("Add sub-page"));
    if (collapsedNotes.includes(parent.id)) toggleNoteCollapsed(parent.id);
    void navigate(`/books/${parent.bookId}/notes/${id}`);
  };
}
