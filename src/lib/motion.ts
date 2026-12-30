import { flushSync } from "react-dom";

/**
 * Minotely motion system (D84), for Motion for React and View Transitions.
 * Same speeds and curves as src/app/motion.css; change both together.
 */

/*
 * Living Notebook motion settings (D130), this device. They live as data
 * attributes on <html> (set before first paint by index.html and kept in step
 * by app-layout), so CSS and plain functions read one source.
 */
export type MotionPreset = "disabled" | "minimal" | "balanced" | "expressive";
export type MotionSpeed = "slow" | "normal" | "fast";
/** How the page moves when another note or sub-page opens; "auto" follows the preset. */
export type PageTransition =
  "auto" | "none" | "fade" | "slide" | "flip" | "rise";
/** How the Notes column changes when another book opens; "auto" follows the preset. */
export type BookTransition = "auto" | "none" | "fade" | "cascade" | "morph";

export const MOTION_PRESETS: MotionPreset[] = [
  "disabled",
  "minimal",
  "balanced",
  "expressive",
];
export const MOTION_SPEEDS: MotionSpeed[] = ["slow", "normal", "fast"];
export const PAGE_TRANSITIONS: PageTransition[] = [
  "auto",
  "none",
  "fade",
  "slide",
  "flip",
  "rise",
];
export const BOOK_TRANSITIONS: BookTransition[] = [
  "auto",
  "none",
  "fade",
  "cascade",
  "morph",
];

const pick = <T extends string>(list: T[], value: unknown, fallback: T): T =>
  list.find((item) => item === value) ?? fallback;
export const toMotionPreset = (value: unknown) =>
  pick(MOTION_PRESETS, value, "balanced");
export const toMotionSpeed = (value: unknown) =>
  pick(MOTION_SPEEDS, value, "normal");
export const toPageTransition = (value: unknown) =>
  pick(PAGE_TRANSITIONS, value, "auto");
export const toBookTransition = (value: unknown) =>
  pick(BOOK_TRANSITIONS, value, "auto");

/** Duration multiplier per speed; also `--motion-speed` in motion.css. */
export const SPEED_FACTOR: Record<MotionSpeed, number> = {
  slow: 1.25,
  normal: 1,
  fast: 0.75,
};

const rootData = () =>
  typeof document === "undefined" ? {} : document.documentElement.dataset;

/** The preset in effect: reduced motion in the system always reads as "disabled". */
export function motionPreset(): MotionPreset {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return "disabled";
  }
  return toMotionPreset(rootData().motion);
}

/** Duration multiplier of the Speed setting in effect. */
export const speedFactor = () =>
  SPEED_FACTOR[toMotionSpeed(rootData().motionSpeed)];

/** Seconds at Normal speed (`--motion-*` in motion.css). */
export const BASE_DURATION = {
  fast: 0.12,
  base: 0.18,
  slow: 0.24,
  signature: 0.4,
} as const;

/** Seconds, as Motion expects; scaled by the Speed setting. */
export const DURATION = {
  get fast() {
    return BASE_DURATION.fast * speedFactor();
  },
  get base() {
    return BASE_DURATION.base * speedFactor();
  },
  get slow() {
    return BASE_DURATION.slow * speedFactor();
  },
  get signature() {
    return BASE_DURATION.signature * speedFactor();
  },
};

/** Calm: quick start, long soft landing (`--ease-calm`). */
export const EASE_CALM = [0.22, 1, 0.36, 1] as const;
/** Leaving (`--ease-exit`). */
export const EASE_EXIT = [0.4, 0, 1, 1] as const;
/** `EASE_CALM` as a CSS easing, for WAAPI `animate()` and dnd-kit. */
export const EASE_CALM_CSS = `cubic-bezier(${EASE_CALM.join(", ")})`;
/** `--ease-spring`: a small overshoot that settles, for pops and morphs. */
export const EASE_SPRING_CSS =
  "linear(0, 0.25 6%, 0.61 14%, 0.88 23%, 1.02 32%, 1.045 40%, 1.03 50%, 1.008 64%, 0.998 80%, 1)";

/** Default for movement: settles in about 240 ms without bouncing. */
export const SPRING_CALM = {
  type: "spring",
  stiffness: 520,
  damping: 42,
  mass: 0.9,
} as const;

/** Each item of a list that opens waits this much longer, up to `STAGGER_MAX` items. */
export const STAGGER = 0.02;
export const STAGGER_MAX = 5;

