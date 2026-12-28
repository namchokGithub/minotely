import { Extension, type Editor } from "@tiptap/react";
import {
  Fragment,
  Slice,
  type MarkType,
  type Node as PMNode,
} from "@tiptap/pm/model";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { blockAt } from "./block-drag";
import type { BlockType } from "./block-types";
import { LIST_TYPE_FOR_BLOCK_ID, replaceListItemsRun } from "./list-normalize";
import type { TextAlign } from "./text-align";

const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);
const LIST_ITEM_TYPES = new Set(["listItem", "taskItem"]);

export type BlockSelectionState = {
  /** Sorted, non-overlapping block positions in the current document. */
  positions: number[];
  /** Anchor block position for Shift+Click range selection. */
  anchor: number | null;
};

const EMPTY_SELECTION: BlockSelectionState = { positions: [], anchor: null };

export const blockSelectionKey = new PluginKey<BlockSelectionState>(
  "blockSelection",
);

export const KEEP_BLOCK_SELECTION = "keepBlockSelection";
const CLEAR_BLOCK_SELECTION = "clearBlockSelection";

/**
 * Brief guard while focusing `view.dom` after a marquee drag or `⠿` click:
 * focusing an unfocused contentEditable makes ProseMirror sync the browser's
 * DOM selection as a `selectionSet` transaction without `KEEP_BLOCK_SELECTION`,
 * which would otherwise wipe the brand-new block selection on the first try.
 */
let preserveFocusTimer: ReturnType<typeof setTimeout> | null = null;
let preservingBlockFocus = false;

export function focusEditorKeepingBlockSelection(
  view: EditorView,
  scrollContainer?: HTMLElement | null,
) {
  preservingBlockFocus = true;
  if (preserveFocusTimer) clearTimeout(preserveFocusTimer);
  const top = scrollContainer?.scrollTop ?? 0;
  view.dom.focus({ preventScroll: true });
  if (scrollContainer && scrollContainer.scrollTop !== top) {
    scrollContainer.scrollTop = top;
  }
  preserveFocusTimer = setTimeout(() => {
    preservingBlockFocus = false;
    preserveFocusTimer = null;
  }, 80);
}

/**
 * Builds a ProseMirror `Slice` containing all currently selected blocks (with
 * consecutive list items from the same list grouped back into a single list).
 */
export function selectedBlocksSlice(state: EditorState): Slice | null {
  const positions = getSelectedBlockPositions(state);
  if (positions.length === 0) return null;
  const { doc } = state;
  const nodes: PMNode[] = [];
  let i = 0;
  while (i < positions.length) {
    const node = doc.nodeAt(positions[i]);
    if (!node) {
      i += 1;
      continue;
    }
    if (LIST_ITEM_TYPES.has(node.type.name)) {
      const $p = doc.resolve(positions[i]);
      const list = $p.parent;
      const listPos = $p.before();
      const group: PMNode[] = [node];
      i += 1;
      while (i < positions.length) {
        const nextNode = doc.nodeAt(positions[i]);
        if (
          nextNode &&
          LIST_ITEM_TYPES.has(nextNode.type.name) &&
          doc.resolve(positions[i]).before() === listPos
        ) {
          group.push(nextNode);
          i += 1;
        } else {
          break;
        }
      }
      nodes.push(list.type.create(list.attrs, group));
    } else {
      nodes.push(node);
      i += 1;
    }
  }
  if (nodes.length === 0) return null;
  return new Slice(Fragment.from(nodes), 0, 0);
}

/** Removes invalid, duplicate, or nested positions and sorts ascending. */
function normalizePositions(doc: PMNode, raw: number[]): number[] {
  const unique = Array.from(new Set(raw)).sort((a, b) => a - b);
  const result: number[] = [];
  let prevEnd = -1;
  for (const pos of unique) {
    if (pos < 0 || pos >= doc.content.size) continue;
    const node = doc.nodeAt(pos);
    if (!node || !node.isBlock) continue;
    if (pos < prevEnd) continue;
    result.push(pos);
    prevEnd = pos + node.nodeSize;
  }
  return result;
}

