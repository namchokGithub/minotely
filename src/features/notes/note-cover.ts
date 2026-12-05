import { httpsUrl, toImageFrame, type ImageFrame } from "./note-background";

/**
 * A note's cover (D83): an https image at the top of the page, with the part
 * that shows (frame). Synced in Firestore; notes without a cover have no
 * `cover` field. Not encrypted on Secret pages, like the background.
 */
export type NoteCover = { imageUrl: string } & ImageFrame;

/** A stored or imported value as a valid cover, or null when it has no https image. */
export function toNoteCover(value: unknown): NoteCover | null {
  if (!value || typeof value !== "object") return null;
  const stored = value as Partial<Record<keyof NoteCover, unknown>>;
  const imageUrl =
    typeof stored.imageUrl === "string" ? httpsUrl(stored.imageUrl) : null;
  return imageUrl ? { imageUrl, ...toImageFrame(stored) } : null;
}
