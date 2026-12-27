import { useEffect, useMemo, useState } from "react";
import { isPermissionDenied, reportWriteError } from "@/lib/firestore-error";
import { deleteDraftIfSynced, putDraft } from "@/lib/db";
import { NoteConflictError, saveNoteContent } from "@/features/notes/api";
import type { NoteContentFields } from "@/features/notes/types";
import { AUTO_VERSION_GAP_MS, saveVersion } from "@/features/versions/api";
import { clearLocalEdit, setLocalEdit } from "@/features/notes/local-edits";
import { onBeforeVaultLock } from "@/features/vault/vault-session";
import { recordNoteText } from "./word-stats";

export type SaveStatus =
  "idle" | "local" | "syncing" | "synced" | "offline" | "error" | "conflict";

export type ContentBase = Pick<NoteContentFields, "title" | "content">;

/** Result of `syncNow`: the content now in Firestore, or why it could not be synced. */
export type SyncResult =
  | { ok: true; content: ContentBase }
  | { ok: false; reason: "offline" | "conflict" | "error" };

/** Sync after this long without typing (D32). */
const IDLE_DELAY_MS = 30_000;
/** While typing keeps going, sync at least this often (D32). */
const MAX_WAIT_MS = 5 * 60_000;
const RETRY_DELAY_MS = 30_000;
/** Ctrl/⌘+S writes at most once in this long; a press inside it syncs at its end (D57). */
const MANUAL_GAP_MS = 5_000;

let nextSaverGen = 1;
/** Latest mounted saver generation per note, so an unmounted flush never deletes a newer draft. */
const activeSavers = new Map<string, number>();
/** In-flight flushes per note so reopening waits before reading Dexie drafts. */
const pendingFlushes = new Map<string, Promise<void>>();

/** Waits for any in-flight auto-save flush for `noteId` to settle. */
export function waitForNoteFlush(noteId: string): Promise<void> {
  return pendingFlushes.get(noteId) ?? Promise.resolve();
}

/** True while an editor in this tab owns `noteId`'s draft or is still syncing it. */
export function hasNoteSaver(noteId: string): boolean {
  return activeSavers.has(noteId) || pendingFlushes.has(noteId);
}

const noteLock = (noteId: string) => `minotely-note-${noteId}`;

/**
 * Runs `fn` only if no tab has `noteId` open in an editor (Web Locks, across
 * tabs); otherwise does nothing. Without Web Locks it just runs `fn`.
 */
export async function ifNoteClosed(
  noteId: string,
  fn: () => Promise<void>,
): Promise<void> {
  if (!navigator.locks) return fn();
  await navigator.locks.request(
    noteLock(noteId),
    { ifAvailable: true },
    (lock) => (lock ? fn() : undefined),
  );
}

/** Marks a background sync of `noteId`, so opening the note waits for it. */
export function trackNoteFlush(noteId: string, run: Promise<void>) {
  pendingFlushes.set(noteId, run);
  void run.finally(() => {
    if (pendingFlushes.get(noteId) === run) pendingFlushes.delete(noteId);
  });
}

/**
 * Auto Save for one note (D12, D32). Every change is written to a local Dexie
 * draft at once; Firestore is updated after 30 s without typing, at most 5 min
 * after the first unsynced change, or right away on Ctrl/⌘+S, tab hide, note
 * close and reconnect. Nothing is sent while offline. Each sync checks that the
 * note in Firestore is still the version this edit started from; if another
 * device changed it, syncing stops until the user chooses a version.
 * The draft is deleted only after Firestore confirms the latest change. An edit
 * that ends where Firestore already is (typed back, undone) is not sent.
 * Local version history (D42): the content from before the first edit and, at
 * most every 10 min, the content of a successful sync are kept as Auto versions.
 */
