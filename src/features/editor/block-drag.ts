import { Extension } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { blockSelectionKey, deletionRangesForBlocks } from "./block-selection";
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
  nearest = false,
): Placed | null {
  let hit: Placed | null = null;
  let last: (Placed & { bottom: number }) | null = null;
  let closest: Placed | null = null;
  let closestDist = Infinity;
  parent.forEach((node, offset) => {
    if (hit) return;
    const pos = start + offset;
    const dom = view.nodeDOM(pos);
    if (!(dom instanceof HTMLElement)) return;
    const rect = dom.getBoundingClientRect();
    last = { pos, node, dom, bottom: rect.bottom };
    if (clientY >= rect.top - 4 && clientY <= rect.bottom + 4) {
      hit = { pos, node, dom };
      return;
    }
    if (nearest) {
      const dist =
        clientY < rect.top ? rect.top - clientY : clientY - rect.bottom;
      if (dist < closestDist) {
        closestDist = dist;
        closest = { pos, node, dom };
      }
    }
  });
  if (hit) return hit;
  if (nearest && closest && closestDist <= 40) return closest;
  const below = last as (Placed & { bottom: number }) | null;
  if (clampBelow && below && clientY > below.bottom) {
    return { pos: below.pos, node: below.node, dom: below.dom };
  }
  return null;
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
  nearest = false,
): BlockHit | null {
  const top = childAt(view, view.state.doc, 0, clientY, false, nearest);
  if (!top) return null;
  let unit = top;
  let column: Placed | null = null;
  let columns: Placed | null = null;
  if (top.node.type.name === "columns") {
    column = columnAt(view, top, clientX);
    const inner =
      column &&
      childAt(view, column.node, column.pos + 1, clientY, true, nearest);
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

/** One dragged block (or list line), and its list when it is a list line. */
type DragItem = {
  pos: number;
  node: PMNode;
  list: PMNode | null;
  listPos: number | null;
};

/** One or more blocks being dragged together (D48, D84). */
type ActiveDrag = {
  items: DragItem[];
  /** True when dragging a multi-block selection, so dropped blocks stay selected. */
  multi: boolean;
};

let activeDrag: ActiveDrag | null = null;
let dragCleanup: (() => void) | null = null;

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
  dragCleanup?.();
  dragCleanup = null;
  setDropLine(null);
  document.body.classList.remove("block-dragging");
  for (const faded of document.querySelectorAll(".block-drag-source")) {
    faded.classList.remove("block-drag-source");
  }
}

/** Short label for the compact floating drag chip so it never hides the drop line. */
function dragItemLabel(node: PMNode): string {
  const text = node.textContent.trim().replace(/\s+/g, " ");
  if (text) return text.length > 36 ? `${text.slice(0, 36)}…` : text;
  switch (node.type.name) {
    case "image":
      return "Image";
    case "table":
      return "Table";
    case "codeBlock":
      return "Code block";
    case "horizontalRule":
      return "Divider";
    case "columns":
      return `${node.childCount} columns`;
    case "callout":
      return "Callout";
    case "pageLink":
      return "Sub-page";
    case "htmlComment":
      return "Comment";
    case "blockMath":
      return "Equation";
    case "details":
      return "Toggle";
    default:
      return "Empty block";
  }
}

/** True when the pointer is within the editor or its nearby side/bottom margins. */
function inEditorDropBounds(
  view: EditorView,
  clientX: number,
  clientY: number,
): boolean {
  const rect = view.dom.getBoundingClientRect();
  return (
    clientX >= rect.left - 80 &&
    clientX <= rect.right + 80 &&
    clientY >= rect.top - 40 &&
    clientY <= rect.bottom + 80
  );
}

/**
 * Starts dragging one or more blocks (or list lines) from the handle. False
 * when there is nothing to drag.
 */
export function startBlocksDrag(
  view: EditorView,
  positions: number[],
  event: React.DragEvent,
) {
  const sorted = Array.from(new Set(positions)).sort((a, b) => a - b);
  const items: DragItem[] = [];
  const doms: HTMLElement[] = [];
  for (const pos of sorted) {
    const node = view.state.doc.nodeAt(pos);
    const dom = view.nodeDOM(pos);
    if (!node || !(dom instanceof HTMLElement)) continue;
    const $pos = view.state.doc.resolve(pos);
    const inList = isListItem(node);
    items.push({
      pos,
      node,
      list: inList ? $pos.parent : null,
      listPos: inList ? $pos.before() : null,
    });
    doms.push(dom);
  }
  if (items.length === 0) return false;

  activeDrag = { items, multi: items.length > 1 };
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData(
    "text/plain",
    doms.map((d) => d.textContent ?? "").join("\n"),
  );

  // Compact translucent chip offset below-right of the pointer tip so the drop
  // line and target blocks stay completely visible while dragging.
  const holder = document.createElement("div");
  holder.className = "block-drag-holder";
  const offsetBox = document.createElement("div");
  offsetBox.className = "block-drag-offset";
  const chip = document.createElement("div");
  chip.className = "block-drag-chip";
  if (items.length > 1) {
    const badge = document.createElement("span");
    badge.className = "block-drag-count";
    badge.textContent = `${items.length} blocks`;
    chip.append(badge);
  }
  const label = document.createElement("span");
  label.className = "block-drag-label";
  label.textContent = dragItemLabel(items[0].node);
  chip.append(label);
  offsetBox.append(chip);
  holder.append(offsetBox);
  document.body.append(holder);
  event.dataTransfer.setDragImage(offsetBox, 0, 0);
  // The browser takes its picture right away; the copy is not needed after that.
  setTimeout(() => holder.remove(), 0);

  // Listen on document so dragging into the left/right page gutters still shows
  // the vertical column drop line and accepts drops cleanly.
  const onDocDragOver = (e: DragEvent) => {
    if (!activeDrag) return;
    if (!inEditorDropBounds(view, e.clientX, e.clientY)) {
      setDropLine(null);
      return;
    }
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    const plan = planDrop(view, activeDrag, e.clientX, e.clientY);
    setDropLine(plan?.line ?? null);
  };
  const onDocDrop = (e: DragEvent) => {
    const drag = activeDrag;
    if (!drag) return;
    if (!inEditorDropBounds(view, e.clientX, e.clientY)) return;
    e.preventDefault();
    const plan = planDrop(view, drag, e.clientX, e.clientY);
    endDrag();
    if (plan) performDrop(view, drag, plan);
  };
  document.addEventListener("dragover", onDocDragOver);
  document.addEventListener("drop", onDocDrop);
  document.addEventListener("dragend", endDrag, { once: true });
  dragCleanup = () => {
    document.removeEventListener("dragover", onDocDragOver);
    document.removeEventListener("drop", onDocDrop);
    document.removeEventListener("dragend", endDrag);
  };

  // The blocks stay in place, faded, until they are dropped.
  for (const dom of doms) dom.classList.add("block-drag-source");
  document.body.classList.add("block-dragging");
  return true;
}

/** Starts dragging a single block at `pos` from the handle. */
export function startBlockDrag(
  view: EditorView,
  pos: number,
  event: React.DragEvent,
) {
  return startBlocksDrag(view, [pos], event);
}

type DropPlan = {
  /** The range replaced, in the document before the move; equal for an insert. */
  from: number;
  to: number;
  /** What goes there (the dragged nodes, converted or wrapped to fit). */
  insert: PMNode[];
  line: NonNullable<DropLine>;
};

/** Share of a block's width at each side where a drop makes columns (D66). */
const SIDE_SHARE = 0.25;
const SIDE_MIN = 48;
const SIDE_MAX = 120;
/** Columns stack below 640px (D66), so side drops are off there. */
const sideBySideShown = () => window.matchMedia("(min-width: 640px)").matches;

/**
 * Converts dragged items into standalone blocks, grouping consecutive list
 * items from the same list back into a single list node.
 */
function standaloneNodes(items: DragItem[]): PMNode[] {
  const out: PMNode[] = [];
  let i = 0;
  while (i < items.length) {
    const item = items[i];
    if (item.list && item.listPos !== null) {
      const group: PMNode[] = [item.node];
      const list = item.list;
      const listPos = item.listPos;
      i += 1;
      while (i < items.length && items[i].listPos === listPos) {
        group.push(items[i].node);
        i += 1;
      }
      out.push(list.type.create(list.attrs, group));
    } else {
      out.push(item.node);
      i += 1;
    }
  }
  return out;
}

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
  if (
    !sideBySideShown() ||
    drag.items.some((item) => item.node.type.name === "columns")
  ) {
    return null;
  }
  const rect = (hit.column?.dom ?? hit.topDom).getBoundingClientRect();
  const zone = Math.min(
    Math.max(rect.width * SIDE_SHARE, Math.min(SIDE_MIN, rect.width * 0.3)),
    SIDE_MAX,
  );
  const left = clientX < rect.left + zone;
  if (!left && clientX <= rect.right - zone) return null;
  // Beside any of the dragged blocks (or the list one is a line of): nothing to make.
  const unitEnd = hit.topPos + hit.topNode.nodeSize;
  if (
    drag.items.some(
      (item) =>
        item.pos >= hit.topPos && item.pos + item.node.nodeSize <= unitEnd,
    )
  ) {
    return null;
  }
  const { schema } = view.state;
  const draggedBlocks = standaloneNodes(drag.items);
  const column = (blocks: PMNode | PMNode[]) =>
    schema.nodes.column.create(null, blocks);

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
      insert: [column(draggedBlocks)],
      line: {
        top: box.top,
        left: left ? box.left - gap / 2 : box.right + gap / 2,
        width: 3,
        height: box.height,
      },
    };
  }

  const pair = [column(draggedBlocks), column(hit.topNode)];
  const height = Math.max(rect.height, 24);
  return {
    from: hit.topPos,
    to: unitEnd,
    insert: [schema.nodes.columns.create(null, left ? pair : pair.reverse())],
    line: {
      top: rect.top + (rect.height - height) / 2,
      left: left ? rect.left - 8 : rect.right + 8,
      width: 4,
      height,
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
  const hit = blockAt(view, clientX, clientY, true);
  if (!hit) return null;
  const side = planSideDrop(view, drag, hit, clientX);
  if (side) return side;
  const { schema } = view.state;
  const allListItems = drag.items.every((item) => isListItem(item.node));
  const hasColumns = drag.items.some(
    (item) => item.node.type.name === "columns",
  );

  // List lines land between lines when all dragged items are list lines;
  // any other block lands between blocks at its level (top level, or inside a
  // column). Columns never go inside columns.
  const onLine = allListItems && isListItem(hit.node);
  const outer = hasColumns ? hit.columns : null;
  const pos = onLine ? hit.pos : (outer?.pos ?? hit.topPos);
  const node = onLine ? hit.node : (outer?.node ?? hit.topNode);
  const dom = onLine ? hit.dom : (outer?.dom ?? hit.topDom);
  const rect = dom.getBoundingClientRect();
  const after = clientY > rect.top + rect.height / 2;
  const at = after ? pos + node.nodeSize : pos;

  let insert: PMNode[];
  if (onLine) {
    // Lines take the kind of the list they land in (bullet line into a checklist, and back).
    insert = drag.items.map((item) =>
      node.type === item.node.type
        ? item.node
        : node.type.create(
            node.type === schema.nodes.taskItem ? { checked: false } : null,
            item.node.content,
          ),
    );
  } else {
    insert = standaloneNodes(drag.items);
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
  const positions = drag.items.map((item) => item.pos);
  const ranges = deletionRangesForBlocks(view.state.doc, positions);
  if (ranges.length === 0) return;
  // Dropped onto, inside, or right beside a single contiguous dragged block/group
  // (e.g. all items of a list dropped onto that same list): nothing to do.
  if (
    ranges.length === 1 &&
    plan.from === plan.to &&
    plan.from >= ranges[0].from &&
    plan.from <= ranges[0].to
  ) {
    return;
  }

  try {
    const tr = view.state.tr;
    for (let i = ranges.length - 1; i >= 0; i -= 1) {
      tr.delete(ranges[i].from, ranges[i].to);
    }
    const at = tr.mapping.map(plan.from);
    const to = tr.mapping.map(plan.to);
    tr.replaceWith(at, to, plan.insert);

    if (drag.multi) {
      // Keep the moved group selected so the user can drag or format again right away.
      const movedPositions: number[] = [];
      let cursor = at;
      for (const inserted of plan.insert) {
        if (LIST_TYPES.has(inserted.type.name)) {
          inserted.forEach((_item, offset) => {
            movedPositions.push(cursor + 1 + offset);
          });
        } else if (inserted.type.name === "columns") {
          // Dropped beside a block into a new column: clear block selection.
        } else if (inserted.type.name === "column") {
          inserted.forEach((child, offset) => {
            const childPos = cursor + 1 + offset;
            if (LIST_TYPES.has(child.type.name)) {
              child.forEach((_item, itemOffset) => {
                movedPositions.push(childPos + 1 + itemOffset);
              });
            } else {
              movedPositions.push(childPos);
            }
          });
        } else {
          movedPositions.push(cursor);
        }
        cursor += inserted.nodeSize;
      }
      tr.setMeta(blockSelectionKey, {
        positions: movedPositions,
        anchor: movedPositions[0] ?? null,
      });
      tr.setMeta("keepBlockSelection", true);
    }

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
            dragleave: () => false,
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
