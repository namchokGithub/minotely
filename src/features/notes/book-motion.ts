import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { restorePanelScroll } from "@/app/book-panel-fold";
import {
  bookTransition,
  prefersReducedMotion,
  speedFactor,
} from "@/lib/motion";

/** Cards after this many arrive together, so a long book is never slow to show. */
const CASCADE_MAX = 8;
/** Smooth expo-out deceleration for fluid wave entrances. */
const EASE_FLUID = "cubic-bezier(0.16, 1, 0.3, 1)";
const SPRING_EASE =
  "linear(0, 0.25 6%, 0.61 14%, 0.88 23%, 1.02 32%, 1.045 40%, 1.03 50%, 1.008 64%, 0.998 80%, 1)";
/** Tighter per-card stagger (ms) so visible cards move as one continuous wave. */
const WAVE_STAGGER_MS = 18;

const isPhone = () => window.matchMedia("(max-width: 767.98px)").matches;

type BookDirection = 1 | -1;

/**
 * Living Notebook book transitions (D130) for the Notes column:
 * - Crossfades the Book header (with a soft directional nudge on Balanced /
 *   Expressive, plus glyph morph on Expressive).
 * - Slides and cascades visible Note Cards in the direction of sidebar
 *   navigation (moving down the Library list slides content gently upward;
 *   moving up slides gently downward).
 * - Cancels in-flight WAAPI animations on rapid switching so transitions stay
 *   responsive, enter-only, and never block clicks or typing.
 */
export function useBookEnterMotion({
  bookId,
  bookIndex = -1,
  filterKey,
  panelOpen = true,
  ready,
  rowIds,
  listRef,
  glyphRef,
  titleRef,
}: {
  bookId: string | undefined;
  /** Index of the active book in the Library sidebar, for directional slide. */
  bookIndex?: number;
  filterKey: string;
  panelOpen?: boolean;
  ready: boolean;
  /** Notes now shown; rows of the last book still leaving are not counted. */
  rowIds: string[];
  listRef: RefObject<HTMLElement | null>;
  glyphRef: RefObject<HTMLElement | null>;
  titleRef?: RefObject<HTMLElement | null>;
}) {
  const shown = useRef({ bookId, bookIndex, filterKey, panelOpen });
  const pending = useRef<{
    reason: "book" | "filter" | "reopen";
    direction: BookDirection;
  } | null>(null);
  const runningRef = useRef<Animation[]>([]);

  const cancelRunning = () => {
    for (const anim of runningRef.current) anim.cancel();
    runningRef.current = [];
  };

  useEffect(() => cancelRunning, []);

  // Before paint, so the new header and rows never show in place first.
  useLayoutEffect(() => {
    const previous = shown.current;
    const reopened = !previous.panelOpen && panelOpen;
    if (
      previous.bookId === bookId &&
      previous.filterKey === filterKey &&
      !reopened
    ) {
      shown.current = { bookId, bookIndex, filterKey, panelOpen };
      return;
    }

    const direction: BookDirection =
      previous.bookIndex >= 0 &&
      bookIndex >= 0 &&
      bookIndex < previous.bookIndex
        ? -1
        : 1;
    shown.current = { bookId, bookIndex, filterKey, panelOpen };

    if (!bookId || !panelOpen || prefersReducedMotion()) return;
    const kind = bookTransition();
    if (kind === "none") return;

    if (reopened) {
      if (isPhone()) return;
      pending.current = { reason: "reopen", direction: 1 };
      if (kind === "morph") {
        const anim = morphGlyph(glyphRef.current);
        if (anim) runningRef.current.push(anim);
      }
    } else if (previous.bookId !== bookId) {
      if (!previous.bookId || isPhone()) return;
      cancelRunning();
      pending.current = { reason: "book", direction };
      const titleAnim = crossfadeHeader(
        titleRef?.current ?? null,
        kind === "fade" ? 0 : direction,
      );
      if (titleAnim) runningRef.current.push(titleAnim);
      const glyphAnim =
        kind === "morph"
          ? morphGlyph(glyphRef.current)
          : crossfadeHeader(glyphRef.current, 0);
      if (glyphAnim) runningRef.current.push(glyphAnim);
    } else {
      pending.current = { reason: "filter", direction: 1 };
    }
  }, [bookId, bookIndex, filterKey, panelOpen, glyphRef, titleRef]);

  // The list plays once its rows are there (a book's notes may still be loading),
  // before paint, so cards never show in place first and then jump back.
  useLayoutEffect(() => {
    if (!ready || !panelOpen || !pending.current) return;
    const { reason, direction } = pending.current;
    pending.current = null;
    const list = listRef.current;
    if (!list) return;

    const scroller = list.closest<HTMLElement>("[data-panel-scroll]");
    if (reason === "book" && scroller) {
      // Switching to another book starts cleanly at the top before measuring
      // which cards are in view.
      scroller.scrollTop = 0;
    } else if (reason === "reopen") {
      restorePanelScroll(scroller);
    }

    const kind = bookTransition();
    if (kind === "none") return;
    if (kind === "fade") {
      const anim = list.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 180 * speedFactor(),
        easing: EASE_FLUID,
      });
      runningRef.current.push(anim);
      return;
    }
    const anims = cascade(list, scroller, new Set(rowIds), direction);
    runningRef.current.push(...anims);
    // rowIds is read only when the list plays; a new array each render must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, bookId, filterKey, panelOpen, listRef]);
}