export function useAutoSave(
  uid: string,
  noteId: string,
  initialBase: ContentBase,
) {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [conflict, setConflict] = useState<NoteContentFields | null>(null);
  const [startBase] = useState(initialBase);

  const saver = useMemo(() => {
    const gen = nextSaverGen++;
    activeSavers.set(noteId, gen);
    let disposed = false;
    let pending: NoteContentFields | null = null;
    /** Last title/content known to be in Firestore. */
    let base: ContentBase = startBase;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let saving = false;
    let blocked = false;
    let revision = 0;
    let firstPendingAt: number | null = null;
    let inFlight: Promise<void> | null = null;
    let keptOriginal = false;
    let lastManualAt = 0;
    let manualTimer: ReturnType<typeof setTimeout> | undefined;
    /** Held while this editor is open, so other tabs leave its draft alone. */
    let lock: AbortController | null = null;
    let releaseLock: (() => void) | undefined;

    function holdLock() {
      if (lock || !navigator.locks) return;
      const controller = new AbortController();
      lock = controller;
      navigator.locks
        .request(
          noteLock(noteId),
          { signal: controller.signal },
          () =>
            new Promise<void>((resolve) => {
              releaseLock = resolve;
            }),
        )
        .catch(() => {
          // Aborted before it was granted.
        });
    }

    function dropLock() {
      lock?.abort();
      lock = null;
      releaseLock?.();
      releaseLock = undefined;
    }

    const isOwner = () => activeSavers.get(noteId) === gen;
    const setLiveStatus = (
      next: SaveStatus | ((s: SaveStatus) => SaveStatus),
    ) => {
      if (!disposed) setStatus(next);
    };
    const setLiveConflict = (next: NoteContentFields | null) => {
      if (!disposed) setConflict(next);
    };

    const autoVersion = (fields: ContentBase, minGapMs: number) => {
      saveVersion(uid, noteId, fields, "auto", minGapMs).catch((error) =>
        console.error("Saving local version failed", error),
      );
    };

    const schedule = (delay: number) => {
      clearTimeout(timer);
      if (disposed) return;
      timer = setTimeout(() => void flush(), delay);
    };

    function scheduleSync() {
      if (!pending || blocked || disposed) return;
      const now = Date.now();
      firstPendingAt ??= now;
      const untilMax = firstPendingAt + MAX_WAIT_MS - now;
      schedule(Math.max(0, Math.min(IDLE_DELAY_MS, untilMax)));
    }

    function writeDraft(fields: NoteContentFields) {
      putDraft({
        noteId,
        uid,
        ...fields,
        baseTitle: base.title,
        baseContent: base.content,
        updatedAt: Date.now(),
      }).catch((error) => console.error("Saving local draft failed", error));
    }

    /** Same title and content as Firestore holds (an edit undone or typed back). */
    const unchanged = (fields: ContentBase) =>
      fields.title === base.title && fields.content === base.content;

    /** One sync at a time; a call during a sync returns that sync's promise. */
    function flush(overwrite = false): Promise<void> {
      if (inFlight) return inFlight;
      const run = sync(overwrite).finally(() => {
        if (inFlight === run) inFlight = null;
        if (pendingFlushes.get(noteId) === run) pendingFlushes.delete(noteId);
      });
      inFlight = run;
      pendingFlushes.set(noteId, run);
      return run;
    }

    async function sync(overwrite: boolean) {
      clearTimeout(timer);
      clearTimeout(manualTimer);
      manualTimer = undefined;
      if (!pending || saving || (blocked && !overwrite)) return;
      if (!overwrite && unchanged(pending)) {
        // Nothing to send: Firestore already holds this. No read, no write.
        pending = null;
        firstPendingAt = null;
        if (isOwner()) {
          clearLocalEdit(noteId);
          deleteDraftIfSynced(noteId, base).catch((error) =>
            console.error("Deleting local draft failed", error),
          );
        }
        setLiveStatus("synced");
        return;
      }
      if (!navigator.onLine) {
        setLiveStatus("offline");
        return;
      }
      const fields = pending;
      const savedRevision = revision;
      pending = null;
      firstPendingAt = null;
      saving = true;
      setLiveStatus("syncing");
      try {
        await saveNoteContent(uid, noteId, fields, overwrite ? null : base);
        base = fields;
        saving = false;
        autoVersion(fields, AUTO_VERSION_GAP_MS);
        // Suggestions from every note (D62): count the words this sync added.
        recordNoteText(uid, noteId, null, fields.plainText).catch((error) =>
          console.error("Counting words failed", error),
        );
        if (savedRevision === revision && isOwner()) {
          clearLocalEdit(noteId);
          await deleteDraftIfSynced(noteId, fields);
          if (savedRevision === revision && isOwner()) {
            setLiveStatus("synced");
          }
        } else if (pending && !disposed) {
          writeDraft(pending);
          setLiveStatus("local");
          scheduleSync();
        }
      } catch (error) {
        saving = false;
        pending ??= fields;
        if (error instanceof NoteConflictError) {
          blocked = true;
          setLiveConflict(error.remote);
          setLiveStatus("conflict");
          return;
        }
        console.error("Auto save failed", error);
        if (!navigator.onLine) {
          setLiveStatus("offline");
          return;
        }
        if (isPermissionDenied(error)) {
          reportWriteError("Save note", error);
        }
        setLiveStatus("error");
        if (!disposed) schedule(RETRY_DELAY_MS);
      }
    }

    function change(fields: NoteContentFields) {
      if (disposed) return;
      if (!keptOriginal) {
        keptOriginal = true;
        autoVersion(startBase, 0);
      }
      revision += 1;
      pending = fields;
      writeDraft(fields);
      setLocalEdit(noteId, fields.title);
      if (blocked) return;
      setLiveStatus(navigator.onLine ? "local" : "offline");
      scheduleSync();
    }

    /**
     * Ctrl/⌘+S: sync now; with nothing pending, confirm "Synced". Rapid presses
     * write at most once per MANUAL_GAP_MS; the latest change syncs at its end (D57).
     */
    function saveNow() {
      if (blocked || disposed) return;
      if (!pending && !saving) {
        setLiveStatus((s) => (s === "idle" ? "synced" : s));
        return;
      }
      // Back to the synced text: settle at once, no write to wait for.
      if (pending && !saving && unchanged(pending)) {
        void flush();
        return;
      }
      const wait = lastManualAt + MANUAL_GAP_MS - Date.now();
      if (wait > 0) {
        manualTimer ??= setTimeout(() => {
          manualTimer = undefined;
          lastManualAt = Date.now();
          void flush();
        }, wait);
        return;
      }
      lastManualAt = Date.now();
      void flush();
    }

    /** Save version: sync what is pending first, then report what Firestore holds. */
    async function syncNow(): Promise<SyncResult> {
      // A change typed during a sync needs one more round.
      for (let round = 0; round < 3 && !blocked && !disposed; round += 1) {
        if (inFlight) await inFlight;
        if (!pending) break;
        if (!navigator.onLine) return { ok: false, reason: "offline" };
        await flush();
      }
      if (blocked) return { ok: false, reason: "conflict" };
      if (pending || inFlight) {
        return { ok: false, reason: navigator.onLine ? "error" : "offline" };
      }
      return { ok: true, content: base };
    }

    /** Conflict: overwrite the other version with this one. */
    function keepMine() {
      blocked = false;
      setLiveConflict(null);
      void flush(true);
    }

    /** Conflict: take the other version and drop the unsynced edits here. */
    function takeTheirs(remote: NoteContentFields) {
      const dropped = pending;
      blocked = false;
      pending = null;
      firstPendingAt = null;
      base = remote;
      revision += 1;
      clearTimeout(timer);
      setLiveConflict(null);
      setLiveStatus("synced");
      clearLocalEdit(noteId);
      if (dropped) {
        deleteDraftIfSynced(noteId, dropped).catch((error) =>
          console.error("Deleting local draft failed", error),
        );
      }
    }

    function wentOffline() {
      if (pending && !blocked) setLiveStatus("offline");
    }

    /**
     * Mounts the saver: takes this note's drafts and turns it back on after a
     * `dispose`. React runs effect cleanups and then the effects again with the
     * same memoized saver (StrictMode, Fast Refresh); without this every edit
     * and Ctrl/⌘+S would be ignored.
     */
    function attach() {
      disposed = false;
      activeSavers.set(noteId, gen);
      holdLock();
      scheduleSync();
    }

    function dispose() {
      disposed = true;
      clearTimeout(timer);
      clearTimeout(manualTimer);
      manualTimer = undefined;
      // Closed for good once its last sync settles: a draft it leaves (offline,
      // error) is then synced in the background (draft-sync.ts).
      void flush().finally(() => {
        if (!disposed) return;
        if (isOwner()) activeSavers.delete(noteId);
        dropLock();
      });
    }

    return {
      change,
      flush,
      attach,
      dispose,
      saveNow,
      syncNow,
      keepMine,
      takeTheirs,
      wentOffline,
    };
  }, [uid, noteId, startBase]);

  useEffect(() => {
    saver.attach();
    const flushNow = () => void saver.flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    window.addEventListener("online", flushNow);
    window.addEventListener("offline", saver.wentOffline);
    document.addEventListener("visibilitychange", onVisibility);
    const unsubBeforeLock = onBeforeVaultLock(flushNow);
    return () => {
      unsubBeforeLock();
      window.removeEventListener("online", flushNow);
      window.removeEventListener("offline", saver.wentOffline);
      document.removeEventListener("visibilitychange", onVisibility);
      saver.dispose();
    };
  }, [saver]);

  return {
    status,
    conflict,
    change: saver.change,
    saveNow: saver.saveNow,
    syncNow: saver.syncNow,
    keepMine: saver.keepMine,
    takeTheirs: saver.takeTheirs,
  };
}
