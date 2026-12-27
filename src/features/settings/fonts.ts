import { useEffect } from "react";

/**
 * Editor fonts (D68): the three system stacks and fonts from Google Fonts. A
 * web font is loaded only when chosen, with `display=swap`, so text shows in
 * the fallback until it arrives (also offline before it is cached).
 */
export const FONT_FAMILIES = [
  "sans",
  "serif",
  "mono",
  "ibm-plex-sans-thai",
  "sarabun",
  "noto-sans-thai",
  "inter",
  "plus-jakarta-sans",
  "roboto",
  "noto-sans-sc",
  "noto-sans-tc",
  "noto-sans-kr",
  "zen-kaku-gothic-new",
] as const;

export type FontFamily = (typeof FONT_FAMILIES)[number];

export const isFontFamily = (value: unknown): value is FontFamily =>
  FONT_FAMILIES.includes(value as FontFamily);

type WebFont = {
  /** Google Fonts families, first is the font; the rest are fallbacks loaded with it. */
  families: { name: string; weights: string }[];
};

type FontOption = { value: FontFamily; label: string; web?: WebFont };

/** Regular, semibold (headings) and bold where the font has them. */
const W = "400;600;700";

export const FONT_GROUPS: { label: string; fonts: FontOption[] }[] = [
  {
    label: "System",
    fonts: [
      { value: "sans", label: "Sans" },
      { value: "serif", label: "Serif" },
      { value: "mono", label: "Mono" },
    ],
  },
  {
    label: "Thai",
    fonts: [
      {
        value: "ibm-plex-sans-thai",
        label: "IBM Plex Sans Thai",
        web: { families: [{ name: "IBM Plex Sans Thai", weights: W }] },
      },
      {
        value: "sarabun",
        label: "Sarabun",
        web: { families: [{ name: "Sarabun", weights: W }] },
      },
      {
        value: "noto-sans-thai",
        label: "Noto Sans Thai",
        web: { families: [{ name: "Noto Sans Thai", weights: W }] },
      },
    ],
  },
  {
    label: "English",
    fonts: [
      {
        value: "inter",
        label: "Inter",
        web: { families: [{ name: "Inter", weights: W }] },
      },
      {
        value: "plus-jakarta-sans",
        label: "Plus Jakarta Sans",
        web: { families: [{ name: "Plus Jakarta Sans", weights: W }] },
      },
      {
        value: "roboto",
        label: "Roboto",
        web: { families: [{ name: "Roboto", weights: W }] },
      },
    ],
  },
  {
    label: "Others",
    fonts: [
      {
        value: "noto-sans-sc",
        label: "Noto Sans SC (Chinese, Simplified)",
        web: { families: [{ name: "Noto Sans SC", weights: W }] },
      },
      {
        value: "noto-sans-tc",
        label: "Noto Sans TC (Chinese, Traditional)",
        web: { families: [{ name: "Noto Sans TC", weights: W }] },
      },
      {
        value: "noto-sans-kr",
        label: "Noto Sans KR (Korean)",
        web: { families: [{ name: "Noto Sans KR", weights: W }] },
      },
      {
        value: "zen-kaku-gothic-new",
        label: "Zen Kaku Gothic New (Japanese)",
        // Zen Kaku Gothic New has no 600; Noto Sans JP covers what it lacks.
        web: {
          families: [
            { name: "Zen Kaku Gothic New", weights: "400;700" },
            { name: "Noto Sans JP", weights: W },
          ],
        },
      },
    ],
  },
];

const OPTIONS = new Map(
  FONT_GROUPS.flatMap((group) => group.fonts).map((font) => [font.value, font]),
);

export const fontLabel = (value: FontFamily) =>
  OPTIONS.get(value)?.label ?? "Sans";

/**
 * CSS `font-family` for a web font, ending with the app's sans stack, so text
 * the font lacks (Thai under Inter, say) uses the system font. Null for the
 * system stacks, which are CSS classes.
 */
export function webFontStack(value: FontFamily): string | null {
  const web = OPTIONS.get(value)?.web;
  if (!web) return null;
  const names = web.families.map((family) => `"${family.name}"`).join(", ");
  return `${names}, "Geist Variable", sans-serif`;
}

function stylesheetUrl(web: WebFont) {
  const families = web.families
    .map(
      (family) =>
        `family=${family.name.replaceAll(" ", "+")}:wght@${family.weights}`,
    )
    .join("&");
  return `https://fonts.googleapis.com/css2?${families}&display=swap`;
}

/** Google Fonts stylesheet URL for a web font; null for system stacks (Export HTML, D104). */
export function webFontStylesheet(value: FontFamily): string | null {
  const web = OPTIONS.get(value)?.web;
  return web ? stylesheetUrl(web) : null;
}

/** CSS `font-family` for any font key, system stacks included (text fonts, D69). */
export function fontStack(value: FontFamily): string {
  if (value === "serif") {
    return 'ui-serif, Georgia, Cambria, "Times New Roman", serif';
  }
  if (value === "mono") {
    return "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  }
  return webFontStack(value) ?? '"Geist Variable", sans-serif';
}

/** Adds a web font's stylesheet once; fonts already added stay. */
export function loadWebFont(value: FontFamily) {
  const web = OPTIONS.get(value)?.web;
  if (!web) return;
  const id = `minotely-font-${value}`;
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = stylesheetUrl(web);
  document.head.append(link);
}

/** Loads the chosen web font (the editor font setting, D68). */
export function useWebFont(value: FontFamily) {
  useEffect(() => loadWebFont(value), [value]);
}

/**
 * Loads every web font in `keys`, a space-separated list (stable for React),
 * such as the fonts used in a note's text (D69).
 */
export function useWebFonts(keys: string) {
  useEffect(() => {
    for (const key of keys.split(" ")) {
      if (isFontFamily(key)) loadWebFont(key);
    }
  }, [keys]);
}