export function getBlockSelection(state: EditorState): BlockSelectionState {
  return blockSelectionKey.getState(state) ?? EMPTY_SELECTION;
}

export function getSelectedBlockPositions(state: EditorState): number[] {
  return getBlockSelection(state).positions;
}

export function setBlockSelection(
  view: EditorView,
  positions: number[],
  anchor: number | null = positions[0] ?? null,
) {
  const normalized = normalizePositions(view.state.doc, positions);
  const nextAnchor =
    anchor !== null && normalized.includes(anchor)
      ? anchor
      : (normalized[0] ?? null);
  const prev = getBlockSelection(view.state);
  if (
    prev.anchor === nextAnchor &&
    prev.positions.length === normalized.length &&
    prev.positions.every((p, i) => p === normalized[i])
  ) {
    return;
  }
  const next: BlockSelectionState = {
    positions: normalized,
    anchor: nextAnchor,
  };
  const tr = view.state.tr
    .setMeta(blockSelectionKey, next)
    .setMeta(KEEP_BLOCK_SELECTION, true);
  // Place a collapsed selection at the first selected block (without scrolling)
  // so browser text highlight does not compete and focusing never jumps to top.
  if (normalized.length > 0) {
    tr.setSelection(TextSelection.near(view.state.doc.resolve(normalized[0])));
  }
  view.dispatch(tr);
}

export function clearBlockSelection(view: EditorView) {
  if (getSelectedBlockPositions(view.state).length === 0) return;
  view.dispatch(view.state.tr.setMeta(CLEAR_BLOCK_SELECTION, true));
}

/**
 * Right-click moves the caret to the clicked point first (unless it falls inside the current
 * selection or blocks are selected), so the editor menu's Format, Turn into and Columns act on
 * the block under the pointer instead of wherever the caret was before.
 */
export function moveSelectionToPoint(view: EditorView, x: number, y: number) {
  if (getSelectedBlockPositions(view.state).length > 0) return;
  const hit = view.posAtCoords({ left: x, top: y });
  if (!hit) return;
  const { from, to } = view.state.selection;
  if (hit.pos >= from && hit.pos <= to) return;
  const { doc } = view.state;
  const inside = hit.inside >= 0 ? doc.nodeAt(hit.inside) : null;
  const selection =
    inside?.isAtom && NodeSelection.isSelectable(inside)
      ? NodeSelection.create(doc, hit.inside)
      : TextSelection.near(doc.resolve(hit.pos));
  view.dispatch(view.state.tr.setSelection(selection));
}

export type SelectableBlock = {
  pos: number;
  node: PMNode;
  dom: HTMLElement;
  rect: DOMRect;
};

function collectListItems(
  view: EditorView,
  list: PMNode,
  listPos: number,
  out: SelectableBlock[],
) {
  list.forEach((item, offset) => {
    const itemPos = listPos + 1 + offset;
    const dom = view.nodeDOM(itemPos);
    if (dom instanceof HTMLElement) {
      out.push({
        pos: itemPos,
        node: item,
        dom,
        rect: dom.getBoundingClientRect(),
      });
    }
  });
}

function collectContainerBlocks(
  view: EditorView,
  parent: PMNode,
  startPos: number,
  out: SelectableBlock[],
) {
  parent.forEach((node, offset) => {
    const pos = startPos + offset;
    if (node.type.name === "columns") {
      node.forEach((col, colOffset) => {
        collectContainerBlocks(view, col, pos + 1 + colOffset + 1, out);
      });
      return;
    }
    if (LIST_TYPES.has(node.type.name)) {
      collectListItems(view, node, pos, out);
      return;
    }
    const dom = view.nodeDOM(pos);
    if (dom instanceof HTMLElement) {
      out.push({ pos, node, dom, rect: dom.getBoundingClientRect() });
    }
  });
}

/**
 * All selectable blocks in document order, matching the granularity of `blockAt`:
 * top-level blocks, blocks inside columns, and individual list items.
 */
export function collectSelectableBlocks(view: EditorView): SelectableBlock[] {
  const out: SelectableBlock[] = [];
  collectContainerBlocks(view, view.state.doc, 0, out);
  return out;
}

