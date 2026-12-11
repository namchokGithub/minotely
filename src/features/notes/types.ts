import type { NoteBackground } from "./note-background";
import type { NoteCover } from "./note-cover";
import type { NotePriority, NoteStatus } from "./note-properties";
import type { FontFamily } from "@/features/settings/fonts";
import type { Sealed } from "@/features/vault/crypto";

export type PaperStyle = "plain" | "margin" | "lined" | "grid" | "dotted";

export type Note = {
  id: string;
  /** Short immutable id for human-readable URLs (`{slug}-{publicId}`, D93). */
  publicId?: string;
  bookId: string;
  /** Parent note in the same book; null at the top level (D49). Only an effective parent counts, see tree.ts. */
  parentId: string | null;
  title: string;
  /** One emoji shown before the title; "" for none (D46). */
  icon: string;
  /** Tiptap JSON, serialized as a string (D10). */
  content: string;
  /** Derived from content on save; used for search and list snippets. */
  plainText: string;
  tags: string[];
  /** Page status and priority (D89); null for none. */
  status: NoteStatus | null;
  priority: NotePriority | null;
  isPinned: boolean;
  /** In Starred, the shortcut at the top of the Library (D88); stays in place in its list. */
  isStarred: boolean;
  /** Read-only in the editor until unlocked (M5.6). */
  isLocked: boolean;
  paperStyle: PaperStyle;
  /** Background around the page for this note; null uses the device default (D65). */
  background: NoteBackground | null;
  /** Image at the top of the page; null for none (D83). */
  cover: NoteCover | null;
  /** This note's font; null uses the font setting for all notes (D69). */
  fontFamily: FontFamily | null;
  /**
   * Secret page (D72): title, content and plainText are encrypted in `sealed`.
   * Locked: those fields hold placeholders; open: the decrypted text (this tab only).
   */
  secret: { sealed: Sealed; status: "locked" | "open" | "failed" } | null;
  /** Custom sort position, ascending. Falls back to createdAt (ms) for older notes. */
  order: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type NoteContentFields = Pick<Note, "title" | "content" | "plainText">;

export type NoteSort = "updated" | "created" | "title" | "custom";

/** How the Notes column shows notes, this device (D75). */
export type NoteView = "list" | "gallery" | "grid";
