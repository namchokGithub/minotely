import { useEffect, useLayoutEffect, type RefObject } from "react";
import { createFlip } from "@/lib/flip";
import {
  DURATION,
  EASE_CALM_CSS,
  motionPreset,
  prefersReducedMotion,
  speedFactor,
} from "@/lib/motion";

/**
 * Notes rows (Notes column and Starred) move to their new places (D84) only
 * for a moment after something the user did there: pin, sort, view, move up
 * or down, delete or restore. The rest of the time no row is measured, so
 * typing in a note (which re-renders the list) costs nothing extra.
 */
const notesFlip = createFlip({
  scope: "#notes-column [data-note-row]",
  rows: "[data-note-row]",
  idOf: (row) => row.dataset.noteRow,
});

export const pulseNotesLayout = notesFlip.capture;

/**
 * Position-only FLIP for in-place list/grid/masonry changes (sort, pin,
 * reorder, card size): positions are captured before `change`, so cards glide
 * cleanly even across Masonry columns.
 */
export function withNotesLayout(change: () => void) {
  notesFlip.capture();
  change();
}

/** True for a moment after a change the user made (rows fold in or out then). */
export const useNotesLayoutMotion = notesFlip.useActive;

/** Plays the FLIP in a notes list that has no View Wave (Starred). */
export const useNotesListFlip = notesFlip.usePlay;

let viewPending: number | null = null;

/**
 * Soft View Wave for switching between List, Grid and Gallery (or Gallery
 * layout modes), where card anatomy changes.
 */
export function withNotesViewTransition(change: () => void) {
  if (!prefersReducedMotion()) viewPending = Date.now() + 700;
  change();
}

/** Consumes a pending FLIP or View Wave in `NotesPanel`, before paint. */
export function useNotesFlip(
  listRef: RefObject<HTMLElement | null>,
  triggerKey: string,
) {
  notesFlip.usePlay(listRef, triggerKey);
  useEffect(() => cancelRowWave, []);

  useLayoutEffect(() => {
    const expiresAt = viewPending;
    if (expiresAt === null) return;
    viewPending = null;
    const list = listRef.current;
    if (!list || Date.now() > expiresAt || prefersReducedMotion()) return;
    notesFlip.cancel();
    waveRows(list);
  }, [listRef, triggerKey]);
}

/** Cards after this many arrive together, so a long list is never slow to show. */
const WAVE_MAX = 8;
const WAVE_STAGGER_MS = 16;

/** Row animations of the last wave or fade, so a new one starts clean. */
let waveRunning: Animation[] = [];

export function cancelRowWave() {
  for (const anim of waveRunning) anim.cancel();
  waveRunning = [];
}

/**
 * The one list wave (D130), for the View Wave and the Book Cascade: rows in
 * view arrive in reading order (top to bottom, then left to right, so Masonry
 * columns wave across rows), each a little later; Minimal fades the list.
 * `only` limits it to rows now shown (rows still leaving are skipped);
 * `direction` is where the rows come from (1: below, -1: above).
 */
export function waveRows(
  list: HTMLElement,
  { only, direction = 1 }: { only?: Set<string>; direction?: 1 | -1 } = {},
) {
  cancelRowWave();
  if (prefersReducedMotion()) return;
  if (motionPreset() === "minimal") {
    waveRunning.push(
      list.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: DURATION.base * 1000,
        easing: EASE_CALM_CSS,
      }),
    );
    return;
  }
  const factor = speedFactor();
  const bounds = list
    .closest<HTMLElement>("[data-panel-scroll]")
    ?.getBoundingClientRect();
  const rows = Array.from(
    list.querySelectorAll<HTMLElement>("[data-note-row]"),
  ).filter((row) => !only || only.has(row.dataset.noteRow ?? ""));
  const visible =
    bounds && bounds.height > 0
      ? rows
          .map((row) => ({ row, rect: row.getBoundingClientRect() }))
          .filter(
            ({ rect }) => rect.bottom > bounds.top && rect.top < bounds.bottom,
          )
          .sort(
            (a, b) =>
              Math.round(a.rect.top / 40) - Math.round(b.rect.top / 40) ||
              a.rect.left - b.rect.left,
          )
          .map(({ row }) => row)
      : rows;
  visible.forEach((row, index) => {
    waveRunning.push(
      row.animate(
        [
          { opacity: 0, translate: `0 ${direction * 8}px`, scale: "0.99" },
          { opacity: 1, translate: "0 0", scale: "1" },
        ],
        {
          duration: DURATION.slow * 1000,
          delay: Math.min(index, WAVE_MAX) * WAVE_STAGGER_MS * factor,
          easing: EASE_CALM_CSS,
          fill: "backwards",
        },
      ),
    );
  });
}