/** Toggles one block in/out of the selection (Cmd/Ctrl+Click on `⠿`). */
export function toggleBlockSelection(view: EditorView, pos: number) {
  const current = getBlockSelection(view.state);
  const exists = current.positions.includes(pos);
  const next = exists
    ? current.positions.filter((p) => p !== pos)
    : [...current.positions, pos];
  setBlockSelection(view, next, exists ? current.anchor : pos);
}

/**
 * Selects all selectable blocks across a range (Shift+Click on `⠿` or on a
 * block while blocks are already selected). When extending past an existing
 * selection (e.g. marquee-selected [B3, B4] then Shift+Click B1 or B5), keeps
 * the existing span intact instead of dropping the opposite end.
 */
export function selectBlockRange(
  view: EditorView,
  anchorPos: number,
  targetPos: number,
) {
  const all = collectSelectableBlocks(view);
  const current = getSelectedBlockPositions(view.state);
  let start = Math.min(anchorPos, targetPos);
  let end = Math.max(anchorPos, targetPos);
  if (current.length > 0) {
    const first = current[0];
    const last = current[current.length - 1];
    if (targetPos < first) {
      start = targetPos;
      end = last;
    } else if (targetPos > last) {
      start = first;
      end = targetPos;
    }
  }
  const inRange = all
    .filter((b) => b.pos >= start && b.pos <= end)
    .map((b) => b.pos);
  setBlockSelection(
    view,
    inRange.length > 0 ? inRange : [targetPos],
    anchorPos,
  );
}

/**
 * Computes deletion ranges for the given positions, expanding to the enclosing
 * list or column whenever all of its children are being removed.
 */
