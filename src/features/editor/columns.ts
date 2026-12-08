import { createBlockMarkdownSpec, Extension, Node } from "@tiptap/core";
import type { Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    columns: {
      /** Inserts 2 or 3 empty columns at the top-level block of the cursor (D66). */
      insertColumns: (count: number) => ReturnType;
      /** Puts the top-level block at `pos` and the block after it side by side (D66). */
      setSideBySide: (pos: number) => ReturnType;
    };
  }
}

export const MAX_COLUMNS = 4;

const columnsSpec = createBlockMarkdownSpec({
  nodeName: "columns",
  content: "block",
});
const columnSpec = createBlockMarkdownSpec({
  nodeName: "column",
  content: "block",
});

/**
 * Columns (D66): 2–4 equal columns side by side, each holding any blocks
 * (images, text, lists). Markdown: `:::columns` with a `:::column` … `:::` for
 * each column. Below 640px the columns stack. When only one column is left
 * (Backspace at the start of a column joins it to the one before), its blocks
 * go back to the page.
 */
export const Columns = Node.create({
  name: "columns",
  group: "block",
  content: "column+",
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-type="columns"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      { ...HTMLAttributes, "data-type": "columns", class: "columns" },
      0,
    ];
  },

  markdownTokenizer: columnsSpec.markdownTokenizer,
  parseMarkdown: columnsSpec.parseMarkdown,
  renderMarkdown: (node, helpers) => columnsSpec.renderMarkdown(node, helpers),

  addCommands() {
    return {
      insertColumns:
        (count) =>
        ({ state, tr, dispatch }) => {
          const { schema } = state;
          const n = Math.min(MAX_COLUMNS, Math.max(2, Math.round(count)));
          const columns = this.type.create(
            null,
            Array.from({ length: n }, () =>
              schema.nodes.column.create(null, schema.nodes.paragraph.create()),
            ),
          );
          const { $from } = state.selection;
          if ($from.depth < 1) return false;
          const top = $from.node(1);
          const start = $from.before(1);
          // An empty top-level line (after `/columns`) is replaced; otherwise insert after the block.
          const replace = top.isTextblock && top.content.size === 0;
          const at = replace ? start : $from.after(1);
          if (dispatch) {
            if (replace) tr.replaceWith(start, start + top.nodeSize, columns);
            else tr.insert(at, columns);
            ensureLineAfter(tr.doc, at + columns.nodeSize, tr);
            // Cursor in the first column's paragraph: columns, column, paragraph.
            tr.setSelection(TextSelection.create(tr.doc, at + 3));
            tr.scrollIntoView();
          }
          return true;
        },
      setSideBySide:
        (pos) =>
        ({ state, tr, dispatch }) => {
          const { schema } = state;
          const $pos = state.doc.resolve(pos);
          if ($pos.depth !== 0) return false;
          const node = state.doc.nodeAt(pos);
          if (!node || node.type === this.type) return false;
          const index = $pos.index(0);
          const next =
            index + 1 < state.doc.childCount
              ? state.doc.child(index + 1)
              : null;
          const partner =
            next && next.type !== this.type
              ? next
              : schema.nodes.paragraph.create();
          const end =
            pos + node.nodeSize + (partner === next ? partner.nodeSize : 0);
          const columns = this.type.create(null, [
            schema.nodes.column.create(null, node),
            schema.nodes.column.create(null, partner),
          ]);
          if (dispatch) {
            tr.replaceWith(pos, end, columns);
            ensureLineAfter(tr.doc, pos + columns.nodeSize, tr);
            // Cursor at the start of the second column.
            const second = pos + 1 + columns.child(0).nodeSize + 1;
            tr.setSelection(TextSelection.near(tr.doc.resolve(second)));
            tr.scrollIntoView();
          }
          return true;
        },
    };
  },
});

