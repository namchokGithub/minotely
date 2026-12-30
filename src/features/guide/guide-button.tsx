import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { toGuideCorner, useUiStore, type GuideCorner } from "@/stores/ui-store";
import { GREETINGS } from "./guide-content";
import { GuideHelpCenter } from "./guide-center";
import { GuideMascot } from "./guide-mascot";
import { MASCOT_CHEER_EVENT } from "./mascot-cheer";
import { EASE_CALM_CSS, speedFactor } from "@/lib/motion";

/** The greeting shows this long after the app opens, and stays this long. */
const GREETING_DELAY_MS = 800;
const GREETING_SHOWN_MS = 7000;
/** Mouse hover: the greeting shows after this pause and hides this long after leaving. */
const HOVER_SHOW_MS = 250;
const HOVER_HIDE_MS = 400;

type Greeting = (typeof GREETINGS)[number];

/** A random greeting, other than `current` when there is a choice. */
function randomGreeting(current?: Greeting): Greeting {
  const pool = GREETINGS.filter((greeting) => greeting !== current);
  return pool[Math.floor(Math.random() * pool.length)] ?? GREETINGS[0];
}

/**
 * The logo button's size in px: the one place to change it (the mascot fills
 * it), and its gap from the window's sides.
 */
const BUTTON_SIZE = 150;
const SIDE_GAP = 16;
/**
 * Gap from the bottom: clear of the page's statistics bar and view switch
 * (Reading / Editor / Source / Timeline); phones keep the bottom menu clear when it shows.
 */
const BOTTOM_GAP = 48;
const BOTTOM_NAV_GAP = 88;
/** Top corners sit below the header row (its buttons stay reachable). */
const TOP_GAP = 64;
/** A press that moves less than this is a click, not a drag. */
const DRAG_THRESHOLD_PX = 5;
/** Touch: hold this long before dragging, so a swipe still scrolls. */
const TOUCH_HOLD_MS = 300;

type Point = { left: number; top: number };

type Drag = {
  pointerId: number;
  startX: number;
  startY: number;
  /** The button's left and top when the press began. */
  left: number;
  top: number;
  /** Mouse: right away. Touch: after holding still for TOUCH_HOLD_MS. */
  armed: boolean;
  moved: boolean;
  holdTimer?: ReturnType<typeof setTimeout>;
};