/** Reduced motion in the system, or the Disabled preset (D130): change at once. */
export const prefersReducedMotion = () => motionPreset() === "disabled";

/** Where the new page comes from: later in the list (1), earlier (-1), or unknown (0). */
export type PageDirection = 1 | -1 | 0;

/**
 * The page transition in effect for opening another note ("note") or another
 * sub-page tab ("tab"). Auto: Minimal fades, Balanced slides, Expressive flips
 * notes. Sub-page tabs never flip: only the page content under the still tabs
 * moves, and pieces turning on their own edges read as broken (D130).
 */
export function pageTransition(
  context: "note" | "tab",
): Exclude<PageTransition, "auto"> {
  const preset = motionPreset();
  if (preset === "disabled") return "none";
  const chosen = toPageTransition(rootData().pageTransition);
  const kind =
    chosen !== "auto"
      ? preset === "minimal" && chosen !== "none"
        ? "fade"
        : chosen
      : preset === "minimal"
        ? "fade"
        : preset === "expressive"
          ? "flip"
          : "slide";
  return context === "tab" && kind === "flip" ? "slide" : kind;
}

/** The book transition in effect. Auto: Minimal fades, Balanced cascades, Expressive morphs (D130). */
export function bookTransition(): Exclude<BookTransition, "auto"> {
  const preset = motionPreset();
  if (preset === "disabled") return "none";
  const chosen = toBookTransition(rootData().bookTransition);
  if (chosen !== "auto")
    return preset === "minimal" && chosen !== "none" ? "fade" : chosen;
  if (preset === "minimal") return "fade";
  return preset === "expressive" ? "morph" : "cascade";
}

/** Expressive-only touches (Ink Reveal, Paper Flutter, mascot reactions). */
export const isExpressive = () => motionPreset() === "expressive";

/** A page enter: a setting, or "glide" for a sub-page tab (never set by hand). */
export type PageEnter = Exclude<PageTransition, "auto"> | "glide";

const PAGE_KEYFRAMES: Record<
  Exclude<PageEnter, "none">,
  (direction: PageDirection) => Keyframe[]
> = {
  fade: () => [{ opacity: 0 }, { opacity: 1 }],
  // Paper Slide: the new sheet arrives from the side it sits on in the list.
  slide: (direction) => [
    { opacity: 0, translate: `${(direction || 1) * 16}px 0` },
    { opacity: 1, translate: "0 0" },
  ],
  // Page Flip: a small turn on the spine edge; no transform stays afterwards.
  flip: (direction) => [
    {
      opacity: 0,
      transformOrigin: direction < 0 ? "right center" : "left center",
      transform: `perspective(1600px) rotateY(${direction < 0 ? 10 : -10}deg)`,
    },
    {
      opacity: 1,
      transformOrigin: direction < 0 ? "right center" : "left center",
      transform: "perspective(1600px) rotateY(0deg)",
    },
  ],
  // Sub-page tab: the content stays fully visible and glides a short way in.
  // Mounting the editor holds the main thread for several 70–120 ms stretches
  // (measured); content hidden until it settles read as a blank, then a jump.
  // `opacity: 1` also overrides the content's own CSS fade-in while it plays.
  glide: (direction) => [
    { opacity: 1, translate: `${(direction || 1) * 12}px 0` },
    { opacity: 1, translate: "0 0" },
  ],
  // Paper Rise: a new sheet lifts into place.
  rise: () => [
    { opacity: 0, translate: "0 12px", scale: "0.985" },
    { opacity: 1, translate: "0 0", scale: "1" },
  ],
};

/**
 * Plays an enter animation on the page sheet (outside ProseMirror, so nothing
 * remounts and the cursor and scroll stay). Enter only and never blocking:
 * the new note is already there and typing works while it plays (D130).
 */
export function playPage(
  elements: Element | Element[] | null | undefined,
  kind: PageEnter,
  direction: PageDirection = 0,
) {
  if (!elements || kind === "none" || prefersReducedMotion()) return;
  const keyframes = PAGE_KEYFRAMES[kind](direction);
  for (const element of Array.isArray(elements) ? elements : [elements]) {
    element.animate(keyframes, {
      duration: (kind === "flip" ? 320 : 240) * speedFactor(),
      easing: EASE_CALM_CSS,
    });
  }
}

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
    { duration: 320 * speedFactor(), easing: EASE_CALM_CSS },
  );
}
