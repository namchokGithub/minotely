import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import { toDate } from "@/lib/firestore-utils";
import { useSnapshotQuery } from "@/lib/use-snapshot-query";
import { useUid } from "@/features/auth/auth-context";
import { isFontFamily } from "@/features/settings/fonts";
import type { NoteBackground } from "@/features/notes/note-background";
import type { NoteCover } from "@/features/notes/note-cover";
import type { Note, PaperStyle } from "@/features/notes/types";
import { sanitizeContentForShare } from "./sanitize";
import {
  EMPTY_SHARED_DOC,
  expiryDateFromPreset,
  generateShareToken,
  isShareExpired,
  isValidShareToken,
  type OwnerShare,
  type ShareExpiryPreset,
  type ShareMode,
  type SharedNoteDocument,
} from "./types";

const PAPER_STYLE_LIST: readonly PaperStyle[] = [
  "plain",
  "margin",
  "lined",
  "grid",
  "dotted",
];

const ownerSharesCol = (uid: string) => collection(db, "users", uid, "shares");

const sharedNoteRef = (token: string) => doc(db, "sharedNotes", token);
const ownerShareRef = (uid: string, token: string) =>
  doc(db, "users", uid, "shares", token);
/** Empty marker that a token was used, so it can never be claimed again (D112). */
const shareTokenRef = (token: string) => doc(db, "shareTokens", token);

/** Stops one share in `batch`: public doc and owner index go, the tombstone stays. */
function revokeShare(
  batch: ReturnType<typeof writeBatch>,
  uid: string,
  token: string,
) {
  batch.set(shareTokenRef(token), {});
  batch.delete(sharedNoteRef(token));
  batch.delete(ownerShareRef(uid, token));
}

/** One small batch per share: Security Rules allow few document checks per batch. */
async function revokeShares(uid: string, tokens: string[]) {
  for (const token of tokens) {
    const batch = writeBatch(db);
    revokeShare(batch, uid, token);
    await batch.commit();
  }
}

function toShareMode(value: unknown): ShareMode {
  return value === "snapshot" ? "snapshot" : "live";
}

function toPaperStyle(value: unknown): PaperStyle {
  return typeof value === "string" &&
    PAPER_STYLE_LIST.includes(value as PaperStyle)
    ? (value as PaperStyle)
    : "plain";
}

