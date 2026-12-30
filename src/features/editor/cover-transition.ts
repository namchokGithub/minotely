import { cloudinaryUrl } from "@/lib/cloudinary";
import type { NoteCover } from "@/features/notes/note-cover";

export type CoverSnapshot = {
  noteId: string;
  cover: NoteCover | null;
  /** Visual top offset of `.page-content-flow` relative to `.page-paper` (includes live transform). */
  flowTop: number;
  at: number;
};

/**
 * Snapshot of the most recently shown note cover in the editor.
 * Used across subpage tab switches so the incoming page can run a
 * GPU-composited FLIP transition without animating layout height/margins.
 */
let lastSnapshot: CoverSnapshot | null = null;

/** Snapshots older than this are ignored (e.g. after returning from Trash). */
const MAX_SNAPSHOT_AGE_MS = 1000;

export function recordCoverSnapshot(snapshot: Omit<CoverSnapshot, "at">) {
  lastSnapshot = { ...snapshot, at: Date.now() };
}

/**
 * Returns the previous tab's cover snapshot if we are switching between two
 * different pages in the same subpage family.
 */
export function peekPeerCoverSnapshot(
  noteId: string,
  tabPeerIds: ReadonlySet<string>,
): CoverSnapshot | null {
  if (!lastSnapshot) return null;
  if (lastSnapshot.noteId === noteId) return null;
  if (Date.now() - lastSnapshot.at > MAX_SNAPSHOT_AGE_MS) return null;
  if (!tabPeerIds.has(lastSnapshot.noteId)) return null;
  return lastSnapshot;
}

const preloaded = new Set<string>();

/**
 * Preloads a cover image at the same Cloudinary width (1280) that CoverBanner
 * requests so switching to a sibling subpage tab crossfades without delay.
 */
export function preloadCoverImage(cover: NoteCover | null | undefined) {
  if (!cover?.imageUrl || typeof Image === "undefined") return;
  const src = cloudinaryUrl(cover.imageUrl, 1280);
  if (preloaded.has(src)) return;
  preloaded.add(src);
  const img = new Image();
  img.decoding = "async";
  img.src = src;
}
