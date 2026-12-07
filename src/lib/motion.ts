import { flushSync } from "react-dom";

/**
 * Minotely motion system (D84), for Motion for React and View Transitions.
 * Same speeds and curves as src/app/motion.css; change both together.
 */

/** Seconds, as Motion expects. */
export const DURATION = {
  fast: 0.12,
  base: 0.18,
  slow: 0.24,
  signature: 0.4,
} as const;

/** Calm: quick start, long soft landing (`--ease-calm`). */
export const EASE_CALM = [0.22, 1, 0.36, 1] as const;
/** Leaving (`--ease-exit`). */
export const EASE_EXIT = [0.4, 0, 1, 1] as const;

/** Default for movement: settles in about 240 ms without bouncing. */
export const SPRING_CALM = {
  type: "spring",
  stiffness: 520,
  damping: 42,
  mass: 0.9,
} as const;
/** Playful: a small overshoot, for indicators that slide to a new place. */
export const SPRING_PLAYFUL = {
  type: "spring",
  stiffness: 560,
  damping: 30,
  mass: 0.8,
} as const;

/** Each item of a list that opens waits this much longer, up to `STAGGER_MAX` items. */
export const STAGGER = 0.02;
export const STAGGER_MAX = 5;

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Runs a DOM-changing update inside a View Transition: the page crossfades
 * from before to after. Browsers without View Transitions, and reduced
 * motion, just run the update. `kind` names a CSS variant in motion.css
 * (`html[data-transition=…]`); "paper" keeps the editor text still.
 *
 * `settled` is for updates that reach the DOM later (a Firestore write whose
 * snapshot arrives after the call): the transition waits until it returns true,
 * at most 300 ms.
 */
export function withViewTransition(
  update: () => void,
  { kind, settled }: { kind?: "paper"; settled?: () => boolean } = {},
): void {
  if (!document.startViewTransition || prefersReducedMotion()) {
    update();
    return;
  }
  const root = document.documentElement;
  if (kind) root.dataset.transition = kind;
  const transition = document.startViewTransition(async () => {
    flushSync(update);
    if (settled) await until(settled, 300);
  });
  void transition.finished.finally(() => {
    if (kind && root.dataset.transition === kind) {
      delete root.dataset.transition;
    }
  });
}

/** Resolves when `check()` is true after a DOM change, or after `timeout` ms. */
function until(check: () => boolean, timeout: number): Promise<void> {
  if (check()) return Promise.resolve();
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (check()) done();
    });
    const timer = setTimeout(done, timeout);
    function done() {
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    }
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
    });
  });
}

/** A short side-to-side shake, e.g. for a wrong password (D84). */
export function shake(element: Element | null | undefined) {
  if (!element || prefersReducedMotion()) return;
  element.animate(
    [
      { translate: "0" },
      { translate: "-6px" },
      { translate: "5px" },
      { translate: "-3px" },
      { translate: "2px" },
      { translate: "0" },
    ],
    { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
}
