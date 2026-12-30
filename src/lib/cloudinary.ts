/**
 * Image upload to Cloudinary (D76) with an unsigned upload preset. The preset
 * in the Cloudinary console limits formats and size; this module only sends
 * the file. Deleting needs the API secret, so it is never done from the browser.
 */

const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim() ?? "";
const uploadPreset =
  import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim() ?? "";

const UPLOAD_TIMEOUT_MS = 60_000;

export const isUploadConfigured = () => cloudName !== "" && uploadPreset !== "";

export type UploadedImage = {
  secureUrl: string;
  publicId: string;
  bytes: number;
  width: number;
  height: number;
};

/** Failed for a reason a retry will not fix (refused by the preset, bad file). */
export class UploadRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadRejectedError";
  }
}

/** Uploads into `minotely/{uid}`; resolves with the stored image. */
export async function uploadImage(
  file: File,
  uid: string,
): Promise<UploadedImage> {
  if (!isUploadConfigured()) {
    throw new UploadRejectedError("Image upload is not set up.");
  }
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", uploadPreset);
  form.append("folder", `minotely/${uid}`);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    },
  );
  const body = (await response.json().catch(() => null)) as {
    secure_url?: unknown;
    public_id?: unknown;
    bytes?: unknown;
    width?: unknown;
    height?: unknown;
    error?: { message?: unknown };
  } | null;

  if (!response.ok) {
    const message =
      typeof body?.error?.message === "string"
        ? body.error.message
        : `Upload failed (${response.status}).`;
    // 4xx other than rate limits: the preset or file was refused.
    if (
      response.status >= 400 &&
      response.status < 500 &&
      response.status !== 429
    ) {
      throw new UploadRejectedError(message);
    }
    throw new Error(message);
  }
  if (
    typeof body?.secure_url !== "string" ||
    !body.secure_url.startsWith("https://") ||
    typeof body.public_id !== "string"
  ) {
    throw new Error("Unexpected upload response.");
  }
  return {
    secureUrl: body.secure_url,
    publicId: body.public_id,
    bytes: typeof body.bytes === "number" ? body.bytes : file.size,
    width: typeof body.width === "number" ? body.width : 0,
    height: typeof body.height === "number" ? body.height : 0,
  };
}

const DELIVERY_URL =
  /https:\/\/res\.cloudinary\.com\/[^/\s"'\\]+\/image\/upload\/([^\s"'\\<>)]+)/g;

const CLOUDINARY_UPLOAD_RE =
  /^https:\/\/res\.cloudinary\.com\/[^/\s"'\\]+\/image\/upload\/(v\d+\/|minotely\/)/;

/** True when `url` is a raw Cloudinary delivery URL without existing transforms. */
export function isCloudinaryUrl(url: string): boolean {
  return CLOUDINARY_UPLOAD_RE.test(url);
}

/** Fixed responsive width buckets so HTTP and CDN caches are shared across views. */
export type CloudinaryWidth = 320 | 640 | 1280 | 1920;

/**
 * Injects `f_auto,q_auto,c_limit,w_<bucket>` into a raw Cloudinary delivery URL.
 * Non-Cloudinary or already-transformed URLs are returned unchanged.
 */
export function cloudinaryUrl(url: string, width: CloudinaryWidth): string {
  if (!isCloudinaryUrl(url)) return url;
  return url.replace(
    "/image/upload/",
    `/image/upload/f_auto,q_auto,c_limit,w_${width}/`,
  );
}

/** Responsive `srcset` across standard width buckets for Cloudinary content images. */
export function cloudinarySrcSet(url: string): string | undefined {
  if (!isCloudinaryUrl(url)) return undefined;
  return `${cloudinaryUrl(url, 640)} 640w, ${cloudinaryUrl(url, 1280)} 1280w, ${cloudinaryUrl(url, 1920)} 1920w`;
}

/**
 * Public ids of the Cloudinary images linked in `text` (D79): the path after
 * `/upload/` and its version `v123/`, without the extension. One pass over
 * the text, so many images and notes stay quick. Same rule as in
 * scripts/cleanup-images.mjs.
 */
export function cloudinaryIdsIn(text: string): Set<string> {
  const ids = new Set<string>();
  for (const match of text.matchAll(DELIVERY_URL)) {
    const path = match[1].split(/[?#]/)[0];
    const parts = path.split("/");
    const version = parts.findIndex((part) => /^v\d+$/.test(part));
    const id = parts
      .slice(version + 1)
      .join("/")
      .replace(/\.[a-z0-9]+$/i, "");
    if (!id) continue;
    try {
      ids.add(decodeURIComponent(id));
    } catch {
      ids.add(id);
    }
  }
  return ids;
}

/**
 * Cloudinary thumbnail: a small cropped copy, made once per image and shared
 * by the Images dialog and the Statistics image list. Other URLs are unchanged.
 */
export function thumbnail(url: string) {
  if (!isCloudinaryUrl(url)) return url;
  return url.replace(
    "/image/upload/",
    "/image/upload/c_fill,w_240,h_240/f_auto,q_auto/",
  );
}
