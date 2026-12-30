import type { Variants } from "motion/react";
import {
  DURATION,
  EASE_CALM,
  EASE_EXIT,
  isExpressive,
  motionPreset,
  prefersReducedMotion,
  speedFactor,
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
 *
 * Living Notebook (D130): cards rise a little as they arrive (Paper Rise,
 * not in Minimal), and in Expressive a row or card that leaves tilts and
 * drifts away like a loose sheet (Paper Flutter).
 */
export type RowMotion = { animate: boolean; order: number; card?: boolean };

const still = { duration: 0 };
/** Reduced motion and Disabled change rows at once: `MotionConfig` keeps height and opacity moving. */
const moves = ({ animate }: RowMotion) => animate && !prefersReducedMotion();
const leave = (motion: RowMotion) =>
  moves(motion) ? { duration: DURATION.fast, ease: EASE_EXIT } : still;
const enter = (motion: RowMotion) =>
  moves(motion)
    ? {
        duration: DURATION.base,
        ease: EASE_CALM,
        delay: Math.min(motion.order, STAGGER_MAX) * STAGGER * speedFactor(),
      }
    : still;

/** A leaving sheet takes a little longer than a plain exit, still under 240 ms. */
const flutter = (motion: RowMotion) =>
  moves(motion) ? { duration: DURATION.slow, ease: EASE_CALM } : still;

const ROW_CLOSED = (motion: RowMotion) => ({
  height: 0,
  opacity: 0,
  scale: 1,
  overflow: "hidden",
  transition: leave(motion),
});

export const ROW_VARIANTS: Variants = {
  closed: ROW_CLOSED,
  open: (motion: RowMotion) => ({
    height: "auto",
    opacity: 1,
    scale: 1,
    x: 0,
    rotate: 0,
    transitionEnd: { overflow: "visible" },
    transition: enter(motion),
  }),
  gone: (motion: RowMotion) =>
    isExpressive()
      ? {
          height: 0,
          opacity: 0,
          x: 24,
          rotate: 1.5,
          overflow: "hidden",
          transition: flutter(motion),
        }
      : ROW_CLOSED(motion),
  cardClosed: (motion: RowMotion) => ({
    opacity: 0,
    scale: 0.96,
    y: motionPreset() === "minimal" ? 0 : 8,
    transition: leave(motion),
  }),
  cardOpen: (motion: RowMotion) => ({
    height: "auto",
    opacity: 1,
    scale: 1,
    y: 0,
    rotate: 0,
    overflow: "visible",
    transition: { ...enter(motion), height: still },
  }),
  cardGone: (motion: RowMotion) =>
    isExpressive()
      ? {
          opacity: 0,
          scale: 0.92,
          y: -12,
          rotate: -5,
          transition: flutter(motion),
        }
      : { opacity: 0, scale: 0.96, transition: leave(motion) },
};

/** Variant names for a row in this view. */
export const rowStates = (card: boolean | undefined) =>
  card
    ? ({
        initial: "cardClosed",
        animate: "cardOpen",
        exit: "cardGone",
      } as const)
    : ({ initial: "closed", animate: "open", exit: "gone" } as const);

export const STILL_ROW: RowMotion = { animate: false, order: 0 };
