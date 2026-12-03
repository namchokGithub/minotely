import { Extension } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { MAX_COLUMNS } from "./columns";

/**
 * Moving blocks with the `⠿` handle (D48). ProseMirror's own drop is not used
 * for these drags: it deletes whatever is selected at drop time (a moved
 * selection copies instead of moving) and drops a list line between paragraphs
 * by splitting the paragraph (empty rows). Here a drop always lands on a block
 * or list-line boundary and removes exactly the dragged node.
 */

const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);
const LIST_ITEM_TYPES = new Set(["listItem", "taskItem"]);

export const isListItem = (node: PMNode) => LIST_ITEM_TYPES.has(node.type.name);

/**
 * The list item at `clientY` inside the list at `pos`, deepest first, so each
 * line of a list is its own block. Null when the pointer is between items.
 */
function listItemAt(
  view: EditorView,
  list: PMNode,
  pos: number,
  clientY: number,
): number | null {
  let found: number | null = null;
  list.forEach((item, offset) => {
    if (found !== null) return;
    const itemPos = pos + 1 + offset;
    const dom = view.nodeDOM(itemPos);
    if (!(dom instanceof HTMLElement)) return;
    const rect = dom.getBoundingClientRect();
    if (clientY < rect.top - 2 || clientY > rect.bottom + 2) return;
    let inner: number | null = null;
    item.forEach((child, childOffset) => {
      if (inner === null && LIST_TYPES.has(child.type.name)) {
        inner = listItemAt(view, child, itemPos + 1 + childOffset, clientY);
      }
    });
    found = inner ?? itemPos;
  });
  return found;
}

type Placed = { pos: number; node: PMNode; dom: HTMLElement };

export type BlockHit = {
  /** The block, or the list line, under the pointer. */
  pos: number;
  node: PMNode;
  dom: HTMLElement;
  /**
   * The block that contains it at its own level: a top-level block, or a block
   * directly inside a column (D66). The same block when not in a list.
   */
  topPos: number;
  topNode: PMNode;
  topDom: HTMLElement;
  /** The column and the columns block around it, when it is in one (D66). */
  column: Placed | null;
  columns: Placed | null;
};

/**
 * The child of `parent` (content starting at `start`) at `clientY`. With
 * `clampBelow`, a pointer below the last child counts as that child (a short
 * column next to a tall one).
 */
function childAt(
  view: EditorView,
  parent: PMNode,
  start: number,
  clientY: number,
  clampBelow: boolean,
): Placed | null {
  let hit: Placed | null = null;
  let last: (Placed & { bottom: number }) | null = null;
  parent.forEach((node, offset) => {
    if (hit) return;
    const pos = start + offset;
    const dom = view.nodeDOM(pos);
    if (!(dom instanceof HTMLElement)) return;
    const rect = dom.getBoundingClientRect();
    last = { pos, node, dom, bottom: rect.bottom };
    if (clientY < rect.top - 4 || clientY > rect.bottom + 4) return;
    hit = { pos, node, dom };
  });
  const below = last as (Placed & { bottom: number }) | null;
  if (!hit && clampBelow && below && clientY > below.bottom) {
    hit = { pos: below.pos, node: below.node, dom: below.dom };
  }
  return hit;
}

/** The column of `columns` nearest to `clientX`. */
function columnAt(
  view: EditorView,
  columns: Placed,
  clientX: number,
): Placed | null {
  let best: Placed | null = null;
  let bestDistance = Infinity;
  columns.node.forEach((node, offset) => {
    const pos = columns.pos + 1 + offset;
    const dom = view.nodeDOM(pos);
    if (!(dom instanceof HTMLElement)) return;
    const rect = dom.getBoundingClientRect();
    const distance =
      clientX < rect.left
        ? rect.left - clientX
        : clientX > rect.right
          ? clientX - rect.right
          : 0;
    if (distance < bestDistance) {
      best = { pos, node, dom };
      bestDistance = distance;
    }
  });
  return best;
}

/**
 * The block (a list line inside lists) at the pointer, or null between blocks.
 * Inside columns (D66) it is the block in the column nearest to `clientX`.
 */
export function blockAt(
  view: EditorView,
  clientX: number,
  clientY: number,
): BlockHit | null {
  const top = childAt(view, view.state.doc, 0, clientY, false);
  if (!top) return null;
  let unit = top;
  let column: Placed | null = null;
  let columns: Placed | null = null;
  if (top.node.type.name === "columns") {
    column = columnAt(view, top, clientX);
    const inner =
      column && childAt(view, column.node, column.pos + 1, clientY, true);
    if (!inner) return null;
    columns = top;
    unit = inner;
  }
  const itemPos = LIST_TYPES.has(unit.node.type.name)
    ? listItemAt(view, unit.node, unit.pos, clientY)
    : null;
  const pos = itemPos ?? unit.pos;
  const dom = view.nodeDOM(pos);
  const node = view.state.doc.nodeAt(pos);
  if (!(dom instanceof HTMLElement) || !node) return null;
  return {
    pos,
    node,
    dom,
    topPos: unit.pos,
    topNode: unit.node,
    topDom: unit.dom,
    column,
    columns,
  };
}

