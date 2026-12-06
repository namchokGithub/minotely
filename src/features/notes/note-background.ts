/**
 * Background of the area around the page (D43): a color and/or an https image,
 * with opacity and a darker/lighter level. The device default lives in
 * localStorage; a note may carry its own, synced in Firestore (D65).
 */
export type NoteBackground = {
  /** Hex color; null follows the theme. */
  color: string | null;
  /** https image URL, drawn over the color; "" for none. */
  imageUrl: string;
  /** 0–100: how strongly the color or image shows over the theme color. */
  opacity: number;
  /** -100 (black) to 100 (white); 0 leaves the color or image as is. */
  brightness: number;
} & ImageFrame;

/**
 * Which part of an image shows (D83): the point at `x`/`y` (0–100%, 50 is the
 * center) stays in view, and `zoom` (100–300%) enlarges the image around it.
 * Backgrounds saved before D83 have none: centered at 100%.
 */
export type ImageFrame = {
  x: number;
  y: number;
  zoom: number;
};

export const DEFAULT_FRAME: ImageFrame = { x: 50, y: 50, zoom: 100 };
export const MIN_ZOOM = 100;
export const MAX_ZOOM = 300;

export const DEFAULT_BACKGROUND: NoteBackground = {
  color: null,
  imageUrl: "",
  opacity: 100,
  brightness: 0,
  ...DEFAULT_FRAME,
};

/** Same limit as firestore.rules. */
export const MAX_IMAGE_URL = 2000;

/** Returns the normalized https URL, or null when the text is not one. */
export function httpsUrl(text: string): string | null {
  try {
    const url = new URL(text.trim());
    return url.protocol === "https:" && url.href.length <= MAX_IMAGE_URL
      ? url.href
      : null;
  } catch {
    return null;
  }
}

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback;

/** The frame fields of a stored or imported value; missing ones are centered at 100%. */
export function toImageFrame(
  value: Partial<Record<keyof ImageFrame, unknown>>,
): ImageFrame {
  return {
    x: clamp(value.x, 0, 100, DEFAULT_FRAME.x),
    y: clamp(value.y, 0, 100, DEFAULT_FRAME.y),
    zoom: clamp(value.zoom, MIN_ZOOM, MAX_ZOOM, DEFAULT_FRAME.zoom),
  };
}

/** A stored or imported value as a valid background, or null when it is not an object. */
export function toNoteBackground(value: unknown): NoteBackground | null {
  if (!value || typeof value !== "object") return null;
  const stored = value as Partial<Record<keyof NoteBackground, unknown>>;
  return {
    color:
      typeof stored.color === "string" && /^#[0-9a-f]{6}$/i.test(stored.color)
        ? stored.color
        : null,
    imageUrl:
      typeof stored.imageUrl === "string"
        ? (httpsUrl(stored.imageUrl) ?? "")
        : "",
    opacity: clamp(stored.opacity, 0, 100, 100),
    brightness: clamp(stored.brightness, -100, 100, 0),
    ...toImageFrame(stored),
  };
}
