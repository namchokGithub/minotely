const MAX_TAG_LENGTH = 32;

/** Asks the app to search for a tag (D121): a clicked `#tag`; the signed-in layout listens. */
export const TAG_SEARCH_EVENT = "minotely:tag-search";

/** "#Work Notes " → "work-notes". Returns "" when nothing usable is left. */
export function normalizeTag(input: string): string {
  return input
    .trim()
    .replace(/^#+/, "")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .slice(0, MAX_TAG_LENGTH);
}

/** Unique tags across notes, sorted A–Z. */
export function collectTags(notes: { tags: string[] }[]): string[] {
  return [...new Set(notes.flatMap((n) => n.tags))].sort((a, b) =>
    a.localeCompare(b),
  );
}

/**
 * `#tag` written in a note's text (D121): after the start of a line, a space or
 * punctuation (not inside a word, URL or `&#…;`), letters (any script, Thai
 * marks included), digits, `_`, `-` or `/`, with at least one letter.
 */
export const INLINE_TAG =
  /(^|[^\p{L}\p{N}\p{M}_&/#])#([\p{L}\p{N}_][\p{L}\p{N}\p{M}_/-]*)/gu;

const HAS_LETTER = /\p{L}/u;

/** Each `#tag` in `text` with its offsets (start at `#`) and normalized name. */
export function findInlineTags(text: string) {
  const found: { from: number; to: number; tag: string }[] = [];
  for (const match of text.matchAll(INLINE_TAG)) {
    const body = match[2].replace(/[/-]+$/, "");
    if (!HAS_LETTER.test(body)) continue;
    const from = (match.index ?? 0) + match[1].length;
    found.push({ from, to: from + 1 + body.length, tag: normalizeTag(body) });
  }
  return found;
}

/** Unique normalized `#tags` in a note's text (D121). */
export function inlineTagsOf(text: string): string[] {
  if (!text.includes("#")) return [];
  return [...new Set(findInlineTags(text).map((found) => found.tag))];
}
