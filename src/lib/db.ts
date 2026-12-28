import Dexie, { type EntityTable } from "dexie";

/** Unsaved note edits kept in the browser until Firestore confirms the write. */
export type NoteDraft = {
  noteId: string;
  uid: string;
  title: string;
  content: string;
  plainText: string;
  updatedAt: number;
  /** Title and content last confirmed in Firestore when this draft was written (D32). Missing in older drafts. */
  baseTitle?: string;
  baseContent?: string;
};

export type VersionKind = "auto" | "manual";

/** A past copy of a note, kept in this browser only (D42). */
export type NoteVersion = {
  id: number;
  noteId: string;
  uid: string;
  title: string;
  /** Tiptap JSON, serialized as a string (D10). */
  content: string;
  kind: VersionKind;
  createdAt: number;
};

/** How often a word or phrase was written, in all notes, on this device (D62). */
export type WordStat = {
  uid: string;
  word: string;
  count: number;
  /** Last time it was written (ms). */
  lastSeen: number;
  /** Book it was last written in. */
  bookId: string;
};

/** Versions kept per note and kind; the oldest is dropped first (D42). */
export const MAX_VERSIONS_PER_KIND = 10;

/**
 * A note deleted forever, kept on this device (D126) so it can come back: its
 * backup entry (`toBackupNote`) as JSON. Secret pages keep only ciphertext.
 */
export type DeletedNote = {
  noteId: string;
  uid: string;
  title: string;
  bookId: string;
  /** When it was deleted forever (ms). */
  deletedAt: number;
  backup: string;
};

/** How long a note deleted forever stays restorable on this device. */
export const DELETED_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

const localDb = new Dexie("minotely") as Dexie & {
  drafts: EntityTable<NoteDraft, "noteId">;
  versions: EntityTable<NoteVersion, "id">;
  wordStats: Dexie.Table<WordStat, [string, string]>;
  deletedNotes: EntityTable<DeletedNote, "noteId">;
};

localDb.version(1).stores({ drafts: "noteId, uid" });
localDb.version(2).stores({
  drafts: "noteId, uid",
  versions: "++id, noteId, uid",
});
localDb.version(3).stores({
  drafts: "noteId, uid",
  versions: "++id, noteId, uid",
  wordStats: "[uid+word], uid",
});
localDb.version(4).stores({
  drafts: "noteId, uid",
  versions: "++id, noteId, uid",
  wordStats: "[uid+word], uid",
  deletedNotes: "noteId, uid, deletedAt",
});

export function getDraft(noteId: string) {
  return localDb.drafts.get(noteId);
}

export function putDraft(draft: NoteDraft) {
  return localDb.drafts.put(draft);
}

/** This user's drafts on this device (D60). */
export function listDrafts(uid: string) {
  return localDb.drafts.where("uid").equals(uid).toArray();
}

export function deleteDraft(noteId: string) {
  return localDb.drafts.delete(noteId);
}

/**
 * Deletes the draft only while it still holds `synced` (title and content).
 * Another tab on the same note may have written its own edits there since;
 * those stay until they are synced too.
 */
export function deleteDraftIfSynced(
  noteId: string,
  synced: Pick<NoteDraft, "title" | "content">,
) {
  return localDb.transaction("rw", localDb.drafts, async () => {
    const draft = await localDb.drafts.get(noteId);
    if (
      draft &&
      draft.title === synced.title &&
      draft.content === synced.content
    ) {
      await localDb.drafts.delete(noteId);
    }
  });
}

/** This user's versions of one note, newest first. */
export async function listVersions(uid: string, noteId: string) {
  const versions = await localDb.versions
    .where("noteId")
    .equals(noteId)
    .filter((version) => version.uid === uid)
    .toArray();
  return versions.sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
}

