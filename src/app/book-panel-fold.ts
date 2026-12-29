import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { isExpressive, motionPreset, speedFactor } from "@/lib/motion";
import { useUiStore } from "@/stores/ui-store";

type ClosingRect = { left: number; width: number };

const EASE_FOLD = "cubic-bezier(0.4, 0, 0.2, 1)";
const EASE_UNFOLD = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Saved scroll position of the Book/Starred/Trash panel while it is hidden
 * (`display: none` resets scrollTop in browsers). Restored once on reopen when
 * the same panel/book key is still shown.
 */
let savedPanelScroll: { key: string; top: number } | null = null;

export function restorePanelScroll(scroller: HTMLElement | null) {
  if (!scroller || !savedPanelScroll) return;
  const key = scroller.dataset.panelScroll ?? "";
  if (key === savedPanelScroll.key && savedPanelScroll.top > 0) {
    scroller.scrollTop = savedPanelScroll.top;
  }
  savedPanelScroll = null;
}

/**
 * Finds the currently visible active Book/Starred/Trash icon in the Library
 * sidebar (either the expanded list or the collapsed rail) and plays a subtle
 * magnetic bounce when the Book panel snaps shut or releases open.
 */
function snapActiveBookGlyph(
  library: HTMLElement | null,
  direction: "snap" | "release",
) {
  if (!library) return;
  const preset = motionPreset();
  if (preset === "disabled" || preset === "minimal") return;
  const candidates = library.querySelectorAll<HTMLElement>(
    '[data-active-book-glyph="true"]',
  );
  // Pick the visible glyph (offsetParent is null when inside a display:none branch).
  const target = Array.from(candidates).find((el) => el.offsetParent !== null);
  if (!target) return;

  const factor = speedFactor();
  const keyframes: Keyframe[] =
    direction === "snap"
      ? [
          { scale: "1", translate: "0 0" },
          { scale: "1.18", translate: "2px 0", offset: 0.42 },
          { scale: "0.96", translate: "-1px 0", offset: 0.74 },
          { scale: "1", translate: "0 0" },
        ]
      : [
          { scale: "0.92", translate: "-1px 0" },
          { scale: "1.08", translate: "1px 0", offset: 0.45 },
          { scale: "1", translate: "0 0" },
        ];

  target.animate(keyframes, {
    duration: (direction === "snap" ? 260 : 220) * factor,
    delay: direction === "snap" ? 90 * factor : 0,
    easing: EASE_UNFOLD,
  });
}

/**
 * Book Fold + Magnetic Snap for the second panel (`#notes-column`).
 *
 * - On collapse: captures the panel's untransformed layout rect in the store
 *   subscriber so `#notes-column` floats out of flex flow in the same render
 *   that `<main>` expands via `useFluidWorkspace`, folds toward the Library
 *   spine (subtle 3D rotateY, translate, scale, fade), and hides (`md:hidden`)
 *   once settled.
 * - On expand: cancels any in-flight fold, restores the panel's saved scroll
 *   position before paint, and plays the reverse unfold.
 * - Preserves DOM state (never unmounts) and supports rapid interruptible
 *   toggling, reduced motion, and all Living Notebook motion presets.
 */