/** The node being dragged, and its list when it is a list line. */
type ActiveDrag = {
  pos: number;
  node: PMNode;
  list: PMNode | null;
  listPos: number | null;
};

let activeDrag: ActiveDrag | null = null;

/**
 * Where the blue drop line goes, in viewport coordinates; null hides it. With
 * `height` it is a vertical line: a drop beside a block makes columns (D66).
 */
export type DropLine = {
  top: number;
  left: number;
  width: number;
  height?: number;
} | null;

let dropLine: DropLine = null;
const lineListeners = new Set<() => void>();

function setDropLine(next: DropLine) {
  dropLine = next;
  lineListeners.forEach((listener) => listener());
}

export const dropLineStore = {
  get: () => dropLine,
  subscribe: (listener: () => void) => {
    lineListeners.add(listener);
    return () => lineListeners.delete(listener);
  },
};

function endDrag() {
  activeDrag = null;
  setDropLine(null);
  document.body.classList.remove("block-dragging");
  for (const faded of document.querySelectorAll(".block-drag-source")) {
    faded.classList.remove("block-drag-source");
  }
}

/**
 * Starts dragging the block (or list line) at `pos` from the handle. False
 * when there is nothing to drag.
 */
export function startBlockDrag(
  view: EditorView,
  pos: number,
  event: React.DragEvent,
) {
  const node = view.state.doc.nodeAt(pos);
  const dom = view.nodeDOM(pos);
  if (!node || !(dom instanceof HTMLElement)) return false;
  const $pos = view.state.doc.resolve(pos);
  const inList = isListItem(node);
  activeDrag = {
    pos,
    node,
    list: inList ? $pos.parent : null,
    listPos: inList ? $pos.before() : null,
  };
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", dom.textContent ?? "");

  // What the pointer carries: a copy of the block on the page color with a shadow.
  const preview = dom.cloneNode(true) as HTMLElement;
  preview.classList.add("block-drag-preview");
  preview.style.width = `${dom.getBoundingClientRect().width}px`;
  const holder = document.createElement("div");
  holder.className = "minotely-editor block-drag-holder";
  holder.append(preview);
  document.body.append(holder);
  event.dataTransfer.setDragImage(preview, 16, 16);
  // The browser takes its picture right away; the copy is not needed after that.
  setTimeout(() => holder.remove(), 0);

  // The block stays in place, faded, until it is dropped.
  dom.classList.add("block-drag-source");
  document.body.classList.add("block-dragging");
  document.addEventListener("dragend", endDrag, { once: true });
  return true;
}

type DropPlan = {
  /** The range replaced, in the document before the move; equal for an insert. */
  from: number;
  to: number;
  /** What goes there (the dragged node, converted or wrapped to fit). */
  insert: PMNode;
  line: NonNullable<DropLine>;
};

/** Share of a block's width at each side where a drop makes columns, at most SIDE_MAX px. */
const SIDE_SHARE = 0.2;
const SIDE_MAX = 96;
/** Columns stack below 640px (D66), so side drops are off there. */
const sideBySideShown = () => window.matchMedia("(min-width: 640px)").matches;

/** The dragged node as a block that can stand on its own (a list line in a one-line list). */
const standalone = (drag: ActiveDrag) =>
  drag.list ? drag.list.type.create(drag.list.attrs, drag.node) : drag.node;

/**
 * A drop near the left or right edge of a block (D66): two columns with that
 * block, or a new column beside the column it is in (up to MAX_COLUMNS).
 */
function planSideDrop(
  view: EditorView,
  drag: ActiveDrag,
  hit: BlockHit,
  clientX: number,
): DropPlan | null {
  if (!sideBySideShown() || drag.node.type.name === "columns") return null;
  const rect = hit.topDom.getBoundingClientRect();
  const zone = Math.min(rect.width * SIDE_SHARE, SIDE_MAX);
  const left = clientX < rect.left + zone;
  if (!left && clientX <= rect.right - zone) return null;
  // Beside itself, or beside the list it is a line of: nothing to make.
  const unitEnd = hit.topPos + hit.topNode.nodeSize;
  if (drag.pos >= hit.topPos && drag.pos + drag.node.nodeSize <= unitEnd) {
    return null;
  }
  const { schema } = view.state;
  const column = (block: PMNode) => schema.nodes.column.create(null, block);

  if (hit.column && hit.columns) {
    if (hit.columns.node.childCount >= MAX_COLUMNS) return null;
    const box = hit.column.dom.getBoundingClientRect();
    const gap =
      Number.parseFloat(getComputedStyle(hit.columns.dom).columnGap) || 0;
    const at = left
      ? hit.column.pos
      : hit.column.pos + hit.column.node.nodeSize;
    return {
      from: at,
      to: at,
      insert: column(standalone(drag)),
      line: {
        top: box.top,
        left: left ? box.left - gap / 2 : box.right + gap / 2,
        width: 3,
        height: box.height,
      },
    };
  }

  const pair = [column(standalone(drag)), column(hit.topNode)];
  return {
    from: hit.topPos,
    to: unitEnd,
    insert: schema.nodes.columns.create(null, left ? pair : pair.reverse()),
    line: {
      top: rect.top,
      left: left ? rect.left - 6 : rect.right + 6,
      width: 3,
      height: rect.height,
    },
  };
}

