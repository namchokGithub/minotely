import {
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { DURATION, EASE_CALM, prefersReducedMotion } from "@/lib/motion";

/**
 * Book rows slide to their new place after Move up / Move down (D84). Like the
 * Notes rows, rows are measured only for a moment after the action, so nothing
 * is measured the rest of the time. dnd-kit owns the row's `transform` while
 * dragging, so the slide uses the separate `translate` property.
 */
const WINDOW_MS = 700;
let active = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Turns measuring on, then makes the change a frame later (rows note where they were). */
export function withBooksLayout(change: () => void) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    active = false;
    notify();
  }, WINDOW_MS);
  if (!active) {
    active = true;
    notify();
  }
  requestAnimationFrame(change);
}

/** Ref for a book row: slides it from its old place when it moves during the window. */
export function useBookRowSlide<T extends HTMLElement>(
  setNodeRef: (node: T | null) => void,
  isDragging: boolean,
) {
  const measuring = useSyncExternalStore(subscribe, () => active);
  const row = useRef<T | null>(null);
  const lastTop = useRef<number | null>(null);

  useLayoutEffect(() => {
    const node = row.current;
    if (isDragging && node) {
      // Cancel any in-flight Move up/down slide so dnd-kit owns the row cleanly.
      for (const anim of node.getAnimations()) anim.cancel();
    }
    if (!measuring || !node || isDragging) {
      lastTop.current = null;
      return;
    }
    const top = node.offsetTop;
    const from = lastTop.current;
    lastTop.current = top;
    if (from === null || from === top || prefersReducedMotion()) return;
    node.animate([{ translate: `0 ${from - top}px` }, { translate: "0 0" }], {
      duration: DURATION.slow * 1000,
      easing: `cubic-bezier(${EASE_CALM.join(",")})`,
    });
  });

  return useCallback(
    (node: T | null) => {
      row.current = node;
      setNodeRef(node);
    },
    [setNodeRef],
  );
}
