import type { Variants } from "motion/react";
import {
  DURATION,
  EASE_CALM,
  EASE_EXIT,
  STAGGER,
  STAGGER_MAX,
} from "@/lib/motion";

/**
 * How a Notes or Trash row enters or leaves (D84). Rows only move after
 * something the user did there (`animate`): a sub-page tree opening or
 * closing, a delete or restore, a pin or sort; opening another book or a
 * change from another device shows the new rows at once. `order` is the row's
 * place under the page that opened, for a short stagger.
 *
 * Cards (Gallery, Grid) have their own variants: they fade and shrink instead
 * of folding, and always end at their natural height, so switching from List
 * (whose rows fold) never leaves a card clipped.
 */
export type RowMotion = { animate: boolean; order: number; card?: boolean };

const still = { duration: 0 };
const leave = ({ animate }: RowMotion) =>
  animate ? { duration: DURATION.fast, ease: EASE_EXIT } : still;
const enter = ({ animate, order }: RowMotion) =>
  animate
    ? {
        duration: DURATION.base,
        ease: EASE_CALM,
        delay: Math.min(order, STAGGER_MAX) * STAGGER,
      }
    : still;

export const ROW_VARIANTS: Variants = {
  closed: (motion: RowMotion) => ({
    height: 0,
    opacity: 0,
    scale: 1,
    overflow: "hidden",
    transition: leave(motion),
  }),
  open: (motion: RowMotion) => ({
    height: "auto",
    opacity: 1,
    scale: 1,
    transitionEnd: { overflow: "visible" },
    transition: enter(motion),
  }),
  cardClosed: (motion: RowMotion) => ({
    opacity: 0,
    scale: 0.96,
    transition: leave(motion),
  }),
  cardOpen: (motion: RowMotion) => ({
    height: "auto",
    opacity: 1,
    scale: 1,
    overflow: "visible",
    transition: { ...enter(motion), height: still },
  }),
};

/** Variant names for a row in this view. */
export const rowStates = (card: boolean | undefined) =>
  card
    ? ({
        initial: "cardClosed",
        animate: "cardOpen",
        exit: "cardClosed",
      } as const)
    : ({ initial: "closed", animate: "open", exit: "closed" } as const);

export const STILL_ROW: RowMotion = { animate: false, order: 0 };