function useViewportSize() {
  const [size, setSize] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  useEffect(() => {
    const onResize = () =>
      setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

/**
 * Guide (D71): the logo at the bottom right opens a panel listing every tool
 * in the app, with a filter. A reminder only; nothing in it runs an action.
 * Phones get it too, without the keyboard shortcuts. The logo can be dragged
 * (touch: hold first) and snaps to the nearest corner, kept on this device.
 */
export function GuideButton({ aboveBottomNav }: { aboveBottomNav: boolean }) {
  const open = useUiStore((state) => state.guideOpen);
  const setOpen = useUiStore((state) => state.setGuideOpen);
  const mode = useUiStore((state) => state.guideMode);
  const canDock = useMediaQuery("(min-width: 1024px)");
  const isDockedDesktop = mode === "docked" && canDock;
  const effectiveDialogMode = mode === "full" ? "full" : "floating";
  // Mascot reaction (D130, Expressive): a little hop for a new page or an unlock.
  const mascotRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const hop = () =>
      mascotRef.current?.animate(
        [
          { translate: "0 0", rotate: "0deg" },
          { translate: "0 -10px", rotate: "-10deg", offset: 0.4 },
          { translate: "0 0", rotate: "4deg", offset: 0.75 },
          { translate: "0 0", rotate: "0deg" },
        ],
        { duration: 400 * speedFactor(), easing: EASE_CALM_CSS },
      );
    window.addEventListener(MASCOT_CHEER_EVENT, hop);
    return () => window.removeEventListener(MASCOT_CHEER_EVENT, hop);
  }, []);
  // A random greeting when the app opens (a new tab or a reload), and a new
  // one each time the mouse comes over the mascot.
  const [greeting, setGreeting] = useState(() => randomGreeting());
  const [greetingShown, setGreetingShown] = useState(false);
  const greetingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => {
    greetingTimer.current = setTimeout(() => {
      setGreetingShown(true);
      greetingTimer.current = setTimeout(
        () => setGreetingShown(false),
        GREETING_SHOWN_MS,
      );
    }, GREETING_DELAY_MS);
    return () => clearTimeout(greetingTimer.current);
  }, []);

  const isPhone = useMediaQuery("(max-width: 767.98px)");
  // Phones: bottom corners only; the header and menus fill the top.
  const savedCorner = toGuideCorner(useUiStore((state) => state.guideCorner));
  const corner: GuideCorner = isPhone
    ? savedCorner.endsWith("left")
      ? "bottom-left"
      : "bottom-right"
    : savedCorner;
  const setCorner = useUiStore((state) => state.setGuideCorner);
  const viewport = useViewportSize();
  /** While dragging: where the button is; on release it snaps to the nearest corner. */
  const [live, setLive] = useState<Point | null>(null);
  const [holding, setHolding] = useState(false);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);

  const bottomGap = isPhone && aboveBottomNav ? BOTTOM_NAV_GAP : BOTTOM_GAP;
  const maxLeft = Math.max(0, viewport.width - BUTTON_SIZE);
  const maxTop = Math.max(0, viewport.height - BUTTON_SIZE);
  const cornerPoint: Point = {
    left: corner.endsWith("left")
      ? SIDE_GAP
      : viewport.width - BUTTON_SIZE - SIDE_GAP,
    top: corner.startsWith("top")
      ? TOP_GAP
      : viewport.height - BUTTON_SIZE - bottomGap,
  };
  const point = live ?? cornerPoint;
  // The bubble opens toward the middle of the window.
  const onLeft = point.left + BUTTON_SIZE / 2 < viewport.width / 2;

  // Mouse only: touch has no hover, and a drag hides the greeting.
  const onHoverStart = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse" || open || drag.current) return;
    clearTimeout(greetingTimer.current);
    // Moving between the mascot and its bubble keeps the same greeting.
    if (greetingShown) return;
    greetingTimer.current = setTimeout(() => {
      setGreeting((current) => randomGreeting(current));
      setGreetingShown(true);
    }, HOVER_SHOW_MS);
  };
  const onHoverEnd = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(greetingTimer.current);
    greetingTimer.current = setTimeout(
      () => setGreetingShown(false),
      HOVER_HIDE_MS,
    );
  };

  const openGuide = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    clearTimeout(greetingTimer.current);
    setGreetingShown(false);
    setOpen(true);
  };

  const endDrag = () => {
    const current = drag.current;
    if (current?.holdTimer) clearTimeout(current.holdTimer);
    drag.current = null;
    setHolding(false);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const touch = event.pointerType !== "mouse";
    const current: Drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      armed: !touch,
      moved: false,
    };
    if (touch) {
      current.holdTimer = setTimeout(() => {
        current.armed = true;
        setHolding(true);
      }, TOUCH_HOLD_MS);
    }
    drag.current = current;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (!current.armed) {
      // Touch moved before the hold ended: a swipe, not a drag.
      if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) endDrag();
      return;
    }
    if (!current.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
    current.moved = true;
    clearTimeout(greetingTimer.current);
    setGreetingShown(false);
    setLive({
      left: Math.min(Math.max(current.left + dx, 0), maxLeft),
      top: Math.min(Math.max(current.top + dy, 0), maxTop),
    });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.moved) {
      // The click that follows a drag must not open the Guide.
      suppressClick.current = true;
      if (live) {
        // Snap to the nearest corner (phones: the nearer bottom corner).
        const left = live.left + BUTTON_SIZE / 2 < viewport.width / 2;
        const top =
          !isPhone && live.top + BUTTON_SIZE / 2 < viewport.height / 2;
        setCorner(
          `${top ? "top" : "bottom"}-${left ? "left" : "right"}` as GuideCorner,
        );
      }
    } else if (current.armed && event.pointerType !== "mouse") {
      // A touch hold without moving: no click either.
      suppressClick.current = true;
    }
    setLive(null);
    endDrag();
  };

  // The panel opens in the button's corner (wider screens; phones get a bottom sheet).
  // It grows out of the logo's corner (D84); phones: from the bottom.
  const panelCorner = {
    "bottom-right":
      "md:right-4 md:bottom-4 md:left-auto md:origin-bottom-right",
    "bottom-left": "md:left-4 md:bottom-4 md:origin-bottom-left",
    "top-right":
      "md:right-4 md:top-4 md:bottom-auto md:left-auto md:origin-top-right",
    "top-left": "md:left-4 md:top-4 md:bottom-auto md:origin-top-left",
  }[corner];

  return (
    <>
      <div
        className={cn(
          "pointer-events-none fixed z-30",
          // Springs into its corner after a drag (D84); follows the pointer while dragging.
          !live &&
            "transition-[left,top] duration-(--motion-slow) ease-(--ease-spring) motion-reduce:transition-none",
        )}
        onPointerEnter={onHoverStart}
        onPointerLeave={onHoverEnd}
        style={{
          left: point.left,
          top: point.top,
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
        }}
      >
        {/* Speech bubble from the logo: a random greeting (D71). Click opens the Guide. */}
        <div
          role="status"
          aria-hidden={!greetingShown}
          className={cn(
            // Pops out of the logo with the spring (D84).
            "absolute top-1/2 w-max max-w-60 -translate-y-1/2 rounded-2xl border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md transition-[opacity,translate,scale] duration-(--motion-base) ease-(--ease-spring) motion-reduce:transition-none",
            onLeft
              ? "left-full ml-2 origin-left"
              : "right-full mr-2 origin-right",
            greetingShown
              ? "pointer-events-auto translate-x-0 scale-100 opacity-100"
              : cn(
                  "scale-90 opacity-0",
                  onLeft ? "-translate-x-2" : "translate-x-2",
                ),
          )}
        >
          <button
            type="button"
            tabIndex={greetingShown ? 0 : -1}
            onClick={openGuide}
            className="block pr-4 text-left outline-none focus-visible:underline"
          >
            <span className="block font-medium">{greeting.en}</span>
            <span className="block text-xs text-muted-foreground">
              {greeting.th}
            </span>
          </button>
          <button
            type="button"
            tabIndex={greetingShown ? 0 : -1}
            aria-label="Close"
            onClick={() => setGreetingShown(false)}
            className="absolute top-1.5 right-1.5 rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-3.5" />
          </button>
          {/* Tail pointing at the logo. */}
          <span
            aria-hidden
            className={cn(
              "absolute top-1/2 size-3 -translate-y-1/2 rotate-45 bg-popover",
              onLeft
                ? "-left-1.5 border-b border-l"
                : "-right-1.5 border-t border-r",
            )}
          />
        </div>
        <button
          type="button"
          aria-label="Guide: what Minotely can do. Drag to move."
          title="Guide · drag to move"
          onClick={openGuide}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            setLive(null);
            endDrag();
          }}
          onContextMenu={(event) => event.preventDefault()}
          className={cn(
            // No frame: the logo alone; the focus ring shows only for keyboard focus.
            // `touch-none`: the browser must not scroll while the logo is dragged.
            "pointer-events-auto size-full cursor-grab touch-none rounded-lg transition-transform duration-(--motion-fast) outline-none select-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing motion-reduce:transition-none [-webkit-touch-callout:none]",
            (holding || live) && "scale-110",
          )}
        >
          {/* Animated (D103), tilts on hover; still while held or dragged (D84). */}
          <span ref={mascotRef} className="guide-mascot block size-full">
            <GuideMascot paused={holding || Boolean(live)} />
          </span>
        </button>
      </div>
      <Dialog open={open && !isDockedDesktop} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className={cn(
            "flex flex-col gap-0 overflow-hidden p-0",
            effectiveDialogMode === "full"
              ? "top-auto bottom-0 left-0 h-[88dvh] max-w-full translate-x-0 translate-y-0 rounded-b-none sm:max-w-full md:top-1/2 md:bottom-auto md:left-1/2 md:h-[min(720px,calc(100dvh-3rem))] md:w-[min(1020px,calc(100vw-3rem))] md:max-w-[1020px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl"
              : cn(
                  // Phones: a sheet from the bottom. Wider: a floating panel in the mascot's corner.
                  "top-auto bottom-0 left-0 h-[85dvh] max-w-full translate-x-0 translate-y-0 rounded-b-none sm:max-w-full",
                  "md:h-[min(620px,calc(100dvh-2rem))] md:w-[400px] md:max-w-[400px] md:rounded-2xl",
                  panelCorner,
                ),
          )}
        >
          <DialogTitle className="sr-only">Minotely Guide</DialogTitle>
          <DialogDescription className="sr-only">
            Interactive Help Center for Minotely features, tools, and shortcuts.
          </DialogDescription>
          <GuideHelpCenter
            mode={effectiveDialogMode}
            onClose={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Docked Side Panel rendered beside the Editor on wide viewports (>= 1024px). */
export function GuideDockedPanel() {
  const setOpen = useUiStore((state) => state.setGuideOpen);
  return (
    <aside
      aria-label="Minotely Help Center"
      className="motion-slide-in-end hidden h-full w-[380px] shrink-0 overflow-hidden lg:flex lg:flex-col lg:rounded-panel lg:bg-surface lg:shadow-panel"
    >
      <GuideHelpCenter mode="docked" onClose={() => setOpen(false)} />
    </aside>
  );
}
