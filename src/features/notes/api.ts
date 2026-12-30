import {
  collection,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type UpdateData,
} from "firebase/firestore";
import { useMemo } from "react";
import type { JSONContent } from "@tiptap/core";
import { reportWriteError } from "@/lib/firestore-error";
import { db } from "@/lib/firestore";
import { generatePublicId, isValidPublicId } from "@/lib/slug";
import { deleteDraft, deleteVersions } from "@/lib/db";
import { stopSharingForNotes } from "@/features/share/api";
import { toDate } from "@/lib/firestore-utils";
import { useSnapshotQuery } from "@/lib/use-snapshot-query";
import { useUid } from "@/features/auth/auth-context";
import { toNoteBackground, type NoteBackground } from "./note-background";
import { toNoteCover, type NoteCover } from "./note-cover";
import {
  toNotePriority,
  toNoteStatus,
  type NotePriority,
  type NoteStatus,
} from "./note-properties";
import { toNoteIcon } from "./note-icon";
import { isFontFamily, type FontFamily } from "@/features/settings/fonts";
import { excludeFromWords } from "@/features/editor/word-stats";
import { descendantsOf } from "./tree";
import type { Note, NoteContentFields, PaperStyle } from "./types";
import { toSealed } from "@/features/vault/crypto";
import { getVaultKey } from "@/features/vault/vault-session";
import { withFreshBlockIds } from "@/features/editor/block-ids";
import {
  closeSecret,
  decryptNoteFields,
  encryptNoteFields,
  forgetSecret,
  SECRET_TITLE,
  useDecryptedNotes,
  VaultLockedError,
} from "@/features/vault/secret-notes";

export const notesCol = (uid: string) => collection(db, "users", uid, "notes");

export const EMPTY_DOC = JSON.stringify({ type: "doc", content: [] });

/** Firestore allows 500 writes per batch. */
export const BATCH_LIMIT = 400;

export function toNote(snap: QueryDocumentSnapshot): Note {
  const data = snap.data({ serverTimestamps: "estimate" });
  const createdAt = toDate(data.createdAt);
  const secret = toSealed(data.secret);
  return {
    id: snap.id,
    publicId: isValidPublicId(data.publicId) ? data.publicId : undefined,
    bookId: data.bookId,
    // Notes created before D49, and top-level notes, have no `parentId`.
    parentId:
      typeof data.parentId === "string" && data.parentId ? data.parentId : null,
    // Secret pages (D72) show a placeholder until decrypted (secret-notes.ts).
    title: secret ? SECRET_TITLE : (data.title ?? ""),
    // Notes created before D46 have no `icon`.
    icon: typeof data.icon === "string" ? data.icon : "",
    content: secret ? EMPTY_DOC : (data.content ?? EMPTY_DOC),
    plainText: secret ? "" : (data.plainText ?? ""),
    tags: data.tags ?? [],
    // Notes without page properties have no `status` / `priority` (D89).
    status: toNoteStatus(data.status),
    priority: toNotePriority(data.priority),
    isPinned: data.isPinned ?? false,
    // Notes never starred have no `isStarred` (D88).
    isStarred: data.isStarred === true,
    isLocked: data.isLocked ?? false,
    paperStyle: data.paperStyle ?? "plain",
    // Notes without their own background have no `background` (D65).
    background: toNoteBackground(data.background),
    // Notes without a cover have no `cover` (D83).
    cover: toNoteCover(data.cover),
    // Notes using the font setting have no `fontFamily` (D69).
    fontFamily: isFontFamily(data.fontFamily) ? data.fontFamily : null,
    secret: secret && { sealed: secret, status: "locked" },
    order: data.order ?? createdAt.getTime(),
    createdAt,
    updatedAt: toDate(data.updatedAt),
    deletedAt: data.deletedAt ? toDate(data.deletedAt) : null,
  };
}

