import { isCloudinaryUrl } from "./cloudinary";
import { rgbToOklch, seedFromChroma, type ThemeSeed } from "./theme-color";

/**
 * Theme seeds read from images (D133). Each image is read once from a 64px
 * copy, then cached by its URL (a Cloudinary URL carries the upload version)
 * in memory and in localStorage, so opening a note again reads no pixels.
 * `null` means the image has no clear color (nearly gray) or could not be
 * read (missing, offline, or a host without CORS): callers fall back.
 */
const STORE_KEY = "minotely-palettes";
const MAX_STORED = 200;
const SIZE = 64;

/** Seeds by URL; null is a gray image. Insertion order is the LRU order. */
let stored: Map<string, ThemeSeed | null> | null = null;
/** Images that failed to load this session; not stored, so they retry later. */
const failed = new Set<string>();
const pending = new Map<string, Promise<ThemeSeed | null>>();
if (typeof window !== "undefined") {
  // Back online: images that failed offline may load now.
  window.addEventListener("online", () => failed.clear());
}

function store() {
  if (stored) return stored;
  stored = new Map();
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string") continue;
        const seed = entry[1];
        const valid =
          seed === null ||
          (typeof seed?.h === "number" && typeof seed?.c === "number");
        if (valid) stored.set(entry[0], seed);
      }
    }
  } catch {
    // Unreadable cache: start empty.
  }
  return stored;
}

function remember(url: string, seed: ThemeSeed | null) {
  const map = store();
  map.delete(url);
  map.set(url, seed);
  while (map.size > MAX_STORED) map.delete(map.keys().next().value!);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify([...map]));
  } catch {
    // Storage full or blocked: the memory copy still serves this session.
  }
}

/** The cached seed: a seed, null (no color or unreadable), or undefined (not read yet). */
export function cachedImageSeed(url: string): ThemeSeed | null | undefined {
  if (failed.has(url)) return null;
  const map = store();
  if (!map.has(url)) return undefined;
  const seed = map.get(url)!;
  // Touch for LRU without writing storage on every read.
  map.delete(url);
  map.set(url, seed);
  return seed;
}

/** A 64px copy from Cloudinary; other hosts serve the original. */
function smallUrl(url: string) {
  if (!isCloudinaryUrl(url)) return url;
  return url.replace(
    "/image/upload/",
    `/image/upload/c_limit,w_${SIZE},h_${SIZE}/f_auto,q_auto/`,
  );
}

/**
 * The image's main color: pixels binned by hue in OKLCH, each weighted by its
 * chroma, so a little strong green outweighs a lot of pale gray. Near-white,
 * near-black and gray pixels do not count.
 */
function seedOf(data: Uint8ClampedArray): ThemeSeed | null {
  const BINS = 36;
  const weight = new Float64Array(BINS);
  const sinSum = new Float64Array(BINS);
  const cosSum = new Float64Array(BINS);
  const chromaSum = new Float64Array(BINS);
  let pixels = 0;
  let colorful = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    pixels++;
    const { l, c, h } = rgbToOklch(data[i], data[i + 1], data[i + 2]);
    if (l < 0.2 || l > 0.96 || c < 0.03) continue;
    colorful++;
    const bin = Math.floor(h / (360 / BINS)) % BINS;
    const rad = (h * Math.PI) / 180;
    weight[bin] += c;
    sinSum[bin] += Math.sin(rad) * c;
    cosSum[bin] += Math.cos(rad) * c;
    chromaSum[bin] += c * c;
  }
  if (!pixels || colorful / pixels < 0.04) return null;
  // The heaviest hue, with its neighbors so a hue on a bin edge is not split.
  let best = 0;
  let bestWeight = -1;
  for (let bin = 0; bin < BINS; bin++) {
    const around =
      weight[bin] +
      0.5 * (weight[(bin + 1) % BINS] + weight[(bin + BINS - 1) % BINS]);
    if (around > bestWeight) {
      bestWeight = around;
      best = bin;
    }
  }
  let sin = 0;
  let cos = 0;
  let w = 0;
  let chroma = 0;
  for (const bin of [(best + BINS - 1) % BINS, best, (best + 1) % BINS]) {
    sin += sinSum[bin];
    cos += cosSum[bin];
    w += weight[bin];
    chroma += chromaSum[bin];
  }
  const h = (Math.atan2(sin, cos) * 180) / Math.PI;
  return seedFromChroma(h < 0 ? h + 360 : h, chroma / w);
}

function read(url: string): Promise<ThemeSeed | null> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Pixels of another origin can be read only with CORS (Cloudinary sends it).
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => {
      try {
        const scale = Math.min(1, SIZE / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("No 2D canvas");
        context.drawImage(image, 0, 0, width, height);
        resolve(seedOf(context.getImageData(0, 0, width, height).data));
      } catch (error) {
        // A tainted canvas (no CORS) throws here.
        reject(error);
      }
    };
    image.onerror = () => reject(new Error("Image failed to load"));
    image.src = smallUrl(url);
  });
}

/** The image's seed, read at most once per URL at a time. */
export function imageSeed(url: string): Promise<ThemeSeed | null> {
  const cached = cachedImageSeed(url);
  if (cached !== undefined) return Promise.resolve(cached);
  let job = pending.get(url);
  if (!job) {
    job = read(url)
      .then((seed) => {
        remember(url, seed);
        return seed;
      })
      .catch(() => {
        failed.add(url);
        return null;
      })
      .finally(() => pending.delete(url));
    pending.set(url, job);
  }
  return job;
}
