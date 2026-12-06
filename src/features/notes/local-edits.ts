import { useEffect, useSyncExternalStore } from "react";
import { listDrafts } from "@/lib/db";
import {
  isVaultUnlocked,
  subscribeVault,
} from "@/features/vault/vault-session";
import type { Note } from "./types";

/**
 * Edits saved on this device but not synced yet (D60). A note's `updatedAt`
 * and title in Firestore change only when Auto Save syncs (D32: 30 s to 5 min
 * later), so lists sorted by Updated would lag. Lists show this device's
 * latest edit time and title until the sync lands.
 */
type LocalEdit = { title: string; updatedAt: number };

let edits = new Map<string, LocalEdit>();
const listeners = new Set<() => void>();
let loadedFor: string | null = null;

function publish(next: Map<string, LocalEdit>) {
  edits = next;
  for (const listener of listeners) listener();
}

/** Auto Save: a change was kept on this device. */
export function setLocalEdit(noteId: string, title: string) {
  const next = new Map(edits);
  next.set(noteId, { title, updatedAt: Date.now() });
  publish(next);
}

/** Auto Save: Firestore has the latest change, or it was dropped. */
export function clearLocalEdit(noteId: string) {
  if (!edits.has(noteId)) return;
  const next = new Map(edits);
  next.delete(noteId);
  publish(next);
}

/** Clears all cached local edit titles (on sign-out, account switch, or vault lock). */
export function clearAllLocalEdits() {
  loadedFor = null;
  if (edits.size === 0) return;
  publish(new Map());
}

// Drop cached titles when Secret pages lock so no decrypted Secret title remains in memory.
subscribeVault(() => {
  if (!isVaultUnlocked() && edits.size > 0) {
    publish(new Map());
  }
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The local edits, starting with drafts left from an earlier visit on this device. */
export function useLocalEdits(uid: string) {
  useEffect(() => {
    if (loadedFor === uid) return;
    loadedFor = uid;
    listDrafts(uid)
      .then((drafts) => {
        if (loadedFor !== uid) return;
        const next = new Map<string, LocalEdit>();
        for (const draft of drafts) {
          next.set(draft.noteId, {
            title: draft.title,
            updatedAt: draft.updatedAt,
          });
        }
        publish(next);
      })
      .catch((error: unknown) =>
        console.error("Reading local drafts failed", error),
      );
  }, [uid]);
  return useSyncExternalStore(subscribe, () => edits);
}

/** Notes with this device's newer, unsynced title and edit time applied. */
export function withLocalEdits(
  notes: Note[],
  local: Map<string, LocalEdit>,
): Note[] {
  if (local.size === 0) return notes;
  return notes.map((note) => {
    const edit = local.get(note.id);
    if (!edit || edit.updatedAt <= note.updatedAt.getTime()) return note;
    // A locked Secret page keeps its placeholder title (D72).
    if (note.secret && note.secret.status !== "open") {
      return { ...note, updatedAt: new Date(edit.updatedAt) };
    }
    return { ...note, title: edit.title, updatedAt: new Date(edit.updatedAt) };
  });
}
