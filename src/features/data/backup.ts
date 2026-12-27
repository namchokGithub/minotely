import {
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  query,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QuerySnapshot,
} from "firebase/firestore";
import { z } from "zod";
import { db } from "@/lib/firestore";
import { APP_VERSION } from "@/lib/app-version";
import {
  addVersion,
  listAllVersions,
  listDrafts,
  restoreVersions,
  type VersionKind,
} from "@/lib/db";
import { booksCol, toBook } from "@/features/books/api";
import { isValidBookColor } from "@/features/books/appearance";
import { BATCH_LIMIT, EMPTY_DOC, notesCol, toNote } from "@/features/notes/api";
import type { Note } from "@/features/notes/types";
import { normalizeTag } from "@/features/notes/tags";
import { generatePublicId } from "@/lib/slug";
import { toNoteBackground } from "@/features/notes/note-background";
import { toNoteCover } from "@/features/notes/note-cover";
import { isFontFamily } from "@/features/settings/fonts";
import { toNoteIcon } from "@/features/notes/note-icon";
import {
  MAX_CUSTOM_STATUSES,
  toCustomStatuses,
  toNotePriority,
  toNoteStatus,
  type CustomStatus,
} from "@/features/notes/note-properties";
import {
  MAX_PAGES_PER_BOOK,
  effectiveParentId,
  type TreeLink,
} from "@/features/notes/tree";
import { toSealed, type Sealed } from "@/features/vault/crypto";
import { getVaultKey } from "@/features/vault/vault-session";
import {
  decryptNoteFields,
  encryptNoteFields,
} from "@/features/vault/secret-notes";
import type { NoteContentFields } from "@/features/notes/types";
import { updateSettings } from "@/features/settings/api";

// Limits match firestore.rules (D17).
const MAX_BOOK_NAME = 80;
const MAX_TITLE = 200;
const MAX_TAGS = 20;
const MAX_SEALED_IV = 32;
const MAX_SEALED_DATA = 1_040_000;
const PAPER_STYLES = ["plain", "margin", "lined", "grid", "dotted"] as const;

export const BACKUP_APP = "minotely";
export const BACKUP_SCHEMA_VERSION = 2;

const sealedSchema = z.object({
  iv: z.string().min(1).max(MAX_SEALED_IV),
  data: z.string().min(1).max(MAX_SEALED_DATA),
});

const backupBookSchema = z.object({
  id: z.string(),
  name: z.string().optional().default("Untitled"),
  color: z.string().optional().default("gray"),
  icon: z.string().optional().default("book"),
  order: z.number().optional().default(0),
  createdAt: z.string().optional().default(""),
  updatedAt: z.string().optional().default(""),
});

const backupNoteSchema = z.object({
  id: z.string(),
  bookId: z.string(),
  title: z.string().optional().default(""),
  icon: z.string().optional(),
  parentId: z.string().nullable().optional(),
  content: z.string().optional().default(EMPTY_DOC),
  plainText: z.string().optional().default(""),
  tags: z.array(z.unknown()).optional().default([]),
  status: z.string().nullable().optional(),
  priority: z.string().nullable().optional(),
  isPinned: z.boolean().optional().default(false),
  isStarred: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  paperStyle: z.string().optional().default("plain"),
  background: z.unknown().optional(),
  cover: z.unknown().optional(),
  fontFamily: z.string().nullable().optional(),
  secret: sealedSchema.nullable().optional(),
  order: z.number().optional(),
  createdAt: z.string().optional().default(""),
  updatedAt: z.string().optional().default(""),
  deletedAt: z.string().nullable().optional(),
});

const backupVersionSchema = z.object({
  noteId: z.string().min(1),
  title: z.string().optional().default(""),
  content: z.string(),
  kind: z.enum(["auto", "manual"]),
  createdAt: z.union([z.number(), z.string()]),
});

const backupSchema = z.object({
  app: z.literal(BACKUP_APP),
  version: z.number().int().min(1),
  appVersion: z.string().optional(),
  exportedAt: z.string().optional().default(""),
  partialOffline: z.boolean().optional(),
  includes: z
    .object({
      trash: z.boolean().optional(),
      versions: z.boolean().optional(),
      secret: z.boolean().optional(),
    })
    .optional(),
  customStatuses: z.array(z.unknown()).optional(),
  books: z.array(backupBookSchema),
  notes: z.array(backupNoteSchema),
  versions: z.array(backupVersionSchema).optional(),
});

export type BackupBook = z.infer<typeof backupBookSchema>;
export type BackupNote = z.infer<typeof backupNoteSchema>;
export type BackupVersion = z.infer<typeof backupVersionSchema>;

export type Backup = {
  app: typeof BACKUP_APP;
  version: number;
  appVersion?: string;
  exportedAt: string;
  partialOffline?: boolean;
  includes?: {
    trash: boolean;
    versions: boolean;
    secret: boolean;
  };
  customStatuses?: CustomStatus[];
  books: BackupBook[];
  notes: BackupNote[];
  versions?: BackupVersion[];
};