/** Where a drop at the pointer lands, and in what shape. Null: no valid place. */
function planDrop(
  view: EditorView,
  drag: ActiveDrag,
  clientX: number,
  clientY: number,
): DropPlan | null {
  const hit = blockAt(view, clientX, clientY);
  if (!hit) return null;
  const side = planSideDrop(view, drag, hit, clientX);
  if (side) return side;
  const { schema } = view.state;
  const dragged = drag.node;

  // A list line lands between lines; any other block lands between blocks at
  // its level (top level, or inside a column). Columns never go inside columns.
  const onLine = isListItem(dragged) && isListItem(hit.node);
  const outer = dragged.type.name === "columns" ? hit.columns : null;
  const pos = onLine ? hit.pos : (outer?.pos ?? hit.topPos);
  const node = onLine ? hit.node : (outer?.node ?? hit.topNode);
  const dom = onLine ? hit.dom : (outer?.dom ?? hit.topDom);
  const rect = dom.getBoundingClientRect();
  const after = clientY > rect.top + rect.height / 2;
  const at = after ? pos + node.nodeSize : pos;

  let insert = dragged;
  if (onLine) {
    // A line takes the kind of the list it lands in (bullet line into a checklist, and back).
    if (node.type !== dragged.type) {
      insert = node.type.create(
        node.type === schema.nodes.taskItem ? { checked: false } : null,
        dragged.content,
      );
    }
  } else if (isListItem(dragged) && drag.list) {
    // A line dropped between other blocks becomes a one-line list of its old kind.
    insert = standalone(drag);
  }

  return {
    from: at,
    to: at,
    insert,
    line: {
      top: after ? rect.bottom : rect.top,
      left: rect.left,
      width: rect.width,
    },
  };
}

function performDrop(view: EditorView, drag: ActiveDrag, plan: DropPlan) {
  const { pos, node, list, listPos } = drag;
  const end = pos + node.nodeSize;
  // On itself, inside itself or right beside itself: nothing to do.
  if (plan.from === plan.to && plan.from >= pos && plan.from <= end) return;
  // The last line of a list takes the list with it.
  const lastLine = list && listPos !== null && list.childCount === 1;
  let from = lastLine ? listPos : pos;
  let to = lastLine ? listPos + list.nodeSize : end;
  // The only block of a column takes the column with it (D66); a single
  // column left over goes back to the page (ColumnsNormalize).
  const $from = view.state.doc.resolve(from);
  if ($from.parent.type.name === "column" && $from.parent.childCount === 1) {
    from = $from.before();
    to = $from.after();
  }
  try {
    const tr = view.state.tr.delete(from, to);
    const at = tr.mapping.map(plan.from);
    tr.replaceWith(at, tr.mapping.map(plan.to), plan.insert);
    const inside = Math.min(at + 1, tr.doc.content.size);
    tr.setSelection(TextSelection.near(tr.doc.resolve(inside)));
    view.dispatch(tr.scrollIntoView());
    view.focus();
  } catch (error) {
    // The schema refused this shape there; the document stays as it was.
    console.error("Moving the block failed", error);
  }
}

/** Editor extension: the drop line and the drop itself for handle drags. */
export const BlockDragDrop = Extension.create({
  name: "blockDragDrop",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("blockDragDrop"),
        props: {
          handleDOMEvents: {
            dragover: (view, event) => {
              if (!activeDrag) return false;
              const plan = planDrop(
                view,
                activeDrag,
                event.clientX,
                event.clientY,
              );
              setDropLine(plan?.line ?? null);
              return false;
            },
            dragleave: (view, event) => {
              if (!activeDrag) return false;
              const to = event.relatedTarget;
              if (!(to instanceof Node) || !view.dom.contains(to)) {
                setDropLine(null);
              }
              return false;
            },
          },
          handleDrop: (view, event) => {
            const drag = activeDrag;
            if (!drag) return false;
            const plan = planDrop(view, drag, event.clientX, event.clientY);
            endDrag();
            if (plan) performDrop(view, drag, plan);
            // Handled either way: ProseMirror's own drop must not run for these drags.
            return true;
          },
        },
      }),
    ];
  },
});
