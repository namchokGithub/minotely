import { createFlip } from "@/lib/flip";

/**
 * Book rows glide to their new places after Move up / Move down (D84), with
 * the same FLIP as the Notes rows. dnd-kit owns the row's `transform` while
 * dragging; the glide uses the separate `translate` property.
 */
const booksFlip = createFlip({
  scope: "[data-book-row]",
  rows: "[data-book-row]",
  idOf: (row) => row.dataset.bookRow,
});

/** Notes where every book row is, then makes the change. */
export function withBooksLayout(change: () => void) {
  booksFlip.capture();
  change();
}

/** Plays the glide once the Library list renders the new order. */
export const useBooksFlip = booksFlip.usePlay;

/** A drag takes over: no glide keeps running under it. */
export const cancelBooksFlip = booksFlip.cancel;
