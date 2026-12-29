import { isSecretClosed } from "./api";
import type { NoteActivityMap } from "./note-activity";
import type { Note } from "./types";

/** Gallery arrangement modes, remembered per book on this device. */
export type GalleryMode = "uniform" | "masonry" | "smart" | "manual";

/** Three balanced card size tiers for Gallery view. */
export type CardSize = "compact" | "standard" | "featured";

export const GALLERY_MODES: readonly GalleryMode[] = [
  "uniform",
  "masonry",
  "smart",
  "manual",
];

export const CARD_SIZES: readonly CardSize[] = [
  "compact",
  "standard",
  "featured",
];

export const GALLERY_MODE_LABELS: Record<GalleryMode, string> = {
  uniform: "Uniform",
  masonry: "Masonry",
  smart: "Smart Masonry",
  manual: "Manual",
};

export const CARD_SIZE_LABELS: Record<CardSize, string> = {
  compact: "Compact",
  standard: "Standard",
  featured: "Featured",
};

export const toGalleryMode = (value: unknown): GalleryMode =>
  value === "uniform" ||
  value === "masonry" ||
  value === "smart" ||
  value === "manual"
    ? value
    : "smart";

export const toCardSize = (value: unknown): CardSize | undefined => {
  if (value === "compact" || value === "standard" || value === "featured") {
    return value;
  }
  // Gracefully migrate any legacy "expanded" override to "standard".
  if (value === "expanded") return "standard";
  return undefined;
};

const DAY_MS = 86_400_000;

/**
 * Estimates rendered card height (px) for a given column width so the
 * shortest-column placement algorithm balances columns accurately before paint.
 */
export function estimateCardHeight(
  note: Note,
  size: CardSize,
  columnWidth: number,
): number {
  const locked = isSecretClosed(note);
  const w = Math.max(180, columnWidth);

  // Cover height from known aspect ratios.
  let coverH: number;
  if (locked) {
    coverH = w / 2;
  } else {
    const hasVisual = Boolean(
      note.cover?.imageUrl ||
      note.background?.imageUrl ||
      note.background?.color,
    );
    if (size === "compact") {
      coverH = hasVisual ? w / 3 : 0;
    } else if (size === "featured") {
      coverH = (w * 3) / 4; // aspect-[4/3]
    } else {
      coverH = w / 2; // aspect-[2/1]
    }
  }

  // Body height: padding + title + clamped snippet + tags + metadata row.
  const padding = size === "compact" ? 24 : 28;
  const titleH = size === "featured" ? 40 : 22;
  const textLen = locked ? 0 : note.plainText.trim().length;
  const maxLines = size === "compact" ? 1 : size === "featured" ? 3 : 2;
  const snippetLines =
    textLen === 0
      ? 0
      : Math.min(maxLines, Math.max(1, Math.ceil(textLen / 42)));
  const snippetH = snippetLines * 19;
  const tagsH = !locked && note.tags.length > 0 ? 18 : 0;
  const metaH = 22;

  return coverH + padding + titleH + snippetH + tagsH + metaH;
}

/**
 * Shortest-Column Placement (true balanced masonry):
 * Places each item in sorted order into whichever column currently has the
 * smallest accumulated height, breaking ties left-to-right.
 */
export function distributeMasonryColumns<T>(
  items: readonly T[],
  columns: number,
  getHeight: (item: T) => number,
  gap = 12,
): { item: T; index: number }[][] {
  const count = Math.max(1, columns);
  const buckets: { item: T; index: number }[][] = Array.from(
    { length: count },
    () => [],
  );
  if (count === 1) {
    buckets[0] = items.map((item, index) => ({ item, index }));
    return buckets;
  }

  const heights = new Array<number>(count).fill(0);
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    let shortest = 0;
    for (let c = 1; c < count; c++) {
      if (heights[c] < heights[shortest]) shortest = c;
    }
    buckets[shortest].push({ item, index });
    heights[shortest] += getHeight(item) + gap;
  }
  return buckets;
}

/**
 * Usage score prioritizing opening frequency and recency over content length.
 */
