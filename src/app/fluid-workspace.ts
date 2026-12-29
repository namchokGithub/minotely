import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { motionPreset, speedFactor } from "@/lib/motion";
import { useUiStore } from "@/stores/ui-store";

/**
 * Fluid Workspace (D130): when a side column collapses or expands, or Focus
 * mode turns on or off, the page column glides to its new place instead of
 * jumping. Only its position animates (a `translate` from where it was), never
 * a width, so the editor reflows once and nothing measures per frame. The old
 * place is read in the store listener, which runs before React re-renders.
 * Balanced and Expressive only; 768px and up.
 */
export function useFluidWorkspace(
  mainRef: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  const before = useRef<number | null>(null);
  const animRef = useRef<Animation | null>(null);

  useEffect(
    () =>
      useUiStore.subscribe((state, previous) => {
        if (
          before.current === null &&
          mainRef.current &&
          (state.booksSidebarOpen !== previous.booksSidebarOpen ||
            state.notesPanelOpen !== previous.notesPanelOpen ||
            state.focusMode !== previous.focusMode)
        ) {
          before.current = mainRef.current.getBoundingClientRect().left;
        }
      }),
    [mainRef],
  );

  // After every render, but only does work right after a column change.
  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    const main = mainRef.current;
    if (from === null || !main || !enabled) return;
    animRef.current?.cancel();
    animRef.current = null;
    const preset = motionPreset();
    if (preset === "disabled" || preset === "minimal") return;
    const dx = from - main.getBoundingClientRect().left;
    if (Math.abs(dx) < 1) return;
    const anim = main.animate(
      [{ translate: `${dx}px 0` }, { translate: "0 0" }],
      {
        duration: 240 * speedFactor(),
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    );
    animRef.current = anim;
    anim.onfinish = () => {
      if (animRef.current === anim) animRef.current = null;
    };
  });
}
