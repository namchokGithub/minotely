/**
 * Lightweight local access-frequency tracking per note (this device only).
 * Used by Smart Masonry to promote frequently visited notes to Expanded or
 * Featured cards without extra Firestore reads or writes.
 */

export type NoteAccessStat = {
  count: number;
  lastOpenedAt: number;
};

export type NoteActivityMap = Record<string, NoteAccessStat>;

const MAX_TRACKED_NOTES = 500;
const storageKey = (uid: string) => `minotely:note-activity:${uid}`;

/** Reads a plain snapshot of note access stats for `uid`. */
export function readNoteActivity(uid: string): NoteActivityMap {
  if (!uid) return {};
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: NoteActivityMap = {};
    for (const [id, entry] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (entry && typeof entry === "object") {
        const rec = entry as Record<string, unknown>;
        const count =
          typeof rec.count === "number" && Number.isFinite(rec.count)
            ? Math.max(0, Math.floor(rec.count))
            : 0;
        const lastOpenedAt =
          typeof rec.lastOpenedAt === "number" &&
          Number.isFinite(rec.lastOpenedAt)
            ? rec.lastOpenedAt
            : 0;
        if (count > 0) result[id] = { count, lastOpenedAt };
      }
    }
    return result;
  } catch {
    return {};
  }
}

/** Increments the local visit count for `noteId` (debounced per visit via recordRecentNote). */
export function recordNoteAccess(uid: string, noteId: string) {
  if (!uid || !noteId) return;
  const map = readNoteActivity(uid);
  const prev = map[noteId];
  map[noteId] = {
    count: (prev?.count ?? 0) + 1,
    lastOpenedAt: Date.now(),
  };

  // Prune least-recently-opened entries if the map grows past MAX_TRACKED_NOTES.
  const entries = Object.entries(map);
  if (entries.length > MAX_TRACKED_NOTES) {
    entries.sort((a, b) => b[1].lastOpenedAt - a[1].lastOpenedAt);
    const trimmed: NoteActivityMap = {};
    for (const [id, stat] of entries.slice(0, MAX_TRACKED_NOTES)) {
      trimmed[id] = stat;
    }
    try {
      localStorage.setItem(storageKey(uid), JSON.stringify(trimmed));
    } catch {
      // Ignore quota errors.
    }
    return;
  }

  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(map));
  } catch {
    // Ignore quota errors.
  }
}

/** Snapshot of local access stats and timestamp captured once per book session. */
export function readActivitySnapshot(uid: string): {
  activity: NoteActivityMap;
  now: number;
} {
  return { activity: readNoteActivity(uid), now: Date.now() };
}

/** Clears local note access stats for `uid` (called on sign-out). */
export function clearNoteActivity(uid: string) {
  if (!uid) return;
  try {
    localStorage.removeItem(storageKey(uid));
  } catch {
    // Ignore storage errors.
  }
}