export function useBookPanelFold({
  panelRef,
  libraryRef,
  open,
  enabled,
}: {
  panelRef: RefObject<HTMLElement | null>;
  libraryRef: RefObject<HTMLElement | null>;
  open: boolean;
  enabled: boolean;
}) {
  const [closingRect, setClosingRect] = useState<ClosingRect | null>(null);
  const animRef = useRef<Animation | null>(null);
  const enabledRef = useRef(enabled);
  const prevOpen = useRef(open);

  useLayoutEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      animRef.current?.cancel();
      animRef.current = null;
    }
  }, [enabled]);

  // Capture untransformed layout geometry and scroll position synchronously
  // in the external store callback so the overlay rect batches with the render.
  useEffect(
    () =>
      useUiStore.subscribe((state, previous) => {
        if (previous.notesPanelOpen && !state.notesPanelOpen) {
          const panel = panelRef.current;
          if (!panel) return;
          const scroller = panel.querySelector<HTMLElement>(
            "[data-panel-scroll]",
          );
          if (scroller) {
            savedPanelScroll = {
              key: scroller.dataset.panelScroll ?? "",
              top: scroller.scrollTop,
            };
          }
          if (
            enabledRef.current &&
            motionPreset() !== "disabled" &&
            panel.offsetWidth > 0
          ) {
            setClosingRect({
              left: panel.offsetLeft,
              width: panel.offsetWidth,
            });
          } else {
            setClosingRect(null);
          }
        } else if (!previous.notesPanelOpen && state.notesPanelOpen) {
          setClosingRect(null);
        }
      }),
    [panelRef],
  );

  // Play reverse unfold and restore scroll when reopening, or clean up a
  // finished fold animation once React has committed `md:hidden`.
  useLayoutEffect(() => {
    const wasOpen = prevOpen.current;
    prevOpen.current = open;
    if (!open && closingRect === null && animRef.current) {
      animRef.current.cancel();
      animRef.current = null;
    }
    if (wasOpen === open || !open) return;

    animRef.current?.cancel();
    animRef.current = null;

    const panel = panelRef.current;
    if (panel) {
      restorePanelScroll(
        panel.querySelector<HTMLElement>("[data-panel-scroll]"),
      );
    }
    if (!enabled || !panel) return;

    const preset = motionPreset();
    if (preset === "disabled") return;

    const factor = speedFactor();
    const keyframes: Keyframe[] =
      preset === "minimal"
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            {
              opacity: 0,
              transformOrigin: "left center",
              transform: `perspective(1200px) rotateY(${isExpressive() ? -15 : -10}deg) translateX(-16px) scale(0.97)`,
            },
            {
              opacity: 1,
              transformOrigin: "left center",
              transform:
                "perspective(1200px) rotateY(0deg) translateX(0px) scale(1)",
            },
          ];

    const anim = panel.animate(keyframes, {
      duration: (preset === "minimal" ? 160 : 220) * factor,
      easing: EASE_UNFOLD,
    });
    animRef.current = anim;
    anim.onfinish = () => {
      if (animRef.current === anim) animRef.current = null;
    };
    snapActiveBookGlyph(libraryRef.current, "release");
  }, [open, closingRect, enabled, panelRef, libraryRef]);

  // Play the fold-out animation once the panel is positioned as an overlay.
  useLayoutEffect(() => {
    if (!closingRect || open || !enabled) return;
    const panel = panelRef.current;
    const preset = motionPreset();
    if (!panel || preset === "disabled") return;

    animRef.current?.cancel();
    const factor = speedFactor();
    const keyframes: Keyframe[] =
      preset === "minimal"
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            {
              opacity: 1,
              transformOrigin: "left center",
              transform:
                "perspective(1200px) rotateY(0deg) translateX(0px) scale(1)",
            },
            {
              opacity: 0,
              transformOrigin: "left center",
              transform: `perspective(1200px) rotateY(${isExpressive() ? -16 : -11}deg) translateX(-18px) scale(0.96)`,
            },
          ];

    const anim = panel.animate(keyframes, {
      duration: (preset === "minimal" ? 140 : 180) * factor,
      easing: EASE_FOLD,
      fill: "forwards",
    });
    animRef.current = anim;
    snapActiveBookGlyph(libraryRef.current, "snap");

    // Keep fill: "forwards" active until React commits `md:hidden` so the
    // panel never flashes back to opacity: 1 for a frame before hiding.
    anim.onfinish = () => {
      if (animRef.current !== anim) return;
      setClosingRect(null);
    };
  }, [closingRect, open, enabled, panelRef, libraryRef]);

  // Cleanup any running animation on unmount.
  useEffect(
    () => () => {
      animRef.current?.cancel();
      animRef.current = null;
    },
    [],
  );

  const closing = !open && enabled && closingRect !== null;
  const closingStyle: CSSProperties | undefined = closing
    ? { left: `${closingRect.left}px`, width: `${closingRect.width}px` }
    : undefined;

  return { closing, closingStyle };
}