function useNotesQuery(
  key: unknown[],
  constraints: QueryConstraint[],
  enabled = true,
) {
  const uid = useUid();
  const result = useSnapshotQuery<Note[]>(
    ["notes", uid, ...key],
    (onData, onError) =>
      onSnapshot(
        query(notesCol(uid), ...constraints),
        (snap) => onData(snap.docs.map(toNote)),
        onError,
      ),
    enabled,
  );
  // Secret pages read decrypted while unlocked (D72).
  const data = useDecryptedNotes(uid, result.data);
  return { data, isPending: result.isPending, isError: result.isError };
}

/**
 * Live notes of one book, excluding Trash. Filtered from the all-notes listener
 * so opening a book or syncing a note is not read twice (D33).
 */
export function useNotes(bookId: string | undefined) {
  const all = useAllNotes(Boolean(bookId));
  const data = useMemo(
    () =>
      bookId ? all.data?.filter((note) => note.bookId === bookId) : undefined,
    [all.data, bookId],
  );
  return { data, isPending: all.isPending, isError: all.isError };
}

/** Live notes of every book, excluding Trash (search). */
export function useAllNotes(enabled = true) {
  return useNotesQuery(["all"], [where("deletedAt", "==", null)], enabled);
}

/** Live notes in Trash. */
export function useTrashNotes() {
  return useNotesQuery(["trash"], [where("deletedAt", "!=", null)]);
}

function newNoteData(
  bookId: string,
  fields?: Partial<NoteContentFields>,
  order = Date.now(),
  takenPublicIds?: ReadonlySet<string>,
) {
  return {
    bookId,
    publicId: generatePublicId(takenPublicIds),
    title: "",
    content: EMPTY_DOC,
    plainText: "",
    ...fields,
    tags: [],
    isPinned: false,
    isLocked: false,
    paperStyle: "plain",
    order,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    deletedAt: null,
  };
}

/** In-flight `setDoc` writes for newly created notes so `saveNoteContent` waits before `runTransaction`. */
const pendingNoteCreates = new Map<string, Promise<void>>();

function trackPendingCreate(id: string, written: Promise<void>) {
  const settled = written.then(
    () => undefined,
    () => undefined,
  );
  pendingNoteCreates.set(id, settled);
  void settled.finally(() => {
    if (pendingNoteCreates.get(id) === settled) pendingNoteCreates.delete(id);
  });
}

/**
 * Creates the note locally right away and returns its id; the write syncs in the background.
 * With `parentId` it is a sub-page (D49); top-level notes have no `parentId` key.
 */
export function createNote(
  uid: string,
  bookId: string,
  fields?: Partial<NoteContentFields>,
  parentId?: string,
) {
  const ref = doc(notesCol(uid));
  const written = setDoc(ref, {
    ...newNoteData(bookId, fields),
    ...(parentId ? { parentId } : {}),
  });
  trackPendingCreate(ref.id, written);
  written.catch((error: unknown) => reportWriteError("Create note", error));
  return ref.id;
}

/**
 * Creates an empty sub-page of `parent` (D49). Returns the new id at once and
 * the write, so the caller can report a refusal (Security Rules not published yet).
 */
export function createSubPage(uid: string, parent: Note) {
  const ref = doc(notesCol(uid));
  const written = setDoc(ref, {
    ...newNoteData(parent.bookId),
    parentId: parent.id,
  });
  trackPendingCreate(ref.id, written);
  return { id: ref.id, written };
}

/** Public ids already used by `notes` (D93), so a new one never repeats them. */
export const takenPublicIds = (notes: Note[]): ReadonlySet<string> =>
  new Set(notes.flatMap((note) => (note.publicId ? [note.publicId] : [])));

/**
 * Duplicates a sub-page as a new note document (new id) with the same content
 * and appearance under `parentId`. Returns the new id right away and the write.
 */
