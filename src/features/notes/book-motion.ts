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

/** The book's glyph in the Library that is on screen: the full list or the rail. */
function visibleBookGlyph(bookId: string): Element | null {
  for (const element of document.querySelectorAll(
    `[data-book-glyph="${bookId}"]`,
  )) {
    if (element.getClientRects().length > 0) return element;
  }
  return null;
}

/**
 * Living Notebook book transitions (D130) for the Notes column. When another
 * book opens: Fade fades the list in, Gallery Cascade lets the first cards rise
 * one after another, and Book Morph also flies the book's glyph from its
 * Library row into the column header. Filtering by tag or status cascades the
 * same way. Enter only, on rows already in place (Web Animations on
 * `translate` and opacity, which Motion's layout `transform` never touches),
 * so clicks and keys work at once. Not on first paint, and not on phones,
 * where the whole Notes screen already slides in.
 */
export function useBookEnterMotion({
  bookId,
  filterKey,
  ready,
  listRef,
  glyphRef,
}: {
  bookId: string | undefined;
  filterKey: string;
  ready: boolean;
  listRef: RefObject<HTMLElement | null>;
  glyphRef: RefObject<HTMLElement | null>;
}) {
  const shown = useRef({ bookId, filterKey });
  const pending = useRef<"book" | "filter" | null>(null);

  // Book Morph: measured before paint, from the Library glyph that was clicked.
  useLayoutEffect(() => {
    const previous = shown.current;
    if (previous.bookId === bookId && previous.filterKey === filterKey) return;
    shown.current = { bookId, filterKey };
    if (!bookId || prefersReducedMotion()) return;
    if (previous.bookId !== bookId) {
      if (!previous.bookId || isPhone()) return;
      pending.current = "book";
      if (bookTransition() === "morph") morphGlyph(bookId, glyphRef.current);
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
    cascade(list);
  }, [ready, bookId, filterKey, listRef]);
}

/** Gallery Cascade: the first cards rise in one after another. */
function cascade(list: HTMLElement) {
  const factor = speedFactor();
  Array.from(list.children).forEach((child, index) => {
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

/** Book Morph: the header glyph starts where the Library glyph is and settles in place. */
function morphGlyph(bookId: string, target: HTMLElement | null) {
  const source = visibleBookGlyph(bookId);
  if (!target || !source) return;
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (!to.width || !to.height) return;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const scale = from.width / to.width;
  target.animate(
    [
      { translate: `${dx}px ${dy}px`, scale: `${scale}` },
      { translate: "0 0", scale: "1" },
    ],
    { duration: 360 * speedFactor(), easing: EASE },
  );
}