export type ExportOptions = {
  includeTrash: boolean;
  includeVersions: boolean;
  includeSecret: boolean;
};

export type ExportResult = {
  backup: Backup;
  filename: string;
  fromCache: boolean;
  skippedSecret: number;
  stats: {
    books: number;
    activeNotes: number;
    trashedNotes: number;
    secretNotes: number;
    versions: number;
    customStatuses: number;
  };
};

export type ParsedBackup = {
  backup: Backup;
  schemaVersion: number;
  appVersion: string | null;
  exportedAt: Date | null;
  partialOffline: boolean;
  customStatuses: CustomStatus[];
  stats: {
    books: number;
    activeNotes: number;
    trashedNotes: number;
    secretNotes: number;
    versions: number;
    customStatuses: number;
  };
  warnings: string[];
};

export type RestoreConflictMode = "copy" | "skip" | "overwrite";

export type RestoreDestination =
  | { mode: "original" }
  | { mode: "existing"; bookId: string }
  | { mode: "new"; bookName: string };

export type RestorePlan = {
  /** Keys of selected notes (normalized via `backupNoteKey`). */
  selectedNoteKeys: ReadonlySet<string>;
  /** Book ids explicitly selected (allows restoring empty books in original mode). */
  selectedBookIds: ReadonlySet<string>;
  destination: RestoreDestination;
  conflict: RestoreConflictMode;
  restoreVersions: boolean;
  restoreCustomStatuses: boolean;
};

export type RestoreProgress = {
  phase: "preparing" | "writing" | "versions" | "settings" | "done";
  done: number;
  total: number;
};

export type RestoreResult = {
  booksCreated: number;
  notesCreated: number;
  notesOverwritten: number;
  notesSkipped: number;
  versionsRestored: number;
  customStatusesAdded: number;
  queuedOffline: boolean;
  errors: string[];
};

/** Stable key for each note inside a backup (handles missing or duplicate ids). */
export function backupNoteKeys(notes: BackupNote[]): string[] {
  const firstIndex = new Map<string, number>();
  return notes.map((note, index) => {
    const id = str(note.id);
    if (id && !firstIndex.has(id)) {
      firstIndex.set(id, index);
      return id;
    }
    return `#${index}`;
  });
}

function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

/** Reads a Firestore query, falling back to local cache immediately when offline. */
async function getDocsOfflineAware(
  q: Query<DocumentData>,
): Promise<{ snap: QuerySnapshot<DocumentData>; fromCache: boolean }> {
  if (!isOnline()) {
    const snap = await getDocsFromCache(q);
    return { snap, fromCache: true };
  }
  try {
    const snap = await getDocs(q);
    return { snap, fromCache: snap.metadata.fromCache };
  } catch {
    const snap = await getDocsFromCache(q);
    return { snap, fromCache: true };
  }
}

async function getSettingsCustomStatuses(
  uid: string,
): Promise<{ statuses: CustomStatus[]; fromCache: boolean }> {
  const ref = doc(db, "users", uid, "preferences", "settings");
  try {
    const snap = isOnline() ? await getDoc(ref) : await getDocFromCache(ref);
    const data = snap.exists() ? snap.data() : undefined;
    return {
      statuses: toCustomStatuses(data?.customStatuses),
      fromCache: !isOnline() || snap.metadata.fromCache,
    };
  } catch {
    try {
      const snap = await getDocFromCache(ref);
      const data = snap.exists() ? snap.data() : undefined;
      return {
        statuses: toCustomStatuses(data?.customStatuses),
        fromCache: true,
      };
    } catch {
      return { statuses: [], fromCache: true };
    }
  }
}

/**
 * Exports the user's books, notes, metadata, optional Trash, optional encrypted
 * Secret pages, and optional local Version History (Dexie) as a v2 JSON backup.
 * Works offline from Firestore persistent cache + unsaved Dexie drafts.
 */