export function duplicateSubPage(
  uid: string,
  source: Note | null,
  fallbackBookId: string,
  parentId: string,
  fallbackTitle = "",
  takenPublicIds?: ReadonlySet<string>,
) {
  const ref = doc(notesCol(uid));
  const bookId = source?.bookId ?? fallbackBookId;
  const rawTitle = (source?.title ?? fallbackTitle).trim();
  const title = rawTitle ? `${rawTitle} (copy)`.slice(0, 200) : "";
  const written = setDoc(ref, {
    ...newNoteData(
      bookId,
      {
        title,
        // New block ids (D118): the copy shares none with its source.
        content: source ? withFreshBlockIds(source.content) : EMPTY_DOC,
        plainText: source?.plainText ?? "",
      },
      undefined,
      takenPublicIds,
    ),
    parentId,
    tags: source?.tags ?? [],
    paperStyle: source?.paperStyle ?? "plain",
    ...(source?.icon ? { icon: source.icon } : {}),
    ...(source?.status ? { status: source.status } : {}),
    ...(source?.priority ? { priority: source.priority } : {}),
    ...(source?.background ? { background: source.background } : {}),
    ...(source?.cover ? { cover: source.cover } : {}),
    ...(source?.fontFamily ? { fontFamily: source.fontFamily } : {}),
  });
  trackPendingCreate(ref.id, written);
  return { id: ref.id, bookId, title, written };
}

/**
 * Quietly assigns a short `publicId` to existing notes that do not have one
 * yet (D93). Never touches `updatedAt`, so "Last updated" order is unchanged.
 */
export async function backfillNotePublicIds(uid: string, notes: Note[]) {
  const missing = notes.filter((n) => !n.publicId);
  if (missing.length === 0) return;
  const taken = new Set(
    notes.map((n) => n.publicId).filter((id): id is string => Boolean(id)),
  );
  for (let i = 0; i < missing.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const note of missing.slice(i, i + BATCH_LIMIT)) {
      const publicId = generatePublicId(taken);
      taken.add(publicId);
      batch.update(doc(notesCol(uid), note.id), { publicId });
    }
    await batch.commit();
  }
}

/** Creates several notes and waits for Firestore, so failures reach the caller. */
export async function importNotes(
  uid: string,
  bookId: string,
  notes: NoteContentFields[],
) {
  const start = Date.now();
  for (let i = 0; i < notes.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    notes.slice(i, i + BATCH_LIMIT).forEach((fields, j) => {
      batch.set(doc(notesCol(uid)), newNoteData(bookId, fields, start + i + j));
    });
    await batch.commit();
  }
}

/** The note's title and content in Firestore differ from both the edit's base and the edit itself (D32). */
export class NoteConflictError extends Error {
  readonly remote: NoteContentFields;

  constructor(remote: NoteContentFields) {
    super("Note changed elsewhere");
    this.remote = remote;
  }
}

type ContentBase = Pick<NoteContentFields, "title" | "content">;

const sameContent = (a: ContentBase, b: ContentBase) =>
  a.title === b.title && a.content === b.content;

/**
 * Saves title and content in a transaction. With a `base`, the write is refused
 * (NoteConflictError) when Firestore holds a version that is neither the base nor
 * this edit. `base: null` overwrites. Needs the server: fails while offline.
 */
export async function saveNoteContent(
  uid: string,
  noteId: string,
  fields: NoteContentFields,
  base: ContentBase | null,
) {
  const pending = pendingNoteCreates.get(noteId);
  if (pending) await pending;
  const ref = doc(notesCol(uid), noteId);
  // Only these three: callers may pass a whole local draft (noteId, uid, base…),
  // and Security Rules deny a note write with any unknown field.
  fields = {
    title: fields.title,
    content: fields.content,
    plainText: fields.plainText,
  };
  // Capture the vault key synchronously so an in-flight flush started right
  // before `lockVault()` can still encrypt and finish saving.
  const capturedKey = getVaultKey(uid);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Note not found");
    const data = snap.data();
    // A Secret page (D72) is compared and written encrypted.
    const sealed = toSealed(data.secret);
    const key = sealed ? (capturedKey ?? getVaultKey(uid)) : null;
    if (sealed && !key) throw new VaultLockedError();
    const remote: NoteContentFields =
      sealed && key
        ? await decryptNoteFields(key, noteId, sealed)
        : {
            title: data.title ?? "",
            content: data.content ?? EMPTY_DOC,
            plainText: data.plainText ?? "",
          };
    if (base && !sameContent(remote, base) && !sameContent(remote, fields)) {
      throw new NoteConflictError(remote);
    }
    tx.update(
      ref,
      key
        ? {
            ...SECRET_BLANK,
            secret: await encryptNoteFields(key, noteId, fields),
            updatedAt: serverTimestamp(),
          }
        : { ...fields, updatedAt: serverTimestamp() },
    );
  });
}

