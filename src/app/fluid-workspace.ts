import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { motionPreset, speedFactor } from "@/lib/motion";
import { useUiStore } from "@/stores/ui-store";

/**
 * Fluid Workspace (D130): when a side column collapses or expands, or Focus
 * mode turns on or off, the columns to its right glide to their new places
 * instead of jumping. Only their position animates (a `translate` from where
 * they were), never a width, so the editor reflows once and nothing measures
 * per frame. Old positions are read in the store listener, which runs before
 * React re-renders. Balanced and Expressive only; 768px and up.
 */
export function useFluidWorkspace(
  targets: readonly RefObject<HTMLElement | null>[],
  enabled: boolean,
) {
  const targetsRef = useRef(targets);
  const beforeRef = useRef<Map<HTMLElement, number> | null>(null);
  const animsRef = useRef<Map<HTMLElement, Animation>>(new Map());

  useLayoutEffect(() => {
    targetsRef.current = targets;
  });

  useEffect(
    () =>
      useUiStore.subscribe((state, previous) => {
        if (
          beforeRef.current === null &&
          (state.booksSidebarOpen !== previous.booksSidebarOpen ||
            state.notesPanelOpen !== previous.notesPanelOpen ||
            state.focusMode !== previous.focusMode)
        ) {
          const positions = new Map<HTMLElement, number>();
          for (const ref of targetsRef.current) {
            const el = ref.current;
            if (el && el.offsetWidth > 0) {
              positions.set(el, el.getBoundingClientRect().left);
            }
          }
          if (positions.size > 0) beforeRef.current = positions;
        }
      }),
    [],
  );

  // After every render, but only does work right after a column change.
  useLayoutEffect(() => {
    const positions = beforeRef.current;
    beforeRef.current = null;
    if (!positions || !enabled) return;

    const preset = motionPreset();
    const shouldAnimate = preset !== "disabled" && preset !== "minimal";

    for (const [el, from] of positions) {
      animsRef.current.get(el)?.cancel();
      animsRef.current.delete(el);
      if (!shouldAnimate || el.offsetWidth === 0) continue;
      const dx = from - el.getBoundingClientRect().left;
      if (Math.abs(dx) < 1) continue;
      const anim = el.animate(
        [{ translate: `${dx}px 0` }, { translate: "0 0" }],
        {
          duration: 240 * speedFactor(),
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        },
      );
      animsRef.current.set(el, anim);
      anim.onfinish = () => {
        if (animsRef.current.get(el) === anim) animsRef.current.delete(el);
      };
    }
  });
}
