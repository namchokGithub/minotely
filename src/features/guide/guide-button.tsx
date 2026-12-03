import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMediaQuery } from "@/lib/use-media-query";
import { shortcut } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { useUiStore, type GuidePosition } from "@/stores/ui-store";
import { GUIDE, GREETINGS, type GuideSection } from "./guide-content";

const LOGO = "/Kawaii Gold Slime with Embossed N-64x64.png";

/** The greeting shows this long after the app opens, and stays this long. */
const GREETING_DELAY_MS = 800;
const GREETING_SHOWN_MS = 7000;

/** The logo button's size, and the gap it keeps from the window's edges, in px. */
const BUTTON_SIZE = 64;
const EDGE_GAP = 8;
/** A press that moves less than this is a click, not a drag. */
const DRAG_THRESHOLD_PX = 5;
/** Touch: hold this long before dragging, so a swipe still scrolls. */
const TOUCH_HOLD_MS = 300;
/** Phones: the bottom menu's height plus a gap, kept clear when it shows. */
const BOTTOM_NAV_ROOM = 64;

type Drag = {
  pointerId: number;
  startX: number;
  startY: number;
  /** The button's right and bottom offsets when the press began. */
  right: number;
  bottom: number;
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
 * anywhere (touch: hold first); where it was left is kept on this device.
 */
export function GuideButton({ aboveBottomNav }: { aboveBottomNav: boolean }) {
  const [open, setOpen] = useState(false);
  // One random greeting each time the app opens (a new tab or a reload).
  const [greeting] = useState(
    () => GREETINGS[Math.floor(Math.random() * GREETINGS.length)],
  );
  const [greetingShown, setGreetingShown] = useState(false);
  useEffect(() => {
    const show = setTimeout(() => setGreetingShown(true), GREETING_DELAY_MS);
    const hide = setTimeout(
      () => setGreetingShown(false),
      GREETING_DELAY_MS + GREETING_SHOWN_MS,
    );
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, []);

  const saved = useUiStore((state) => state.guidePosition);
  const setSaved = useUiStore((state) => state.setGuidePosition);
  const viewport = useViewportSize();
  const isPhone = useMediaQuery("(max-width: 767.98px)");
  /** While dragging: the live position (saved when the drag ends). */
  const [live, setLive] = useState<GuidePosition | null>(null);
  const [holding, setHolding] = useState(false);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);

  const minBottom =
    EDGE_GAP + (isPhone && aboveBottomNav ? BOTTOM_NAV_ROOM : 0);
  /** Keeps the whole button inside the window (also after it shrinks). */
  const clampPosition = (position: GuidePosition): GuidePosition => ({
    right: Math.min(
      Math.max(position.right, EDGE_GAP),
      Math.max(EDGE_GAP, viewport.width - BUTTON_SIZE - EDGE_GAP),
    ),
    bottom: Math.min(
      Math.max(position.bottom, minBottom),
      Math.max(minBottom, viewport.height - BUTTON_SIZE - EDGE_GAP),
    ),
  });
  const position = live ?? (saved ? clampPosition(saved) : null);
  // The bubble opens toward the middle of the window.
  const bubbleOnRight =
    position !== null &&
    viewport.width - position.right - BUTTON_SIZE / 2 < viewport.width / 2;

  const openGuide = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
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
      right: viewport.width - rect.right,
      bottom: viewport.height - rect.bottom,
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
      // Touch moved before the hold ended: a scroll or swipe, not a drag.
      if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) endDrag();
      return;
    }
    if (!current.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
    current.moved = true;
    setGreetingShown(false);
    setLive(
      clampPosition({ right: current.right - dx, bottom: current.bottom - dy }),
    );
  };

  const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.moved) {
      // The click that follows a drag must not open the Guide.
      suppressClick.current = true;
      if (live) setSaved(live);
    } else if (current.armed && event.pointerType !== "mouse") {
      // A touch hold without moving: no click either.
      suppressClick.current = true;
    }
    setLive(null);
    endDrag();
  };

  return (
    <>
      <div
        className={cn(
          "pointer-events-none fixed z-30 size-16",
          !position &&
            cn(
              "right-4",
              aboveBottomNav ? "bottom-[5.5rem] md:bottom-5" : "bottom-5",
            ),
        )}
        style={
          position
            ? { right: position.right, bottom: position.bottom }
            : undefined
        }
      >
        {/* Speech bubble from the logo: a random greeting (D71). Click opens the Guide. */}
        <div
          role="status"
          aria-hidden={!greetingShown}
          className={cn(
            "absolute top-1/2 w-max max-w-60 -translate-y-1/2 rounded-2xl border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md transition-[opacity,translate] duration-200 motion-reduce:transition-none",
            bubbleOnRight ? "left-full ml-2" : "right-full mr-2",
            greetingShown
              ? "pointer-events-auto translate-x-0 opacity-100"
              : cn(
                  "opacity-0",
                  bubbleOnRight ? "-translate-x-2" : "translate-x-2",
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
              bubbleOnRight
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
            "pointer-events-auto size-16 cursor-grab touch-none rounded-lg transition-transform duration-150 outline-none select-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing motion-reduce:transition-none [-webkit-touch-callout:none]",
            (holding || live) && "scale-110",
          )}
        >
          <img
            src={LOGO}
            alt=""
            width={64}
            height={64}
            draggable={false}
            className="size-16"
          />
        </button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={cn(
            "flex flex-col gap-3 p-0",
            // Phones: a sheet from the bottom. Wider: a panel above the button.
            "top-auto bottom-0 left-0 h-[85dvh] max-w-full translate-x-0 translate-y-0 rounded-b-none sm:max-w-full",
            "md:right-4 md:bottom-4 md:left-auto md:h-[min(560px,calc(100dvh-2rem))] md:w-[380px] md:max-w-[380px] md:rounded-xl",
          )}
        >
          <GuidePanel />
        </DialogContent>
      </Dialog>
    </>
  );
}

