import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import {
  BACKUP_APP,
  BACKUP_SCHEMA_VERSION,
  backupNoteKeys,
  parseBackup,
  restoreBackup,
  toBackupNote,
} from "@/features/data/backup";
import { emptyTrash } from "@/features/notes/api";
import type { Note } from "@/features/notes/types";
import {
  listDeletedNotes,
  putDeletedNotes,
  removeDeletedNote,
  type DeletedNote,
} from "@/lib/db";

/**
 * Deleting forever, safely (D126): the notes leave the Trash list at once, an
 * Undo toast waits `UNDO_MS`, then each note is copied to this device
 * (`deletedNotes`, 30 days) before its document is deleted. Closing the tab
 * during the wait deletes nothing.
 */

const UNDO_MS = 8000;

let pending: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function setPending(next: ReadonlySet<string>) {
  pending = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Notes waiting to be deleted forever: hidden from Trash until Undo. */
export function usePendingForeverDeletes() {
  return useSyncExternalStore(subscribe, () => pending);
}

const DELETED_CHANGED = "minotely:deleted-notes-changed";

/** Tells the "Deleted forever" list to read again. */
export function onDeletedNotesChanged(listener: () => void) {
  window.addEventListener(DELETED_CHANGED, listener);
  return () => window.removeEventListener(DELETED_CHANGED, listener);
}

const changed = () => window.dispatchEvent(new Event(DELETED_CHANGED));

const pages = (count: number) => `${count} ${count === 1 ? "page" : "pages"}`;

/** Copies the notes to this device, then deletes their documents (D126). */
async function deleteNow(uid: string, notes: Note[]) {
  const now = Date.now();
  await putDeletedNotes(
    notes.map((note): DeletedNote => ({
      noteId: note.id,
      uid,
      title: note.secret ? "Secret page" : note.title.trim() || "Untitled",
      bookId: note.bookId,
      deletedAt: now,
      backup: JSON.stringify(toBackupNote(note)),
    })),
  );
  changed();
  try {
    await emptyTrash(
      uid,
      notes.map((note) => note.id),
    );
  } catch (error) {
    // Still in Trash: no copy, so nothing comes back twice.
    await Promise.all(notes.map((note) => removeDeletedNote(note.id)));
    changed();
    throw error;
  }
}

/** Deletes Trash notes forever after an Undo window. */
export function deleteForeverLater(uid: string, notes: Note[]) {
  const ids = notes.map((note) => note.id).filter((id) => !pending.has(id));
  if (ids.length === 0) return;
  const chosen = notes.filter((note) => ids.includes(note.id));
  setPending(new Set([...pending, ...ids]));
  const release = () =>
    setPending(new Set([...pending].filter((id) => !ids.includes(id))));

  let undone = false;
  const timer = window.setTimeout(() => {
    if (undone) return;
    deleteNow(uid, chosen)
      .catch((error: unknown) => {
        console.error("Delete forever failed", error);
        toast.error("Could not delete. The pages are still in Trash.");
      })
      .finally(release);
  }, UNDO_MS);

  toast(`Deleting ${pages(ids.length)} forever…`, {
    description: "A copy stays on this device for 30 days.",
    duration: UNDO_MS,
    action: {
      label: "Undo",
      onClick: () => {
        undone = true;
        window.clearTimeout(timer);
        release();
      },
    },
  });
}

/**
 * Brings a note deleted forever back from this device's copy, into its book
 * when it still exists, else into `fallbackBookId`. It comes back as a page,
 * not in Trash, at the top level when its parent is gone.
 */
export async function restoreDeletedNote(
  uid: string,
  entry: DeletedNote,
  bookIds: ReadonlySet<string>,
  fallbackBookId: string | null,
) {
  const bookId = bookIds.has(entry.bookId) ? entry.bookId : fallbackBookId;
  if (!bookId) throw new Error("No book to restore into.");
  const note = { ...(JSON.parse(entry.backup) as Record<string, unknown>) };
  delete note.deletedAt;
  const { backup } = parseBackup(
    JSON.stringify({
      app: BACKUP_APP,
      version: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      books: [],
      notes: [note],
    }),
  );
  const result = await restoreBackup(uid, backup, {
    selectedNoteKeys: new Set(backupNoteKeys(backup.notes)),
    selectedBookIds: new Set(),
    destination: { mode: "existing", bookId },
    conflict: "copy",
    restoreVersions: false,
    restoreCustomStatuses: false,
  });
  if (result.notesCreated + result.notesOverwritten === 0) {
    throw new Error(result.errors[0] ?? "The page could not be restored.");
  }
  await removeDeletedNote(entry.noteId);
  changed();
  return bookId;
}

export { listDeletedNotes, removeDeletedNote };