export async function exportBackup(
  uid: string,
  options: ExportOptions = {
    includeTrash: false,
    includeVersions: false,
    includeSecret: true,
  },
): Promise<ExportResult> {
  const notesQuery = options.includeTrash
    ? notesCol(uid)
    : query(notesCol(uid), where("deletedAt", "==", null));

  const [booksRes, notesRes, settingsRes, drafts, allVersions] =
    await Promise.all([
      getDocsOfflineAware(booksCol(uid)),
      getDocsOfflineAware(notesQuery),
      getSettingsCustomStatuses(uid),
      listDrafts(uid).catch(() => []),
      options.includeVersions
        ? listAllVersions(uid).catch(() => [])
        : Promise.resolve([]),
    ]);

  const fromCache =
    !isOnline() ||
    booksRes.fromCache ||
    notesRes.fromCache ||
    settingsRes.fromCache;

  const draftByNoteId = new Map(drafts.map((d) => [d.noteId, d]));
  const allNotes = notesRes.snap.docs.map(toNote);

  let skippedSecret = 0;
  let activeNotes = 0;
  let trashedNotes = 0;
  let secretNotes = 0;

  const exportedNotes: BackupNote[] = [];
  const exportedNonSecretIds = new Set<string>();

  for (const n of allNotes) {
    const isSecret = n.secret !== null;
    if (isSecret && !options.includeSecret) {
      skippedSecret += 1;
      continue;
    }

    if (n.deletedAt) trashedNotes += 1;
    else activeNotes += 1;

    if (isSecret && n.secret) {
      secretNotes += 1;
      // Never write decrypted text for Secret pages: keep only the sealed ciphertext.
      exportedNotes.push({
        id: n.id,
        bookId: n.bookId,
        title: "",
        icon: n.icon,
        ...(n.parentId ? { parentId: n.parentId } : {}),
        content: EMPTY_DOC,
        plainText: "",
        tags: n.tags,
        ...(n.status ? { status: n.status } : {}),
        ...(n.priority ? { priority: n.priority } : {}),
        isPinned: n.isPinned,
        ...(n.isStarred ? { isStarred: true } : {}),
        isLocked: n.isLocked,
        paperStyle: n.paperStyle,
        ...(n.background ? { background: n.background } : {}),
        ...(n.cover ? { cover: n.cover } : {}),
        ...(n.fontFamily ? { fontFamily: n.fontFamily } : {}),
        secret: { iv: n.secret.sealed.iv, data: n.secret.sealed.data },
        order: n.order,
        createdAt: n.createdAt.toISOString(),
        updatedAt: n.updatedAt.toISOString(),
        ...(n.deletedAt ? { deletedAt: n.deletedAt.toISOString() } : {}),
      });
      continue;
    }

    exportedNonSecretIds.add(n.id);
    // Merge newer unsaved Dexie draft (e.g., edits made offline) into the export.
    const draft = draftByNoteId.get(n.id);
    const useDraft = draft && draft.updatedAt > n.updatedAt.getTime();

    exportedNotes.push({
      id: n.id,
      bookId: n.bookId,
      title: useDraft ? draft.title : n.title,
      icon: n.icon,
      ...(n.parentId ? { parentId: n.parentId } : {}),
      content: useDraft ? draft.content : n.content,
      plainText: useDraft ? draft.plainText : n.plainText,
      tags: n.tags,
      ...(n.status ? { status: n.status } : {}),
      ...(n.priority ? { priority: n.priority } : {}),
      isPinned: n.isPinned,
      ...(n.isStarred ? { isStarred: true } : {}),
      isLocked: n.isLocked,
      paperStyle: n.paperStyle,
      ...(n.background ? { background: n.background } : {}),
      ...(n.cover ? { cover: n.cover } : {}),
      ...(n.fontFamily ? { fontFamily: n.fontFamily } : {}),
      order: n.order,
      createdAt: n.createdAt.toISOString(),
      updatedAt: useDraft
        ? new Date(draft.updatedAt).toISOString()
        : n.updatedAt.toISOString(),
      ...(n.deletedAt ? { deletedAt: n.deletedAt.toISOString() } : {}),
    });
  }

  // Only include versions for exported non-secret notes (never risk leaking secret text).
  const exportedVersions: BackupVersion[] = options.includeVersions
    ? allVersions
        .filter((v) => exportedNonSecretIds.has(v.noteId))
        .map((v) => ({
          noteId: v.noteId,
          title: v.title,
          content: v.content,
          kind: v.kind,
          createdAt: new Date(v.createdAt).toISOString(),
        }))
    : [];

  const books: BackupBook[] = booksRes.snap.docs.map(toBook).map((b) => ({
    id: b.id,
    name: b.name,
    color: b.color,
    icon: b.icon,
    order: b.order,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }));

  const exportedAt = new Date().toISOString();
  const backup: Backup = {
    app: BACKUP_APP,
    version: BACKUP_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt,
    ...(fromCache ? { partialOffline: true } : {}),
    includes: {
      trash: options.includeTrash,
      versions: options.includeVersions,
      secret: options.includeSecret,
    },
    ...(settingsRes.statuses.length > 0
      ? { customStatuses: settingsRes.statuses }
      : {}),
    books,
    notes: exportedNotes,
    ...(exportedVersions.length > 0 ? { versions: exportedVersions } : {}),
  };

  return {
    backup,
    filename: `minotely-backup-${exportedAt.slice(0, 10)}.json`,
    fromCache,
    skippedSecret,
    stats: {
      books: books.length,
      activeNotes,
      trashedNotes,
      secretNotes,
      versions: exportedVersions.length,
      customStatuses: settingsRes.statuses.length,
    },
  };
}