function toOwnerShare(snap: QueryDocumentSnapshot): OwnerShare {
  const data = snap.data({ serverTimestamps: "estimate" });
  return {
    token: snap.id,
    noteId: typeof data.noteId === "string" ? data.noteId : "",
    mode: toShareMode(data.mode),
    title: typeof data.title === "string" ? data.title : "",
    expiresAt: toDate(data.expiresAt),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

/** All share links created by the signed-in user, newest first. */
export function useOwnerShares() {
  const uid = useUid();
  return useSnapshotQuery<OwnerShare[]>(["shares", uid], (onData, onError) =>
    onSnapshot(
      ownerSharesCol(uid),
      (snap) => {
        const list = snap.docs
          .map(toOwnerShare)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        onData(list);
      },
      onError,
    ),
  );
}

/** Active (or expired) share link for one note, if any. */
export function useNoteShare(noteId: string | undefined): OwnerShare | null {
  const { data: shares } = useOwnerShares();
  if (!noteId || !shares) return null;
  return shares.find((s) => s.noteId === noteId) ?? null;
}

type SharePayloadSource = Pick<
  Note,
  | "title"
  | "icon"
  | "content"
  | "paperStyle"
  | "background"
  | "cover"
  | "fontFamily"
  | "secret"
>;

function buildSharedNotePayload(
  source: SharePayloadSource,
  mode: ShareMode,
  expiresAt: Timestamp,
  createdAtValue: ReturnType<typeof serverTimestamp> | Timestamp,
) {
  const title = source.title.slice(0, 200);
  const content = sanitizeContentForShare(source.content || EMPTY_SHARED_DOC);
  return {
    title,
    ...(source.icon ? { icon: source.icon } : {}),
    content,
    paperStyle: source.paperStyle,
    ...(source.background ? { background: source.background } : {}),
    ...(source.cover ? { cover: source.cover } : {}),
    ...(source.fontFamily ? { fontFamily: source.fontFamily } : {}),
    mode,
    expiresAt,
    createdAt: createdAtValue,
    updatedAt: serverTimestamp(),
  };
}

/**
 * Publishes a note as a public link (or regenerates its token, atomically
 * deleting the previous token). Refuses Secret pages.
 */
export async function publishNoteShare(
  uid: string,
  note: Note,
  options: {
    mode: ShareMode;
    expiryPreset: ShareExpiryPreset;
    liveTitle?: string;
    liveContent?: string;
    replaceToken?: string | null;
  },
): Promise<string> {
  if (note.secret) {
    throw new Error("Secret pages cannot be shared.");
  }
  const token = generateShareToken();
  const expiresAt = Timestamp.fromDate(
    expiryDateFromPreset(options.expiryPreset),
  );
  const now = serverTimestamp();
  const source: SharePayloadSource = {
    ...note,
    title: options.liveTitle ?? note.title,
    content: options.liveContent ?? note.content,
  };

  const batch = writeBatch(db);
  if (options.replaceToken && isValidShareToken(options.replaceToken)) {
    revokeShare(batch, uid, options.replaceToken);
  }
  batch.set(shareTokenRef(token), {});
  batch.set(ownerShareRef(uid, token), {
    noteId: note.id,
    mode: options.mode,
    title: source.title.slice(0, 200),
    expiresAt,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(
    sharedNoteRef(token),
    buildSharedNotePayload(source, options.mode, expiresAt, now),
  );
  await batch.commit();
  return token;
}

/** Updates an existing share's mode, expiration, or refreshes its snapshot content. */
export async function updateNoteShare(
  uid: string,
  share: OwnerShare,
  note: Note,
  options: {
    mode?: ShareMode;
    expiryPreset?: ShareExpiryPreset;
    refreshContent?: boolean;
    liveTitle?: string;
    liveContent?: string;
  },
): Promise<void> {
  if (note.secret) {
    throw new Error("Secret pages cannot be shared.");
  }
  const mode = options.mode ?? share.mode;
  const expiresAtDate = options.expiryPreset
    ? expiryDateFromPreset(options.expiryPreset)
    : share.expiresAt;
  if (expiresAtDate.getTime() <= Date.now()) {
    throw new Error("Expiration must be in the future.");
  }
  const expiresAt = Timestamp.fromDate(expiresAtDate);
  const createdAt = Timestamp.fromDate(share.createdAt);
  const source: SharePayloadSource = {
    ...note,
    title: options.liveTitle ?? note.title,
    content: options.liveContent ?? note.content,
  };

  const batch = writeBatch(db);
  batch.set(ownerShareRef(uid, share.token), {
    noteId: note.id,
    mode,
    title: source.title.slice(0, 200),
    expiresAt,
    createdAt,
    updatedAt: serverTimestamp(),
  });
  if (options.refreshContent || mode === "live") {
    batch.set(
      sharedNoteRef(share.token),
      buildSharedNotePayload(source, mode, expiresAt, createdAt),
    );
  } else {
    // Snapshot mode without content refresh: update mode & expiresAt only.
    batch.update(sharedNoteRef(share.token), {
      mode,
      expiresAt,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

/**
 * Quietly mirrors a private note's latest saved state to its active Live Share
 * document. No-op when offline, secret, trashed, or not live-shared.
 */
export async function syncLiveShare(
  uid: string,
  share: OwnerShare | null,
  note: Note,
  overrides?: { title?: string; content?: string },
): Promise<void> {
  if (!share || share.mode !== "live" || isShareExpired(share)) return;
  if (note.secret || note.deletedAt) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;

  const expiresAt = Timestamp.fromDate(share.expiresAt);
  const createdAt = Timestamp.fromDate(share.createdAt);
  const source: SharePayloadSource = {
    ...note,
    title: overrides?.title ?? note.title,
    content: overrides?.content ?? note.content,
  };

  const batch = writeBatch(db);
  batch.set(ownerShareRef(uid, share.token), {
    noteId: note.id,
    mode: "live",
    title: source.title.slice(0, 200),
    expiresAt,
    createdAt,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    sharedNoteRef(share.token),
    buildSharedNotePayload(source, "live", expiresAt, createdAt),
  );
  await batch.commit();
}

/** Stops sharing a single token immediately (deletes public doc + owner index). */
export async function stopSharing(uid: string, token: string): Promise<void> {
  if (!isValidShareToken(token)) return;
  await revokeShares(uid, [token]);
}

/**
 * Stops any active shares for one or more note IDs (used on Trash, permanent
 * delete, and Make Secret so private/deleted notes are never left public).
 */
export async function stopSharingForNotes(
  uid: string,
  noteIds: string[],
): Promise<void> {
  const unique = Array.from(new Set(noteIds.filter(Boolean)));
  if (unique.length === 0) return;

  const tokens: string[] = [];
  // Firestore `in` queries accept at most 30 values per batch.
  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    const snap = await getDocs(
      query(ownerSharesCol(uid), where("noteId", "in", chunk)),
    );
    for (const d of snap.docs) tokens.push(d.id);
  }
  await revokeShares(uid, tokens);
}

/** Removes all expired owner share records (and any leftover public docs). */
export async function cleanupExpiredShares(
  uid: string,
  shares: OwnerShare[],
): Promise<number> {
  const expired = shares.filter((s) => isShareExpired(s));
  if (expired.length === 0) return 0;
  await revokeShares(
    uid,
    expired.map((s) => s.token),
  );
  return expired.length;
}

/**
 * Public visitor fetch: reads `sharedNotes/{token}` without requiring login.
 * Returns `null` if the token is invalid, expired, deleted, or denied.
 */
export async function fetchSharedNote(
  token: string,
): Promise<SharedNoteDocument | null> {
  if (!isValidShareToken(token)) return null;
  try {
    const snap = await getDoc(sharedNoteRef(token));
    if (!snap.exists()) return null;
    const data = snap.data();
    const expiresAt = toDate(data.expiresAt);
    if (expiresAt.getTime() <= Date.now()) return null;

    return {
      token: snap.id,
      title: typeof data.title === "string" ? data.title : "",
      icon: typeof data.icon === "string" ? data.icon : "",
      content:
        typeof data.content === "string" ? data.content : EMPTY_SHARED_DOC,
      paperStyle: toPaperStyle(data.paperStyle),
      background: data.background as NoteBackground | undefined,
      cover: data.cover as NoteCover | undefined,
      fontFamily: isFontFamily(data.fontFamily) ? data.fontFamily : undefined,
      mode: toShareMode(data.mode),
      expiresAt,
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  } catch {
    return null;
  }
}
