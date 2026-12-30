import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { useEditorState, type Editor } from "@tiptap/react";
import { Fragment, type Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import {
  AlignCenter,
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpToLine,
  Check,
  ChevronsDownUp,
  Focus,
  ZoomIn,
  ChevronsUpDown,
  Columns2,
  Copy,
  GripVertical,
  Link2,
  PictureInPicture2,
  Plus,
  Repeat2,
  Trash2,
  X,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { HintTooltip } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useBooks } from "@/features/books/api";
import { plainTextOf } from "@/features/data/markdown";
import {
  NoteConflictError,
  duplicateSubPage,
  takenPublicIds,
  isSecretClosed,
  saveNoteContent,
  useAllNotes,
} from "@/features/notes/api";
import { parentWriteFailed, moveIntoParent } from "@/features/notes/sub-pages";
import {
  BOOK_PAGE_LIMIT_MESSAGE,
  bookPageRoom,
  bookPageRoomMessage,
  canMoveUnder,
  descendantsOf,
} from "@/features/notes/tree";
import { useReferenceStore } from "@/features/reference/reference-store";
import type { Note } from "@/features/notes/types";
import { reportWriteError } from "@/lib/firestore-error";
import { notePath } from "@/lib/routes";
import { isMac, shortcut, shortcutKey } from "@/lib/shortcuts";
import {
  blockAt,
  dropLineStore,
  isListItem,
  startBlocksDrag,
} from "./block-drag";
import {
  clearBlockSelection,
  collectSelectableBlocks,
  deleteSelectedBlocks,
  deletionRangesForBlocks,
  duplicateSelectedBlocks,
  focusEditorKeepingBlockSelection,
  getBlockSelection,
  getSelectedBlockPositions,
  registerDuplicateTransform,
  selectBlockRange,
  setBlockSelection,
  toggleBlockSelection,
  turnSelectedBlocksInto,
} from "./block-selection";
import { BLOCK_TYPE_LIST, turnBlockInto } from "./block-types";
import { EditorToolbar } from "./editor-toolbar";
import {
  applyColumnCount,
  COLUMN_COUNTS,
  resolveColumnsTarget,
} from "./columns";
import { parseContent } from "./extensions";
import { IMAGE_ALIGNS } from "./image";
import { withoutUploads } from "./image-upload";
import { foldableKey, isFolded, toggleFold } from "./list-fold";
import {
  blockFocusKey,
  runFocus,
  setFocus,
  type FocusMode,
} from "./block-focus";
import { cssZoom } from "./page-zoom";
import { NoteIconView } from "@/features/notes/note-icon-view";

/**
 * Replaces every `pageLink` inside `nodes` (including inside columns) with a
 * newly duplicated sub-page document so each copy has its own Firestore id.
 * Returns `null` when a secret sub-page or the 300-page book limit blocks it.
 */
function cloneNodesForDuplicate(
  nodes: PMNode[],
  ctx: { uid: string; bookId: string; noteId: string; allNotes: Note[] },
): PMNode[] | null {
  const byId = new Map(ctx.allNotes.map((n) => [n.id, n]));
  const neededPerBook = new Map<string, number>();
  let hasSecret = false;

  const inspect = (node: PMNode) => {
    if (node.type.name === "pageLink") {
      const pageId =
        typeof node.attrs.pageId === "string" ? node.attrs.pageId : null;
      const source = pageId ? (byId.get(pageId) ?? null) : null;
      if (source?.secret) {
        hasSecret = true;
        return;
      }
      const targetBook = source?.bookId ?? ctx.bookId;
      neededPerBook.set(targetBook, (neededPerBook.get(targetBook) ?? 0) + 1);
      return;
    }
    node.forEach(inspect);
  };
  for (const n of nodes) inspect(n);

  if (hasSecret) {
    toast.error("Secret sub-pages cannot be duplicated.");
    return null;
  }
  if (neededPerBook.size === 0) return nodes;

  for (const [targetBook, needed] of neededPerBook) {
    if (needed > bookPageRoom(targetBook, ctx.allNotes)) {
      toast.error(BOOK_PAGE_LIMIT_MESSAGE);
      return null;
    }
  }

  const rewrite = (node: PMNode): PMNode => {
    if (node.type.name === "pageLink") {
      const pageId =
        typeof node.attrs.pageId === "string" ? node.attrs.pageId : null;
      const source = pageId ? (byId.get(pageId) ?? null) : null;
      const parentId = source?.parentId ?? ctx.noteId;
      const fallbackTitle =
        typeof node.attrs.title === "string" ? node.attrs.title : "";
      const created = duplicateSubPage(
        ctx.uid,
        source,
        ctx.bookId,
        parentId,
        fallbackTitle,
        takenPublicIds(ctx.allNotes),
      );
      created.written.catch((error: unknown) =>
        reportWriteError("Duplicate sub-page", error),
      );
      return node.type.create({
        ...node.attrs,
        id: null,
        pageId: created.id,
        bookId: created.bookId,
        title: created.title,
      });
    }
    if (node.childCount === 0) return node;
    const children: PMNode[] = [];
    let changed = false;
    node.forEach((child) => {
      const next = rewrite(child);
      if (next !== child) changed = true;
      children.push(next);
    });
    return changed ? node.copy(Fragment.from(children)) : node;
  };

  return nodes.map(rewrite);
}

/**
 * The block under the pointer, in page-column coordinates. Blocks in a column
 * (D66) get the `⠿` handle only, in the gap left of them.
 */
type Hovered = { pos: number; top: number; left: number; inColumn: boolean };

type MenuTarget =
  | { mode: "single"; pos: number; node: PMNode }
  | { mode: "group"; positions: number[] };

type MarqueeBox = { left: number; top: number; width: number; height: number };

/** Width of the `⠿` handle alone, for blocks in a column. */
const HANDLE_WIDTH = 24;

const CONTROLS_WIDTH = 48;
/** Room for a bullet or number, so the controls sit left of the list marker. */
const MARKER_WIDTH = 24;
/** Room for the fold chevron of a list line with nested lines (D97). */
const FOLD_WIDTH = 20;

const MARQUEE_IGNORE =
  'button, input, textarea, select, a, [role="menu"], [role="dialog"], [data-block-controls], [data-block-selection-bar], [data-table-controls], [data-floating-toolbar], [data-radix-popper-content-wrapper], .note-title-row';

/** First-line middle of a block, so the controls sit beside its first line of text. */
function firstLineOffset(element: HTMLElement) {
  const style = getComputedStyle(element);
  const lineHeight = Number.parseFloat(style.lineHeight) || 28;
  const padding = Number.parseFloat(style.paddingTop) || 0;
  return padding + (lineHeight - 24) / 2;
}

type BlockControlsProps = {
  editor: Editor;
  /** The page column; controls are positioned inside it, left of the text. */
  container: HTMLElement | null;
  /** The scrollable area around the page; marquee drags can start from its background. */
  scrollContainer: HTMLElement | null;
  uid: string;
  noteId: string;
  bookId: string;
  /** Saves now, so block ids exist in Firestore before a link to one is shared. */
  persist: () => void;
};

/**
 * Block Controls (D48, D84): beside the block under the pointer (each line of a
 * list is its own block, with its nested lines), a `+` that adds a block below
 * (Alt/⌥ + click: above) and opens the `/` menu, and a `⠿` handle that drags
 * the block (or the whole selected group), selects multiple blocks with
 * Shift/⌘+click, or opens the Block Action Menu. Dragging from the background
 * or page gutter draws a marquee box to select multiple blocks.
 */
export function BlockControls({
  editor,
  container,
  scrollContainer,
  uid,
  noteId,
  bookId,
  persist,
}: BlockControlsProps) {
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  /** The block(s) the action menu acts on, fixed while the menu is open. */
  const [target, setTarget] = useState<MenuTarget | null>(null);
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const menuOpenRef = useRef(false);
  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  const { data: allNotes = [] } = useAllNotes();
  const allNotesRef = useRef(allNotes);
  useEffect(() => {
    allNotesRef.current = allNotes;
  }, [allNotes]);
  useEffect(() => {
    registerDuplicateTransform((nodes) =>
      cloneNodesForDuplicate(nodes, {
        uid,
        bookId,
        noteId,
        allNotes: allNotesRef.current,
      }),
    );
    return () => registerDuplicateTransform(null);
  }, [uid, bookId, noteId]);

  const selectedPositions = useEditorState({
    editor,
    selector: ({ editor: e }) => getSelectedBlockPositions(e.state),
  });

  // Track the block under the pointer by its vertical position, so the gutter
  // left of the text counts as hovering that block.
  useEffect(() => {
    if (!container) return;
    const finePointer = window.matchMedia("(pointer: fine)");
    const onMove = (event: MouseEvent) => {
      if (menuOpenRef.current || !finePointer.matches) return;
      if (!editor.isEditable) return setHovered(null);
      // On the controls themselves: keep the block they belong to.
      if (
        event.target instanceof Element &&
        event.target.closest("[data-block-controls]")
      ) {
        return;
      }
      const view = editor.view;
      const box = container.getBoundingClientRect();
      // Page zoom (D81): screen distances to distances inside the page.
      const zoom = cssZoom(container);
      // Lists: one line (item) at a time; elsewhere the whole block.
      const hit = blockAt(view, event.clientX, event.clientY);
      let found: Hovered | null = null;
      if (hit) {
        const rect = hit.dom.getBoundingClientRect();
        const marker =
          (hit.node.type.name === "listItem" ? MARKER_WIDTH : 0) +
          ((isListItem(hit.node) || hit.node.type.name === "heading") &&
          foldableKey(view.state, hit.node)
            ? FOLD_WIDTH
            : 0);
        const inColumn = hit.column !== null;
        const width = inColumn ? HANDLE_WIDTH : CONTROLS_WIDTH;
        found = {
          pos: hit.pos,
          top: (rect.top - box.top) / zoom + firstLineOffset(hit.dom),
          left: (rect.left - box.left) / zoom - marker - width - 4,
          inColumn,
        };
      }
      clearTimeout(hideTimer.current);
      if (found) setHovered(found);
      else hideTimer.current = setTimeout(() => setHovered(null), 300);
    };
    const onLeave = () => {
      clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => {
        if (!menuOpenRef.current) setHovered(null);
      }, 300);
    };
    container.addEventListener("mousemove", onMove);
    container.addEventListener("mouseleave", onLeave);
    return () => {
      clearTimeout(hideTimer.current);
      container.removeEventListener("mousemove", onMove);
      container.removeEventListener("mouseleave", onLeave);
    };
  }, [container, editor]);

  // Marquee multi-block selection (D84): start dragging from the background or
  // gutter outside the text to draw a selection box over blocks.
  useEffect(() => {
    if (!scrollContainer) return;
    const finePointer = window.matchMedia("(pointer: fine)");
    let cleanupDrag: (() => void) | null = null;

    const onMouseDown = (event: MouseEvent) => {
      if (
        !event.isTrusted ||
        event.defaultPrevented ||
        event.button !== 0 ||
        !finePointer.matches ||
        !editor.isEditable
      ) {
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest(MARQUEE_IGNORE)
      ) {
        return;
      }

      const view = editor.view;
      const insideEditor =
        event.target instanceof Node && view.dom.contains(event.target);
      if (insideEditor) {
        // Inside the editor DOM: only start marquee if pointer is outside the
        // text column or below/above all blocks (keeps normal text selection intact).
        const editorRect = view.dom.getBoundingClientRect();
        const outsideX =
          event.clientX < editorRect.left + 2 ||
          event.clientX > editorRect.right - 2;
        const blocks = collectSelectableBlocks(view);
        const firstTop = blocks[0]?.rect.top ?? editorRect.top;
        const lastBottom =
          blocks[blocks.length - 1]?.rect.bottom ?? editorRect.top;
        const outsideY =
          event.clientY < firstTop - 4 || event.clientY > lastBottom + 4;
        if (!outsideX && !outsideY) return;
      }

      const startX = event.clientX;
      const startY = event.clientY;
      const startScrollTop = scrollContainer.scrollTop;
      const additive = event.shiftKey || event.metaKey || event.ctrlKey;
      const basePositions = additive
        ? getSelectedBlockPositions(view.state)
        : [];
      let active = false;
      let lastX = startX;
      let lastY = startY;
      let rafId = 0;
      let lastFrame = 0;

      const EDGE_ZONE = 48;
      const MAX_SCROLL_SPEED = 18;

      const updateMarquee = () => {
        if (editor.isDestroyed) return;
        const anchorY = startY - (scrollContainer.scrollTop - startScrollTop);
        const left = Math.min(startX, lastX);
        const right = Math.max(startX, lastX);
        const top = Math.min(anchorY, lastY);
        const bottom = Math.max(anchorY, lastY);

        // Clip the visible box to the scroll viewport so it never covers the toolbar,
        // while hit-testing uses the full unclamped range so off-screen blocks stay selected.
        const viewport = scrollContainer.getBoundingClientRect();
        const boxTop = Math.max(top, viewport.top);
        const boxBottom = Math.min(bottom, viewport.bottom);
        setMarquee({
          left,
          top: boxTop,
          width: right - left,
          height: Math.max(0, boxBottom - boxTop),
        });

        const blocks = collectSelectableBlocks(view);
        const hitPositions = blocks
          .filter(
            (b) =>
              b.rect.bottom >= top &&
              b.rect.top <= bottom &&
              b.rect.right + 24 >= left &&
              b.rect.left - 24 <= right,
          )
          .map((b) => b.pos);
        setBlockSelection(view, [...basePositions, ...hitPositions]);
      };

      const stepAutoScroll = (now: number) => {
        if (!active || editor.isDestroyed) {
          rafId = 0;
          return;
        }
        const scale = lastFrame ? Math.min((now - lastFrame) / 16, 2.5) : 1;
        lastFrame = now;
        const rect = scrollContainer.getBoundingClientRect();
        let delta = 0;
        if (lastY < rect.top + EDGE_ZONE) {
          const intensity = Math.min(
            1.5,
            (rect.top + EDGE_ZONE - lastY) / EDGE_ZONE,
          );
          delta = -Math.ceil(MAX_SCROLL_SPEED * intensity * scale);
        } else if (lastY > rect.bottom - EDGE_ZONE) {
          const intensity = Math.min(
            1.5,
            (lastY - (rect.bottom - EDGE_ZONE)) / EDGE_ZONE,
          );
          delta = Math.ceil(MAX_SCROLL_SPEED * intensity * scale);
        }
        if (delta !== 0) {
          const before = scrollContainer.scrollTop;
          scrollContainer.scrollTop += delta;
          if (scrollContainer.scrollTop !== before) updateMarquee();
        }
        rafId = requestAnimationFrame(stepAutoScroll);
      };

      const onScroll = () => {
        if (active) updateMarquee();
      };

      const onMove = (moveEvent: MouseEvent) => {
        lastX = moveEvent.clientX;
        lastY = moveEvent.clientY;
        const anchorY = startY - (scrollContainer.scrollTop - startScrollTop);
        const dx = lastX - startX;
        const dy = lastY - anchorY;
        if (!active && Math.hypot(dx, dy) < 4) return;
        if (!active) {
          active = true;
          window.getSelection()?.removeAllRanges();
          document.body.classList.add("block-marquee-active");
          lastFrame = 0;
          rafId = requestAnimationFrame(stepAutoScroll);
        }
        moveEvent.preventDefault();
        updateMarquee();
      };

      const detach = () => {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        window.removeEventListener("blur", onUp);
        scrollContainer.removeEventListener("scroll", onScroll);
        document.body.classList.remove("block-marquee-active");
        cleanupDrag = null;
      };

      const onUp = () => {
        detach();
        setMarquee(null);
        if (editor.isDestroyed) return;
        if (!active) {
          if (!additive) clearBlockSelection(view);
        } else if (getSelectedBlockPositions(view.state).length > 0) {
          focusEditorKeepingBlockSelection(view, scrollContainer);
        }
      };

      cleanupDrag?.();
      cleanupDrag = detach;
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      window.addEventListener("blur", onUp);
      scrollContainer.addEventListener("scroll", onScroll, { passive: true });
    };

    scrollContainer.addEventListener("mousedown", onMouseDown);
    return () => {
      cleanupDrag?.();
      scrollContainer.removeEventListener("mousedown", onMouseDown);
    };
  }, [scrollContainer, editor]);

  // Typing moves blocks; hide until the pointer moves again.
  useEffect(() => {
    const onUpdate = () => {
      if (!menuOpenRef.current) setHovered(null);
    };
    editor.on("update", onUpdate);
    return () => {
      editor.off("update", onUpdate);
    };
  }, [editor]);

  const nodeAt = (pos: number) => editor.state.doc.nodeAt(pos);

  /**
   * `+`: an empty block below (above with Alt/⌥), with "/" typed to open the
   * block menu. On a list line: a new empty item of the same list instead.
   */
  const addBlock = (above: boolean) => {
    if (!hovered) return;
    const node = nodeAt(hovered.pos);
    if (!node) return;
    const at = above ? hovered.pos : hovered.pos + node.nodeSize;
    const { state, view } = editor;
    if (isListItem(node)) {
      const item = node.type.create(
        node.type.name === "taskItem" ? { checked: false } : null,
        state.schema.nodes.paragraph.create(),
      );
      const tr = state.tr.insert(at, item);
      tr.setSelection(TextSelection.create(tr.doc, at + 2));
      view.dispatch(tr.scrollIntoView());
      view.focus();
      return;
    }
    const paragraph = state.schema.nodes.paragraph.create(
      null,
      state.schema.text("/"),
    );
    const tr = state.tr.insert(at, paragraph);
    tr.setSelection(TextSelection.create(tr.doc, at + 2));
    view.dispatch(tr.scrollIntoView());
    view.focus();
  };

  const startDrag = (event: React.DragEvent) => {
    if (!hovered) return;
    const draggingGroup =
      selectedPositions.length > 1 && selectedPositions.includes(hovered.pos);
    const positions = draggingGroup ? selectedPositions : [hovered.pos];
    if (!draggingGroup) clearBlockSelection(editor.view);
    if (!startBlocksDrag(editor.view, positions, event)) {
      event.preventDefault();
    }
  };

  const handleGripClick = (event: React.MouseEvent) => {
    if (!hovered) return;
    if (event.shiftKey) {
      event.preventDefault();
      const { anchor } = getBlockSelection(editor.state);
      selectBlockRange(editor.view, anchor ?? hovered.pos, hovered.pos);
      focusEditorKeepingBlockSelection(editor.view, scrollContainer);
      return;
    }
    if (event.metaKey || event.ctrlKey) {
      event.preventDefault();
      toggleBlockSelection(editor.view, hovered.pos);
      focusEditorKeepingBlockSelection(editor.view, scrollContainer);
      return;
    }
    if (
      selectedPositions.length > 1 &&
      selectedPositions.includes(hovered.pos)
    ) {
      setTarget({ mode: "group", positions: selectedPositions });
      setMenuOpen(true);
      return;
    }
    clearBlockSelection(editor.view);
    const node = nodeAt(hovered.pos);
    if (!node) return;
    setTarget({ mode: "single", pos: hovered.pos, node });
    setMenuOpen(true);
  };

  const modLabel = isMac ? "⌘" : "Ctrl";

  return (
    <>
      <DropLine container={container} />
      {marquee &&
        createPortal(
          <div
            aria-hidden="true"
            className="block-marquee-box pointer-events-none fixed z-50 rounded-sm"
            style={{
              left: marquee.left,
              top: marquee.top,
              width: marquee.width,
              height: marquee.height,
            }}
          />,
          document.body,
        )}
      {!marquee && selectedPositions.length > 0 && editor.isEditable && (
        <BlockSelectionBar
          editor={editor}
          container={container}
          positions={selectedPositions}
        />
      )}
      {hovered && (
        <div
          data-block-controls=""
          className="absolute z-10 hidden items-center md:flex"
          style={{
            top: hovered.top,
            left: hovered.left,
            width: hovered.inColumn ? HANDLE_WIDTH : CONTROLS_WIDTH,
          }}
          onMouseEnter={() => clearTimeout(hideTimer.current)}
        >
          {!hovered.inColumn && (
            <button
              type="button"
              aria-label="Add block below (Alt/⌥ + click: above)"
              title="Add block below · Alt/⌥ + click: above"
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground/70 transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground"
              onClick={(event) => addBlock(event.altKey)}
            >
              <Plus className="size-4" />
            </button>
          )}

          <DropdownMenu
            open={menuOpen}
            onOpenChange={(open) => {
              setMenuOpen(open);
              if (!open) setTarget(null);
            }}
          >
            {/* Anchor only: the handle opens the menu on click, so dragging it never opens it. */}
            <DropdownMenuTrigger asChild>
              <span aria-hidden="true" className="absolute right-0 size-6" />
            </DropdownMenuTrigger>
            <button
              type="button"
              draggable
              aria-label="Drag to move, click for actions, or Shift/Cmd+click to select multiple blocks"
              title={`Drag to move · Click for actions · Shift/${modLabel}+click to select multiple`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="relative flex size-6 cursor-grab items-center justify-center rounded-md text-muted-foreground/70 transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground active:cursor-grabbing"
              onDragStart={startDrag}
              onClick={handleGripClick}
            >
              <GripVertical className="size-4" />
            </button>
            {target && (
              <BlockActionMenu
                editor={editor}
                target={target}
                uid={uid}
                noteId={noteId}
                bookId={bookId}
                persist={persist}
                onClose={() => {
                  setMenuOpen(false);
                  setTarget(null);
                }}
              />
            )}
          </DropdownMenu>
        </div>
      )}
    </>
  );
}

/** Floating bar above a multi-block selection (D84): group formatting & quick delete. */
function BlockSelectionBar({
  editor,
  container,
  positions,
}: {
  editor: Editor;
  container: HTMLElement | null;
  positions: number[];
}) {
  if (!container || positions.length === 0) return null;
  const firstDom = editor.view.nodeDOM(positions[0]);
  if (!(firstDom instanceof HTMLElement)) return null;
  const box = container.getBoundingClientRect();
  const rect = firstDom.getBoundingClientRect();
  const zoom = cssZoom(container);
  const top = Math.max(4, (rect.top - box.top) / zoom - 44);
  const left = Math.max(8, (rect.left - box.left) / zoom);

  return (
    <div
      data-block-selection-bar=""
      onMouseDown={(event) => event.stopPropagation()}
      className="absolute z-30 flex items-center gap-1 rounded-lg border bg-popover px-1.5 py-0.5 shadow-md"
      style={{ top, left }}
    >
      <span className="px-1 text-xs font-medium text-muted-foreground select-none">
        {positions.length} {positions.length === 1 ? "block" : "blocks"}
      </span>
      <span aria-hidden="true" className="h-4 w-px bg-border" />
      <EditorToolbar editor={editor} inline />
      <span aria-hidden="true" className="h-4 w-px bg-border" />
      <HintTooltip label="Delete selected blocks" side="top">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Delete selected blocks"
          className="text-muted-foreground hover:text-destructive"
          onClick={() => deleteSelectedBlocks(editor.view)}
        >
          <Trash2 />
        </Button>
      </HintTooltip>
      <HintTooltip label="Clear selection (Esc)" side="top">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Clear block selection"
          className="text-muted-foreground"
          onClick={() => clearBlockSelection(editor.view)}
        >
          <X />
        </Button>
      </HintTooltip>
    </div>
  );
}

/** Blue line where a dragged block will land (D48), inside the page column. */
function DropLine({ container }: { container: HTMLElement | null }) {
  const line = useSyncExternalStore(dropLineStore.subscribe, dropLineStore.get);
  if (!line || !container) return null;
  const box = container.getBoundingClientRect();
  // Page zoom (D81): screen distances to distances inside the page.
  const zoom = cssZoom(container);
  // Beside a block: a vertical line, where the new column goes (D66).
  if (line.height !== undefined) {
    return (
      <div
        aria-hidden="true"
        className="block-drop-line block-drop-line-vertical pointer-events-none absolute z-20 w-[4px] -translate-x-1/2 rounded-full"
        style={{
          top: (line.top - box.top) / zoom,
          left: (line.left - box.left) / zoom,
          height: (line.height ?? 0) / zoom,
        }}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className="block-drop-line block-drop-line-horizontal pointer-events-none absolute z-20 h-[3px] -translate-y-1/2 rounded-full"
      style={{
        top: (line.top - box.top) / zoom,
        left: (line.left - box.left) / zoom,
        width: line.width / zoom,
      }}
    />
  );
}

function BlockActionMenu({
  editor,
  target,
  uid,
  noteId,
  bookId,
  persist,
  onClose,
}: {
  onClose: () => void;
  editor: Editor;
  target: MenuTarget;
} & Omit<BlockControlsProps, "editor" | "container" | "scrollContainer">) {
  const { data: books } = useBooks();
  const { data: allNotes } = useAllNotes();
  const notesByBook = useMemo(() => {
    const byBook = new Map<string, Note[]>();
    for (const note of allNotes ?? []) {
      // Not into a Secret page whose text is not available (D72).
      if (note.id === noteId || isSecretClosed(note)) continue;
      byBook.set(note.bookId, [...(byBook.get(note.bookId) ?? []), note]);
    }
    for (const list of byBook.values()) {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }
    return byBook;
  }, [allNotes, noteId]);

  const otherBooks = (books ?? []).filter((book) => notesByBook.has(book.id));
  const turnIntoTypes = BLOCK_TYPE_LIST.filter((type) => type.turnInto);

  const insertEmptyLine = (pos: number, node: PMNode, above: boolean) => {
    if (editor.isDestroyed || !editor.isEditable) return;
    const at = above ? pos : pos + node.nodeSize;
    const { state, view } = editor;
    if (isListItem(node)) {
      const item = node.type.create(
        node.type.name === "taskItem" ? { checked: false } : null,
        state.schema.nodes.paragraph.create(),
      );
      const tr = state.tr.insert(at, item).setMeta("clearBlockSelection", true);
      tr.setSelection(TextSelection.create(tr.doc, at + 2));
      view.dispatch(tr.scrollIntoView());
      view.focus();
      return;
    }
    const tr = state.tr
      .insert(at, state.schema.nodes.paragraph.create())
      .setMeta("clearBlockSelection", true);
    tr.setSelection(TextSelection.create(tr.doc, at + 1));
    view.dispatch(tr.scrollIntoView());
    view.focus();
  };

  const insertLineAroundColumns = (columnsPos: number, above: boolean) => {
    if (editor.isDestroyed || !editor.isEditable) return;
    const columns = editor.state.doc.nodeAt(columnsPos);
    if (columns?.type.name !== "columns") return;
    insertEmptyLine(columnsPos, columns, above);
  };

  if (target.mode === "group") {
    const count = target.positions.length;

    const insertLineGroup = (above: boolean) => {
      const positions = getSelectedBlockPositions(editor.state);
      if (positions.length === 0) return;
      const edgePos = above ? positions[0] : positions[positions.length - 1];
      const edgeNode = editor.state.doc.nodeAt(edgePos);
      if (!edgeNode) return;
      insertEmptyLine(edgePos, edgeNode, above);
    };

    const removeGroup = () => {
      deleteSelectedBlocks(editor.view);
    };

    const duplicateGroup = () => {
      duplicateSelectedBlocks(editor.view);
    };

    const moveGroupTo = async (note: Note) => {
      const positions = getSelectedBlockPositions(editor.state);
      if (positions.length === 0) return;
      if (!navigator.onLine) {
        toast.error("You are offline. The blocks were not moved.");
        return;
      }
      const { doc } = editor.state;
      const movedEntries: Array<{ pos: number; node: PMNode }> = [];
      const blocksToMove: PMNode[] = [];
      let i = 0;
      while (i < positions.length) {
        const node = doc.nodeAt(positions[i]);
        if (!node) {
          i += 1;
          continue;
        }
        movedEntries.push({ pos: positions[i], node });
        if (isListItem(node)) {
          const $p = doc.resolve(positions[i]);
          const list = $p.parent;
          const listPos = $p.before();
          const group: PMNode[] = [node];
          i += 1;
          while (i < positions.length) {
            const nextNode = doc.nodeAt(positions[i]);
            if (
              nextNode &&
              isListItem(nextNode) &&
              doc.resolve(positions[i]).before() === listPos
            ) {
              movedEntries.push({ pos: positions[i], node: nextNode });
              group.push(nextNode);
              i += 1;
            } else {
              break;
            }
          }
          blocksToMove.push(list.type.create(list.attrs, group));
        } else {
          blocksToMove.push(node);
          i += 1;
        }
      }
      if (blocksToMove.length === 0) return;
      const cleaned = withoutUploads({
        type: "doc",
        content: blocksToMove.map((b) => b.toJSON()),
      });
      const content = parseContent(note.content);
      content.content = [
        ...(content.content ?? []),
        ...(cleaned.content ?? []),
      ];
      try {
        await saveNoteContent(
          uid,
          note.id,
          {
            title: note.title,
            content: JSON.stringify(content),
            plainText: plainTextOf(content),
          },
          { title: note.title, content: note.content },
        );
      } catch (error) {
        console.error("Move blocks failed", error);
        toast.error(
          error instanceof NoteConflictError
            ? "That note changed elsewhere. The blocks were not moved."
            : "Could not move the blocks.",
        );
        return;
      }
      if (editor.isDestroyed) return;
      // Delete only the exact blocks we actually moved (never a selection changed mid-flight).
      const stillPresent = movedEntries
        .filter(
          ({ pos: p, node: n }) =>
            p <= editor.state.doc.content.size &&
            editor.state.doc.nodeAt(p) === n,
        )
        .map(({ pos: p }) => p);
      if (stillPresent.length > 0) {
        const ranges = deletionRangesForBlocks(editor.state.doc, stillPresent);
        const tr = editor.state.tr.setMeta("clearBlockSelection", true);
        for (let r = ranges.length - 1; r >= 0; r -= 1) {
          tr.delete(ranges[r].from, ranges[r].to);
        }
        editor.view.dispatch(tr);
      }
      toast.success(
        `Moved ${count} blocks to “${note.title.trim() || "Untitled"}”`,
      );
    };

    const groupColumnsTarget = resolveColumnsTarget(
      editor.state,
      target.positions,
    );

    return (
      <DropdownMenuContent
        align="start"
        side="bottom"
        className="w-52"
        onKeyDown={(event) => {
          if (event.key === "Backspace" || event.key === "Delete") {
            event.preventDefault();
            removeGroup();
            onClose();
          } else if (
            (event.metaKey || event.ctrlKey) &&
            !event.altKey &&
            !event.shiftKey &&
            shortcutKey(event.nativeEvent) === "d"
          ) {
            event.preventDefault();
            duplicateGroup();
            onClose();
          }
        }}
      >
        <DropdownMenuLabel>{count} blocks selected</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => insertLineGroup(true)}>
          <ArrowUpToLine /> Insert line above
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => insertLineGroup(false)}>
          <ArrowDownToLine /> Insert line below
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={duplicateGroup}>
          <Copy /> Duplicate
          <DropdownMenuShortcut>{shortcut("Mod+D").label}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Repeat2 /> Turn into
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-48">
            {turnIntoTypes.map((type) => {
              const Icon = type.icon;
              return (
                <DropdownMenuItem
                  key={type.id}
                  onSelect={() => turnSelectedBlocksInto(editor, type)}
                >
                  <Icon /> {type.label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger disabled={!groupColumnsTarget}>
            <Columns2 /> Columns
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            {COLUMN_COUNTS.map((colCount) => {
              const current = groupColumnsTarget?.currentCount === colCount;
              return (
                <DropdownMenuItem
                  key={colCount}
                  disabled={current}
                  onSelect={() =>
                    applyColumnCount(
                      editor,
                      colCount,
                      getSelectedBlockPositions(editor.state),
                    )
                  }
                >
                  {colCount === 1 ? "1 column" : `${colCount} columns`}
                  {current && <Check className="ml-auto size-4" />}
                </DropdownMenuItem>
              );
            })}
            {groupColumnsTarget?.kind === "columns" && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() =>
                    insertLineAroundColumns(groupColumnsTarget.pos, true)
                  }
                >
                  <ArrowUpToLine /> Insert line above columns
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    insertLineAroundColumns(groupColumnsTarget.pos, false)
                  }
                >
                  <ArrowDownToLine /> Insert line below columns
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger disabled={otherBooks.length === 0}>
            <ArrowRightLeft /> Move to
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="max-h-80 w-56 overflow-y-auto">
            <DropdownMenuLabel>Add to the end of</DropdownMenuLabel>
            {otherBooks.map((book) => (
              <DropdownMenuSub key={book.id}>
                <DropdownMenuSubTrigger>{book.name}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-80 w-56 overflow-y-auto">
                  {(notesByBook.get(book.id) ?? []).map((note) => (
                    <DropdownMenuItem
                      key={note.id}
                      onSelect={() => void moveGroupTo(note)}
                    >
                      <NoteIconView icon={note.icon} />
                      <span className="truncate">
                        {note.title.trim() || "Untitled"}
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={removeGroup}>
          <Trash2 /> Delete
          <DropdownMenuShortcut>{isMac ? "⌫" : "Del"}</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    );
  }

  const { pos, node } = target;
  const stillThere = () =>
    !editor.isDestroyed &&
    pos >= 0 &&
    pos <= editor.state.doc.content.size &&
    editor.state.doc.nodeAt(pos) === node;

  if (!stillThere()) return null;

  const duplicate = () => {
    if (!stillThere()) return;
    const copies = cloneNodesForDuplicate([node], {
      uid,
      bookId,
      noteId,
      allNotes: allNotes ?? [],
    });
    if (!copies) return;
    // UniqueID gives the copy (and its inner blocks) new ids.
    editor.view.dispatch(editor.state.tr.insert(pos + node.nodeSize, copies));
  };

  // A list line lives in a list; the last line of a list takes the list with it.
  const $pos = editor.state.doc.resolve(pos);
  const list = isListItem(node) ? $pos.parent : null;
  const listPos = list ? $pos.before() : null;

  const remove = () => {
    if (!stillThere()) return;
    const { tr } = editor.state;
    if (list && listPos !== null && list.childCount === 1) {
      editor.view.dispatch(tr.delete(listPos, listPos + list.nodeSize));
    } else {
      editor.view.dispatch(tr.delete(pos, pos + node.nodeSize));
    }
  };

  // A Page line moves its page, not only the line (D50): Move to puts the page
  // under the chosen page, in this book or another, and its line follows.
  const page =
    node.type.name === "pageLink"
      ? (allNotes ?? []).find((n) => n.id === node.attrs.pageId)
      : undefined;
  const moveTargets = (book: string) => {
    const notes = notesByBook.get(book) ?? [];
    return page
      ? notes.filter((n) => canMoveUnder(page.id, n.id, allNotes ?? []))
      : notes;
  };
  const moveBooks = otherBooks.filter(
    (book) => moveTargets(book.id).length > 0,
  );

  const movePage = (page: Note, parent: Note) => {
    if (!stillThere()) return;
    if (!navigator.onLine) {
      toast.error("You are offline. The page was not moved.");
      return;
    }
    const notes = allNotes ?? [];
    if (parent.bookId !== page.bookId) {
      const size = 1 + descendantsOf(page.id, notes).length;
      const room = bookPageRoom(parent.bookId, notes);
      if (size > room) {
        const name =
          books?.find((b) => b.id === parent.bookId)?.name ?? "This book";
        toast.error(bookPageRoomMessage(name, room));
        return;
      }
    }
    // This line goes now; the parent the page left loses its line, the new one gains it.
    remove();
    moveIntoParent(uid, page, parent, notes)
      .then(() =>
        toast.success(`Moved into “${parent.title.trim() || "Untitled"}”`),
      )
      .catch(parentWriteFailed("Move page"));
  };

  const moveTo = async (note: Note) => {
    if (page) {
      movePage(page, note);
      return;
    }
    if (!stillThere()) return;
    if (!navigator.onLine) {
      toast.error("You are offline. The block was not moved.");
      return;
    }
    const content = parseContent(note.content);
    // A list line goes over as a one-line list of the same kind; strip in-progress uploads.
    const block = list ? list.type.create(list.attrs, node) : node;
    const cleaned = withoutUploads({ type: "doc", content: [block.toJSON()] });
    content.content = [...(content.content ?? []), ...(cleaned.content ?? [])];
    try {
      await saveNoteContent(
        uid,
        note.id,
        {
          title: note.title,
          content: JSON.stringify(content),
          plainText: plainTextOf(content),
        },
        { title: note.title, content: note.content },
      );
    } catch (error) {
      console.error("Move block failed", error);
      toast.error(
        error instanceof NoteConflictError
          ? "That note changed elsewhere. The block was not moved."
          : "Could not move the block.",
      );
      return;
    }
    if (editor.isDestroyed) return;
    remove();
    toast.success(`Moved to “${note.title.trim() || "Untitled"}”`);
  };

  // A list line with nested lines, or a code block of more than three lines,
  // folds (D97); a view state, never saved.
  const foldKey = foldableKey(editor.state, node);
  const folded = foldKey !== null && isFolded(editor.state, foldKey);
  // Focus / Zoom in on this block (D122); the same item again shows the page.
  const focusTarget = blockFocusKey.getState(editor.state)?.target;
  const focusedHere = focusTarget?.pos === pos ? focusTarget.mode : null;
  const focusOn = (mode: FocusMode) => {
    if (!stillThere()) return;
    runFocus(editor, (state) => setFocus(state, mode, pos));
    // After the menu hands focus back, so Esc and typing reach the page.
    requestAnimationFrame(() => {
      if (!editor.isDestroyed) editor.view.focus();
    });
  };

  const copyLink = async () => {
    // List lines have no id of their own; their first paragraph has one.
    const id: unknown = isListItem(node)
      ? node.firstChild?.attrs.id
      : node.attrs.id;
    if (typeof id !== "string" || !id) return;
    const currentBook = books?.find((b) => b.id === bookId);
    const currentNote = allNotes?.find((n) => n.id === noteId);
    const path = notePath(currentBook ?? bookId, currentNote ?? noteId);
    const url = `${window.location.origin}${path}#block-${id}`;
    try {
      await navigator.clipboard.writeText(url);
      persist();
      toast.success("Link to block copied");
    } catch (error) {
      console.error("Copy link failed", error);
      toast.error("Could not copy the link");
    }
  };

  const canTurnInto =
    !node.isAtom &&
    !["table", "horizontalRule", "columns", "image", "pageLink"].includes(
      node.type.name,
    );
  // Columns (D66): a top-level block and the next side by side; a block in
  // columns (or the columns block) can put their blocks back on the page.
  let columnsPos: number | null = null;
  for (let depth = $pos.depth; depth >= 1; depth -= 1) {
    if ($pos.node(depth).type.name === "columns") {
      columnsPos = $pos.before(depth);
      break;
    }
  }
  if (node.type.name === "columns") columnsPos = pos;
  const columnsNode =
    columnsPos !== null ? editor.state.doc.nodeAt(columnsPos) : null;
  const columnsTarget =
    columnsPos !== null && columnsNode?.type.name === "columns"
      ? ({
          kind: "columns",
          pos: columnsPos,
          currentCount: columnsNode.childCount,
        } as const)
      : null;
  const topLevel = $pos.depth === 0 && columnsPos === null;
  const sideBySide = () => {
    if (stillThere()) editor.chain().focus().setSideBySide(pos).run();
  };

  return (
    <DropdownMenuContent
      align="start"
      side="bottom"
      className="w-52"
      // Backspace/Delete deletes and Mod+D duplicates while the menu is open.
      onKeyDown={(event) => {
        if (event.key === "Backspace" || event.key === "Delete") {
          event.preventDefault();
          remove();
          onClose();
        } else if (
          (event.metaKey || event.ctrlKey) &&
          !event.altKey &&
          !event.shiftKey &&
          shortcutKey(event.nativeEvent) === "d"
        ) {
          event.preventDefault();
          duplicate();
          onClose();
        }
      }}
    >
      <DropdownMenuItem
        onSelect={() => {
          if (stillThere()) insertEmptyLine(pos, node, true);
        }}
      >
        <ArrowUpToLine /> Insert line above
      </DropdownMenuItem>
      <DropdownMenuItem
        onSelect={() => {
          if (stillThere()) insertEmptyLine(pos, node, false);
        }}
      >
        <ArrowDownToLine /> Insert line below
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={duplicate}>
        <Copy /> Duplicate
        <DropdownMenuShortcut>{shortcut("Mod+D").label}</DropdownMenuShortcut>
      </DropdownMenuItem>
      {canTurnInto && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Repeat2 /> Turn into
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-48">
            {turnIntoTypes.map((type) => {
              const Icon = type.icon;
              return (
                <DropdownMenuItem
                  key={type.id}
                  onSelect={() => {
                    if (!stillThere()) return;
                    // A list line: only its own text, not the lines nested under it.
                    if (list && node.firstChild) {
                      turnBlockInto(
                        editor,
                        pos + 1,
                        node.firstChild.nodeSize,
                        type,
                      );
                    } else {
                      turnBlockInto(editor, pos, node.nodeSize, type);
                    }
                  }}
                >
                  <Icon /> {type.label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
      <DropdownMenuSub>
        <DropdownMenuSubTrigger disabled={moveBooks.length === 0}>
          <ArrowRightLeft /> Move to
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-h-80 w-56 overflow-y-auto">
          <DropdownMenuLabel>
            {page ? "Move the page into" : "Add to the end of"}
          </DropdownMenuLabel>
          {moveBooks.map((book) => (
            <DropdownMenuSub key={book.id}>
              <DropdownMenuSubTrigger>{book.name}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 w-56 overflow-y-auto">
                {moveTargets(book.id).map((note) => (
                  <DropdownMenuItem
                    key={note.id}
                    onSelect={() => void moveTo(note)}
                  >
                    <NoteIconView icon={note.icon} />
                    <span className="truncate">
                      {note.title.trim() || "Untitled"}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      {columnsTarget && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Columns2 /> Columns
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            {COLUMN_COUNTS.map((colCount) => {
              const current = columnsTarget.currentCount === colCount;
              return (
                <DropdownMenuItem
                  key={colCount}
                  disabled={current}
                  onSelect={() => {
                    if (!stillThere()) return;
                    applyColumnCount(editor, colCount, [], columnsTarget);
                  }}
                >
                  {colCount === 1 ? "1 column" : `${colCount} columns`}
                  {current && <Check className="ml-auto size-4" />}
                </DropdownMenuItem>
              );
            })}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                if (stillThere()) {
                  insertLineAroundColumns(columnsTarget.pos, true);
                }
              }}
            >
              <ArrowUpToLine /> Insert line above columns
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                if (stillThere()) {
                  insertLineAroundColumns(columnsTarget.pos, false);
                }
              }}
            >
              <ArrowDownToLine /> Insert line below columns
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
      {topLevel && (
        <DropdownMenuItem onSelect={sideBySide}>
          <Columns2 /> Side by side with next
        </DropdownMenuItem>
      )}
      {node.type.name === "image" && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <AlignCenter /> Align
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-44">
            {IMAGE_ALIGNS.map(({ value, label }) => (
              <DropdownMenuItem
                key={value}
                onSelect={() => {
                  if (!stillThere()) return;
                  editor.view.dispatch(
                    editor.state.tr.setNodeMarkup(pos, undefined, {
                      ...node.attrs,
                      align: value,
                    }),
                  );
                }}
              >
                {label}
                {(node.attrs.align ?? "left") === value && " ✓"}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
      {node.type.name === "horizontalRule" && (
        <DropdownMenuItem
          onSelect={() => {
            // After the menu hands focus back, select the line: its style
            // toolbar (D94) opens above it.
            requestAnimationFrame(() => {
              if (stillThere())
                editor.chain().focus().setNodeSelection(pos).run();
            });
          }}
        >
          <SlidersHorizontal /> Divider style
        </DropdownMenuItem>
      )}
      {foldKey && (
        <DropdownMenuItem
          onSelect={() => {
            const tr = toggleFold(editor.state, foldKey);
            if (tr) editor.view.dispatch(tr);
          }}
        >
          {folded ? <ChevronsUpDown /> : <ChevronsDownUp />}
          {folded ? "Expand" : "Collapse"}
          <DropdownMenuShortcut>
            {shortcut(folded ? "Mod+Alt+]" : "Mod+Alt+[").label}
          </DropdownMenuShortcut>
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={() => focusOn("focus")}>
        <Focus /> {focusedHere === "focus" ? "Exit focus" : "Focus"}
        <DropdownMenuShortcut>
          {shortcut("Mod+Shift+.").label}
        </DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => focusOn("zoom")}>
        <ZoomIn /> {focusedHere === "zoom" ? "Zoom out" : "Zoom in"}
        <DropdownMenuShortcut>
          {shortcut("Mod+Alt+Z").label}
        </DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => void copyLink()}>
        <Link2 /> Copy link to block
      </DropdownMenuItem>
      <DropdownMenuItem
        onSelect={() => {
          const current = editor.state.doc.nodeAt(pos);
          const targetId =
            current?.type.name === "pageLink" &&
            typeof current.attrs.pageId === "string" &&
            current.attrs.pageId
              ? current.attrs.pageId
              : noteId;
          const blockId =
            targetId === noteId && typeof current?.attrs.id === "string"
              ? current.attrs.id
              : null;
          useReferenceStore.getState().openReference(targetId, { blockId });
        }}
      >
        <PictureInPicture2 /> Open in Reference View
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" onSelect={remove}>
        <Trash2 /> Delete
        <DropdownMenuShortcut>{isMac ? "⌫" : "Del"}</DropdownMenuShortcut>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}
