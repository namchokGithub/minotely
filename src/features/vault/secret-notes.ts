import { useEffect, useMemo, useSyncExternalStore } from "react";
import { clearImageCache } from "@/lib/image-cache-sw";
import type { Note, NoteContentFields } from "@/features/notes/types";
import { decryptText, encryptText, type Sealed } from "./crypto";
import { getVaultKey, isVaultUnlocked, subscribeVault } from "./vault-session";

/**
 * Secret pages (D72): a note's title, content and plain text are encrypted
 * together as one JSON value in its `secret` field, bound to the note id. The
 * decrypted text lives only in this tab's memory while Secret pages are
 * unlocked, and is dropped when they lock.
 */

/** Shown for a Secret page while it is locked. */
export const SECRET_TITLE = "Secret page";

/** Thrown when a Secret page is written or opened while Secret pages are locked. */
export class VaultLockedError extends Error {
  constructor() {
    super("Unlock Secret pages first.");
    this.name = "VaultLockedError";
  }
}

const context = (noteId: string) => `minotely:note:${noteId}`;

export async function encryptNoteFields(
  key: CryptoKey,
  noteId: string,
  fields: NoteContentFields,
): Promise<Sealed> {
  const sealed = await encryptText(
    key,
    JSON.stringify({
      title: fields.title,
      content: fields.content,
      plainText: fields.plainText,
    }),
    context(noteId),
  );
  // Written by this tab: no need to decrypt it again when the snapshot comes back.
  remember(noteId, sealed, fields);
  return sealed;
}

export async function decryptNoteFields(
  key: CryptoKey,
  noteId: string,
  sealed: Sealed,
): Promise<NoteContentFields> {
  const parsed = JSON.parse(
    await decryptText(key, sealed, context(noteId)),
  ) as Partial<NoteContentFields>;
  return {
    title: typeof parsed.title === "string" ? parsed.title : "",
    content: typeof parsed.content === "string" ? parsed.content : "",
    plainText: typeof parsed.plainText === "string" ? parsed.plainText : "",
  };
}

// Decrypted Secret pages by note id, with the ciphertext they came from.
const cache = new Map<string, { data: string; fields: NoteContentFields }>();
/** Ciphertext that failed to decrypt, by note id. */
const failed = new Map<string, string>();
const pending = new Set<string>();
/**
 * Secret pages closed in this tab although Secret pages are unlocked: a page
 * just made secret shows the password field, so it is clear it is protected.
 */
const closed = new Set<string>();
let version = 0;
const listeners = new Set<() => void>();

function changed() {
  version++;
  listeners.forEach((listener) => listener());
}

function remember(noteId: string, sealed: Sealed, fields: NoteContentFields) {
  cache.set(noteId, { data: sealed.data, fields });
  failed.delete(noteId);
  changed();
}

export function forgetSecret(noteId: string) {
  cache.delete(noteId);
  failed.delete(noteId);
  closed.delete(noteId);
  changed();
}

/** Shows this Secret page locked until the master password is entered again. */
export function closeSecret(noteId: string) {
  closed.add(noteId);
  changed();
}

export function reopenSecret(noteId: string) {
  if (closed.delete(noteId)) changed();
}

/** True while `noteId` is closed with Secret pages unlocked (see `closeSecret`). */
export function useSecretClosedHere(noteId: string): boolean {
  useSyncExternalStore(subscribe, () => version);
  return closed.has(noteId);
}

// Locking drops every decrypted page from memory and clears offline image cache.
subscribeVault(() => {
  if (isVaultUnlocked()) return;
  clearImageCache();
  if (cache.size === 0 && failed.size === 0 && closed.size === 0) return;
  cache.clear();
  failed.clear();
  closed.clear();
  changed();
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * A Secret page with its decrypted title and text when available. While a
 * newer version is being decrypted, the previous text stays, so an open
 * editor is not unmounted by its own saves.
 */
function withSecret(note: Note, key: CryptoKey | null): Note {
  if (!note.secret) return note;
  const entry = key && !closed.has(note.id) ? cache.get(note.id) : undefined;
  if (entry) {
    return {
      ...note,
      ...entry.fields,
      secret: { ...note.secret, status: "open" },
    };
  }
  if (key && failed.get(note.id) === note.secret.sealed.data) {
    return { ...note, secret: { ...note.secret, status: "failed" } };
  }
  return note;
}

/** `notes` with their Secret pages decrypted while unlocked; decrypts new ones in the background. */
export function useDecryptedNotes(
  uid: string,
  notes: Note[] | undefined,
): Note[] | undefined {
  const key = useSyncExternalStore(subscribeVault, () => getVaultKey(uid));
  const cacheVersion = useSyncExternalStore(subscribe, () => version);

  useEffect(() => {
    if (!key || !notes) return;
    for (const note of notes) {
      const sealed = note.secret?.sealed;
      if (!sealed) continue;
      if (
        cache.get(note.id)?.data === sealed.data ||
        failed.get(note.id) === sealed.data
      ) {
        continue;
      }
      const tag = `${note.id}:${sealed.data}`;
      if (pending.has(tag)) continue;
      pending.add(tag);
      decryptNoteFields(key, note.id, sealed)
        .then((fields) => {
          if (getVaultKey(uid) === key) remember(note.id, sealed, fields);
        })
        .catch((error: unknown) => {
          console.error("Decrypting a Secret page failed", note.id, error);
          if (getVaultKey(uid) !== key) return;
          failed.set(note.id, sealed.data);
          changed();
        })
        .finally(() => pending.delete(tag));
    }
  }, [uid, key, notes]);

  return useMemo(
    () => notes?.map((note) => withSecret(note, key)),
    // `cacheVersion` re-reads the cache after a decrypt or a lock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notes, key, cacheVersion],
  );
}
