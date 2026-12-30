import { useEffect } from "react";
import { useUid } from "@/features/auth/auth-context";
import { isCustomColor } from "@/features/books/appearance";
import { usePageBackground } from "@/features/editor/page-background";
import { imageSeed, cachedImageSeed } from "@/lib/palette";
import {
  DEFAULT_SEED,
  applyThemeSeed,
  seedFromChroma,
  seedFromHex,
  toSurfaceTint,
  toThemeIntensity,
  toThemeMode,
  type ThemeSeed,
} from "@/lib/theme-color";
import { useUiStore } from "@/stores/ui-store";
import { useRouteIds } from "./use-route-ids";

/** Hue and chroma of the Tailwind 500 shade behind each preset book color. */
const BOOK_SEEDS: Record<string, [h: number, chroma: number]> = {
  gray: [286, 0.016],
  red: [25, 0.237],
  orange: [48, 0.213],
  amber: [70, 0.188],
  green: [150, 0.219],
  teal: [183, 0.14],
  blue: [260, 0.214],
  indigo: [277, 0.233],
  purple: [304, 0.265],
  pink: [354, 0.241],
};

function bookSeed(color: string | undefined): ThemeSeed | null {
  if (!color) return null;
  if (isCustomColor(color)) return seedFromHex(color);
  const known = BOOK_SEEDS[color];
  return known ? seedFromChroma(known[0], known[1]) : null;
}

/**
 * Adaptive Cover and Adaptive Background (D133): the accent follows the open
 * note's cover or background, then its book's color, then Sage. Renders
 * nothing; it only sets CSS variables on <html>, so the editor never
 * remounts. While an image is read the previous colors stay, and a read that
 * finishes after the next note opened is dropped.
 */
export function AdaptiveTheme() {
  const uid = useUid();
  const mode = toThemeMode(useUiStore((state) => state.themeMode));
  const intensity = toThemeIntensity(
    useUiStore((state) => state.themeIntensity),
  );
  const tint = toSurfaceTint(useUiStore((state) => state.surfaceTint));
  const { book, note } = useRouteIds();
  const deviceBackground = usePageBackground(uid);
  const background = note?.background ?? deviceBackground;

  const adaptive = mode === "cover" || mode === "background";
  const imageUrl = !adaptive
    ? ""
    : mode === "cover"
      ? (note?.cover?.imageUrl ?? "")
      : background.opacity > 0
        ? background.imageUrl
        : "";
  // A background color needs no image read; the image is drawn over it.
  const colorSeed =
    mode === "background" && !imageUrl && background.opacity > 0
      ? seedFromHex(background.color ?? "")
      : null;
  const fallbackKey = JSON.stringify(colorSeed ?? bookSeed(book?.color));

  useEffect(() => {
    if (!adaptive) return;
    const fallback: ThemeSeed = JSON.parse(fallbackKey) ?? DEFAULT_SEED;
    const apply = (seed: ThemeSeed | null) =>
      applyThemeSeed(seed ?? fallback, intensity, tint);
    if (!imageUrl) {
      apply(null);
      return;
    }
    const cached = cachedImageSeed(imageUrl);
    if (cached !== undefined) {
      apply(cached);
      return;
    }
    let live = true;
    void imageSeed(imageUrl).then((seed) => {
      if (live) apply(seed);
    });
    return () => {
      live = false;
    };
  }, [adaptive, imageUrl, fallbackKey, intensity, tint]);

  return null;
}