/** What a Secret page keeps in its plain fields (D72); Security Rules require it. */
const SECRET_BLANK = { title: "", content: EMPTY_DOC, plainText: "" };

/**
 * Makes a note a Secret page or a normal one again (D72), in a transaction
 * from what Firestore holds. Needs Secret pages unlocked and the server. Like
 * pin and paper style, it keeps `updatedAt`, so the note stays where it is
 * in lists sorted by Updated.
 */
export function setNoteSecret(uid: string, noteId: string, secret: boolean) {
  const key = getVaultKey(uid);
  if (!key) return Promise.reject(new VaultLockedError());
  // Exclude from wordStats immediately when making secret so any unmount flush never counts secret text.
  if (secret) excludeFromWords(noteId, true);
  const ref = doc(notesCol(uid), noteId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Note not found");
    const data = snap.data();
    const sealed = toSealed(data.secret);
    if (Boolean(sealed) === secret) return;
    if (sealed) {
      const fields = await decryptNoteFields(key, noteId, sealed);
      tx.update(ref, {
        ...fields,
        secret: deleteField(),
      });
      return;
    }
    const fields: NoteContentFields = {
      title: data.title ?? "",
      content: data.content ?? EMPTY_DOC,
      plainText: data.plainText ?? "",
    };
    tx.update(ref, {
      ...SECRET_BLANK,
      secret: await encryptNoteFields(key, noteId, fields),
    });
  }).then(() => {
    // Just made secret: show it locked here, so it is clear it is protected (D72).
    if (secret) {
      closeSecret(noteId);
      // Secret pages can never remain publicly shared (D96).
      void stopSharingForNotes(uid, [noteId]).catch((error: unknown) => {
        console.error("Stop sharing on make secret failed", error);
      });
    } else {
      excludeFromWords(noteId, false);
      forgetSecret(noteId);
    }
  });
}

/** A Secret page whose text is not available (locked, or failed to decrypt). */
export const isSecretClosed = (note: Note) =>
  note.secret !== null && note.secret.status !== "open";

export function setNotePinned(uid: string, noteId: string, isPinned: boolean) {
  return updateDoc(doc(notesCol(uid), noteId), { isPinned });
}

/**
 * Adds the note to Starred or takes it out (D88). Like pin, it keeps
 * `updatedAt`, so the note stays where it is in lists sorted by Updated.
 */
export function setNoteStarred(
  uid: string,
  noteId: string,
  isStarred: boolean,
) {
  return updateDoc(doc(notesCol(uid), noteId), { isStarred });
}

export function setNoteLocked(uid: string, noteId: string, isLocked: boolean) {
  return updateDoc(doc(notesCol(uid), noteId), { isLocked });
}

/**
 * Sets the page status or priority, or removes it with null (D89). Like tags,
 * it counts as an edit and bumps `updatedAt`.
 */
export function setNoteProperty(
  uid: string,
  noteId: string,
  property: { status: NoteStatus | null } | { priority: NotePriority | null },
) {
  const [key, value] = Object.entries(property)[0];
  return updateDoc(doc(notesCol(uid), noteId), {
    [key]: value ?? deleteField(),
    updatedAt: serverTimestamp(),
  });
}

export function setNoteTags(uid: string, noteId: string, tags: string[]) {
  return updateDoc(doc(notesCol(uid), noteId), {
    tags,
    updatedAt: serverTimestamp(),
  });
}

/** Sets or clears ("") the note's icon (D46). Like paper style, it does not bump `updatedAt`. */
export function setNoteIcon(uid: string, noteId: string, icon: string) {
  return updateDoc(doc(notesCol(uid), noteId), { icon: toNoteIcon(icon) });
}