/** Directional Slide + Gallery Cascade: visible cards glide in as a soft wave. */
function cascade(
  list: HTMLElement,
  scroller: HTMLElement | null,
  shown: Set<string>,
  direction: BookDirection,
): Animation[] {
  const factor = speedFactor();
  const bounds = scroller?.getBoundingClientRect();
  const allRows = Array.from(
    list.querySelectorAll<HTMLElement>("[data-note-row]"),
  ).filter((child) => shown.has(child.dataset.noteRow ?? ""));
  // Only stagger cards inside the scroll viewport, sorted in visual reading
  // order (top-to-bottom, left-to-right) so Masonry columns wave cleanly across
  // rows rather than down column 0 then jumping back to the top of column 1.
  const visible =
    bounds && bounds.height > 0
      ? allRows
          .map((child) => ({ child, rect: child.getBoundingClientRect() }))
          .filter(
            ({ rect }) => rect.bottom > bounds.top && rect.top < bounds.bottom,
          )
          .sort(
            (a, b) =>
              Math.round(a.rect.top / 40) - Math.round(b.rect.top / 40) ||
              a.rect.left - b.rect.left,
          )
          .map(({ child }) => child)
      : allRows;

  const offset = direction * 10;
  return visible.map((child, index) =>
    child.animate(
      [
        { opacity: 0, translate: `0 ${offset}px`, scale: "0.985" },
        { opacity: 1, translate: "0 0", scale: "1" },
      ],
      {
        duration: 280 * factor,
        delay: Math.min(index, CASCADE_MAX) * WAVE_STAGGER_MS * factor,
        easing: EASE_FLUID,
        fill: "backwards",
      },
    ),
  );
}

/** Soft header crossfade (with a gentle directional nudge when direction !== 0). */
function crossfadeHeader(
  target: HTMLElement | null,
  direction: BookDirection | 0,
): Animation | null {
  if (!target) return null;
  const keyframes: Keyframe[] =
    direction === 0
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { opacity: 0, translate: `0 ${direction * 6}px` },
          { opacity: 1, translate: "0 0" },
        ];
  return target.animate(keyframes, {
    duration: 220 * speedFactor(),
    easing: EASE_FLUID,
  });
}

/**
 * Book Morph: the header glyph grows into the new book's icon where it
 * stands, with a small overshoot. No flight from the Library row: starting
 * there reads as the header jumping back to the old place (D130).
 */
function morphGlyph(target: HTMLElement | null): Animation | null {
  if (!target) return null;
  return target.animate(
    [
      { scale: "0.5", rotate: "-14deg", opacity: 0 },
      { scale: "1", rotate: "0deg", opacity: 1 },
    ],
    {
      duration: 340 * speedFactor(),
      easing: SPRING_EASE,
    },
  );
}
