import imageCompression from "browser-image-compression";
// The worker loads the library from the app's own assets, not from a CDN.
import libURL from "browser-image-compression/dist/browser-image-compression.js?url";

/**
 * Before upload (D76): at most 1920px on the long side, WebP at quality 0.85,
 * aiming at 1 MB (lower quality only when still larger). Re-drawing the image
 * drops EXIF data (GPS, camera). Loaded only when an image is uploaded.
 */
const MAX_SIDE = 1920;
const TARGET_MB = 1;

export async function compressImage(file: File): Promise<File> {
  // An animated GIF would keep only its first frame: sent as it is.
  if (file.type === "image/gif") return file;
  const compressed = await imageCompression(file, {
    maxWidthOrHeight: MAX_SIDE,
    maxSizeMB: TARGET_MB,
    fileType: "image/webp",
    initialQuality: 0.85,
    useWebWorker: true,
    libURL,
    preserveExif: false,
  });
  // A small WebP or PNG that came out larger stays as it was (no EXIF in a
  // screenshot). A JPEG always uses the re-drawn copy, which has no EXIF.
  if (compressed.size >= file.size && file.type !== "image/jpeg") return file;
  return compressed;
}
