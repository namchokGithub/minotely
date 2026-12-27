import { useCallback, useSyncExternalStore } from "react";

/** How a note is shown (D116, D128): read only, the rich-text editor, its source tags, or its timeline. */
export type ViewMode = "reading" | "editor" | "source" | "timeline";

const KEY = "minotely:view-modes";
const MAX = 200;
const listeners = new Set<() => void>();

function readModes(): Record<string, ViewMode> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, ViewMode>)
      : {};
  } catch {
    return {};
  }
}

let cache = readModes();

function modeOf(noteId: string): ViewMode {
  const mode = cache[noteId];
  return mode === "reading" || mode === "source" || mode === "timeline"
    ? mode
    : "editor";
}

function setModeOf(noteId: string, mode: ViewMode) {
  // Editor is the default, so it is not stored; the newest notes are kept.
  const rest = Object.entries(cache).filter(([id]) => id !== noteId);
  const next = mode === "editor" ? rest : [...rest, [noteId, mode] as const];
  cache = Object.fromEntries(next.slice(-MAX));
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Storage full or blocked: the mode lasts until reload.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * The note's view mode on this device (D116). A view state like folds (D97):
 * never part of the note, never synced. Lock (M5.6) is separate and synced.
 */
export function useViewMode(
  noteId: string,
): [ViewMode, (mode: ViewMode) => void] {
  const mode = useSyncExternalStore(subscribe, () => modeOf(noteId));
  const set = useCallback(
    (next: ViewMode) => setModeOf(noteId, next),
    [noteId],
  );
  return [mode, set];
}
