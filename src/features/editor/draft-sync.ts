import { deleteDraftIfSynced, listDrafts } from "@/lib/db";
import { saveNoteContent } from "@/features/notes/api";
import { clearLocalEdit } from "@/features/notes/local-edits";
import { hasNoteSaver, ifNoteClosed, trackNoteFlush } from "./use-auto-save";

let running: Promise<void> | null = null;

/**
 * Syncs drafts of notes that are not open in this tab (D12, D32): edits made
 * offline and left behind by closing the note reach Firestore on reconnect
 * and at app start, not only when the note is opened again. Each write uses
 * the same check as Auto Save; a draft that conflicts, belongs to a locked
 * Secret page or fails stays, and opening its note handles it as before.
 */
export function syncClosedDrafts(uid: string): Promise<void> {
  if (!navigator.onLine) return Promise.resolve();
  running ??= run(uid).finally(() => {
    running = null;
  });
  return running;
}

async function run(uid: string) {
  const drafts = await listDrafts(uid);
  for (const draft of drafts) {
    if (!navigator.onLine) return;
    if (hasNoteSaver(draft.noteId) || draft.baseContent === undefined) {
      continue;
    }
    const base = { title: draft.baseTitle ?? "", content: draft.baseContent };
    // Skipped while any tab has the note open: that editor syncs it itself.
    const sync = ifNoteClosed(draft.noteId, async () => {
      if (draft.title !== base.title || draft.content !== base.content) {
        await saveNoteContent(uid, draft.noteId, draft, base);
      }
      await deleteDraftIfSynced(draft.noteId, draft);
      clearLocalEdit(draft.noteId);
    }).catch((error: unknown) => {
      console.warn("Draft left for when its note opens", draft.noteId, error);
    });
    trackNoteFlush(draft.noteId, sync);
    await sync;
  }
}