export const Column = Node.create({
  name: "column",
  content: "block+",
  // Only inside `columns`; not in the "block" group.

  parseHTML() {
    return [{ tag: 'div[data-type="column"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      { ...HTMLAttributes, "data-type": "column", class: "column" },
      0,
    ];
  },

  markdownTokenizer: columnSpec.markdownTokenizer,
  parseMarkdown: columnSpec.parseMarkdown,
  renderMarkdown: (node, helpers) => columnSpec.renderMarkdown(node, helpers),
});

/** Columns as the last block: add an empty line after it so typing can continue below. */
function ensureLineAfter(doc: PMNode, pos: number, tr: Transaction) {
  if (pos >= doc.content.size) {
    tr.insert(pos, doc.type.schema.nodes.paragraph.create());
  }
}

const normalizeKey = new PluginKey("columnsNormalize");

/**
 * Keeps columns sensible after edits: columns with one column left become
 * that column's blocks again (D66).
 */
export const ColumnsNormalize = Extension.create({
  name: "columnsNormalize",
  // Before the core Backspace/Delete, which would delete the selected node.
  priority: 1000,

  addKeyboardShortcuts() {
    // Deleting the only block of a column (a selected image) leaves an empty
    // line there; otherwise the column itself would go (D66).
    const keepColumn = () => {
      const { state, view } = this.editor;
      const { selection } = state;
      if (!(selection instanceof NodeSelection)) return false;
      const { $from } = selection;
      if (
        $from.parent.type.name !== "column" ||
        $from.parent.childCount !== 1
      ) {
        return false;
      }
      const tr = state.tr.replaceWith(
        selection.from,
        selection.to,
        state.schema.nodes.paragraph.create(),
      );
      tr.setSelection(TextSelection.create(tr.doc, selection.from + 1));
      view.dispatch(tr.scrollIntoView());
      return true;
    };
    return { Backspace: keepColumn, Delete: keepColumn };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: normalizeKey,
        appendTransaction(transactions, _old, state) {
          if (!transactions.some((t) => t.docChanged)) return null;
          const single: { pos: number; node: PMNode }[] = [];
          state.doc.descendants((node, pos) => {
            if (node.type.name !== "columns") return true;
            if (node.childCount === 1) single.push({ pos, node });
            return true;
          });
          if (!single.length) return null;
          const tr = state.tr;
          // Last first, so earlier positions stay valid.
          for (const { pos, node } of single.reverse()) {
            tr.replaceWith(pos, pos + node.nodeSize, node.child(0).content);
          }
          return tr;
        },
      }),
    ];
  },
});

export const COLUMN_COUNTS = [1, 2, 3, 4] as const;
export type ColumnCount = (typeof COLUMN_COUNTS)[number];

const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);
const LIST_ITEM_TYPES = new Set(["listItem", "taskItem"]);

export type ColumnsTarget =
  | { kind: "columns"; pos: number; currentCount: number }
  | { kind: "single"; pos: number; currentCount: 1 }
  | {
      kind: "blocks";
      from: number;
      to: number;
      before: PMNode[];
      units: PMNode[];
      after: PMNode[];
      hasColumns: boolean;
      currentCount: number | null;
    };

function topLevelOf(doc: PMNode, pos: number) {
  if (pos < 0 || pos >= doc.content.size) return null;
  const $pos = doc.resolve(pos);
  if ($pos.depth === 0) {
    const node = doc.nodeAt(pos);
    return node ? { index: $pos.index(0), pos, node } : null;
  }
  return { index: $pos.index(0), pos: $pos.before(1), node: $pos.node(1) };
}

function isContiguous(indices: number[]): boolean {
  for (let i = 1; i < indices.length; i += 1) {
    if (indices[i] !== indices[i - 1] + 1) return false;
  }
  return true;
}

function selectedListItemIndices(
  doc: PMNode,
  list: PMNode,
  positions: number[],
): number[] | null {
  const indices: number[] = [];
  for (const pos of positions) {
    const node = doc.nodeAt(pos);
    if (!node) continue;
    if (node === list) {
      return Array.from({ length: list.childCount }, (_, i) => i);
    }
    const $pos = doc.resolve(pos);
    if ($pos.depth === 1 && LIST_ITEM_TYPES.has(node.type.name)) {
      indices.push($pos.index(1));
    }
  }
  const unique = Array.from(new Set(indices)).sort((a, b) => a - b);
  if (unique.length === 0 || !isContiguous(unique)) return null;
  return unique;
}

function listChildren(list: PMNode): PMNode[] {
  const items: PMNode[] = [];
  list.forEach((child) => items.push(child));
  return items;
}

function mergeAdjacentLists(nodes: PMNode[]): PMNode[] {
  const result: PMNode[] = [];
  for (const node of nodes) {
    const prev = result[result.length - 1];
    if (prev && LIST_TYPES.has(node.type.name) && prev.type === node.type) {
      result[result.length - 1] = prev.type.create(
        prev.attrs,
        prev.content.append(node.content),
      );
    } else {
      result.push(node);
    }
  }
  return result;
}

/**
 * Resolves what the Columns menu acts on: the current multi-block selection (if
 * contiguous), an enclosing `columns` block, or the current top-level block.
 */