export function deletionRangesForBlocks(
  doc: PMNode,
  positions: number[],
): Array<{ from: number; to: number }> {
  const sorted = normalizePositions(doc, positions);
  const selectedSet = new Set(sorted);

  // Check lists where every child item is selected -> delete the whole list.
  const listReplacements = new Map<number, { from: number; to: number }>();
  const skipPositions = new Set<number>();

  for (const pos of sorted) {
    const node = doc.nodeAt(pos);
    if (!node || !LIST_ITEM_TYPES.has(node.type.name)) continue;
    const $pos = doc.resolve(pos);
    const listPos = $pos.before();
    if (listReplacements.has(listPos)) continue;
    const list = $pos.parent;
    let allSelected = true;
    list.forEach((_child, offset) => {
      if (!selectedSet.has(listPos + 1 + offset)) allSelected = false;
    });
    if (allSelected) {
      listReplacements.set(listPos, {
        from: listPos,
        to: listPos + list.nodeSize,
      });
      list.forEach((_child, offset) => {
        skipPositions.add(listPos + 1 + offset);
      });
    }
  }

  const rawRanges: Array<{ from: number; to: number }> = [];
  for (const pos of sorted) {
    if (skipPositions.has(pos)) continue;
    const node = doc.nodeAt(pos);
    if (!node) continue;
    rawRanges.push({ from: pos, to: pos + node.nodeSize });
  }
  for (const range of listReplacements.values()) {
    rawRanges.push(range);
  }

  // If every child of a column is covered by rawRanges, delete the column itself.
  const coveredStarts = new Set(rawRanges.map((r) => r.from));
  const columnReplacements = new Map<number, { from: number; to: number }>();
  const skipStarts = new Set<number>();

  for (const range of rawRanges) {
    const $from = doc.resolve(range.from);
    if ($from.parent.type.name !== "column") continue;
    const colPos = $from.before();
    if (columnReplacements.has(colPos)) continue;
    const col = $from.parent;
    let allCovered = true;
    col.forEach((_child, offset) => {
      if (!coveredStarts.has(colPos + 1 + offset)) allCovered = false;
    });
    if (allCovered) {
      columnReplacements.set(colPos, {
        from: colPos,
        to: colPos + col.nodeSize,
      });
      col.forEach((_child, offset) => {
        skipStarts.add(colPos + 1 + offset);
      });
    }
  }

  const finalRanges = rawRanges.filter((r) => !skipStarts.has(r.from));
  for (const range of columnReplacements.values()) {
    finalRanges.push(range);
  }

  finalRanges.sort((a, b) => a.from - b.from);
  // Merge adjacent/overlapping ranges.
  const merged: Array<{ from: number; to: number }> = [];
  for (const r of finalRanges) {
    const last = merged[merged.length - 1];
    if (last && r.from <= last.to) {
      last.to = Math.max(last.to, r.to);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

/** Deletes all selected blocks in one undoable transaction. */
export function deleteSelectedBlocks(view: EditorView): boolean {
  const positions = getSelectedBlockPositions(view.state);
  if (positions.length === 0) return false;
  const ranges = deletionRangesForBlocks(view.state.doc, positions);
  if (ranges.length === 0) return false;

  const tr = view.state.tr.setMeta(CLEAR_BLOCK_SELECTION, true);
  for (let i = ranges.length - 1; i >= 0; i -= 1) {
    tr.delete(ranges[i].from, ranges[i].to);
  }
  // If everything was deleted, ProseMirror keeps a valid doc; place cursor safely.
  const target = Math.min(ranges[0].from, tr.doc.content.size);
  tr.setSelection(TextSelection.near(tr.doc.resolve(target)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/**
 * Optional transform run on duplicated blocks right before inserting (e.g.
 * cloning `pageLink` nodes to fresh sub-page documents with new ids). Returning
 * `null` cancels the duplication.
 */
let duplicateNodeTransform: ((nodes: PMNode[]) => PMNode[] | null) | null =
  null;

export function registerDuplicateTransform(
  fn: ((nodes: PMNode[]) => PMNode[] | null) | null,
) {
  duplicateNodeTransform = fn;
}

/** Duplicates all selected blocks right after the last selected block in one transaction. */
export function duplicateSelectedBlocks(view: EditorView): boolean {
  const positions = getSelectedBlockPositions(view.state);
  if (positions.length === 0) return false;
  const { doc } = view.state;
  const lastPos = positions[positions.length - 1];
  const lastNode = doc.nodeAt(lastPos);
  if (!lastNode) return false;

  const lastInList = LIST_ITEM_TYPES.has(lastNode.type.name);
  const allInList = positions.every((pos) => {
    const n = doc.nodeAt(pos);
    return n !== null && LIST_ITEM_TYPES.has(n.type.name);
  });

  // Determine insertion point and nodes to insert.
  let insertAt = lastPos + lastNode.nodeSize;
  const copies: PMNode[] = [];

  if (lastInList && allInList) {
    // Insert list items right after the last selected list item, matching its item type.
    const targetType = lastNode.type;
    for (const pos of positions) {
      const node = doc.nodeAt(pos);
      if (!node) continue;
      copies.push(
        node.type === targetType
          ? node
          : targetType.create(
              targetType.name === "taskItem" ? { checked: false } : null,
              node.content,
            ),
      );
    }
  } else {
    // If last block is a list item, insert after its parent list so mixed blocks fit.
    if (lastInList) {
      const $last = doc.resolve(lastPos);
      insertAt = $last.after();
    }
    // Group consecutive list items from the same list into one list node.
    let i = 0;
    while (i < positions.length) {
      const node = doc.nodeAt(positions[i]);
      if (!node) {
        i += 1;
        continue;
      }
      if (LIST_ITEM_TYPES.has(node.type.name)) {
        const $p = doc.resolve(positions[i]);
        const list = $p.parent;
        const listPos = $p.before();
        const group: PMNode[] = [node];
        i += 1;
        while (i < positions.length) {
          const nextNode = doc.nodeAt(positions[i]);
          if (
            nextNode &&
            LIST_ITEM_TYPES.has(nextNode.type.name) &&
            doc.resolve(positions[i]).before() === listPos
          ) {
            group.push(nextNode);
            i += 1;
          } else {
            break;
          }
        }
        copies.push(list.type.create(list.attrs, group));
      } else {
        copies.push(node);
        i += 1;
      }
    }
  }

  if (copies.length === 0) return false;
  const finalCopies = duplicateNodeTransform
    ? duplicateNodeTransform(copies)
    : copies;
  if (!finalCopies || finalCopies.length === 0) return false;
  const tr = view.state.tr.insert(insertAt, finalCopies);
  // Select the newly inserted blocks.
  const newPositions: number[] = [];
  let cursor = insertAt;
  for (const copy of finalCopies) {
    if (LIST_TYPES.has(copy.type.name)) {
      copy.forEach((_item, offset) => {
        newPositions.push(cursor + 1 + offset);
      });
    } else {
      newPositions.push(cursor);
    }
    cursor += copy.nodeSize;
  }
  tr.setMeta(blockSelectionKey, {
    positions: newPositions,
    anchor: newPositions[0] ?? null,
  });
  tr.setMeta(KEEP_BLOCK_SELECTION, true);
  view.dispatch(tr.scrollIntoView());
  return true;
}

/** Collects formattable text-node ranges inside the selected blocks (skips code blocks). */
function textSpansInBlocks(
  doc: PMNode,
  positions: number[],
): Array<{ from: number; to: number; node: PMNode }> {
  const spans: Array<{ from: number; to: number; node: PMNode }> = [];
  for (const pos of positions) {
    const block = doc.nodeAt(pos);
    if (!block) continue;
    doc.nodesBetween(pos, pos + block.nodeSize, (node, nodePos) => {
      if (node.type.name === "codeBlock") return false;
      if (node.isText) {
        spans.push({ from: nodePos, to: nodePos + node.nodeSize, node });
      }
    });
  }
  return spans;
}

/** True when selected blocks contain text and every text span has the mark. */
export function blocksHaveMark(
  state: EditorState,
  markName: string,
  attrs?: Record<string, unknown>,
): boolean {
  const positions = getSelectedBlockPositions(state);
  if (positions.length === 0) return false;
  const markType = state.schema.marks[markName];
  if (!markType) return false;
  const spans = textSpansInBlocks(state.doc, positions);
  if (spans.length === 0) return false;
  return spans.every(({ node }) => {
    const found = markType.isInSet(node.marks);
    if (!found) return false;
    if (!attrs) return true;
    return Object.entries(attrs).every(([k, v]) => found.attrs[k] === v);
  });
}

/** Returns the common `textStyle` attribute value across selected blocks, if any. */
export function blocksTextStyleAttr(
  state: EditorState,
  attr: "color" | "font",
): string | undefined {
  const positions = getSelectedBlockPositions(state);
  if (positions.length === 0) return undefined;
  const markType = state.schema.marks.textStyle;
  if (!markType) return undefined;
  const spans = textSpansInBlocks(state.doc, positions);
  if (spans.length === 0) return undefined;
  const first = markType.isInSet(spans[0].node.marks)?.attrs[attr] as
    string | undefined;
  if (!first) return undefined;
  const allMatch = spans.every(
    ({ node }) => markType.isInSet(node.marks)?.attrs[attr] === first,
  );
  return allMatch ? first : undefined;
}

/** Returns the common `textAlign` across selected blocks (defaults to "left"). */
export function blocksTextAlign(state: EditorState): TextAlign {
  const positions = getSelectedBlockPositions(state);
  let seen: TextAlign | null = null;
  for (const pos of positions) {
    const block = state.doc.nodeAt(pos);
    if (!block) continue;
    state.doc.nodesBetween(pos, pos + block.nodeSize, (node) => {
      if (node.type.name === "paragraph" || node.type.name === "heading") {
        const align = (node.attrs.textAlign ?? "left") as TextAlign;
        if (seen === null) seen = align;
        else if (seen !== align) seen = "left";
      }
    });
  }
  return seen ?? "left";
}

/** Applies, removes, or toggles an inline mark across all selected blocks in one transaction. */
export function applyMarkToSelectedBlocks(
  editor: Editor,
  markName: string,
  attrs?: Record<string, unknown>,
  mode: "toggle" | "set" | "unset" = "toggle",
): boolean {
  const { state, view } = editor;
  const positions = getSelectedBlockPositions(state);
  if (positions.length === 0) return false;
  const markType: MarkType | undefined = state.schema.marks[markName];
  if (!markType) return false;

  const shouldRemove =
    mode === "unset" ||
    (mode === "toggle" && blocksHaveMark(state, markName, attrs));
  const tr = state.tr.setMeta(KEEP_BLOCK_SELECTION, true);
  const mark = shouldRemove ? null : markType.create(attrs ?? null);

  for (const pos of positions) {
    const block = state.doc.nodeAt(pos);
    if (!block) continue;
    const from = pos;
    const to = pos + block.nodeSize;
    if (shouldRemove) {
      tr.removeMark(from, to, markType);
    } else if (mark) {
      // Only add mark to textblocks that allow it (skips codeBlock, atom nodes).
      state.doc.nodesBetween(from, to, (node, nodePos) => {
        if (node.isTextblock && node.type.allowsMarkType(markType)) {
          tr.addMark(nodePos + 1, nodePos + node.nodeSize - 1, mark);
        }
      });
    }
  }

  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

/** Sets or clears a `textStyle` attribute (`color` or `font`) across all selected blocks. */
export function applyTextStyleToSelectedBlocks(
  editor: Editor,
  attr: "color" | "font",
  value: string | null,
): boolean {
  const { state, view } = editor;
  const positions = getSelectedBlockPositions(state);
  if (positions.length === 0) return false;
  const markType = state.schema.marks.textStyle;
  if (!markType) return false;

  const spans = textSpansInBlocks(state.doc, positions);
  const tr = state.tr.setMeta(KEEP_BLOCK_SELECTION, true);

  for (const { from, to, node } of spans) {
    const existing = markType.isInSet(node.marks);
    const nextAttrs: Record<string, unknown> = {
      ...(existing?.attrs ?? {}),
      [attr]: value,
    };
    const hasAny = Object.values(nextAttrs).some(
      (v) => v !== null && v !== undefined && v !== "",
    );
    tr.removeMark(from, to, markType);
    if (hasAny) {
      tr.addMark(from, to, markType.create(nextAttrs));
    }
  }

  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

/** Sets `textAlign` on every paragraph/heading inside the selected blocks. */
export function applyTextAlignToSelectedBlocks(
  editor: Editor,
  align: TextAlign,
): boolean {
  const { state, view } = editor;
  const positions = getSelectedBlockPositions(state);
  if (positions.length === 0) return false;

  const value = align === "left" ? null : align;
  const tr = state.tr.setMeta(KEEP_BLOCK_SELECTION, true);

  for (const pos of positions) {
    const block = state.doc.nodeAt(pos);
    if (!block) continue;
    state.doc.nodesBetween(pos, pos + block.nodeSize, (node, nodePos) => {
      if (node.type.name === "paragraph" || node.type.name === "heading") {
        if ((node.attrs.textAlign ?? null) !== value) {
          tr.setNodeMarkup(nodePos, undefined, {
            ...node.attrs,
            textAlign: value,
          });
        }
      }
    });
  }

  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

const NON_CONVERTIBLE = new Set(["table", "horizontalRule", "columns"]);

/**
 * Turns all selected convertible blocks into `type` in one undoable transaction.
 * Contiguous runs at the same parent level are converted together so lists,
 * quotes and callouts wrap the whole run cleanly.
 */
export function turnSelectedBlocksInto(
  editor: Editor,
  type: BlockType,
): boolean {
  const { state } = editor;
  const positions = getSelectedBlockPositions(state);
  if (positions.length === 0) return false;

  // Build convertible ranges, then merge contiguous ones that share the same parent.
  type Run = {
    from: number;
    to: number;
    firstPos: number;
    lastPos: number;
    isListItems: boolean;
    parentPos: number;
    blockEnd: number;
  };
  const runs: Run[] = [];
  for (const pos of positions) {
    const node = state.doc.nodeAt(pos);
    if (!node || node.isAtom || NON_CONVERTIBLE.has(node.type.name)) continue;
    const isItem = LIST_ITEM_TYPES.has(node.type.name);
    const rangeFrom = isItem && node.firstChild ? pos + 2 : pos + 1;
    const rangeTo = pos + node.nodeSize - 1;
    if (rangeFrom > rangeTo) continue;
    const $pos = state.doc.resolve(pos);
    const parentPos = $pos.depth > 0 ? $pos.before() : -1;
    const blockEnd = pos + node.nodeSize;
    const prev = runs[runs.length - 1];
    // Merge contiguous sibling blocks (same parent, no gap between them).
    if (
      prev &&
      prev.parentPos === parentPos &&
      prev.blockEnd === pos &&
      prev.isListItems === isItem
    ) {
      prev.to = rangeTo;
      prev.lastPos = pos;
      prev.blockEnd = blockEnd;
    } else {
      runs.push({
        from: rangeFrom,
        to: rangeTo,
        firstPos: pos,
        lastPos: pos,
        isListItems: isItem,
        parentPos,
        blockEnd,
      });
    }
  }

  if (runs.length === 0) return false;

  const listTarget = LIST_TYPE_FOR_BLOCK_ID[type.id];

  // Apply from bottom to top in a single chained transaction so earlier positions stay valid.
  let chain = editor.chain().focus();
  for (let i = runs.length - 1; i >= 0; i -= 1) {
    const run = runs[i];
    if (listTarget && run.isListItems) {
      chain = chain.command(({ tr, dispatch }) => {
        if (!dispatch) return true;
        return replaceListItemsRun(tr, run.firstPos, run.lastPos, listTarget);
      });
    } else {
      chain = chain
        .setTextSelection({ from: run.from, to: run.to })
        .clearNodes();
      chain = type.apply(chain);
    }
  }
  chain
    .command(({ tr }) => {
      tr.setMeta(CLEAR_BLOCK_SELECTION, true);
      return true;
    })
    .run();
  return true;
}

/** Finds all selectable block positions intersecting a text selection range. */
function blocksIntersectingSelection(view: EditorView): number[] {
  const { from, to } = view.state.selection;
  if (from === to) return [];
  const all = collectSelectableBlocks(view);
  return all
    .filter((b) => b.pos + b.node.nodeSize > from && b.pos < to)
    .map((b) => b.pos);
}

/**
 * Multi-block selection (D84): stores selected block positions in a ProseMirror
 * plugin, draws `.block-selected` decorations, and handles keyboard actions
 * (Escape, Backspace/Delete, Mod+B/I/U/D) for the selected group.
 */
export const BlockSelection = Extension.create({
  name: "blockSelection",

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin<BlockSelectionState>({
        key: blockSelectionKey,
        state: {
          init: () => EMPTY_SELECTION,
          apply(tr: Transaction, prev, _oldState, newState) {
            if (tr.getMeta(CLEAR_BLOCK_SELECTION)) return EMPTY_SELECTION;
            const explicit = tr.getMeta(blockSelectionKey) as
              BlockSelectionState | undefined;
            if (explicit) {
              return {
                positions: normalizePositions(newState.doc, explicit.positions),
                anchor: explicit.anchor,
              };
            }
            if (prev.positions.length === 0) return prev;
            if (tr.docChanged) {
              const mapped: number[] = [];
              for (const pos of prev.positions) {
                const res = tr.mapping.mapResult(pos);
                if (!res.deleted) mapped.push(res.pos);
              }
              const positions = normalizePositions(newState.doc, mapped);
              if (positions.length === 0) return EMPTY_SELECTION;
              const anchorRes =
                prev.anchor !== null ? tr.mapping.mapResult(prev.anchor) : null;
              const anchor =
                anchorRes &&
                !anchorRes.deleted &&
                positions.includes(anchorRes.pos)
                  ? anchorRes.pos
                  : positions[0];
              return { positions, anchor };
            }
            if (
              tr.selectionSet &&
              !tr.getMeta(KEEP_BLOCK_SELECTION) &&
              !preservingBlockFocus
            ) {
              return EMPTY_SELECTION;
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            const { positions } = getBlockSelection(state);
            if (positions.length === 0) return DecorationSet.empty;
            const decorations: Decoration[] = [];
            for (const pos of positions) {
              const node = state.doc.nodeAt(pos);
              if (!node) continue;
              decorations.push(
                Decoration.node(pos, pos + node.nodeSize, {
                  class: "block-selected",
                }),
              );
            }
            return DecorationSet.create(state.doc, decorations);
          },
          handleDOMEvents: {
            mousedown(view, event) {
              const current = getBlockSelection(view.state);
              if (current.positions.length === 0) {
                return false;
              }
              // Right-click (or macOS Ctrl+click context menu): keep the block
              // selection intact so the context menu acts on the selected blocks.
              const isMacCtrlClick =
                event.button === 0 &&
                event.ctrlKey &&
                !event.metaKey &&
                /mac/i.test(navigator.platform);
              if (event.button === 2 || isMacCtrlClick) {
                event.preventDefault();
                return false;
              }
              if (
                event.button === 0 &&
                event.target instanceof Node &&
                view.dom.contains(event.target)
              ) {
                // Shift+Click or Mod+Click directly on a block while blocks are
                // selected extends/toggles the block selection instead of clearing it.
                if (event.shiftKey) {
                  const hit = blockAt(view, event.clientX, event.clientY, true);
                  if (hit) {
                    event.preventDefault();
                    selectBlockRange(view, current.anchor ?? hit.pos, hit.pos);
                    focusEditorKeepingBlockSelection(view);
                    return true;
                  }
                }
                if (event.metaKey || event.ctrlKey) {
                  const hit = blockAt(view, event.clientX, event.clientY, true);
                  if (hit) {
                    event.preventDefault();
                    toggleBlockSelection(view, hit.pos);
                    focusEditorKeepingBlockSelection(view);
                    return true;
                  }
                }
                // Plain left-click inside editor text clears block selection.
                clearBlockSelection(view);
              }
              return false;
            },
            copy(view, event) {
              const slice = selectedBlocksSlice(view.state);
              if (!slice || !event.clipboardData) return false;
              const { dom, text } = view.serializeForClipboard(slice);
              event.clipboardData.clearData();
              event.clipboardData.setData("text/html", dom.innerHTML);
              event.clipboardData.setData("text/plain", text);
              event.preventDefault();
              return true;
            },
            cut(view, event) {
              if (!view.editable) return false;
              const slice = selectedBlocksSlice(view.state);
              if (!slice || !event.clipboardData) return false;
              const { dom, text } = view.serializeForClipboard(slice);
              event.clipboardData.clearData();
              event.clipboardData.setData("text/html", dom.innerHTML);
              event.clipboardData.setData("text/plain", text);
              event.preventDefault();
              deleteSelectedBlocks(view);
              return true;
            },
          },
          handleKeyDown(view, event) {
            const positions = getSelectedBlockPositions(view.state);

            if (event.key === "Escape") {
              if (positions.length > 0) {
                event.preventDefault();
                clearBlockSelection(view);
                return true;
              }
              // From a multi-block text selection, Escape promotes it to block selection.
              if (!view.state.selection.empty) {
                const blocks = blocksIntersectingSelection(view);
                if (blocks.length >= 2) {
                  event.preventDefault();
                  setBlockSelection(view, blocks);
                  return true;
                }
              }
              return false;
            }

            if (positions.length === 0 || !view.editable) return false;

            if (event.key === "Backspace" || event.key === "Delete") {
              event.preventDefault();
              return deleteSelectedBlocks(view);
            }

            const mod = event.metaKey || event.ctrlKey;
            if (mod && !event.altKey) {
              const code = event.code;
              if (code === "KeyB" && !event.shiftKey) {
                event.preventDefault();
                return applyMarkToSelectedBlocks(editor, "bold");
              }
              if (code === "KeyI" && !event.shiftKey) {
                event.preventDefault();
                return applyMarkToSelectedBlocks(editor, "italic");
              }
              if (code === "KeyU" && !event.shiftKey) {
                event.preventDefault();
                return applyMarkToSelectedBlocks(editor, "underline");
              }
              if (code === "KeyD" && !event.shiftKey) {
                event.preventDefault();
                return duplicateSelectedBlocks(view);
              }
            }

            return false;
          },
        },
      }),
    ];
  },
});
