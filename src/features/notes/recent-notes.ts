import { useSyncExternalStore } from "react";
import { recordNoteAccess } from "./note-activity";

export const MAX_RECENT_NOTES = 10;

export type RecentNoteEntry = {
  noteId: string;
  bookId: string;
  visitedAt: number;
};

const EMPTY: RecentNoteEntry[] = [];
const listeners = new Set<() => void>();
const cache = new Map<
  string,
  { raw: string | null; value: RecentNoteEntry[] }
>();

const storageKey = (uid: string) => `minotely:recent-notes:${uid}`;

function notify() {
  listeners.forEach((listener) => listener());
}

function parseEntries(raw: string | null): RecentNoteEntry[] {
  if (!raw) return EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY;
    const result: RecentNoteEntry[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).noteId === "string" &&
        typeof (item as Record<string, unknown>).bookId === "string"
      ) {
        const record = item as Record<string, unknown>;
        result.push({
          noteId: record.noteId as string,
          bookId: record.bookId as string,
          visitedAt:
            typeof record.visitedAt === "number" ? record.visitedAt : 0,
        });
      }
      if (result.length >= MAX_RECENT_NOTES) break;
    }
    return result;
  } catch {
    return EMPTY;
  }
}

function readEntries(uid: string): RecentNoteEntry[] {
  const key = storageKey(uid);
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return EMPTY;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value;
  const value = parseEntries(raw);
  cache.set(key, { raw, value });
  return value;
}

/** Records a visited page at the top of the local recent list (at most 10). */
export function recordRecentNote(uid: string, bookId: string, noteId: string) {
  if (!uid || !bookId || !noteId) return;
  const prev = readEntries(uid);
  if (prev[0]?.noteId === noteId && prev[0]?.bookId === bookId) return;
  recordNoteAccess(uid, noteId);
  const next: RecentNoteEntry[] = [
    { noteId, bookId, visitedAt: Date.now() },
    ...prev.filter((e) => e.noteId !== noteId),
  ].slice(0, MAX_RECENT_NOTES);
  try {
    const raw = JSON.stringify(next);
    localStorage.setItem(storageKey(uid), raw);
    cache.set(storageKey(uid), { raw, value: next });
  } catch {
    return;
  }
  notify();
}

/** Clears the local recent pages list for `uid`. */
export function clearRecentNotes(uid: string) {
  if (!uid) return;
  const key = storageKey(uid);
  try {
    localStorage.removeItem(key);
    cache.set(key, { raw: null, value: EMPTY });
  } catch {
    return;
  }
  notify();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith("minotely:recent-notes:")) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

/** Local recent pages (up to 10) for the signed-in account. */
export function useRecentNotes(uid: string): RecentNoteEntry[] {
  return useSyncExternalStore(
    subscribe,
    () => (uid ? readEntries(uid) : EMPTY),
    () => EMPTY,
  );
}