/**
 * Parses and validates a Minotely backup JSON file (v1 or v2) using Zod.
 * Throws a readable Error when the file is invalid or from a newer schema version.
 */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("The file is not valid JSON.");
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("The file is not a Minotely backup.");
  }

  const probe = raw as Record<string, unknown>;
  if (probe.app !== BACKUP_APP) {
    throw new Error("The file is not a Minotely backup.");
  }
  if (
    typeof probe.version === "number" &&
    probe.version > BACKUP_SCHEMA_VERSION
  ) {
    throw new Error(
      `This backup uses schema v${probe.version}, which is newer than this version of Minotely (supports up to v${BACKUP_SCHEMA_VERSION}).`,
    );
  }

  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const path = first?.path?.length ? `${first.path.join(".")}: ` : "";
    throw new Error(
      `Backup file format is invalid (${path}${first?.message ?? "schema mismatch"}).`,
    );
  }

  const data = parsed.data;
  const customStatuses = toCustomStatuses(data.customStatuses);
  const bookIdSet = new Set(data.books.map((b) => b.id));

  let activeNotes = 0;
  let trashedNotes = 0;
  let secretNotes = 0;
  let orphanNotes = 0;

  for (const note of data.notes) {
    if (note.deletedAt) trashedNotes += 1;
    else activeNotes += 1;
    if (note.secret) secretNotes += 1;
    if (!bookIdSet.has(note.bookId)) orphanNotes += 1;
  }

  const exportedDate = data.exportedAt ? new Date(data.exportedAt) : null;
  const exportedAt =
    exportedDate && !Number.isNaN(exportedDate.getTime()) ? exportedDate : null;

  const warnings: string[] = [];
  if (data.version === 1) {
    warnings.push("Schema v1 backup (legacy format) — fully supported.");
  }
  if (data.partialOffline) {
    warnings.push(
      "This backup was exported while offline and may be missing notes that were not cached on that device.",
    );
  }
  if (secretNotes > 0) {
    warnings.push(
      `${secretNotes} encrypted Secret page${secretNotes === 1 ? "" : "s"} included — they open only with the Secret pages password of the account that exported them. Unlock Secret pages before restoring, so pages restored under a new id can be re-encrypted.`,
    );
  }
  if (orphanNotes > 0) {
    warnings.push(
      `${orphanNotes} note${orphanNotes === 1 ? "" : "s"} reference a missing book; choose a destination book to restore them.`,
    );
  }

  const backup: Backup = {
    app: BACKUP_APP,
    version: data.version,
    appVersion: data.appVersion,
    exportedAt: data.exportedAt,
    partialOffline: data.partialOffline,
    includes: data.includes
      ? {
          trash: Boolean(data.includes.trash),
          versions: Boolean(data.includes.versions),
          secret: Boolean(data.includes.secret),
        }
      : undefined,
    ...(customStatuses.length > 0 ? { customStatuses } : {}),
    books: data.books,
    notes: data.notes,
    ...(data.versions && data.versions.length > 0
      ? { versions: data.versions }
      : {}),
  };

  return {
    backup,
    schemaVersion: data.version,
    appVersion: data.appVersion ?? null,
    exportedAt,
    partialOffline: Boolean(data.partialOffline),
    customStatuses,
    stats: {
      books: data.books.length,
      activeNotes,
      trashedNotes,
      secretNotes,
      versions: data.versions?.length ?? 0,
      customStatuses: customStatuses.length,
    },
    warnings,
  };
}

/** A valid `cover` field, or nothing when the note has none (D83). */
function coverField(value: unknown) {
  const cover = toNoteCover(value);
  return cover ? { cover } : {};
}

/** A valid `background` field, or nothing when the note has none (D65). */
function backgroundField(value: unknown) {
  const background = toNoteBackground(value);
  return background ? { background } : {};
}

/** A Firestore document id that a backup may reuse (no path separators). */
const FIRESTORE_ID = /^[A-Za-z0-9_-]{1,128}$/;

function validSealedField(value: unknown): Sealed | null {
  const sealed = toSealed(value);
  if (!sealed) return null;
  if (
    sealed.iv.length === 0 ||
    sealed.iv.length > MAX_SEALED_IV ||
    sealed.data.length === 0 ||
    sealed.data.length > MAX_SEALED_DATA
  ) {
    return null;
  }
  return sealed;
}

const str = (v: unknown, fallback = "") =>
  typeof v === "string" ? v : fallback;
const num = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const time = (v: unknown) => {
  const date = new Date(str(v));
  return Timestamp.fromDate(Number.isNaN(date.getTime()) ? new Date() : date);
};
const optionalTime = (v: unknown): Timestamp | null => {
  if (!v || typeof v !== "string") return null;
  const date = new Date(v);
  return Number.isNaN(date.getTime()) ? null : Timestamp.fromDate(date);
};
const versionTimeMs = (v: number | string): number => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const parsed = Date.parse(String(v));
  return Number.isNaN(parsed) ? Date.now() : parsed;
};

