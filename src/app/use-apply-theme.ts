import { useEffect, useRef } from "react";
import { withViewTransition } from "@/lib/motion";
import { linkColorHex } from "@/features/editor/links";
import { useUiStore } from "@/stores/ui-store";
import {
  DEFAULT_SEED,
  accentSeed,
  applyThemeSeed,
  toAccentColor,
  toSurfaceTint,
  toThemeIntensity,
  toThemeMode,
} from "@/lib/theme-color";

export function useApplyTheme() {
  const theme = useUiStore((state) => state.theme);
  const linkColor = useUiStore((state) => state.linkColor);
  const first = useRef(true);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    // A theme change crossfades the whole app (D84); the first paint does not.
    const change = () => withViewTransition(apply);
    if (first.current) {
      first.current = false;
      apply();
    } else change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--link-color",
      linkColorHex(linkColor),
    );
  }, [linkColor]);

  // Theme color (D133): only CSS variables on <html>, so nothing remounts.
  const mode = toThemeMode(useUiStore((state) => state.themeMode));
  const accent = toAccentColor(useUiStore((state) => state.accentColor));
  const intensity = toThemeIntensity(
    useUiStore((state) => state.themeIntensity),
  );
  const tint = toSurfaceTint(useUiStore((state) => state.surfaceTint));
  useEffect(() => {
    applyThemeSeed(
      mode === "custom" ? accentSeed(accent) : DEFAULT_SEED,
      intensity,
      tint,
    );
  }, [mode, accent, intensity, tint]);
}