function GuidePanel() {
  const [query, setQuery] = useState("");
  const isPhone = useMediaQuery("(max-width: 767.98px)");
  const sections = useMemo(() => filterGuide(query, isPhone), [query, isPhone]);
  const searching = query.trim() !== "";
  // The logo was dragged away from the bottom right (D71).
  const moved = useUiStore((state) => state.guidePosition !== null);
  const setGuidePosition = useUiStore((state) => state.setGuidePosition);

  return (
    <>
      <div className="flex items-center gap-3 px-4 pt-4 pr-12">
        <img src={LOGO} alt="" width={32} height={32} className="size-8" />
        <div className="min-w-0">
          <DialogTitle>Guide</DialogTitle>
          <DialogDescription className="text-xs">
            Everything Minotely can do, and how to reach it.
          </DialogDescription>
        </div>
      </div>
      <div className="relative px-4">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-6.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={query}
          placeholder="Find a tool…"
          aria-label="Find a tool"
          className="pl-8"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {sections.length === 0 && (
          <p className="py-8 text-center text-muted-foreground">
            Nothing matches “{query.trim()}”.
          </p>
        )}
        {sections.map((section) => (
          // Re-mounted when searching starts or stops, so matches show opened.
          <details
            key={`${section.id}-${searching}`}
            open={searching || undefined}
            className="group border-b last:border-b-0"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between py-2.5 font-medium select-none [&::-webkit-details-marker]:hidden">
              {section.title}
              <span
                aria-hidden
                className="text-muted-foreground transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none"
              >
                ›
              </span>
            </summary>
            <ul className="space-y-2.5 pb-3">
              {section.items.map((item) => (
                <li key={item.title}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="font-medium">{item.title}</span>
                    <span className="flex flex-wrap gap-1">
                      {item.type && (
                        <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                          {item.type}
                        </code>
                      )}
                      {!isPhone &&
                        item.keys?.map((keys, index) => (
                          <Fragment key={keys}>
                            {index > 0 && (
                              <span className="text-xs text-muted-foreground">
                                /
                              </span>
                            )}
                            <kbd className="rounded border bg-muted px-1 font-sans text-xs">
                              {shortcut(keys).label}
                            </kbd>
                          </Fragment>
                        ))}
                    </span>
                  </div>
                  {item.detail && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.detail}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      {moved && (
        <div className="border-t px-4 py-2 text-right">
          <button
            type="button"
            onClick={() => setGuidePosition(null)}
            className="rounded-sm text-xs text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Reset button position
          </button>
        </div>
      )}
    </>
  );
}

/** Sections and items that match `query` (title, detail or typed text); phones skip desktop-only ones. */
function filterGuide(query: string, isPhone: boolean): GuideSection[] {
  const q = query.trim().toLowerCase();
  return GUIDE.filter((section) => !(isPhone && section.desktop))
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (isPhone && item.desktop) return false;
        if (!q) return true;
        return [section.title, item.title, item.detail, item.type ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(q);
      }),
    }))
    .filter((section) => section.items.length > 0);
}