const INTERNAL_NOTE_URL = /\/books\/([^/?#]+)\/notes\/([^/?#]+)/;

/**
 * Remaps `pageLink` nodes (`attrs.pageId`, `attrs.bookId`) and internal
 * `/books/{bookId}/notes/{noteId}` links inside a serialized Tiptap JSON string
 * so restored copies point to their new sibling/child documents.
 */
export function remapNoteContent(
  content: string,
  bookIdMap: ReadonlyMap<string, string>,
  noteIdMap: ReadonlyMap<string, string>,
): string {
  if (bookIdMap.size === 0 && noteIdMap.size === 0) return content;
  let docNode: unknown;
  try {
    docNode = JSON.parse(content);
  } catch {
    return content;
  }
  if (!docNode || typeof docNode !== "object") return content;

  let changed = false;

  const visit = (node: Record<string, unknown>) => {
    if (
      node.type === "pageLink" &&
      node.attrs &&
      typeof node.attrs === "object"
    ) {
      const attrs = node.attrs as Record<string, unknown>;
      if (typeof attrs.pageId === "string" && noteIdMap.has(attrs.pageId)) {
        const nextId = noteIdMap.get(attrs.pageId)!;
        if (attrs.pageId !== nextId) {
          attrs.pageId = nextId;
          changed = true;
        }
      }
      if (typeof attrs.bookId === "string" && bookIdMap.has(attrs.bookId)) {
        const nextBookId = bookIdMap.get(attrs.bookId)!;
        if (attrs.bookId !== nextBookId) {
          attrs.bookId = nextBookId;
          changed = true;
        }
      }
    }

    if (Array.isArray(node.marks)) {
      for (const mark of node.marks) {
        if (
          mark &&
          typeof mark === "object" &&
          (mark as Record<string, unknown>).type === "link" &&
          (mark as Record<string, unknown>).attrs &&
          typeof (mark as Record<string, unknown>).attrs === "object"
        ) {
          const attrs = (mark as Record<string, unknown>).attrs as Record<
            string,
            unknown
          >;
          if (typeof attrs.href === "string") {
            const match = INTERNAL_NOTE_URL.exec(attrs.href);
            if (match) {
              const [, rawBook, rawNote] = match;
              const nextBook = bookIdMap.get(rawBook);
              const nextNote = noteIdMap.get(rawNote);
              if (nextBook || nextNote) {
                const replaced = attrs.href.replace(
                  INTERNAL_NOTE_URL,
                  `/books/${nextBook ?? rawBook}/notes/${nextNote ?? rawNote}`,
                );
                if (replaced !== attrs.href) {
                  attrs.href = replaced;
                  changed = true;
                }
              }
            }
          }
        }
      }
    }

    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        if (child && typeof child === "object") {
          visit(child as Record<string, unknown>);
        }
      }
    }
  };

  visit(docNode as Record<string, unknown>);
  return changed ? JSON.stringify(docNode) : content;
}

/**
 * Selectively restores books, notes, sub-pages, optional Version History, and
 * optional Custom Statuses according to `plan`.
 *
 * Safeguards:
 * - Never enables public sharing (`sharedNotes` is untouched).
 * - Preserves encrypted Secret pages without decrypting them.
 * - Saves a local Dexie version snapshot before overwriting an existing note.
 * - Enforces MAX_PAGES_PER_BOOK (300) and Firestore Security Rules constraints
 *   (`keepsCreatedAt`, `keepsPublicId`).
 * - Supports offline restore (queues Firestore writes in persistent local cache).
 */
