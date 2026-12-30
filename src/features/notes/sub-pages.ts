import { useNavigate } from "react-router";
import { toast } from "sonner";
import { allowAction, CREATE_GAP_MS } from "@/lib/action-gate";
import { useUid } from "@/features/auth/auth-context";
import { useUiStore } from "@/stores/ui-store";
import {
  addPageLine,
  createSubPage,
  isSecretClosed,
  moveBranch,
  removePageLines,
  setNoteParent,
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

type PageLineChild = Pick<Note, "id" | "bookId" | "title"> & {
  secret?: Note["secret"];
};

/** A Page line for `child` at the end of `parent` (D50), unless it has one; the open editor adds it if it is open. */
export function linkFromParent(
  uid: string,
  parent: Note,
  child: PageLineChild,
) {
  if (
    parent.isLocked ||
    isSecretClosed(parent) ||
    requestPageLink(parent.id, child.id)
  ) {
    return Promise.resolve();
  }
  return addPageLine(uid, parent.id, child);
}

/** Removes the Page lines for `childId` from its former parent (D50); the open editor does it if it is open. */
export function unlinkFromParent(uid: string, parent: Note, childId: string) {
  if (
    parent.isLocked ||
    isSecretClosed(parent) ||
    requestPageLink(parent.id, childId, "remove")
  ) {
    return Promise.resolve();
  }
  return removePageLines(uid, parent.id, childId);
}

/**
 * Makes `note` a sub-page of `parent`, or a top-level page with null (D49), and
 * moves its Page line along (D50): out of the former parent, into the new one.
 * A parent in another book takes the page there with its sub-pages. The tree
 * change is written first; a Page line that could not follow is reported, and
 * the page stays moved.
 */
export function moveIntoParent(
  uid: string,
  note: Note,
  parent: Note | null,
  allNotes: Note[],
) {
  const former = note.parentId
    ? allNotes.find((n) => n.id === note.parentId)
    : undefined;
  const write =
    parent && parent.bookId !== note.bookId
      ? moveBranch(uid, note, parent.bookId, allNotes, parent.id)
      : (parent?.id ?? null) === (note.parentId ?? null)
        ? Promise.resolve()
        : setNoteParent(uid, note.id, parent?.id ?? null);
  return write.then(() =>
    Promise.all([
      former && former.id !== parent?.id
        ? unlinkFromParent(uid, former, note.id)
        : undefined,
      parent
        ? linkFromParent(uid, parent, { ...note, bookId: parent.bookId })
        : undefined,
    ]).catch((error: unknown) => {
      console.error("Moving the Page line failed", error);
      toast.error(
        "Moved, but its Page line could not be updated in the pages it left or joined.",
      );
    }),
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
        if (linkedInEditor) return;
        return linkFromParent(uid, parent, {
          id,
          bookId: parent.bookId,
          title: "",
        });
      })
      .catch(parentWriteFailed("Add sub-page"));
    if (collapsedNotes.includes(parent.id)) toggleNoteCollapsed(parent.id);
    void navigate(`/books/${parent.bookId}/notes/${id}`);
  };
}