function rawUsageScore(
  note: Note,
  activity: NoteActivityMap,
  now: number,
): number {
  let score = 0;

  // 1. Opening frequency (logarithmic so one heavy note does not flatten others).
  const stat = activity[note.id];
  if (stat && stat.count > 0) {
    score += Math.min(50, Math.log2(1 + stat.count) * 14);
    const sinceOpen = Math.max(0, now - stat.lastOpenedAt);
    if (sinceOpen <= DAY_MS) score += 30;
    else if (sinceOpen <= 3 * DAY_MS) score += 22;
    else if (sinceOpen <= 7 * DAY_MS) score += 14;
    else if (sinceOpen <= 30 * DAY_MS) score += 6;
  }

  // 2. Recent edits.
  const sinceEdit = Math.max(0, now - note.updatedAt.getTime());
  if (sinceEdit <= DAY_MS) score += 12;
  else if (sinceEdit <= 7 * DAY_MS) score += 6;

  // 3. Explicit importance signals.
  if (note.isStarred) score += 12;
  if (note.isPinned) score += 6;

  // 4. Tiny tie-breaker only for empty notes (never overrides usage).
  if (!isSecretClosed(note)) {
    const textLen = note.plainText.trim().length;
    if (textLen < 25 && !note.cover?.imageUrl) score -= 4;
  }

  return score;
}

function contentMasonrySize(note: Note): CardSize {
  if (isSecretClosed(note)) return "standard";
  const textLen = note.plainText.trim().length;
  const hasCover = Boolean(note.cover?.imageUrl);
  if (hasCover && textLen >= 180) return "featured";
  if (!hasCover && textLen < 45) return "compact";
  return "standard";
}

/**
 * Computes a stable CardSize (`compact | standard | featured`) for every
 * visible note in a book.
 *
 * - `uniform`: all cards are `standard`.
 * - `masonry`: height variation from cover + content (manual overrides respected).
 * - `smart`: normalizes usage scores (opening frequency, recency, edits,
 *   starred/pinned) within the book so top notes become `featured` (capped at
 *   20%) and low-usage notes become `compact`.
 * - `manual`: `standard` unless the user set an explicit override.
 * - Locked Secret pages never expose content-derived height or auto-feature.
 */
export function resolveGallerySizes(
  notes: readonly Note[],
  mode: GalleryMode,
  activity: NoteActivityMap,
  overrides: Record<string, CardSize>,
  now: number,
): Map<string, CardSize> {
  const sizes = new Map<string, CardSize>();

  if (mode === "uniform") {
    for (const note of notes) sizes.set(note.id, "standard");
    return sizes;
  }

  if (mode === "manual") {
    for (const note of notes) {
      sizes.set(note.id, toCardSize(overrides[note.id]) ?? "standard");
    }
    return sizes;
  }

  if (mode === "masonry") {
    for (const note of notes) {
      sizes.set(
        note.id,
        toCardSize(overrides[note.id]) ?? contentMasonrySize(note),
      );
    }
    return sizes;
  }

  // Smart Masonry: normalize usage scores within this book.
  const scored: { note: Note; score: number }[] = [];
  for (const note of notes) {
    const override = toCardSize(overrides[note.id]);
    if (override) {
      sizes.set(note.id, override);
      continue;
    }
    if (isSecretClosed(note)) {
      sizes.set(note.id, "standard");
      continue;
    }
    scored.push({ note, score: rawUsageScore(note, activity, now) });
  }

  if (scored.length === 0) return sizes;

  let minScore = Infinity;
  let maxScore = -Infinity;
  for (const item of scored) {
    if (item.score < minScore) minScore = item.score;
    if (item.score > maxScore) maxScore = item.score;
  }
  const span = maxScore - minScore;

  const maxFeatured = Math.max(1, Math.floor(notes.length * 0.2));
  const featuredIds = new Set(
    scored
      .filter((item) => {
        const norm = span > 0 ? (item.score - minScore) / span : 0;
        return item.score >= 18 && norm >= 0.72;
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, maxFeatured)
      .map((item) => item.note.id),
  );

  for (const { note, score } of scored) {
    if (featuredIds.has(note.id)) {
      sizes.set(note.id, "featured");
      continue;
    }
    const norm = span > 0 ? (score - minScore) / span : 0.5;
    if (
      (span > 0 && norm <= 0.22 && score < 10) ||
      (score <= 0 && !note.cover?.imageUrl)
    ) {
      sizes.set(note.id, "compact");
    } else {
      sizes.set(note.id, "standard");
    }
  }

  return sizes;
}