export async function restoreBackup(
  uid: string,
  backup: Backup,
  plan: RestorePlan,
  onProgress?: (progress: RestoreProgress) => void,
): Promise<RestoreResult> {
  onProgress?.({ phase: "preparing", done: 0, total: 1 });

  const errors: string[] = [];
  const offline = !isOnline();

  // Read current books & notes (offline-aware) to check conflicts, page caps,
  // and preserve immutable fields (createdAt, publicId) on overwrite.
  const [existingBooksRes, existingNotesRes] = await Promise.all([
    getDocsOfflineAware(booksCol(uid)),
    getDocsOfflineAware(notesCol(uid)),
  ]);

  const existingBooks = new Map(
    existingBooksRes.snap.docs.map((d) => {
      const b = toBook(d);
      return [b.id, b] as const;
    }),
  );
  const existingNotes = new Map<string, Note>(
    existingNotesRes.snap.docs.map((d) => {
      const n = toNote(d);
      return [n.id, n] as const;
    }),
  );

  // Track active page count per destination book to respect MAX_PAGES_PER_BOOK.
  const activeCountByBook = new Map<string, number>();
  for (const n of existingNotes.values()) {
    if (!n.deletedAt) {
      activeCountByBook.set(
        n.bookId,
        (activeCountByBook.get(n.bookId) ?? 0) + 1,
      );
    }
  }

  const usedBookPublicIds = new Set<string>();
  for (const b of existingBooks.values()) {
    if (b.publicId) usedBookPublicIds.add(b.publicId);
  }
  const usedNotePublicIds = new Set<string>();
  for (const n of existingNotes.values()) {
    if (n.publicId) usedNotePublicIds.add(n.publicId);
  }

  const allKeys = backupNoteKeys(backup.notes);
  const selectedNotes = backup.notes
    .map((note, index) => ({ note, key: allKeys[index] }))
    .filter(({ key }) => plan.selectedNoteKeys.has(key));

  // Determine which books need to be created or mapped.
  const bookIdMap = new Map<string, string>();
  const writes: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
  let booksCreated = 0;

  if (plan.destination.mode === "existing") {
    const targetBookId = plan.destination.bookId;
    if (!existingBooks.has(targetBookId)) {
      throw new Error("The selected destination book no longer exists.");
    }
    for (const b of backup.books) {
      bookIdMap.set(str(b.id), targetBookId);
    }
    for (const { note } of selectedNotes) {
      bookIdMap.set(str(note.bookId), targetBookId);
    }
  } else if (plan.destination.mode === "new") {
    const ref = doc(booksCol(uid));
    const publicId = generatePublicId(usedBookPublicIds);
    usedBookPublicIds.add(publicId);
    const now = Timestamp.fromDate(new Date());
    const name =
      plan.destination.bookName.trim().slice(0, MAX_BOOK_NAME) ||
      "Restored Backup";
    booksCreated += 1;
    writes.push((batch) =>
      batch.set(ref, {
        publicId,
        name,
        color: "blue",
        icon: "book",
        order: Date.now(),
        createdAt: now,
        updatedAt: now,
      }),
    );
    for (const b of backup.books) {
      bookIdMap.set(str(b.id), ref.id);
    }
    for (const { note } of selectedNotes) {
      bookIdMap.set(str(note.bookId), ref.id);
    }
  } else {
    // Original books mode: create or reuse books referenced by selected notes/books.
    const neededBookIds = new Set<string>(plan.selectedBookIds);
    for (const { note } of selectedNotes) {
      neededBookIds.add(str(note.bookId));
    }
    for (const book of backup.books) {
      const oldId = str(book.id);
      if (!neededBookIds.has(oldId)) continue;

      if (plan.conflict !== "copy" && existingBooks.has(oldId)) {
        // Reuse existing book in skip/overwrite modes.
        bookIdMap.set(oldId, oldId);
        continue;
      }

      const ref = doc(booksCol(uid));
      bookIdMap.set(oldId, ref.id);
      const publicId = generatePublicId(usedBookPublicIds);
      usedBookPublicIds.add(publicId);
      booksCreated += 1;
      writes.push((batch) =>
        batch.set(ref, {
          publicId,
          name: str(book.name).trim().slice(0, MAX_BOOK_NAME) || "Untitled",
          color: isValidBookColor(str(book.color)) ? str(book.color) : "gray",
          icon: str(book.icon, "book").slice(0, 40),
          order: num(book.order, 0),
          createdAt: time(book.createdAt),
          updatedAt: time(book.updatedAt),
        }),
      );
    }
  }

  // Pass 1: assign target document IDs for every selected note.
  type PlannedNote = {
    note: BackupNote;
    key: string;
    targetId: string;
    targetBookId: string;
    action: "create" | "overwrite";
    existing?: Note;
    /** A Secret page restored under a new id: its text, re-encrypted for that id. */
    secretFields?: NoteContentFields;
  };

  const plannedNotes: PlannedNote[] = [];
  const noteIdMap = new Map<string, string>();
  let notesSkipped = 0;
  // Ids taken by restored notes that keep their backup id (Secret pages).
  const keptIds = new Set<string>();

  for (const { note, key } of selectedNotes) {
    const oldBookId = str(note.bookId);
    const targetBookId = bookIdMap.get(oldBookId);
    if (!targetBookId) {
      notesSkipped += 1;
      errors.push(
        `Skipped "${str(note.title) || "Untitled"}": original book not found in backup.`,
      );
      continue;
    }

    const oldId = str(note.id);
    const existing = oldId ? existingNotes.get(oldId) : undefined;
    const isTrashed = Boolean(optionalTime(note.deletedAt));

    if (plan.conflict === "skip" && existing) {
      notesSkipped += 1;
      noteIdMap.set(key, existing.id);
      continue;
    }

    if (plan.conflict === "overwrite" && existing) {
      // Overwrite reuses the existing document ID; check page cap only if moving
      // into a different book or restoring from Trash into active notes.
      const addsToBookCap =
        !isTrashed &&
        (existing.bookId !== targetBookId || Boolean(existing.deletedAt));
      if (addsToBookCap) {
        const currentCount = activeCountByBook.get(targetBookId) ?? 0;
        if (currentCount >= MAX_PAGES_PER_BOOK) {
          notesSkipped += 1;
          errors.push(
            `Skipped "${str(note.title) || "Untitled"}": destination book reached the ${MAX_PAGES_PER_BOOK}-page limit.`,
          );
          continue;
        }
        activeCountByBook.set(targetBookId, currentCount + 1);
      }

      noteIdMap.set(key, existing.id);
      plannedNotes.push({
        note,
        key,
        targetId: existing.id,
        targetBookId,
        action: "overwrite",
        existing,
      });
      continue;
    }

    // Create as a new document (copy mode, or skip/overwrite when note doesn't exist yet).
    // A Secret page's ciphertext is bound to its note id (D72): it keeps its
    // backup id when that id is free here, or is decrypted now (Secret pages
    // unlocked) and re-encrypted for its new id below.
    const sealed = validSealedField(note.secret);
    const keepId =
      sealed !== null &&
      !existingNotesRes.fromCache &&
      FIRESTORE_ID.test(oldId) &&
      !existingNotes.has(oldId) &&
      !keptIds.has(oldId);
    let secretFields: NoteContentFields | undefined;
    if (sealed && !keepId) {
      const key = getVaultKey(uid);
      if (!key) {
        notesSkipped += 1;
        errors.push(
          `Skipped Secret page: unlock Secret pages first, then restore again to bring it back as a copy.`,
        );
        continue;
      }
      try {
        secretFields = await decryptNoteFields(key, oldId, sealed);
      } catch {
        notesSkipped += 1;
        errors.push(
          `Skipped Secret page: it does not open with this account's Secret pages password.`,
        );
        continue;
      }
    }

    if (!isTrashed) {
      const currentCount = activeCountByBook.get(targetBookId) ?? 0;
      if (currentCount >= MAX_PAGES_PER_BOOK) {
        notesSkipped += 1;
        errors.push(
          `Skipped "${str(note.title) || "Untitled"}": destination book reached the ${MAX_PAGES_PER_BOOK}-page limit.`,
        );
        continue;
      }
      activeCountByBook.set(targetBookId, currentCount + 1);
    }

    const targetId = keepId ? oldId : doc(notesCol(uid)).id;
    if (keepId) keptIds.add(oldId);
    noteIdMap.set(key, targetId);
    plannedNotes.push({
      note,
      key,
      targetId,
      targetBookId,
      action: "create",
      secretFields,
    });
  }

  // Resolve parent-child relationships using the same cycle/depth rules as the app.
  const links: TreeLink[] = plannedNotes.map((item) => ({
    id: item.key,
    bookId: item.targetBookId,
    parentId: str(item.note.parentId) || null,
  }));

  // Safety net: before overwriting existing non-secret notes, save a local Dexie
  // version snapshot so the previous content can still be recovered.
  for (const item of plannedNotes) {
    if (item.action === "overwrite" && item.existing && !item.existing.secret) {
      try {
        await addVersion({
          uid,
          noteId: item.existing.id,
          title: item.existing.title,
          content: item.existing.content,
          kind: "auto",
        });
      } catch {
        // Non-fatal: continue restore even if local IndexedDB quota is full.
      }
    }
  }

  let notesCreated = 0;
  let notesOverwritten = 0;

  for (const item of plannedNotes) {
    const {
      note,
      key,
      targetId,
      targetBookId,
      action,
      existing,
      secretFields,
    } = item;
    const ref = doc(notesCol(uid), targetId);
    const oldParent = effectiveParentId(key, links);
    const parentId = oldParent ? noteIdMap.get(oldParent) : undefined;
    const validParent =
      parentId && parentId !== targetId ? parentId : undefined;

    let sealed = validSealedField(note.secret);
    const isSecret = sealed !== null;
    if (secretFields) {
      const key = getVaultKey(uid);
      if (!key) {
        notesSkipped += 1;
        errors.push(
          `Skipped Secret page: Secret pages were locked during the restore.`,
        );
        continue;
      }
      sealed = await encryptNoteFields(key, targetId, {
        ...secretFields,
        content: remapNoteContent(
          secretFields.content || EMPTY_DOC,
          bookIdMap,
          noteIdMap,
        ),
      });
    }

    // Preserve createdAt & publicId on overwrite (required by firestore.rules).
    const createdAt =
      action === "overwrite" && existing
        ? Timestamp.fromDate(existing.createdAt)
        : time(note.createdAt);

    let publicId: string;
    if (action === "overwrite" && existing?.publicId) {
      publicId = existing.publicId;
    } else {
      publicId = generatePublicId(usedNotePublicIds);
      usedNotePublicIds.add(publicId);
    }

    const remappedContent = isSecret
      ? EMPTY_DOC
      : remapNoteContent(str(note.content, EMPTY_DOC), bookIdMap, noteIdMap);

    const status = toNoteStatus(note.status);
    const priority = toNotePriority(note.priority);
    const deletedAt = optionalTime(note.deletedAt);

    const payload: Record<string, unknown> = {
      bookId: targetBookId,
      publicId,
      ...(validParent ? { parentId: validParent } : {}),
      title: isSecret ? "" : str(note.title).slice(0, MAX_TITLE),
      icon: toNoteIcon(str(note.icon)),
      content: remappedContent,
      plainText: isSecret ? "" : str(note.plainText),
      tags: Array.isArray(note.tags)
        ? [
            ...new Set(
              note.tags
                .filter((t): t is string => typeof t === "string")
                .map(normalizeTag)
                .filter(Boolean),
            ),
          ].slice(0, MAX_TAGS)
        : [],
      ...(status ? { status } : {}),
      ...(priority ? { priority } : {}),
      isPinned: note.isPinned === true,
      ...(note.isStarred === true ? { isStarred: true } : {}),
      isLocked: note.isLocked === true,
      paperStyle: (PAPER_STYLES as readonly string[]).includes(
        str(note.paperStyle),
      )
        ? note.paperStyle
        : "plain",
      ...backgroundField(note.background),
      ...coverField(note.cover),
      ...(isFontFamily(note.fontFamily) ? { fontFamily: note.fontFamily } : {}),
      ...(sealed ? { secret: sealed } : {}),
      order: num(note.order, createdAt.toMillis()),
      createdAt,
      updatedAt: time(note.updatedAt),
      deletedAt,
    };

    if (action === "overwrite") notesOverwritten += 1;
    else notesCreated += 1;

    writes.push((batch) => batch.set(ref, payload));
  }

  // Commit in batches (<= BATCH_LIMIT per batch).
  const totalBatches = Math.max(1, Math.ceil(writes.length / BATCH_LIMIT));
  let completedBatches = 0;

  for (let i = 0; i < writes.length; i += BATCH_LIMIT) {
    onProgress?.({
      phase: "writing",
      done: completedBatches,
      total: totalBatches,
    });
    const batch = writeBatch(db);
    writes.slice(i, i + BATCH_LIMIT).forEach((write) => write(batch));

    if (offline) {
      // Offline: Firestore writes to IndexedDB cache immediately, while commit()
      // only resolves after reconnecting. Do not block the UI waiting for network.
      void batch.commit().catch((err) => {
        console.error("Deferred offline restore batch failed", err);
      });
    } else {
      try {
        await batch.commit();
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === "permission-denied") {
          errors.push(
            `Batch ${completedBatches + 1}/${totalBatches} was rejected by Firestore Security Rules. Ensure the latest rules are published.`,
          );
        } else {
          errors.push(
            `Batch ${completedBatches + 1}/${totalBatches} failed: ${error instanceof Error ? error.message : "unknown error"}`,
          );
        }
      }
    }
    completedBatches += 1;
  }

  // Restore local Version History into Dexie (remapping noteId to targetId).
  let versionsRestored = 0;
  if (plan.restoreVersions && backup.versions && backup.versions.length > 0) {
    onProgress?.({ phase: "versions", done: 0, total: 1 });
    const entries: {
      noteId: string;
      title: string;
      content: string;
      kind: VersionKind;
      createdAt: number;
    }[] = [];

    for (const v of backup.versions) {
      const targetNoteId = noteIdMap.get(v.noteId);
      if (!targetNoteId) continue;
      entries.push({
        noteId: targetNoteId,
        title: str(v.title).slice(0, MAX_TITLE),
        content: remapNoteContent(
          str(v.content, EMPTY_DOC),
          bookIdMap,
          noteIdMap,
        ),
        kind: v.kind,
        createdAt: versionTimeMs(v.createdAt),
      });
    }

    try {
      versionsRestored = await restoreVersions(uid, entries);
    } catch (error) {
      errors.push(
        `Version history restore failed: ${error instanceof Error ? error.message : "local storage error"}`,
      );
    }
  }

  // Merge missing Custom Statuses into Settings (never removes existing ones).
  let customStatusesAdded = 0;
  if (
    plan.restoreCustomStatuses &&
    backup.customStatuses &&
    backup.customStatuses.length > 0
  ) {
    onProgress?.({ phase: "settings", done: 0, total: 1 });
    try {
      const current = (await getSettingsCustomStatuses(uid)).statuses;
      const existingIds = new Set(current.map((s) => s.id));
      const toAdd = toCustomStatuses(backup.customStatuses).filter(
        (s) => !existingIds.has(s.id),
      );
      if (toAdd.length > 0) {
        const merged = [...current, ...toAdd].slice(0, MAX_CUSTOM_STATUSES);
        customStatusesAdded = merged.length - current.length;
        if (customStatusesAdded > 0) {
          if (offline) {
            void updateSettings(uid, { customStatuses: merged }).catch((err) =>
              console.error("Deferred customStatuses sync failed", err),
            );
          } else {
            await updateSettings(uid, { customStatuses: merged });
          }
        }
      }
    } catch (error) {
      errors.push(
        `Custom statuses restore failed: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }
  }

  onProgress?.({ phase: "done", done: totalBatches, total: totalBatches });

  return {
    booksCreated,
    notesCreated,
    notesOverwritten,
    notesSkipped,
    versionsRestored,
    customStatusesAdded,
    queuedOffline: offline,
    errors,
  };
}
