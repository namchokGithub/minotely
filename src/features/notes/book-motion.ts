import { useLayoutEffect, useRef, type RefObject } from "react";
import {
  bookTransition,
  prefersReducedMotion,
  speedFactor,
  STAGGER,
} from "@/lib/motion";

/** Cards after this many arrive together, so a long book is never slow to show. */
const CASCADE_MAX = 8;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const isPhone = () => window.matchMedia("(max-width: 767.98px)").matches;

/**
 * Living Notebook book transitions (D130) for the Notes column. When another
 * book opens: Fade fades the list in, Gallery Cascade lets the first cards rise
 * one after another, and Book Morph also grows the book's glyph in the
 * column header. Filtering by tag or status cascades the
 * same way. Enter only, on rows already in place (Web Animations on
 * `translate` and opacity, which Motion's layout `transform` never touches),
 * so clicks and keys work at once. Not on first paint, and not on phones,
 * where the whole Notes screen already slides in.
 */
export function useBookEnterMotion({
  bookId,
  filterKey,
  ready,
  rowIds,
  listRef,
  glyphRef,
}: {
  bookId: string | undefined;
  filterKey: string;
  ready: boolean;
  /** Notes now shown; rows of the last book still leaving are not counted. */
  rowIds: string[];
  listRef: RefObject<HTMLElement | null>;
  glyphRef: RefObject<HTMLElement | null>;
}) {
  const shown = useRef({ bookId, filterKey });
  const pending = useRef<"book" | "filter" | null>(null);

  // Before paint, so the new header and rows never show in place first.
  useLayoutEffect(() => {
    const previous = shown.current;
    if (previous.bookId === bookId && previous.filterKey === filterKey) return;
    shown.current = { bookId, filterKey };
    if (!bookId || prefersReducedMotion()) return;
    if (previous.bookId !== bookId) {
      if (!previous.bookId || isPhone()) return;
      pending.current = "book";
      if (bookTransition() === "morph") morphGlyph(glyphRef.current);
    } else {
      pending.current = "filter";
    }
  }, [bookId, filterKey, glyphRef]);

  // The list plays once its rows are there (a book's notes may still be loading),
  // before paint, so cards never show in place first and then jump back.
  useLayoutEffect(() => {
    if (!ready || !pending.current) return;
    pending.current = null;
    const list = listRef.current;
    if (!list) return;
    const kind = bookTransition();
    if (kind === "none") return;
    if (kind === "fade") {
      list.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 180 * speedFactor(),
        easing: EASE,
      });
      return;
    }
    cascade(list, new Set(rowIds));
    // rowIds is read only when the list plays; a new array each render must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, bookId, filterKey, listRef]);
}

/** Gallery Cascade: the first cards rise in one after another. */
function cascade(list: HTMLElement, shown: Set<string>) {
  const factor = speedFactor();
  const rows = Array.from(list.children).filter((child) =>
    shown.has((child as HTMLElement).dataset.noteRow ?? ""),
  );
  rows.forEach((child, index) => {
    child.animate(
      [
        { opacity: 0, translate: "0 10px" },
        { opacity: 1, translate: "0 0" },
      ],
      {
        duration: 240 * factor,
        delay: Math.min(index, CASCADE_MAX) * STAGGER * 1000 * 1.5 * factor,
        easing: EASE,
        fill: "backwards",
      },
    );
  });
}

/**
 * Book Morph: the header glyph grows into the new book's icon where it
 * stands, with a small overshoot. No flight from the Library row: starting
 * there reads as the header jumping back to the old place (D130).
 */
function morphGlyph(target: HTMLElement | null) {
  if (!target) return;
  target.animate(
    [
      { scale: "0.4", rotate: "-20deg", opacity: 0 },
      { scale: "1", rotate: "0deg", opacity: 1 },
    ],
    {
      duration: 400 * speedFactor(),
      easing:
        "linear(0, 0.25 6%, 0.61 14%, 0.88 23%, 1.02 32%, 1.045 40%, 1.03 50%, 1.008 64%, 0.998 80%, 1)",
    },
  );
}
