import type { NoteBackground } from "@/features/notes/note-background";
import type { NoteCover } from "@/features/notes/note-cover";
import type { PaperStyle } from "@/features/notes/types";
import type { FontFamily } from "@/features/settings/fonts";

export const EMPTY_SHARED_DOC = '{"type":"doc","content":[]}';

export type ShareMode = "live" | "snapshot";

export type ShareExpiryPreset = "1h" | "1d" | "7d" | "30d";

export const DEFAULT_SHARE_EXPIRY: ShareExpiryPreset = "1d";

export const SHARE_EXPIRY_PRESETS: {
  id: ShareExpiryPreset;
  label: string;
  ms: number;
}[] = [
  { id: "1h", label: "1 hour", ms: 60 * 60 * 1000 },
  { id: "1d", label: "1 day", ms: 24 * 60 * 60 * 1000 },
  { id: "7d", label: "7 days", ms: 7 * 24 * 60 * 60 * 1000 },
  { id: "30d", label: "30 days", ms: 30 * 24 * 60 * 60 * 1000 },
];

export function expiryDateFromPreset(
  preset: ShareExpiryPreset,
  now = Date.now(),
): Date {
  const entry =
    SHARE_EXPIRY_PRESETS.find((p) => p.id === preset) ??
    SHARE_EXPIRY_PRESETS[1];
  return new Date(now + entry.ms);
}

/** Private owner index stored under `users/{uid}/shares/{token}`. */
export type OwnerShare = {
  token: string;
  noteId: string;
  mode: ShareMode;
  title: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Sanitized public document stored under `sharedNotes/{token}`.
 * Never contains ownerUid, noteId, bookId, parentId, tags, status, priority, or secret.
 */
export type SharedNoteDocument = {
  token: string;
  title: string;
  icon: string;
  content: string;
  paperStyle: PaperStyle;
  background?: NoteBackground;
  cover?: NoteCover;
  fontFamily?: FontFamily;
  mode: ShareMode;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

const TOKEN_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
export const SHARE_TOKEN_LENGTH = 21;
export const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{21}$/;

/** Cryptographically random 21-char URL-safe token (~126 bits, equivalent to nanoid(21)). */
export function generateShareToken(): string {
  const bytes = new Uint8Array(SHARE_TOKEN_LENGTH);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += TOKEN_ALPHABET[bytes[i] & 63];
  }
  return out;
}

export function isValidShareToken(token: string | undefined): token is string {
  return typeof token === "string" && SHARE_TOKEN_RE.test(token);
}

export function sharePath(token: string): string {
  return `/share/${token}`;
}

export function shareUrl(token: string): string {
  if (typeof window === "undefined") return sharePath(token);
  return `${window.location.origin}${sharePath(token)}`;
}

export function isShareExpired(
  share: Pick<OwnerShare, "expiresAt">,
  now = Date.now(),
): boolean {
  return share.expiresAt.getTime() <= now;
}

export function formatTimeRemaining(expiresAt: Date, now = Date.now()): string {
  const diff = expiresAt.getTime() - now;
  if (diff <= 0) return "Expired";
  const minutes = Math.ceil(diff / (60 * 1000));
  if (minutes < 60) return `${minutes}m left`;
  const hours = Math.ceil(diff / (60 * 60 * 1000));
  if (hours < 24) return `${hours}h left`;
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000));
  return `${days}d left`;
}
