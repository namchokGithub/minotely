import { useState, type CSSProperties } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { toast } from "sonner";
import { noteDragId, type DragData } from "@/app/dnd-ids";
import { NavLink, useNavigate } from "react-router";
import { motion } from "motion/react";
import { SPRING_CALM } from "@/lib/motion";
import {
  ROW_VARIANTS,
  rowStates,
  STILL_ROW,
  type RowMotion,
} from "./tree-motion";
import { pulseNotesLayout, withNotesLayout } from "./layout-motion";
import { CARD_SIZES, CARD_SIZE_LABELS, type CardSize } from "./gallery-layout";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Clock,
  CornerDownRight,
  CornerLeftUp,
  Copy,
  FileCode,
  FileDown,
  FilePlus,
  Files,
  FolderInput,
  Info,
  LayoutGrid,
  Lock,
  LockOpen,
  MoreHorizontal,
  Pin,
  PictureInPicture2,
  PinOff,
  Shield,
  ShieldOff,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import { AppContextMenu } from "@/components/app-context-menu";
import { contextKit, dropdownKit, type MenuKit } from "@/components/menu-kit";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { allowAction, CREATE_GAP_MS, TOGGLE_GAP_MS } from "@/lib/action-gate";
import { reportWriteError } from "@/lib/firestore-error";
import { bookPath, notePath } from "@/lib/routes";
import { shortcut } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { useRouteIds } from "@/app/use-route-ids";
import { useUid } from "@/features/auth/auth-context";
import { useNoteSort, usePreviewHidden, useUiStore } from "@/stores/ui-store";
import { BookGlyph } from "@/features/books/book-glyph";
import type { Book } from "@/features/books/types";
import { downloadFile, toFileName } from "@/features/data/download";
import {
  deleteBranch,
  duplicateSubPage,
  takenPublicIds,
  isSecretClosed,
  moveBranch,
  setNoteParent,
  useAllNotes,
  setNoteLocked,
  setNotePinned,
  setNoteSecret,
  setNoteStarred,
  swapNoteOrder,
} from "./api";
import { getVaultKey } from "@/features/vault/vault-session";
import { openVault } from "@/features/vault/vault-request";
import { usePageBackground } from "@/features/editor/page-background";
import { BackgroundLayer, FramedImage } from "@/features/editor/framed-image";
import { httpsUrl } from "./note-background";
import type { Note, NoteSort, NoteView } from "./types";
import { NoteDetailsDialog } from "./note-details-dialog";
import { useReferenceStore } from "@/features/reference/reference-store";
import { RemoveSecretDialog } from "./remove-secret-dialog";
import {
  canAddChild,
  descendantsOf,
  BOOK_PAGE_LIMIT_MESSAGE,
  bookPageRoom,
  bookPageRoomMessage,
  effectiveParentId,
  moveIntoTargets,
} from "./tree";
import { NoteIconView } from "./note-icon-view";
import { linkFromParent, parentWriteFailed, useAddSubPage } from "./sub-pages";
import { PriorityFlag, StatusChip } from "./status-chip";

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const shortDateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});

const shortDateYearFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** Compact relative timestamp for Gallery cards; full timestamp lives in `title`. */
function formatRelativeDate(date: Date): string {
  const now = new Date();
  const diffSec = Math.round((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 45) return "Just now";
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.getFullYear() === now.getFullYear()
    ? shortDateFormat.format(date)
    : shortDateYearFormat.format(date);
}

const MAX_VISIBLE_TAGS: Record<CardSize, number> = {
  compact: 2,
  standard: 3,
  featured: 4,
};

function logError(action: string) {
  return (error: unknown) => reportWriteError(action, error);
}

type NoteItemProps = {
  /** List row, or a Gallery / Grid card (D75). */
  view?: NoteView;
  note: Note;
  books: Book[];
  /** Neighbors for Move up / Move down (custom sort only). */
  previous?: Note;
  next?: Note;
  showReorder?: boolean;
  /** Tree (D49): level, 1 = top. */
  depth?: number;
  /** Direct sub-pages; > 0 shows the expand/collapse toggle. */
  childCount?: number;
  collapsed?: boolean;
  onToggle?: () => void;
  /** Leave room for a toggle so rows line up when any note in the list has sub-pages. */
  reserveToggle?: boolean;
  /** Ancestors, shown under the title when the list is flat (tag filter). */
  path?: Note[];
  /** Shown under the title instead of `path` (Starred: the book and ancestors, D88). */
  context?: string;
  /** Enter and leave (D84): moves only after the user acts on the list. */
  rowMotion?: RowMotion;
  /** Slide to a new place (pin, sort, view, reorder) while the list asks for it (D84). */
  layout?: boolean;
  /** Resolved size tier in Gallery view (Adaptive Smart Masonry / Bento). */
  cardSize?: CardSize;
  /** Explicit user size override for this card, if set. */
  manualCardSize?: CardSize;
};

export function NoteItem({
  view = "list",
  note,
  books,
  previous,
  next,
  showReorder = false,
  depth = 1,
  childCount = 0,
  collapsed = false,
  onToggle,
  reserveToggle = false,
  path = [],
  context,
  rowMotion = STILL_ROW,
  layout = false,
  cardSize = "standard",
  manualCardSize,
}: NoteItemProps) {
  const uid = useUid();
  const navigate = useNavigate();
  const { noteId: activeNoteId } = useRouteIds();
  const setCardSize = useUiStore((state) => state.setCardSize);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [removeSecretOpen, setRemoveSecretOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Drop on a book in the Library to move the note (D24); in Sort: Custom,
  // also accepts sibling notes dropped onto it to reorder (List / Gallery / Grid).
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: noteDragId(note.id),
    data: { type: "note", note } satisfies DragData,
  });
  const {
    setNodeRef: setDropRef,
    isOver,
    active,
  } = useDroppable({
    id: noteDragId(note.id),
    data: { type: "note", note } satisfies DragData,
    disabled: !showReorder,
  });
  const setItemRef = (el: HTMLLIElement | null) => {
    setNodeRef(el);
    setDropRef(el);
  };
  const draggedNote =
    (active?.data.current as DragData | undefined)?.type === "note"
      ? (active?.data.current as Extract<DragData, { type: "note" }>).note
      : null;
  const reorderOver =
    showReorder &&
    isOver &&
    draggedNote !== null &&
    draggedNote.id !== note.id &&
    draggedNote.bookId === note.bookId &&
    draggedNote.isPinned === note.isPinned;
  const title = note.title.trim() || "Untitled";
  // Secret pages (D72): no text until unlocked.
  const secretClosed = isSecretClosed(note);
  // Preview off (this device): no first line or tags.
  const previewHidden = usePreviewHidden(note.id);
  const snippet = previewHidden
    ? ""
    : secretClosed
      ? "Locked"
      : note.plainText.trim().split("\n")[0];
  // Cards show more of the text: the first lines joined, cut long before the clamp.
  const cardSnippet = previewHidden
    ? ""
    : secretClosed
      ? "Locked"
      : note.plainText.trim().replace(/\s+/g, " ").slice(0, 300);
  const currentBook = books.find((b) => b.id === note.bookId);
  const noteHref = notePath(currentBook, note);
  const otherBooks = books.filter((b) => b.id !== note.bookId);
  const pathText =
    context ?? path.map((n) => n.title.trim() || "Untitled").join(" / ");
  const card = view !== "list";

  // Sub-pages (D49): structure is read from all live notes.
  const { data: allNotes = [] } = useAllNotes();
  const noteSort = useNoteSort(note.bookId);
  const addSubPageUnder = useAddSubPage();
  // Counted only while the delete dialog is open; the list can be long.
  const subPageCount = deleteOpen ? descendantsOf(note.id, allNotes).length : 0;

  const handleMove = (bookId: string) => {
    const branch = [
      note.id,
      ...descendantsOf(note.id, allNotes).map((n) => n.id),
    ];
    const room = bookPageRoom(bookId, allNotes);
    if (branch.length > room) {
      const targetName =
        books.find((b) => b.id === bookId)?.name ?? "This book";
      toast.error(bookPageRoomMessage(targetName, room));
      return;
    }
    moveBranch(uid, note, bookId, allNotes).catch(logError("Move note"));
    // The open note may be a sub-page of the moved note; follow it to the new book.
    if (activeNoteId && branch.includes(activeNoteId)) {
      const targetBook = books.find((b) => b.id === bookId);
      const activeNote = allNotes.find((n) => n.id === activeNoteId);
      navigate(notePath(targetBook ?? bookId, activeNote ?? activeNoteId));
    }
  };

  const addSubPage = () => addSubPageUnder(note);

  /**
   * A copy of this sub-page (D118): same content and look, " (copy)" title,
   * under the same parent, with a Page line at the end of the parent. Only this
   * page, not its own sub-pages. Not for Secret pages: their text would be
   * stored unencrypted.
   */
  const duplicate = () => {
    const parent = note.parentId
      ? allNotes.find((n) => n.id === note.parentId)
      : undefined;
    if (!parent || note.secret) return;
    if (bookPageRoom(note.bookId, allNotes) === 0) {
      toast.error(BOOK_PAGE_LIMIT_MESSAGE);
      return;
    }
    if (!allowAction("create", CREATE_GAP_MS)) return;
    const {
      id,
      bookId,
      title: copyTitle,
      written,
    } = duplicateSubPage(
      uid,
      note,
      note.bookId,
      parent.id,
      "",
      takenPublicIds(allNotes),
    );
    written
      .then(() => {
        linkFromParent(uid, parent, { id, bookId, title: copyTitle });
        toast.success("Duplicated");
      })
      .catch(parentWriteFailed("Duplicate"));
  };

  const exportMarkdown = async () => {
    try {
      const { noteToMarkdown } = await import("@/features/data/markdown");
      downloadFile(
        toFileName(title, "md"),
        noteToMarkdown(note),
        "text/markdown",
      );
    } catch (error) {
      logError("Export Markdown")(error);
    }
  };

  /** Make secret (unlocks Secret pages first) or Remove secret (asks for the password) (D72). */
  const toggleSecret = async () => {
    const making = note.secret === null;
    // Removing asks for the master password every time.
    if (!making) {
      setRemoveSecretOpen(true);
      return;
    }
    try {
      if (!getVaultKey(uid) && !(await openVault(true))) return;
      await setNoteSecret(uid, note.id, true);
      toast.success(
        "Now a Secret page: encrypted on this device before saving.",
      );
    } catch (error) {
      console.error("Changing the Secret page failed", error);
      toast.error(
        navigator.onLine
          ? "Could not change the Secret page. If this keeps happening, the Security Rules may need publishing."
          : "You are offline. Try again when connected.",
      );
    }
  };

  const handleDelete = () => {
    const activeInBranch =
      activeNoteId === note.id ||
      descendantsOf(note.id, allNotes).some((d) => d.id === activeNoteId);
    pulseNotesLayout();
    deleteBranch(uid, note, allNotes).catch(logError("Delete note"));
    if (activeInBranch) navigate(bookPath(currentBook ?? note.bookId));
  };

  // Same items in the ⋯ menu and the right-click menu (M5.9).
  const menuItems = (k: MenuKit) => (
    <>
      {!isSecretClosed(note) && (
        <k.Item
          onSelect={() => useReferenceStore.getState().openReference(note.id)}
        >
          <PictureInPicture2 /> Open in Reference View
        </k.Item>
      )}
      <k.Item
        onSelect={() => {
          if (!allowAction(`pin:${note.id}`, TOGGLE_GAP_MS)) return;
          // The row slides to its new place among pinned notes (D84).
          pulseNotesLayout();
          setNotePinned(uid, note.id, !note.isPinned).catch(
            logError("Pin note"),
          );
        }}
      >
        {note.isPinned ? (
          <>
            <PinOff /> Unpin
          </>
        ) : (
          <>
            <Pin /> Pin
          </>
        )}
        {activeNoteId === note.id && (
          <k.Shortcut>{shortcut("Mod+Shift+P").label}</k.Shortcut>
        )}
      </k.Item>
      <k.Item
        onSelect={() => {
          if (!allowAction(`star:${note.id}`, TOGGLE_GAP_MS)) return;
          // In Starred the row folds away when unstarred (D84, D88).
          pulseNotesLayout();
          setNoteStarred(uid, note.id, !note.isStarred).catch(
            logError("Star note"),
          );
        }}
      >
        {note.isStarred ? (
          <>
            <StarOff /> Remove from Starred
          </>
        ) : (
          <>
            <Star /> Add to Starred
          </>
        )}
      </k.Item>
      <k.Item
        onSelect={() =>
          setNoteLocked(uid, note.id, !note.isLocked).catch(
            logError("Lock note"),
          )
        }
      >
        {note.isLocked ? (
          <>
            <LockOpen /> Unlock
          </>
        ) : (
          <>
            <Lock /> Lock
          </>
        )}
        {activeNoteId === note.id && (
          <k.Shortcut>{shortcut("Mod+Shift+L").label}</k.Shortcut>
        )}
      </k.Item>
      <k.Item onSelect={() => void toggleSecret()}>
        {note.secret ? (
          <>
            <ShieldOff /> Remove secret
          </>
        ) : (
          <>
            <Shield /> Make secret
          </>
        )}
      </k.Item>
      <k.Separator />
      <k.Item
        disabled={
          !canAddChild(note.id, allNotes) ||
          bookPageRoom(note.bookId, allNotes) === 0
        }
        onSelect={addSubPage}
      >
        <FilePlus /> Add sub-page
      </k.Item>
      {note.parentId && (
        <k.Item
          disabled={
            note.secret !== null || bookPageRoom(note.bookId, allNotes) === 0
          }
          onSelect={duplicate}
        >
          <Copy /> Duplicate
        </k.Item>
      )}
      <k.Sub>
        <k.SubTrigger>
          <CornerDownRight /> Move into…
        </k.SubTrigger>
        <k.SubContent className="max-h-72 overflow-y-auto">
          {/* Rendered only while this sub-menu is open (D49). */}
          <MoveIntoItems
            kit={k}
            note={note}
            allNotes={allNotes}
            sort={noteSort}
            onPick={(parentId) => {
              const parent = allNotes.find((n) => n.id === parentId);
              setNoteParent(uid, note.id, parentId)
                .then(() => parent && linkFromParent(uid, parent, note))
                .catch(parentWriteFailed("Move into"));
            }}
          />
        </k.SubContent>
      </k.Sub>
      {effectiveParentId(note.id, allNotes) && (
        <k.Item
          onSelect={() =>
            setNoteParent(uid, note.id, null).catch(
              logError("Move to top level"),
            )
          }
        >
          <CornerLeftUp /> Move to top level
        </k.Item>
      )}
      {showReorder && (
        <>
          <k.Item
            disabled={!previous}
            onSelect={() =>
              previous &&
              allowAction("reorder", TOGGLE_GAP_MS) &&
              (pulseNotesLayout(),
              swapNoteOrder(uid, note, previous).catch(logError("Reorder")))
            }
          >
            <ArrowUp /> Move up
          </k.Item>
          <k.Item
            disabled={!next}
            onSelect={() =>
              next &&
              allowAction("reorder", TOGGLE_GAP_MS) &&
              (pulseNotesLayout(),
              swapNoteOrder(uid, note, next, "down").catch(logError("Reorder")))
            }
          >
            <ArrowDown /> Move down
          </k.Item>
        </>
      )}
      <k.Sub>
        <k.SubTrigger disabled={otherBooks.length === 0}>
          <FolderInput /> Move to
        </k.SubTrigger>
        <k.SubContent className="max-h-72 overflow-y-auto">
          {otherBooks.map((book) => (
            <k.Item key={book.id} onSelect={() => handleMove(book.id)}>
              <BookGlyph icon={book.icon} color={book.color} />
              <span className="truncate">{book.name}</span>
            </k.Item>
          ))}
        </k.SubContent>
      </k.Sub>
      <k.Item disabled={secretClosed} onSelect={() => void exportMarkdown()}>
        <FileDown /> Export Markdown
      </k.Item>
      <k.Item
        disabled={secretClosed}
        onSelect={() =>
          void import("@/features/data/html-export")
            .then(({ downloadNoteHtml }) => downloadNoteHtml(note))
            .catch(logError("Export HTML"))
        }
      >
        <FileCode /> Export HTML
      </k.Item>
      <k.Item onSelect={() => setDetailsOpen(true)}>
        <Info /> Details
      </k.Item>
      <k.Separator />
      {view === "gallery" && (
        <k.Sub>
          <k.SubTrigger>
            <LayoutGrid /> Card size
          </k.SubTrigger>
          <k.SubContent>
            <k.Item
              onSelect={() => withNotesLayout(() => setCardSize(note.id, null))}
            >
              <Check
                className={cn(
                  "size-3.5",
                  manualCardSize ? "opacity-0" : "opacity-100",
                )}
              />
              Auto
            </k.Item>
            <k.Separator />
            {CARD_SIZES.map((size) => (
              <k.Item
                key={size}
                onSelect={() =>
                  withNotesLayout(() => setCardSize(note.id, size))
                }
              >
                <Check
                  className={cn(
                    "size-3.5",
                    manualCardSize === size ? "opacity-100" : "opacity-0",
                  )}
                />
                {CARD_SIZE_LABELS[size]}
              </k.Item>
            ))}
          </k.SubContent>
        </k.Sub>
      )}
      <k.Item variant="destructive" onSelect={() => setDeleteOpen(true)}>
        <Trash2 /> Delete
      </k.Item>
    </>
  );

  return (
    <AppContextMenu label={`Actions for ${title}`} menu={menuItems(contextKit)}>
      <motion.li
        ref={setItemRef}
        // Where this note sits in the list, for the page enter direction (D130).
        data-note-row={note.id}
        custom={rowMotion}
        variants={ROW_VARIANTS}
        // Position only: a resized card snaps to its size, so its text never stretches.
        // Shared layoutId during the brief layout-motion window lets Masonry cards glide across columns.
        layoutId={layout && !isDragging ? `note-${note.id}` : undefined}
        layout={layout && !isDragging ? "position" : false}
        transition={{ layout: SPRING_CALM }}
        {...rowStates(rowMotion.card)}
        initial={rowMotion.animate ? rowStates(rowMotion.card).initial : false}
        className={cn(
          "group relative min-w-0",
          isDragging && "opacity-40",
          reorderOver && "rounded-lg ring-2 ring-primary/60",
        )}
        style={
          {
            "--indent": `${(depth - 1) * 16}px`,
            "--toggle": reserveToggle ? "1.25rem" : "0px",
          } as CSSProperties
        }
      >
        {!card && depth > 1 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0"
          >
            {Array.from({ length: depth - 1 }, (_, level) => (
              <span
                key={level}
                style={{ left: `${14 + level * 16}px` }}
                className="absolute inset-y-0 w-px bg-border/65"
              />
            ))}
          </span>
        )}
        {!card && childCount > 0 && (
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-label={
              collapsed
                ? `Expand sub-pages of ${title}`
                : `Collapse sub-pages of ${title}`
            }
            title={collapsed ? "Expand sub-pages" : "Collapse sub-pages"}
            className="absolute top-[calc(0.55rem*var(--density)+0.0625rem)] left-[calc(var(--indent)+0.5rem)] z-10 flex size-5 items-center justify-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            onClick={(event) => {
              event.stopPropagation();
              onToggle?.();
            }}
          >
            <ChevronRight
              className={cn(
                "size-3.5 transition-transform duration-(--motion-base) ease-(--ease-spring) motion-reduce:transition-none",
                !collapsed && "rotate-90",
              )}
            />
          </button>
        )}
        {card ? (
          <NavLink
            to={noteHref}
            {...listeners}
            className={({ isActive }) =>
              cn(
                // Editorial card (D129): soft surface, subtle hover lift on Grid tiles, accent ring when open.
                "relative flex h-full touch-manipulation select-none [-webkit-touch-callout:none] flex-col overflow-hidden rounded-xl bg-background shadow-panel transition-[box-shadow,background-color,translate] duration-(--motion-fast) ease-(--ease-calm) outline-none hover:shadow-pop focus-visible:ring-2 focus-visible:ring-ring/50",
                view === "grid" &&
                  "hover:-translate-y-px motion-reduce:hover:translate-y-0",
                // Drawn inside the card, over the cover: an outer ring is cut off by the scrolling list.
                isActive &&
                  "after:pointer-events-none after:absolute after:inset-0 after:z-10 after:rounded-[inherit] after:ring-2 after:ring-brand/70 after:ring-inset",
              )
            }
          >
            {view === "gallery" && (
              <NoteCover note={note} cardSize={cardSize} />
            )}
            <span
              className={cn(
                "flex min-w-0 flex-1 flex-col gap-1.5",
                view === "gallery" && cardSize === "compact" ? "p-3" : "p-3.5",
              )}
            >
              {view === "grid" && (
                <span className="flex items-center gap-2 pr-12 pb-0.5">
                  <span
                    aria-hidden="true"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/65 text-base leading-none text-muted-foreground"
                  >
                    <NoteIconView icon={note.icon} />
                  </span>
                </span>
              )}
              <span
                className={cn(
                  "flex min-w-0 items-center gap-1.5 font-semibold tracking-[-0.01em] text-foreground",
                  view !== "grid" && "pr-12",
                  view === "gallery" && cardSize === "featured"
                    ? "text-[0.9375rem] leading-snug"
                    : view === "gallery" && cardSize === "compact"
                      ? "text-[0.8125rem] leading-snug"
                      : "text-sm leading-snug",
                )}
              >
                <StatusIcons note={note} />
                <span
                  className={
                    view === "grid" ||
                    (view === "gallery" && cardSize !== "compact")
                      ? "line-clamp-2"
                      : "truncate"
                  }
                >
                  {title}
                </span>
              </span>
              {pathText && (
                <span className="truncate text-2xs text-muted-foreground/85">
                  {pathText}
                </span>
              )}
              {cardSnippet && (
                <span
                  className={cn(
                    "text-xs leading-[1.55] break-words text-muted-foreground/90",
                    view === "gallery"
                      ? cardSize === "compact"
                        ? "line-clamp-1"
                        : cardSize === "featured"
                          ? "line-clamp-3"
                          : "line-clamp-2"
                      : "line-clamp-2",
                  )}
                >
                  {cardSnippet}
                </span>
              )}
              {view === "grid" &&
                (note.status ||
                  note.priority === "high" ||
                  note.priority === "urgent") && (
                  <span className="flex flex-wrap items-center gap-1 pt-0.5">
                    <PageProperties note={note} />
                  </span>
                )}
              {note.tags.length > 0 &&
                !previewHidden &&
                !isSecretClosed(note) && (
                  <CardTagChips
                    tags={note.tags}
                    max={view === "grid" ? 2 : MAX_VISIBLE_TAGS[cardSize]}
                  />
                )}
              {view === "gallery" ? (
                <span className="mt-auto flex min-w-0 items-center gap-1.5 border-t border-border/50 pt-2 text-2xs text-muted-foreground/85">
                  {(note.status ||
                    note.priority === "high" ||
                    note.priority === "urgent") && (
                    <span className="flex shrink-0 items-center gap-1">
                      <PageProperties note={note} />
                    </span>
                  )}
                  <span className="ml-auto flex min-w-0 items-center gap-1.5">
                    <time
                      dateTime={note.updatedAt.toISOString()}
                      title={dateFormat.format(note.updatedAt)}
                      className="truncate tabular-nums"
                    >
                      {formatRelativeDate(note.updatedAt)}
                    </time>
                    {childCount > 0 && (
                      <span
                        title={`${childCount} sub-page${childCount > 1 ? "s" : ""}`}
                        className="shrink-0 rounded-full bg-muted/80 px-1.5 py-px text-3xs font-medium text-muted-foreground tabular-nums"
                      >
                        +{childCount} sub
                      </span>
                    )}
                  </span>
                </span>
              ) : (
                <span className="mt-auto flex min-w-0 items-center justify-between gap-2 border-t border-border/50 pt-2 text-2xs text-muted-foreground/85">
                  <span className="flex min-w-0 items-center gap-1">
                    <Clock className="size-3 shrink-0 opacity-70" aria-hidden />
                    <time
                      dateTime={note.updatedAt.toISOString()}
                      title={dateFormat.format(note.updatedAt)}
                      className="truncate tabular-nums"
                    >
                      {formatRelativeDate(note.updatedAt)}
                    </time>
                  </span>
                  {childCount > 0 && (
                    <span
                      title={`${childCount} sub-page${childCount > 1 ? "s" : ""}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted/80 px-1.5 py-px text-3xs font-medium text-muted-foreground tabular-nums"
                    >
                      <Files className="size-2.5 opacity-75" aria-hidden />
                      {childCount}
                    </span>
                  )}
                </span>
              )}
            </span>
          </NavLink>
        ) : (
          <NavLink
            to={noteHref}
            {...listeners}
            className={({ isActive }) =>
              cn(
                "flex touch-manipulation select-none [-webkit-touch-callout:none] flex-col gap-[calc(0.25rem*var(--density))] rounded-xl py-[calc(0.55rem*var(--density))] pr-9 pl-[calc(0.75rem+var(--indent)+var(--toggle))] transition-[background-color,box-shadow] duration-(--motion-fast) ease-(--ease-calm) outline-none hover:bg-background/75 hover:shadow-xs focus-visible:ring-2 focus-visible:ring-ring/50 dark:hover:bg-background/50",
                isActive &&
                  "bg-brand-soft/85 shadow-xs ring-1 ring-brand/25 ring-inset hover:bg-brand-soft/90 dark:hover:bg-brand-soft/90",
              )
            }
          >
            <span className="flex min-w-0 items-center gap-1.5 text-sm leading-snug font-semibold tracking-[-0.01em] text-foreground">
              <StatusIcons note={note} />
              <NoteIconView icon={note.icon} className="shrink-0" />
              <span className="truncate">{title}</span>
              {collapsed && childCount > 0 && (
                <span
                  title={`${childCount} hidden sub-page${childCount > 1 ? "s" : ""}`}
                  className="shrink-0 rounded-full bg-muted/85 px-1.5 py-px text-3xs font-medium text-muted-foreground tabular-nums"
                >
                  +{childCount}
                </span>
              )}
            </span>
            {pathText && (
              <span className="truncate text-2xs text-muted-foreground/80">
                {pathText}
              </span>
            )}
            {snippet && (
              <span className="line-clamp-1 text-xs leading-relaxed text-muted-foreground/85">
                {snippet}
              </span>
            )}
            {note.tags.length > 0 &&
              !previewHidden &&
              !isSecretClosed(note) && (
                <CardTagChips tags={note.tags} max={3} />
              )}
            <span className="flex min-w-0 items-center gap-1.5 pt-0.5 text-2xs text-muted-foreground/80">
              {(note.status ||
                note.priority === "high" ||
                note.priority === "urgent") && (
                <span className="flex shrink-0 items-center gap-1">
                  <PageProperties note={note} />
                </span>
              )}
              <time
                dateTime={note.updatedAt.toISOString()}
                title={dateFormat.format(note.updatedAt)}
                className="truncate tabular-nums"
              >
                {formatRelativeDate(note.updatedAt)}
              </time>
              {childCount > 0 && !collapsed && (
                <span
                  title={`${childCount} sub-page${childCount > 1 ? "s" : ""}`}
                  className="shrink-0 rounded-full bg-muted/75 px-1.5 py-px text-3xs font-medium text-muted-foreground tabular-nums"
                >
                  {childCount} sub
                </span>
              )}
            </span>
          </NavLink>
        )}

        {/* Quick action (D129): star from the card; always shown on touch screens. */}
        {card && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={
              note.isStarred ? "Remove from Starred" : "Add to Starred"
            }
            aria-pressed={note.isStarred}
            title={note.isStarred ? "Remove from Starred" : "Add to Starred"}
            onClick={() => {
              if (!allowAction(`star:${note.id}`, TOGGLE_GAP_MS)) return;
              pulseNotesLayout();
              setNoteStarred(uid, note.id, !note.isStarred).catch(
                logError("Star note"),
              );
            }}
            className={cn(
              "absolute top-2 right-8 bg-background/80 backdrop-blur-sm group-hover:opacity-100 hover:bg-background focus-visible:opacity-100",
              !note.isStarred && "[@media(hover:hover)]:opacity-0",
            )}
          >
            <Star
              className={cn(note.isStarred && "fill-amber-400 text-amber-400")}
            />
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Actions for ${title}`}
              className={cn(
                "absolute top-2 right-1.5 opacity-100 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:hover)]:opacity-0",
                // Readable over a Gallery cover.
                card && "bg-background/80 backdrop-blur-sm hover:bg-background",
              )}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-44">
            {menuItems(dropdownKit)}
          </DropdownMenuContent>
        </DropdownMenu>

        {detailsOpen && (
          <NoteDetailsDialog
            note={note}
            open={detailsOpen}
            onOpenChange={setDetailsOpen}
          />
        )}
        {removeSecretOpen && (
          <RemoveSecretDialog
            note={note}
            open={removeSecretOpen}
            onOpenChange={setRemoveSecretOpen}
          />
        )}
        {deleteOpen && (
          <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete “{title}”?</AlertDialogTitle>
                <AlertDialogDescription>
                  {subPageCount > 0
                    ? `The note and its ${subPageCount} sub-page(s) move to Trash.`
                    : "The note moves to Trash."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={handleDelete}>
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </motion.li>
    </AppContextMenu>
  );
}

/** "Move into…" targets: same book, not itself or its sub-pages, within 3 levels (D49). */
function MoveIntoItems({
  kit: k,
  note,
  allNotes,
  sort,
  onPick,
}: {
  kit: MenuKit;
  note: Note;
  allNotes: Note[];
  sort: NoteSort;
  onPick: (parentId: string) => void;
}) {
  const targets = moveIntoTargets(note.id, allNotes, sort);
  if (targets.length === 0) {
    return <k.Item disabled>No place to move into</k.Item>;
  }
  return (
    <>
      {targets.map((row) => (
        <k.Item
          key={row.note.id}
          className={
            row.depth > 2 ? "pl-8" : row.depth > 1 ? "pl-5" : undefined
          }
          onSelect={() => onPick(row.note.id)}
        >
          <NoteIconView icon={row.note.icon} />
          <span className="truncate">
            {row.note.title.trim() || "Untitled"}
          </span>
        </k.Item>
      ))}
    </>
  );
}

/** Subtle rounded tag chips with a +N overflow pill for Gallery cards. */
function CardTagChips({ tags, max }: { tags: string[]; max: number }) {
  const shown = tags.slice(0, max);
  const overflow = tags.length - shown.length;
  return (
    <span className="flex flex-wrap items-center gap-1 pt-0.5">
      {shown.map((tag) => (
        <span
          key={tag}
          className="inline-flex max-w-28 items-center truncate rounded-full bg-muted/80 px-2 py-0.5 text-2xs font-medium text-muted-foreground"
        >
          {tag}
        </span>
      ))}
      {overflow > 0 && (
        <span
          title={tags
            .slice(max)
            .map((t) => `#${t}`)
            .join(", ")}
          className="inline-flex items-center rounded-full bg-muted/60 px-1.5 py-0.5 text-2xs font-medium text-muted-foreground/85 tabular-nums"
        >
          +{overflow}
        </span>
      )}
    </span>
  );
}

/** Page status, and the priority when High or Urgent (D89), before the date. */
function PageProperties({ note }: { note: Note }) {
  return (
    <>
      {note.status && <StatusChip status={note.status} size="sm" />}
      {(note.priority === "high" || note.priority === "urgent") && (
        <PriorityFlag priority={note.priority} />
      )}
    </>
  );
}

function StatusIcons({ note }: { note: Note }) {
  return (
    <>
      {/* Starred (D88): only a star before the title; the note keeps its place. */}
      {note.isStarred && (
        <Star
          className="size-3 shrink-0 fill-amber-400 text-amber-400"
          aria-label="Starred"
        />
      )}
      {note.secret && (
        <Shield
          className="size-3 shrink-0 text-muted-foreground"
          aria-label="Secret page"
        />
      )}
      {note.isLocked && (
        <Lock
          className="size-3 shrink-0 text-muted-foreground"
          aria-label="Locked"
        />
      )}
      {note.isPinned && (
        <Pin
          className="size-3 shrink-0 text-muted-foreground"
          aria-label="Pinned"
        />
      )}
    </>
  );
}

/**
 * Gallery cover (D75, D83): the note's cover, else its own background, else
 * this device's default, else a plain tint; each with its position and zoom.
 */
const COVER_ASPECT: Record<CardSize, string> = {
  compact: "aspect-[3/1]",
  standard: "aspect-[2/1]",
  featured: "aspect-[4/3]",
};

function NoteCover({
  note,
  cardSize = "standard",
}: {
  note: Note;
  cardSize?: CardSize;
}) {
  const deviceBackground = usePageBackground(useUid());
  if (isSecretClosed(note)) {
    return (
      <span className="relative flex aspect-[2/1] shrink-0 items-center justify-center overflow-hidden bg-muted text-muted-foreground/50">
        <Lock className="size-5" aria-hidden="true" />
      </span>
    );
  }
  const background = note.background ?? deviceBackground;
  const bgImage = httpsUrl(background.imageUrl);
  // Compact text-only notes skip empty cover boxes so cards pack tightly.
  if (cardSize === "compact" && !note.cover && !bgImage && !background.color) {
    return null;
  }
  return (
    <span
      className={cn(
        "relative block shrink-0 overflow-hidden bg-muted",
        COVER_ASPECT[cardSize],
      )}
    >
      {note.cover ? (
        <FramedImage url={note.cover.imageUrl} frame={note.cover} width={640} />
      ) : bgImage ? (
        <FramedImage url={bgImage} frame={background} width={640} />
      ) : (
        <BackgroundLayer background={background} width={640} />
      )}
      {note.icon && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute bottom-1.5 left-2.5 flex items-center justify-center rounded-full bg-background leading-none shadow-xs ring-1 ring-border/50",
            cardSize === "compact" ? "size-7 text-base" : "size-9 text-xl",
          )}
        >
          <NoteIconView icon={note.icon} />
        </span>
      )}
    </span>
  );
}