export function setNotePaperStyle(
  uid: string,
  noteId: string,
  paperStyle: PaperStyle,
) {
  return updateDoc(doc(notesCol(uid), noteId), { paperStyle });
}

/**
 * Sets the note's own background around the page, or removes it with null so
 * the device default shows (D65). Like paper style, it does not bump `updatedAt`.
 */
export function setNoteBackground(
  uid: string,
  noteId: string,
  background: NoteBackground | null,
) {
  return updateDoc(doc(notesCol(uid), noteId), {
    background: background ?? deleteField(),
  });
}

/**
 * Sets the note's cover, or removes it with null (D83). Like the background,
 * it does not bump `updatedAt`.
 */
export function setNoteCover(
  uid: string,
  noteId: string,
  cover: NoteCover | null,
) {
  return updateDoc(doc(notesCol(uid), noteId), {
    cover: cover ?? deleteField(),
  });
}

/**
 * Sets the note's own font, or removes it with null so the font setting for
 * all notes applies (D69). Like paper style, it does not bump `updatedAt`.
 */
export function setNoteFont(
  uid: string,
  noteId: string,
  fontFamily: FontFamily | null,
) {
  return updateDoc(doc(notesCol(uid), noteId), {
    fontFamily: fontFamily ?? deleteField(),
  });
}

type NoteUpdate = { ref: DocumentReference; data: UpdateData<DocumentData> };

async function commitInBatches(updates: NoteUpdate[]) {
  for (let i = 0; i < updates.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const { ref, data } of updates.slice(i, i + BATCH_LIMIT)) {
      batch.update(ref, data);
    }
    await batch.commit();
  }
}

/** Makes the note a sub-page of `parentId`, or a top-level note with null (D49). */
export function setNoteParent(
  uid: string,
  noteId: string,
  parentId: string | null,
) {
  return updateDoc(doc(notesCol(uid), noteId), {
    parentId: parentId ?? deleteField(),
  });
}

/**
 * Moves the note and its sub-pages to another book (D49). The note becomes a
 * top-level note there, or a sub-page of `parentId` in that book; its
 * sub-pages keep their parents.
 */
export function moveBranch(
  uid: string,
  note: Note,
  bookId: string,
  allNotes: Note[],
  parentId?: string,
) {
  const branch = [note, ...descendantsOf(note.id, allNotes)];
  return commitInBatches(
    branch.map((n) => ({
      ref: doc(notesCol(uid), n.id),
      data: {
        bookId,
        updatedAt: serverTimestamp(),
        ...(n.id === note.id ? { parentId: parentId ?? deleteField() } : {}),
      },
    })),
  );
}

/** Undo of `moveBranch`: the same notes go back to their book; the note gets its old parent back. */
export function undoMoveBranch(
  uid: string,
  note: Note,
  allNotesBefore: Note[],
) {
  const branch = [note, ...descendantsOf(note.id, allNotesBefore)];
  return commitInBatches(
    branch.map((n) => ({
      ref: doc(notesCol(uid), n.id),
      data: {
        bookId: n.bookId,
        updatedAt: serverTimestamp(),
        ...(n.id === note.id
          ? { parentId: note.parentId ?? deleteField() }
          : {}),
      },
    })),
  );
}

/**
 * Moves the note and its sub-pages to Trash with one shared `deletedAt`, so a
 * restore can bring the branch back together (D49).
 */
export function deleteBranch(uid: string, note: Note, allNotes: Note[]) {
  const branch = [note, ...descendantsOf(note.id, allNotes)];
  // One batch gives every note the same server time; several batches would not.
  const deletedAt =
    branch.length <= BATCH_LIMIT ? serverTimestamp() : Timestamp.now();
  // Trashed notes must never stay publicly reachable (D96).
  void stopSharingForNotes(
    uid,
    branch.map((n) => n.id),
  ).catch((error: unknown) => {
    console.error("Stop sharing on trash failed", error);
  });
  return commitInBatches(
    branch.map((n) => ({
      ref: doc(notesCol(uid), n.id),
      data: { deletedAt, updatedAt: serverTimestamp() },
    })),
  );
}

