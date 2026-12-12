/**
 * Human-readable URL slugs and short public IDs (D93).
 *
 * URL format:
 *   /books/{bookSlug}-{bookPublicId}
 *   /books/{bookSlug}-{bookPublicId}/notes/{noteSlug}-{notePublicId}
 *
 * Slugs keep Unicode letters and marks (e.g. Thai, Japanese, Korean, Chinese)
 * so titles stay readable in the address bar, while `publicId` (6 lowercase
 * alphanumeric characters) guarantees permanent, collision-free lookup even
 * across renames, duplicate titles, or moves.
 */

const PUBLIC_ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
export const PUBLIC_ID_LENGTH = 6;
export const PUBLIC_ID_PATTERN = /^[a-z0-9]{6,8}$/;
const MAX_SLUG_LENGTH = 48;

export function isValidPublicId(value: unknown): value is string {
  return typeof value === "string" && PUBLIC_ID_PATTERN.test(value);
}

/** Generates a 6-character lowercase alphanumeric publicId not in `taken`. */
export function generatePublicId(taken?: ReadonlySet<string>): string {
  const bytes = new Uint8Array(PUBLIC_ID_LENGTH);
  for (let attempt = 0; attempt < 32; attempt += 1) {
    crypto.getRandomValues(bytes);
    let id = "";
    for (let i = 0; i < PUBLIC_ID_LENGTH; i += 1) {
      id += PUBLIC_ID_ALPHABET[bytes[i] % PUBLIC_ID_ALPHABET.length];
    }
    if (!taken || !taken.has(id)) return id;
  }
  // Extremely unlikely fallback: 8 chars.
  const extra = new Uint8Array(8);
  crypto.getRandomValues(extra);
  return Array.from(
    extra,
    (b) => PUBLIC_ID_ALPHABET[b % PUBLIC_ID_ALPHABET.length],
  ).join("");
}

/**
 * Turns a multilingual title into a clean URL slug (Unicode letters, combining
 * marks like Thai vowels/tones, and digits kept; punctuation/spaces collapsed
 * to single hyphens). Returns `fallback` when the title has no letters/digits.
 */
export function slugifyTitle(title: string, fallback: string): string {
  const cleaned = title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  if (!cleaned) return fallback;
  // Slice by code points so we never split a surrogate pair, then trim trailing `-`.
  const chars = Array.from(cleaned);
  const sliced =
    chars.length > MAX_SLUG_LENGTH
      ? chars.slice(0, MAX_SLUG_LENGTH).join("").replace(/-+$/g, "")
      : cleaned;
  return sliced || fallback;
}

/**
 * Extracts the trailing `publicId` from a `{slug}-{publicId}` segment, or null
 * when the segment does not end with a valid publicId token.
 */
export function extractPublicId(segment: string): string | null {
  const trimmed = segment.trim();
  if (!trimmed) return null;
  if (PUBLIC_ID_PATTERN.test(trimmed)) return trimmed;
  const dash = trimmed.lastIndexOf("-");
  if (dash < 0) return null;
  const tail = trimmed.slice(dash + 1);
  return PUBLIC_ID_PATTERN.test(tail) ? tail : null;
}

/**
 * Builds a URL segment (`{slug}-{publicId}`), falling back to Firestore `docId`
 * when `publicId` has not been backfilled yet.
 */
export function buildSegment(
  slug: string,
  publicId: string | undefined,
  docId: string,
): string {
  const id = isValidPublicId(publicId) ? publicId : docId;
  return `${slug}-${id}`;
}