export function resolveColumnsTarget(
  state: EditorState,
  selectedPositions: number[] = [],
): ColumnsTarget | null {
  const { doc } = state;

  if (selectedPositions.length > 0) {
    const byTop = new Map<
      number,
      { pos: number; node: PMNode; positions: number[] }
    >();
    for (const pos of selectedPositions) {
      const top = topLevelOf(doc, pos);
      if (!top) continue;
      const group = byTop.get(top.index);
      if (group) group.positions.push(pos);
      else
        byTop.set(top.index, {
          pos: top.pos,
          node: top.node,
          positions: [pos],
        });
    }
    const topIndices = Array.from(byTop.keys()).sort((a, b) => a - b);
    if (topIndices.length === 0 || !isContiguous(topIndices)) return null;

    if (topIndices.length === 1) {
      const only = byTop.get(topIndices[0])!;
      if (only.node.type.name === "columns") {
        return {
          kind: "columns",
          pos: only.pos,
          currentCount: only.node.childCount,
        };
      }
      if (LIST_TYPES.has(only.node.type.name)) {
        const itemIndices = selectedListItemIndices(
          doc,
          only.node,
          only.positions,
        );
        if (!itemIndices) return null;
        const items = listChildren(only.node);
        const first = itemIndices[0];
        const last = itemIndices[itemIndices.length - 1];
        const before =
          first > 0
            ? [only.node.type.create(only.node.attrs, items.slice(0, first))]
            : [];
        const units = items
          .slice(first, last + 1)
          .map((item) => only.node.type.create(only.node.attrs, [item]));
        const after =
          last + 1 < items.length
            ? [only.node.type.create(only.node.attrs, items.slice(last + 1))]
            : [];
        return {
          kind: "blocks",
          from: only.pos,
          to: only.pos + only.node.nodeSize,
          before,
          units,
          after,
          hasColumns: false,
          currentCount: 1,
        };
      }
      return { kind: "single", pos: only.pos, currentCount: 1 };
    }

    const firstIdx = topIndices[0];
    const lastIdx = topIndices[topIndices.length - 1];
    const firstEntry = byTop.get(firstIdx)!;
    const lastEntry = byTop.get(lastIdx)!;
    const before: PMNode[] = [];
    const units: PMNode[] = [];
    const after: PMNode[] = [];
    let hasColumns = false;

    for (const idx of topIndices) {
      const entry = byTop.get(idx)!;
      if (entry.node.type.name === "columns") {
        hasColumns = true;
        entry.node.forEach((col) => col.forEach((block) => units.push(block)));
      } else if (LIST_TYPES.has(entry.node.type.name)) {
        const itemIndices = selectedListItemIndices(
          doc,
          entry.node,
          entry.positions,
        );
        if (!itemIndices) return null;
        const items = listChildren(entry.node);
        const first = itemIndices[0];
        const last = itemIndices[itemIndices.length - 1];
        if (idx === firstIdx) {
          if (last !== items.length - 1) return null;
          if (first > 0) {
            before.push(
              entry.node.type.create(entry.node.attrs, items.slice(0, first)),
            );
          }
        } else if (idx === lastIdx) {
          if (first !== 0) return null;
          if (last + 1 < items.length) {
            after.push(
              entry.node.type.create(entry.node.attrs, items.slice(last + 1)),
            );
          }
        } else if (first !== 0 || last !== items.length - 1) {
          return null;
        }
        for (const item of items.slice(first, last + 1)) {
          units.push(entry.node.type.create(entry.node.attrs, [item]));
        }
      } else {
        units.push(entry.node);
      }
    }

    return {
      kind: "blocks",
      from: firstEntry.pos,
      to: lastEntry.pos + lastEntry.node.nodeSize,
      before,
      units,
      after,
      hasColumns,
      currentCount: hasColumns ? null : 1,
    };
  }

  const { $from } = state.selection;
  for (let depth = $from.depth; depth >= 1; depth -= 1) {
    const ancestor = $from.node(depth);
    if (ancestor.type.name === "columns") {
      return {
        kind: "columns",
        pos: $from.before(depth),
        currentCount: ancestor.childCount,
      };
    }
  }
  if ($from.depth >= 1) {
    return { kind: "single", pos: $from.before(1), currentCount: 1 };
  }
  // A selected top-level image or divider sits at depth 0.
  if (state.selection instanceof NodeSelection) {
    const { node, from } = state.selection;
    return node.type.name === "columns"
      ? { kind: "columns", pos: from, currentCount: node.childCount }
      : { kind: "single", pos: from, currentCount: 1 };
  }
  return null;
}

/**
 * Changes the resolved target to `count` columns (1 unwraps to normal blocks,
 * 2–4 creates or resizes columns without dropping content) in a single undo step.
 */
