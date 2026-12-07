import { useSyncExternalStore } from "react";

/**
 * Notes and Trash rows move to their new places (D84) only for a moment after
 * something the user did there: pin, sort, view, move up or down, delete or
 * restore. The rest of the time no row is measured, so typing in a note (which
 * re-renders the list) costs nothing extra.
 */
const WINDOW_MS = 700;
let active = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function pulseNotesLayout() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    active = false;
    notify();
  }, WINDOW_MS);
  if (!active) {
    active = true;
    notify();
  }
}

/**
 * For a change made right here (sort, view): turns tracking on, then makes the
 * change a frame later. Motion measures where rows were only if tracking was
 * already on before the render that moves them.
 */
export function withNotesLayout(change: () => void) {
  pulseNotesLayout();
  requestAnimationFrame(change);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useNotesLayoutMotion = () =>
  useSyncExternalStore(subscribe, () => active);
