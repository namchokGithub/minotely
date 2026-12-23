/**
 * Divider styles (D94): one optional `divider` attribute on the existing
 * horizontalRule node. Only values that differ from the default are kept, so a
 * plain `---` stays `{ divider: null }`. Markdown is always `---`: the style
 * is left out of Markdown export, like image width. Decorative and Labeled
 * dividers also keep a short `text` (a symbol or a label).
 *
 * This module is plain data (no Tiptap), so Settings can clean the stored
 * default and presets (D95) without pulling the editor into the app shell.
 */

const option = <T extends string>(value: T, label: string) => ({
  value,
  label,
});

export const DIVIDER_STYLES = [
  option("solid", "Solid"),
  option("dashed", "Dashed"),
  option("dotted", "Dotted"),
  option("double", "Double"),
  option("fade", "Fade"),
  option("wavy", "Wavy"),
  option("zigzag", "Zigzag"),
  option("decorative", "Decorative"),
  option("labeled", "Labeled"),
];

/** Colors are keys; CSS maps each to a mid tone that reads in light and dark. */
export const DIVIDER_COLORS = [
  option("default", "Default"),
  option("gray", "Gray"),
  option("brown", "Brown"),
  option("yellow", "Yellow"),
  option("orange", "Orange"),
  option("green", "Green"),
  option("blue", "Blue"),
  option("purple", "Purple"),
  option("pink", "Pink"),
  option("red", "Red"),
];

export const DIVIDER_THICKNESSES = [
  option("thin", "Thin"),
  option("medium", "Medium"),
  option("thick", "Thick"),
];

export const DIVIDER_WIDTHS = [
  option("short", "Short"),
  option("half", "Half"),
  option("full", "Full"),
];

export const DIVIDER_ALIGNS = [
  option("left", "Align left"),
  option("center", "Align center"),
  option("right", "Align right"),
];

export const DIVIDER_SPACINGS = [
  option("compact", "Compact"),
  option("normal", "Normal"),
  option("wide", "Wide"),
];

const FIELDS = {
  style: { options: DIVIDER_STYLES, fallback: "solid" },
  color: { options: DIVIDER_COLORS, fallback: "default" },
  thickness: { options: DIVIDER_THICKNESSES, fallback: "thin" },
  width: { options: DIVIDER_WIDTHS, fallback: "full" },
  align: { options: DIVIDER_ALIGNS, fallback: "center" },
  spacing: { options: DIVIDER_SPACINGS, fallback: "normal" },
} as const;

export type DividerField = keyof typeof FIELDS;
export type Divider = Partial<Record<DividerField | "text", string>>;

export const DIVIDER_FIELDS = Object.keys(FIELDS) as DividerField[];

/** Styles that draw `text` in the middle of the line. */
const ORNAMENTS = {
  decorative: "✦",
  labeled: "Section",
} as const;
type OrnamentKind = keyof typeof ORNAMENTS;

const isOrnament = (style: string | undefined): style is OrnamentKind =>
  style !== undefined && style in ORNAMENTS;

export const DIVIDER_TEXT_MAX = 40;

/** Not a control character (U+0000 to U+001F, U+007F). */
const isPrintable = (c: string) => {
  const code = c.codePointAt(0) ?? 0;
  return code > 0x1f && code !== 0x7f;
};

/** One line of text: no control characters, trimmed, at most `max` characters. */
const cleanText = (value: unknown, max = DIVIDER_TEXT_MAX) =>
  typeof value === "string"
    ? Array.from(Array.from(value).filter(isPrintable).join("").trim())
        .slice(0, max)
        .join("")
        .trim()
    : "";

/** Keeps known, non-default values only; null when nothing is left. */
export function cleanDivider(value: unknown): Divider | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const result: Divider = {};
  for (const field of DIVIDER_FIELDS) {
    const { options, fallback } = FIELDS[field];
    const v = source[field];
    if (
      typeof v === "string" &&
      v !== fallback &&
      options.some((o) => o.value === v)
    ) {
      result[field] = v;
    }
  }
  if (isOrnament(result.style)) {
    const text = cleanText(source.text);
    if (text) result.text = text;
  }
  return Object.keys(result).length > 0 ? result : null;
}

/** The text drawn in a Decorative or Labeled divider, with its fallback. */
export function ornamentOf(divider: Divider | null) {
  const kind = divider?.style;
  if (!isOrnament(kind)) return null;
  return { kind, text: divider?.text || ORNAMENTS[kind] };
}

/** The value shown for a field, default included. */
export const dividerValue = (divider: Divider | null, field: DividerField) =>
  divider?.[field] ?? FIELDS[field].fallback;

/** Same style: both cleaned, then compared key by key in the cleaned order. */
export const sameDivider = (a: Divider | null, b: Divider | null) =>
  JSON.stringify(cleanDivider(a)) === JSON.stringify(cleanDivider(b));

/** A saved divider style (D95), synced in `preferences/settings`. */
export type DividerPreset = { id: string; name: string; divider: Divider };

export const MAX_DIVIDER_PRESETS = 12;
export const DIVIDER_PRESET_NAME_MAX = 30;
const PRESET_ID = /^[a-z0-9]{1,32}$/;

/** A short random id for a new preset. */
export const makeDividerPresetId = () =>
  crypto.randomUUID().replace(/-/g, "").slice(0, 12);

/**
 * Validates and clamps a preset list from Firestore: valid unique ids, names
 * cleaned like divider text (at most 30 characters), and a divider that is not
 * plain. Anything else is dropped; at most 12 are kept.
 */
export function toDividerPresets(value: unknown): DividerPreset[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: DividerPreset[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const id = typeof raw.id === "string" ? raw.id : "";
    const name = cleanText(raw.name, DIVIDER_PRESET_NAME_MAX);
    const divider = cleanDivider(raw.divider);
    if (!PRESET_ID.test(id) || seen.has(id) || !name || !divider) continue;
    seen.add(id);
    out.push({ id, name, divider });
    if (out.length >= MAX_DIVIDER_PRESETS) break;
  }
  return out;
}
