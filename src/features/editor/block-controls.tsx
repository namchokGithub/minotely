import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cssZoom } from "./page-zoom";
import { isMac } from "@/lib/shortcuts";
import type { Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import {
  AlignCenter,
  ArrowRightLeft,
  Columns2,
  Copy,
  GripVertical,
  Link2,
  Plus,
  Repeat2,
  Rows2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuShortcut,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useBooks } from "@/features/books/api";
import { plainTextOf } from "@/features/data/markdown";
import {
  NoteConflictError,
  isSecretClosed,
  saveNoteContent,
  useAllNotes,
} from "@/features/notes/api";
import type { Note } from "@/features/notes/types";
import { BLOCK_TYPE_LIST, turnBlockInto } from "./block-types";
import {
  blockAt,
  dropLineStore,
  isListItem,
  startBlockDrag,
} from "./block-drag";
import { parseContent } from "./extensions";
import { IMAGE_ALIGNS } from "./image";

/**
 * The block under the pointer, in page-column coordinates. Blocks in a column
 * (D66) get the `⠿` handle only, in the gap left of them.
 */
type Hovered = { pos: number; top: number; left: number; inColumn: boolean };

/** Width of the `⠿` handle alone, for blocks in a column. */
const HANDLE_WIDTH = 24;

const CONTROLS_WIDTH = 48;
/** Room for a bullet or number, so the controls sit left of the list marker. */
const MARKER_WIDTH = 24;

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
  uid: string;
  noteId: string;
  bookId: string;
  /** Saves now, so block ids exist in Firestore before a link to one is shared. */
  persist: () => void;
};

/**
 * Block Controls (D48): beside the block under the pointer (each line of a
 * list is its own block, with its nested lines), a `+`
 * that adds a block below (Alt/⌥ + click: above) and opens the `/` menu, and a
 * `⠿` handle that drags the block or, on click, opens the Block Action Menu:
 * Duplicate, Delete, Turn into, Move to (another note) and Copy link to block.
 * Mouse and trackpad on 768px and up only.
 */
export function BlockControls({
  editor,
  container,
  uid,
  noteId,
  bookId,
  persist,
}: BlockControlsProps) {
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  /** The block the action menu acts on, fixed while the menu is open. */
  const [target, setTarget] = useState<{ pos: number; node: PMNode } | null>(
    null,
  );
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const menuOpenRef = useRef(false);
  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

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
        const marker = hit.node.type.name === "listItem" ? MARKER_WIDTH : 0;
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

  if (!hovered) return <DropLine container={container} />;

  const nodeAt = (pos: number) => editor.state.doc.nodeAt(pos);

  /**
   * `+`: an empty block below (above with Alt/⌥), with "/" typed to open the
   * block menu. On a list line: a new empty item of the same list instead.
   */
  const addBlock = (above: boolean) => {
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
    if (!startBlockDrag(editor.view, hovered.pos, event))
      event.preventDefault();
  };

  const openMenu = () => {
    const node = nodeAt(hovered.pos);
    if (!node) return;
    setTarget({ pos: hovered.pos, node });
    setMenuOpen(true);
  };

  return (
    <>
      <DropLine container={container} />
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
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground/70 transition-colors duration-150 hover:bg-muted hover:text-foreground"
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
            aria-label="Drag to move, or click for block actions"
            title="Drag to move · Click for actions"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="relative flex size-6 cursor-grab items-center justify-center rounded-md text-muted-foreground/70 transition-colors duration-150 hover:bg-muted hover:text-foreground active:cursor-grabbing"
            onDragStart={startDrag}
            onClick={openMenu}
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
    </>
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
        className="block-drop-line pointer-events-none absolute z-20 w-[3px] -translate-x-1/2 rounded-full"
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
      className="block-drop-line pointer-events-none absolute z-20 h-[3px] -translate-y-1/2 rounded-full"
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
  target: { pos: number; node: PMNode };
} & Omit<BlockControlsProps, "editor" | "container">) {
  const { pos, node } = target;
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

  const stillThere = () => editor.state.doc.nodeAt(pos) === node;

  const duplicate = () => {
    if (!stillThere()) return;
    // UniqueID gives the copy (and its inner blocks) new ids.
    editor.view.dispatch(editor.state.tr.insert(pos + node.nodeSize, node));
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

  const moveTo = async (note: Note) => {
    if (!stillThere()) return;
    if (!navigator.onLine) {
      toast.error("You are offline. The block was not moved.");
      return;
    }
    const content = parseContent(note.content);
    // A list line goes over as a one-line list of the same kind.
    const block = list ? list.type.create(list.attrs, node) : node;
    content.content = [...(content.content ?? []), block.toJSON()];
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
    remove();
    toast.success(`Moved to “${note.title.trim() || "Untitled"}”`);
  };

  const copyLink = async () => {
    // List lines have no id of their own; their first paragraph has one.
    const id: unknown = isListItem(node)
      ? node.firstChild?.attrs.id
      : node.attrs.id;
    if (typeof id !== "string" || !id) return;
    const url = `${window.location.origin}/books/${bookId}/notes/${noteId}#block-${id}`;
    try {
      await navigator.clipboard.writeText(url);
      persist();
      toast.success("Link to block copied");
    } catch (error) {
      console.error("Copy link failed", error);
      toast.error("Could not copy the link");
    }
  };

  const turnIntoTypes = BLOCK_TYPE_LIST.filter((type) => type.turnInto);
  const canTurnInto = !["table", "horizontalRule", "columns"].includes(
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
  const topLevel = $pos.depth === 0 && columnsPos === null;
  const sideBySide = () => {
    if (stillThere()) editor.chain().focus().setSideBySide(pos).run();
  };
  const unwrapColumns = () => {
    if (!stillThere() || columnsPos === null) return;
    const columns = editor.state.doc.nodeAt(columnsPos);
    if (columns?.type.name !== "columns") return;
    const blocks: PMNode[] = [];
    columns.forEach((column) => column.forEach((block) => blocks.push(block)));
    editor.view.dispatch(
      editor.state.tr.replaceWith(
        columnsPos,
        columnsPos + columns.nodeSize,
        blocks,
      ),
    );
    editor.commands.focus();
  };
  const otherBooks = (books ?? []).filter((book) => notesByBook.has(book.id));

  return (
    <DropdownMenuContent
      align="start"
      side="bottom"
      className="w-52"
      // Backspace or Delete while the menu is open deletes the block, like the Delete item.
      onKeyDown={(event) => {
        if (event.key !== "Backspace" && event.key !== "Delete") return;
        event.preventDefault();
        remove();
        onClose();
      }}
    >
      <DropdownMenuItem onSelect={duplicate}>
        <Copy /> Duplicate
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
                    onSelect={() => void moveTo(note)}
                  >
                    {note.icon && <span aria-hidden="true">{note.icon}</span>}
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
      {columnsPos !== null && (
        <DropdownMenuItem onSelect={unwrapColumns}>
          <Rows2 /> Unwrap columns
        </DropdownMenuItem>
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
      <DropdownMenuItem onSelect={() => void copyLink()}>
        <Link2 /> Copy link to block
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" onSelect={remove}>
        <Trash2 /> Delete
        <DropdownMenuShortcut>{isMac ? "⌫" : "Del"}</DropdownMenuShortcut>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}
