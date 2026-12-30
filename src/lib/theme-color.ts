/**
 * Adaptive theme (D133). A theme is a seed: an OKLCH hue and a chroma scale
 * relative to the default Sage accent (c = 1 is `oklch(0.55 0.07 152)`). The
 * tones per Light and Dark mode live in src/index.css, so a seed only sets
 * `--theme-h` and `--theme-c` on <html>: nothing re-renders or remounts.
 */
export type ThemeSeed = { h: number; c: number };

export const THEME_MODES = [
  "default",
  "cover",
  "background",
  "custom",
] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  default: "Default",
  cover: "Adaptive Cover",
  background: "Adaptive Background",
  custom: "Custom color",
};

export const THEME_INTENSITIES = ["subtle", "balanced", "vivid"] as const;
export type ThemeIntensity = (typeof THEME_INTENSITIES)[number];
export const THEME_INTENSITY_LABELS: Record<ThemeIntensity, string> = {
  subtle: "Subtle",
  balanced: "Balanced",
  vivid: "Vivid",
};
const INTENSITY: Record<ThemeIntensity, number> = {
  subtle: 0.6,
  balanced: 1,
  vivid: 1.4,
};

export const SURFACE_TINTS = ["none", "soft", "rich"] as const;
export type SurfaceTint = (typeof SURFACE_TINTS)[number];
export const SURFACE_TINT_LABELS: Record<SurfaceTint, string> = {
  none: "None",
  soft: "Soft",
  rich: "Rich",
};
const TINT: Record<SurfaceTint, number> = { none: 0, soft: 1, rich: 2.5 };

export const DEFAULT_SEED: ThemeSeed = { h: 152, c: 1 };

/** Muted accent presets; the stored accent is a preset id or a `#rrggbb` hex. */
export const THEME_PRESETS = [
  { id: "sage", label: "Sage Green", seed: DEFAULT_SEED },
  { id: "dusty-blue", label: "Dusty Blue", seed: { h: 258, c: 1.05 } },
  { id: "lavender", label: "Soft Lavender", seed: { h: 302, c: 1 } },
  { id: "warm-sand", label: "Warm Sand", seed: { h: 70, c: 0.9 } },
  { id: "dusty-rose", label: "Dusty Rose", seed: { h: 6, c: 0.95 } },
  { id: "slate", label: "Slate", seed: { h: 255, c: 0.35 } },
] as const satisfies readonly { id: string; label: string; seed: ThemeSeed }[];
export type ThemePresetId = (typeof THEME_PRESETS)[number]["id"];
export const DEFAULT_ACCENT: ThemePresetId = "sage";

const HEX = /^#[0-9a-f]{6}$/i;

const pick = <T extends string>(
  list: readonly T[],
  value: unknown,
  fallback: T,
) => (list.includes(value as T) ? (value as T) : fallback);
export const toThemeMode = (value: unknown) =>
  pick(THEME_MODES, value, "default");
export const toThemeIntensity = (value: unknown) =>
  pick(THEME_INTENSITIES, value, "balanced");
export const toSurfaceTint = (value: unknown) =>
  pick(SURFACE_TINTS, value, "soft");
export function toAccentColor(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_ACCENT;
  if (HEX.test(value)) return value.toLowerCase();
  return THEME_PRESETS.some((p) => p.id === value) ? value : DEFAULT_ACCENT;
}

/** CSS color of a seed at the Light accent tone, for swatches. */
export const seedCss = ({ h, c }: ThemeSeed) =>
  `oklch(0.55 ${(0.07 * c).toFixed(4)} ${h.toFixed(1)})`;

const toLinear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

/** OKLCH lightness, chroma and hue (degrees) of an sRGB color, 0–255 channels. */
export function rgbToOklch(r: number, g: number, b: number) {
  const lr = toLinear(r / 255);
  const lg = toLinear(g / 255);
  const lb = toLinear(b / 255);
  const l = Math.cbrt(
    0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb,
  );
  const m = Math.cbrt(
    0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb,
  );
  const s = Math.cbrt(
    0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb,
  );
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return { l: L, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h };
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * A seed from any color: keep its hue, fold its chroma into a muted range so a
 * neon pick still reads calm next to the Sage default.
 */
export function seedFromChroma(h: number, chroma: number): ThemeSeed {
  return { h, c: clamp(chroma / 0.09, 0.2, 1.15) };
}

export function seedFromHex(hex: string): ThemeSeed | null {
  if (!HEX.test(hex)) return null;
  const n = Number.parseInt(hex.slice(1), 16);
  const { c, h } = rgbToOklch((n >> 16) & 255, (n >> 8) & 255, n & 255);
  return seedFromChroma(h, c);
}

/** The seed of a stored accent: a preset id or a custom hex. */
export function accentSeed(accent: string): ThemeSeed {
  const preset = THEME_PRESETS.find((p) => p.id === accent);
  return preset?.seed ?? seedFromHex(accent) ?? DEFAULT_SEED;
}

/** Read before first paint by the inline script in index.html. */
export const THEME_VARS_KEY = "minotely-theme-vars";

/**
 * Puts the seed on <html>. The hue moves the short way round (350° to 10°
 * passes through 0°, not every color) because `--theme-h` glides (motion.css).
 */
export function applyThemeSeed(
  seed: ThemeSeed,
  intensity: ThemeIntensity,
  tint: SurfaceTint,
) {
  const style = document.documentElement.style;
  const current = Number.parseFloat(style.getPropertyValue("--theme-h"));
  let h = seed.h;
  if (Number.isFinite(current)) h += 360 * Math.round((current - h) / 360);
  const vars = {
    "--theme-h": h.toFixed(1),
    "--theme-c": (seed.c * INTENSITY[intensity]).toFixed(3),
    "--surface-tint": String(TINT[tint]),
  };
  for (const [name, value] of Object.entries(vars)) {
    if (style.getPropertyValue(name) !== value) style.setProperty(name, value);
  }
  try {
    localStorage.setItem(THEME_VARS_KEY, JSON.stringify(vars));
  } catch {
    // Storage blocked: the first paint uses the default until the app loads.
  }
}