/**
 * Brings a note back from Trash with the sub-pages deleted in the same action
 * (same `deletedAt`). With `bookId` they all move to that book and the note
 * becomes top level there (D49).
 */
export function restoreBranch(
  uid: string,
  note: Note,
  trashNotes: Note[],
  bookId?: string,
) {
  const deletedAt = note.deletedAt?.getTime();
  const sameDelete = trashNotes.filter(
    (n) => n.deletedAt?.getTime() === deletedAt,
  );
  const branch = [note, ...descendantsOf(note.id, sameDelete)];
  return commitInBatches(
    branch.map((n) => ({
      ref: doc(notesCol(uid), n.id),
      data: {
        deletedAt: null,
        updatedAt: serverTimestamp(),
        ...(bookId ? { bookId } : {}),
        ...(bookId && n.id === note.id ? { parentId: deleteField() } : {}),
      },
    })),
  );
}

/** Places a note at a new custom order position (drag-to-reorder in Sort: Custom). */
export function setNoteOrder(uid: string, noteId: string, order: number) {
  return updateDoc(doc(notesCol(uid), noteId), { order });
}

/** Swaps the custom order of two notes. */
export function swapNoteOrder(
  uid: string,
  a: Note,
  b: Note,
  direction: "up" | "down" = "up",
) {
  const batch = writeBatch(db);
  const nextAOrder =
    a.order === b.order
      ? direction === "down"
        ? b.order + 1
        : b.order - 1
      : b.order;
  batch.update(doc(notesCol(uid), a.id), { order: nextAOrder });
  batch.update(doc(notesCol(uid), b.id), { order: a.order });
  return batch.commit();
}

/**
 * Deletes Trash notes' documents and their local drafts, versions and share
 * links. Called only after the Undo wait and the local copy (D126).
 */
export async function emptyTrash(uid: string, noteIds: string[]) {
  for (let i = 0; i < noteIds.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const id of noteIds.slice(i, i + BATCH_LIMIT)) {
      batch.delete(doc(notesCol(uid), id));
    }
    await batch.commit();
  }
  await Promise.all([
    ...noteIds.flatMap((id) => [deleteDraft(id), deleteVersions(id)]),
    stopSharingForNotes(uid, noteIds).catch(() => undefined),
  ]);
}

type PageLineChild = Pick<Note, "id" | "bookId" | "title"> & {
  secret?: Note["secret"];
};

const isPageLineOf = (node: JSONContent, pageId: string) =>
  node.type === "pageLink" && node.attrs?.pageId === pageId;

function hasPageLine(node: JSONContent, pageId: string): boolean {
  return (
    isPageLineOf(node, pageId) ||
    (node.content ?? []).some((child) => hasPageLine(child, pageId))
  );
}

/** The content without any Page line for `pageId`, wherever it was moved to. */
function withoutPageLines(node: JSONContent, pageId: string): JSONContent {
  if (!node.content) return node;
  return {
    ...node,
    content: node.content
      .filter((child) => !isPageLineOf(child, pageId))
      .map((child) => withoutPageLines(child, pageId)),
  };
}

/**
 * Edits a note's latest content in one transaction (D50): `edit` gets what
 * Firestore holds now, not a list snapshot that may be behind, and returns
 * null when nothing needs to change. Secret pages are read and written
 * encrypted, like `saveNoteContent`.
 */
