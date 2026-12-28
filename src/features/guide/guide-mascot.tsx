import { useEffect, useRef, useState } from "react";
import { useUiStore } from "@/stores/ui-store";
import type { AnimationItem } from "lottie-web";
import { useMediaQuery } from "@/lib/use-media-query";

/** Still logo: shown until the animation is ready, and if it cannot load. */
export const GUIDE_LOGO = "/Kawaii Gold Slime with Embossed N-64x64.png";
const MASCOT_ANIMATION = "/guide-mascot.json";

/**
 * The Guide button's animated mascot (D103). The Lottie player and the
 * animation load after the app shows; until then, or on failure, the still
 * logo stays. Paused while held or dragged; first frame only with reduced
 * motion (D84).
 */
export function GuideMascot({ paused }: { paused: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const animation = useRef<AnimationItem | null>(null);
  const [ready, setReady] = useState(false);
  // Minimal and Disabled presets (D130) keep the still first frame too.
  const preset = useUiStore((state) => state.motionPreset);
  const reducedMotion =
    useMediaQuery("(prefers-reduced-motion: reduce)") ||
    preset === "disabled" ||
    preset === "minimal";

  useEffect(() => {
    let cancelled = false;
    let item: AnimationItem | null = null;
    void (async () => {
      try {
        const [{ default: lottie }, data] = await Promise.all([
          import("lottie-web/build/player/lottie_light"),
          fetch(MASCOT_ANIMATION).then((response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json() as Promise<unknown>;
          }),
        ]);
        if (cancelled || !box.current) return;
        item = lottie.loadAnimation({
          container: box.current,
          renderer: "svg",
          loop: true,
          autoplay: false,
          animationData: data,
        });
        animation.current = item;
        item.addEventListener("DOMLoaded", () => {
          if (!cancelled) setReady(true);
        });
      } catch (error) {
        // The still logo stays.
        console.warn("Guide mascot animation failed to load", error);
      }
    })();
    return () => {
      cancelled = true;
      item?.destroy();
      animation.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const item = animation.current;
    if (!ready || !item) return;
    if (reducedMotion) item.goToAndStop(0, true);
    else if (paused) item.pause();
    else item.play();
  }, [ready, paused, reducedMotion]);

  return (
    <span className="relative block size-full">
      {!ready && (
        <img
          src={GUIDE_LOGO}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full"
        />
      )}
      <span ref={box} aria-hidden className="absolute inset-0 [&>svg]:block" />
    </span>
  );
}
