import type { Variants } from "motion/react";
import {
  DURATION,
  EASE_CALM,
  EASE_EXIT,
  STAGGER,
  STAGGER_MAX,
} from "@/lib/motion";

/**
 * How a Notes row enters or leaves (D84). Rows only move when a sub-page tree
 * is expanded or collapsed (`animate`); opening another book, sorting or
 * creating a note shows the new rows at once. `order` is the row's place under
 * the page that opened, for a short stagger.
 */
export type RowMotion = { animate: boolean; order: number };

export const ROW_VARIANTS: Variants = {
  closed: ({ animate }: RowMotion) => ({
    height: 0,
    opacity: 0,
    overflow: "hidden",
    transition: animate
      ? { duration: DURATION.fast, ease: EASE_EXIT }
      : { duration: 0 },
  }),
  open: ({ animate, order }: RowMotion) => ({
    height: "auto",
    opacity: 1,
    transitionEnd: { overflow: "visible" },
    transition: animate
      ? {
          duration: DURATION.base,
          ease: EASE_CALM,
          delay: Math.min(order, STAGGER_MAX) * STAGGER,
        }
      : { duration: 0 },
  }),
};

export const STILL_ROW: RowMotion = { animate: false, order: 0 };
