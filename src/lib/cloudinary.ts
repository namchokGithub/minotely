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
