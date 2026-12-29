import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { motionPreset, prefersReducedMotion, speedFactor } from "@/lib/motion";

/**
 * Notes and Trash rows move to their new places (D84) only for a moment after
 * something the user did there: pin, sort, view, move up or down, delete or
 * restore. The rest of the time no row is measured, so typing in a note (which
 * re-renders the list) costs nothing extra.
 */
const WINDOW_MS = 700;
const FLIP_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const WAVE_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const WAVE_MAX = 8;
const WAVE_STAGGER_MS = 16;

let active = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

type Rect = { left: number; top: number };
type PendingTransition =
  | { kind: "flip"; rects: Map<string, Rect>; expiresAt: number }
  | { kind: "view"; expiresAt: number };

let pending: PendingTransition | null = null;

/** Snapshots current screen positions of all visible `[data-note-row]` elements. */
function captureRowRects(): Map<string, Rect> {
  const rects = new Map<string, Rect>();
  if (typeof document === "undefined") return rects;
  const rows = document.querySelectorAll<HTMLElement>(
    "#notes-column [data-note-row]",
  );
  for (const el of rows) {
    const id = el.dataset.noteRow;
    if (!id) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    rects.set(id, { left: rect.left, top: rect.top });
  }
  return rects;
}

export function pulseNotesLayout() {
  if (!prefersReducedMotion()) {
    const rects = captureRowRects();
    if (rects.size > 0) {
      pending = { kind: "flip", rects, expiresAt: Date.now() + WINDOW_MS };
    }
  }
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
 * Position-only FLIP transition for in-place list/grid/masonry changes
 * (sort, pin, reorder, card size). Captures positions synchronously before
 * applying `change` so cards glide cleanly even across Masonry columns.
 */
export function withNotesLayout(change: () => void) {
  pulseNotesLayout();
  change();
}

/**
 * Soft View Wave transition for switching between List, Grid, and Gallery
 * (or Gallery layout modes) where card anatomy changes.
 */
export function withNotesViewTransition(change: () => void) {
  if (!prefersReducedMotion()) {
    pending = { kind: "view", expiresAt: Date.now() + WINDOW_MS };
  }
  change();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useNotesLayoutMotion = () =>
  useSyncExternalStore(subscribe, () => active);

/**
 * Consumes pending FLIP or View Wave transitions in `NotesPanel` before paint.
 * Uses GPU WAAPI `translate` + `opacity` (never `scale` morphing) so cards
 * glide across Masonry columns without stretching text or cover images, and
 * cancels in-flight animations cleanly on rapid toggling.
 */
export function useNotesFlip(
  listRef: RefObject<HTMLElement | null>,
  triggerKey: string,
) {
  const runningRef = useRef<Animation[]>([]);

  const cancelRunning = () => {
    for (const anim of runningRef.current) anim.cancel();
    runningRef.current = [];
  };

  useEffect(() => cancelRunning, []);

  useLayoutEffect(() => {
    const job = pending;
    if (!job) return;
    if (Date.now() > job.expiresAt) {
      pending = null;
      return;
    }
    const list = listRef.current;
    if (!list || prefersReducedMotion()) {
      pending = null;
      return;
    }

    const factor = speedFactor();
    const preset = motionPreset();

    if (job.kind === "view") {
      pending = null;
      cancelRunning();
      const scroller = list.closest<HTMLElement>("[data-panel-scroll]");
      const bounds = scroller?.getBoundingClientRect();
      const allRows = Array.from(
        list.querySelectorAll<HTMLElement>("[data-note-row]"),
      );
      const visible =
        bounds && bounds.height > 0
          ? allRows
              .map((el) => ({ el, rect: el.getBoundingClientRect() }))
              .filter(
                ({ rect }) =>
                  rect.bottom > bounds.top && rect.top < bounds.bottom,
              )
              .sort(
                (a, b) =>
                  Math.round(a.rect.top / 40) - Math.round(b.rect.top / 40) ||
                  a.rect.left - b.rect.left,
              )
              .map(({ el }) => el)
          : allRows;

      if (preset === "minimal") {
        const anim = list.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 160 * factor,
          easing: WAVE_EASE,
        });
        runningRef.current.push(anim);
        return;
      }

      for (let i = 0; i < visible.length; i++) {
        const anim = visible[i].animate(
          [
            { opacity: 0, translate: "0 8px", scale: "0.99" },
            { opacity: 1, translate: "0 0", scale: "1" },
          ],
          {
            duration: 220 * factor,
            delay: Math.min(i, WAVE_MAX) * WAVE_STAGGER_MS * factor,
            easing: WAVE_EASE,
            fill: "backwards",
          },
        );
        runningRef.current.push(anim);
      }
      return;
    }

    // Position-only FLIP: check if any row actually moved before consuming `pending`
    // (async Firestore writes like Pin/Star may render on a subsequent snapshot).
    const rows = Array.from(
      list.querySelectorAll<HTMLElement>("[data-note-row]"),
    );
    const moves: { el: HTMLElement; dx: number; dy: number }[] = [];
    for (const el of rows) {
      const id = el.dataset.noteRow;
      if (!id) continue;
      const before = job.rects.get(id);
      if (!before) continue;
      const after = el.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
        moves.push({ el, dx, dy });
      }
    }

    if (moves.length === 0) return;
    pending = null;
    cancelRunning();

    if (preset === "minimal") return;
    for (const { el, dx, dy } of moves) {
      const anim = el.animate(
        [{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }],
        {
          duration: 240 * factor,
          easing: FLIP_EASE,
        },
      );
      runningRef.current.push(anim);
    }
  }, [listRef, triggerKey]);
}