/** Adds a version, then drops the oldest ones of the same kind beyond the limit. */
export function addVersion(version: Omit<NoteVersion, "id" | "createdAt">) {
  return localDb.transaction("rw", localDb.versions, async () => {
    await localDb.versions.add({ ...version, createdAt: Date.now() });
    const sameKind = (await listVersions(version.uid, version.noteId)).filter(
      (other) => other.kind === version.kind,
    );
    await localDb.versions.bulkDelete(
      sameKind.slice(MAX_VERSIONS_PER_KIND).map((old) => old.id),
    );
  });
}

export function deleteVersions(noteId: string) {
  return localDb.versions.where("noteId").equals(noteId).delete();
}

/** Ids of this user's notes that have versions here but are not in `noteIds`. */
export async function versionNoteIdsExcept(
  uid: string,
  noteIds: Set<string>,
): Promise<string[]> {
  const versions = await localDb.versions.where("uid").equals(uid).toArray();
  return [
    ...new Set(versions.map((v) => v.noteId).filter((id) => !noteIds.has(id))),
  ];
}

/** All versions stored on this device for one user, newest first (manual backup). */
export async function listAllVersions(uid: string): Promise<NoteVersion[]> {
  const versions = await localDb.versions.where("uid").equals(uid).toArray();
  return versions.sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
}

/**
 * Restores versions from a backup into this device's Dexie store.
 * Deduplicates by (noteId, kind, createdAt) and enforces MAX_VERSIONS_PER_KIND.
 */
export async function restoreVersions(
  uid: string,
  entries: Omit<NoteVersion, "id" | "uid">[],
): Promise<number> {
  if (entries.length === 0) return 0;
  let added = 0;
  await localDb.transaction("rw", localDb.versions, async () => {
    const byNote = new Map<string, Omit<NoteVersion, "id" | "uid">[]>();
    for (const entry of entries) {
      const list = byNote.get(entry.noteId) ?? [];
      list.push(entry);
      byNote.set(entry.noteId, list);
    }
    for (const [noteId, items] of byNote) {
      const existing = await listVersions(uid, noteId);
      const seen = new Set(existing.map((v) => `${v.kind}:${v.createdAt}`));
      for (const item of items) {
        const key = `${item.kind}:${item.createdAt}`;
        if (seen.has(key)) continue;
        seen.add(key);
        await localDb.versions.add({ ...item, uid });
        added += 1;
      }
      const after = await listVersions(uid, noteId);
      for (const kind of ["auto", "manual"] as const) {
        const sameKind = after.filter((v) => v.kind === kind);
        if (sameKind.length > MAX_VERSIONS_PER_KIND) {
          await localDb.versions.bulkDelete(
            sameKind.slice(MAX_VERSIONS_PER_KIND).map((old) => old.id),
          );
        }
      }
    }
  });
  return added;
}

/** This user's word counts on this device (D62). */
export function listWordStats(uid: string) {
  return localDb.wordStats.where("uid").equals(uid).toArray();
}

export function getWordStats(uid: string, words: string[]) {
  return localDb.wordStats.bulkGet(words.map((word) => [uid, word]));
}

export function putWordStats(stats: WordStat[]) {
  return localDb.wordStats.bulkPut(stats);
}

export function deleteWordStats(uid: string, words: string[]) {
  return localDb.wordStats.bulkDelete(words.map((word) => [uid, word]));
}

export function clearWordStats(uid: string) {
  return localDb.wordStats.where("uid").equals(uid).delete();
}

export function putDeletedNotes(notes: DeletedNote[]) {
  return localDb.deletedNotes.bulkPut(notes);
}

/** This user's notes deleted forever on this device, newest first; older than 30 days are dropped. */
export async function listDeletedNotes(uid: string): Promise<DeletedNote[]> {
  const cutoff = Date.now() - DELETED_KEEP_MS;
  await localDb.deletedNotes.where("deletedAt").below(cutoff).delete();
  const notes = await localDb.deletedNotes.where("uid").equals(uid).toArray();
  return notes.sort((a, b) => b.deletedAt - a.deletedAt);
}

export function removeDeletedNote(noteId: string) {
  return localDb.deletedNotes.delete(noteId);
}