async function editNoteContent(
  uid: string,
  noteId: string,
  edit: (content: JSONContent) => JSONContent | null,
) {
  const [{ plainTextOf }, { parseContent }] = await Promise.all([
    import("@/features/data/markdown"),
    import("@/features/editor/extensions"),
  ]);
  const pending = pendingNoteCreates.get(noteId);
  if (pending) await pending;
  const ref = doc(notesCol(uid), noteId);
  const capturedKey = getVaultKey(uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Note not found");
    const data = snap.data();
    const sealed = toSealed(data.secret);
    const key = sealed ? (capturedKey ?? getVaultKey(uid)) : null;
    if (sealed && !key) throw new VaultLockedError();
    const remote: NoteContentFields =
      sealed && key
        ? await decryptNoteFields(key, noteId, sealed)
        : {
            title: data.title ?? "",
            content: data.content ?? EMPTY_DOC,
            plainText: data.plainText ?? "",
          };
    const next = edit(parseContent(remote.content));
    if (!next) return;
    const fields: NoteContentFields = {
      title: remote.title,
      content: JSON.stringify(next),
      plainText: plainTextOf(next),
    };
    tx.update(
      ref,
      key
        ? {
            ...SECRET_BLANK,
            secret: await encryptNoteFields(key, noteId, fields),
            updatedAt: serverTimestamp(),
          }
        : { ...fields, updatedAt: serverTimestamp() },
    );
  });
}

/**
 * A Page line for `child` at the end of the parent's content (D50), unless it
 * already has one: moving a page away and back never doubles its line.
 */
export function addPageLine(
  uid: string,
  parentId: string,
  child: PageLineChild,
) {
  return editNoteContent(uid, parentId, (content) =>
    hasPageLine(content, child.id)
      ? null
      : {
          ...content,
          content: [
            ...(content.content ?? []),
            {
              type: "pageLink",
              attrs: {
                pageId: child.id,
                bookId: child.bookId,
                // A Secret page's real title never goes into another note (D72).
                title: child.secret ? SECRET_TITLE : child.title,
              },
            },
          ],
        },
  );
}

/** Removes every Page line for `childId` from the note, after the page moved out (D50). */
export function removePageLines(uid: string, noteId: string, childId: string) {
  return editNoteContent(uid, noteId, (content) =>
    hasPageLine(content, childId) ? withoutPageLines(content, childId) : null,
  );
}

/**
 * An upload that finished after its note was closed (D76): the image goes at
 * the end of that note, or, for Replace image, in place of the first image
 * with the `replaces` link. Read fresh, saved with the conflict check of D32;
 * a note that changed in between is read again once. True when replaced.
 */
export async function appendImage(
  uid: string,
  noteId: string,
  src: string,
  replaces?: string,
): Promise<boolean> {
  const [{ plainTextOf }, { parseContent }] = await Promise.all([
    import("@/features/data/markdown"),
    import("@/features/editor/extensions"),
  ]);
  for (let attempt = 0; ; attempt++) {
    const snap = await getDoc(doc(notesCol(uid), noteId));
    if (!snap.exists()) throw new Error("The note no longer exists.");
    const note = toNote(snap as QueryDocumentSnapshot);
    if (note.secret) throw new VaultLockedError();
    const content = parseContent(note.content);
    let replaced = false;
    const swap = (node: JSONContent): JSONContent => {
      if (replaced) return node;
      if (
        (node.type === "image" || node.type === "inlineImage") &&
        replaces &&
        node.attrs?.src === replaces
      ) {
        replaced = true;
        return { ...node, attrs: { ...node.attrs, src, height: null } };
      }
      return node.content ? { ...node, content: node.content.map(swap) } : node;
    };
    content.content = (content.content ?? []).map(swap);
    if (!replaced) {
      content.content = [
        ...(content.content ?? []),
        { type: "image", attrs: { src } },
      ];
    }
    try {
      await saveNoteContent(
        uid,
        note.id,
        {
          title: note.title,
          content: JSON.stringify(content),
          plainText: plainTextOf(content),
        },
        { title: note.title, content: note.content },
      );
      return replaced;
    } catch (error) {
      if (!(error instanceof NoteConflictError) || attempt > 0) throw error;
    }
  }
}

/** Renames a note from a Page line (D50), with the conflict check of D32. */
export function renameNote(uid: string, note: Note, title: string) {
  if (isSecretClosed(note)) return Promise.reject(new VaultLockedError());
  return saveNoteContent(
    uid,
    note.id,
    {
      title: title.slice(0, 200),
      content: note.content,
      plainText: note.plainText,
    },
    { title: note.title, content: note.content },
  );
}
