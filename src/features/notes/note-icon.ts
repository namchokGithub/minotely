/** Longest emoji icon accepted, in UTF-16 units (D46). */
export const MAX_NOTE_ICON_LENGTH = 16;

/**
 * Icon colors (D87): fixed keys stored with the icon, shown the same in Light
 * and Dark. `default` follows the text color. Keep in step with firestore.rules.
 */
export const ICON_COLORS = {
  default: "currentColor",
  gray: "#8b8b8b",
  brown: "#a0705a",
  orange: "#e07b2a",
  yellow: "#d4a514",
  green: "#3f9d6b",
  blue: "#3a83d6",
  purple: "#8e63c9",
  pink: "#d0568f",
  red: "#d64545",
} as const;

export type IconColor = keyof typeof ICON_COLORS;

export const isIconColor = (value: string): value is IconColor =>
  Object.hasOwn(ICON_COLORS, value);

/** A note icon: one emoji (D46), or a Lucide icon with a color (D87). */
export type ParsedNoteIcon =
  | { kind: "emoji"; emoji: string }
  | { kind: "lucide"; name: string; color: IconColor };

/** Stored form of a Lucide icon: `lucide:<name>:<color>`; firestore.rules checks it. */
const LUCIDE_ICON = /^lucide:([a-z0-9]+(?:-[a-z0-9]+)*):([a-z]+)$/;
const MAX_LUCIDE_NAME = 40;

export const lucideNoteIcon = (name: string, color: IconColor) =>
  `lucide:${name}:${color}`;

function parseLucide(text: string) {
  const match = LUCIDE_ICON.exec(text);
  if (!match) return null;
  const [, name, color] = match;
  if (name.length > MAX_LUCIDE_NAME || !isIconColor(color)) return null;
  return { kind: "lucide", name, color } as const;
}

/** What a stored icon shows, or null for none. */
export function parseNoteIcon(icon: string): ParsedNoteIcon | null {
  if (!icon) return null;
  return parseLucide(icon) ?? { kind: "emoji", emoji: icon };
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * A valid stored icon from any text: a Lucide icon as is (D87), else the first
 * character (grapheme) when it is not a letter, digit or space (D46); otherwise "".
 */
export function toNoteIcon(text: string): string {
  const lucide = parseLucide(text.trim());
  if (lucide) return lucideNoteIcon(lucide.name, lucide.color);
  const [first] = graphemes.segment(text.trim());
  const icon = first?.segment ?? "";
  if (!icon || icon.length > MAX_NOTE_ICON_LENGTH) return "";
  return /^[\p{L}\p{N}\s]/u.test(icon) ? "" : icon;
}
