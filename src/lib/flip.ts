import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import {
  DURATION,
  EASE_CALM_CSS,
  motionPreset,
  prefersReducedMotion,
} from "./motion";

/**
 * Rows glide to their new places after something the user did there (D84):
 * pin, star, sort, reorder, Move up / down. The one reorder technique for
 * Notes, Starred and the Library: positions are captured before the change
 * and, once the list renders it, each moved row slides from where it was
 * with WAAPI `translate`, which never fights dnd-kit's or Motion's
 * `transform`. Rows are measured only then, so typing (which re-renders the
 * lists) costs nothing extra. Minimal and reduced motion: rows change at once.
 */
const WINDOW_MS = 700;

type Rect = { left: number; top: number };

export function createFlip({
  scope,
  rows,
  idOf,
}: {
  /** Rows to capture, in the whole document (e.g. `#notes-column [data-note-row]`). */
  scope: string;
  /** Rows inside the list that plays. */
  rows: string;
  idOf: (row: HTMLElement) => string | undefined;
}) {
  let pending: { rects: Map<string, Rect>; expiresAt: number } | null = null;
  let running: Animation[] = [];
  // A short window after each change, for lists that also fold rows in or out.
  let active = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  const cancel = () => {
    for (const anim of running) anim.cancel();
    running = [];
  };

  /** Notes where every row is; call right before the change. */
  const capture = () => {
    if (!prefersReducedMotion()) {
      const rects = new Map<string, Rect>();
      for (const row of document.querySelectorAll<HTMLElement>(scope)) {
        const id = idOf(row);
        if (!id) continue;
        const rect = row.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        rects.set(id, { left: rect.left, top: rect.top });
      }
      if (rects.size > 0) {
        pending = { rects, expiresAt: Date.now() + WINDOW_MS };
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
  };

  const play = (list: HTMLElement | null) => {
    const job = pending;
    if (!job) return;
    if (!list || Date.now() > job.expiresAt || prefersReducedMotion()) {
      pending = null;
      return;
    }
    // Rows still gliding from a quick earlier change are measured where they
    // really sit, not where their running slide shows them.
    if (running.length > 0) cancel();
    const moves: { row: HTMLElement; dx: number; dy: number }[] = [];
    for (const row of list.querySelectorAll<HTMLElement>(rows)) {
      const id = idOf(row);
      const before = id ? job.rects.get(id) : undefined;
      if (!before) continue;
      const after = row.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) moves.push({ row, dx, dy });
    }
    // A write may render on a later snapshot: keep the positions until a row moves.
    if (moves.length === 0) return;
    pending = null;
    if (motionPreset() === "minimal") return;
    for (const { row, dx, dy } of moves) {
      running.push(
        row.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], {
          duration: DURATION.slow * 1000,
          easing: EASE_CALM_CSS,
        }),
      );
    }
  };

  return {
    capture,
    cancel,
    /** True for a moment after `capture`. */
    useActive: () => useSyncExternalStore(subscribe, () => active),
    /** Plays the moves once the list has rendered a change (`key` changes with it). */
    usePlay: (list: { current: HTMLElement | null }, key: string) => {
      useEffect(() => cancel, []);
      useLayoutEffect(() => play(list.current), [list, key]);
    },
  };
}