export function applyColumnCount(
  editor: Editor,
  count: ColumnCount,
  selectedPositions: number[] = [],
  targetOverride?: ColumnsTarget | null,
): boolean {
  if (!editor.isEditable || editor.isDestroyed) return false;
  const { state, view } = editor;
  const { schema } = state;
  const target =
    targetOverride ?? resolveColumnsTarget(state, selectedPositions);
  if (!target) return false;

  const emptyColumn = () =>
    schema.nodes.column.create(null, schema.nodes.paragraph.create());

  if (target.kind === "columns") {
    const columns = state.doc.nodeAt(target.pos);
    if (columns?.type.name !== "columns") return false;
    if (count === 1) {
      const blocks: PMNode[] = [];
      columns.forEach((col) => col.forEach((block) => blocks.push(block)));
      const tr = state.tr
        .replaceWith(target.pos, target.pos + columns.nodeSize, blocks)
        .setMeta("clearBlockSelection", true);
      tr.setSelection(TextSelection.near(tr.doc.resolve(target.pos)));
      view.dispatch(tr.scrollIntoView());
      view.focus();
      return true;
    }
    if (count === columns.childCount) return false;
    const nextCols: PMNode[] = [];
    if (count > columns.childCount) {
      columns.forEach((col) => nextCols.push(col));
      for (let i = columns.childCount; i < count; i += 1) {
        nextCols.push(emptyColumn());
      }
    } else {
      for (let i = 0; i < count - 1; i += 1) nextCols.push(columns.child(i));
      const merged: PMNode[] = [];
      for (let i = count - 1; i < columns.childCount; i += 1) {
        columns.child(i).forEach((block) => merged.push(block));
      }
      nextCols.push(schema.nodes.column.create(null, merged));
    }
    const nextColumns = schema.nodes.columns.create(columns.attrs, nextCols);
    const tr = state.tr
      .replaceWith(target.pos, target.pos + columns.nodeSize, nextColumns)
      .setMeta("clearBlockSelection", true);
    let cursorPos = target.pos + 2;
    if (count > columns.childCount) {
      let offset = target.pos + 1;
      for (let i = 0; i < columns.childCount; i += 1) {
        offset += nextColumns.child(i).nodeSize;
      }
      cursorPos = offset + 1;
    }
    tr.setSelection(TextSelection.near(tr.doc.resolve(cursorPos)));
    view.dispatch(tr.scrollIntoView());
    view.focus();
    return true;
  }

  if (target.kind === "single") {
    if (count === 1) return false;
    const node = state.doc.nodeAt(target.pos);
    if (!node || node.type.name === "columns") return false;
    const cols: PMNode[] = [schema.nodes.column.create(null, node)];
    for (let i = 1; i < count; i += 1) cols.push(emptyColumn());
    const columns = schema.nodes.columns.create(null, cols);
    const tr = state.tr
      .replaceWith(target.pos, target.pos + node.nodeSize, columns)
      .setMeta("clearBlockSelection", true);
    ensureLineAfter(tr.doc, target.pos + columns.nodeSize, tr);
    const second = target.pos + 1 + columns.child(0).nodeSize + 1;
    tr.setSelection(TextSelection.near(tr.doc.resolve(second)));
    view.dispatch(tr.scrollIntoView());
    view.focus();
    return true;
  }

  // target.kind === "blocks"
  if (count === 1) {
    if (!target.hasColumns) return false;
    const replacement = [
      ...target.before,
      ...mergeAdjacentLists(target.units),
      ...target.after,
    ];
    const tr = state.tr
      .replaceWith(target.from, target.to, replacement)
      .setMeta("clearBlockSelection", true);
    tr.setSelection(TextSelection.near(tr.doc.resolve(target.from)));
    view.dispatch(tr.scrollIntoView());
    view.focus();
    return true;
  }

  const buckets: PMNode[][] = [];
  let offset = 0;
  for (let col = 0; col < count; col += 1) {
    const remainingUnits = target.units.length - offset;
    const remainingCols = count - col;
    const take =
      remainingUnits > 0 ? Math.ceil(remainingUnits / remainingCols) : 0;
    const slice =
      take > 0
        ? mergeAdjacentLists(target.units.slice(offset, offset + take))
        : [schema.nodes.paragraph.create()];
    buckets.push(slice);
    offset += take;
  }
  const columns = schema.nodes.columns.create(
    null,
    buckets.map((blocks) => schema.nodes.column.create(null, blocks)),
  );
  const replacement = [...target.before, columns, ...target.after];
  const tr = state.tr
    .replaceWith(target.from, target.to, replacement)
    .setMeta("clearBlockSelection", true);
  const beforeSize = target.before.reduce((sum, n) => sum + n.nodeSize, 0);
  const columnsStart = target.from + beforeSize;
  if (target.after.length === 0) {
    ensureLineAfter(tr.doc, columnsStart + columns.nodeSize, tr);
  }
  tr.setSelection(TextSelection.near(tr.doc.resolve(columnsStart + 2)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}
