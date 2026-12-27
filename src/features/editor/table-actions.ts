import type { Node as PMNode } from "@tiptap/pm/model";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import {
  CellSelection,
  TableMap,
  mergeCells,
  removeColumn,
  removeRow,
  splitCell,
  type Rect,
} from "@tiptap/pm/tables";
import type { EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import type { ChainedCommands } from "@tiptap/core";
import { createTable } from "@tiptap/extension-table";
import type { CellColor } from "./table-cell-color";
import { columnWeights } from "./table-view";

/*
 * Table actions work on the table's grid (TableMap), not on row and cell
 * child indexes, so a merged cell (colspan / rowspan) never shifts a column
 * or row index. A row index is a grid row; a column index is a grid column.
 */

export type TableAlign = "left" | "center" | "right";

export type ActiveTableInfo = {
  tablePos: number;
  tableNode: PMNode;
  rowCount: number;
  colCount: number;
  rowIndex: number;
  colIndex: number;
};

/** The table node at `tablePos`, or null. */
function tableAt(doc: PMNode, tablePos: number): PMNode | null {
  const node = doc.nodeAt(tablePos);
  return node && node.type.name === "table" ? node : null;
}

/** Grid size of a table: rows and columns, counting merged cells by span. */
export function tableGridSize(tableNode: PMNode): {
  rowCount: number;
  colCount: number;
} {
  const map = TableMap.get(tableNode);
  return { rowCount: map.height, colCount: map.width };
}

/** Document position of the cell covering grid slot `(row, col)`. */
export function gridCellPos(
  tableNode: PMNode,
  tablePos: number,
  row: number,
  col: number,
): number | null {
  const map = TableMap.get(tableNode);
  if (row < 0 || row >= map.height || col < 0 || col >= map.width) return null;
  return tablePos + 1 + map.map[row * map.width + col];
}

const isHeaderCell = (cell: PMNode | null | undefined) =>
  cell?.type.name === "tableHeader";

/** True when every cell of the first row is a header cell. */
export function hasHeaderRow(tableNode: PMNode): boolean {
  const map = TableMap.get(tableNode);
  for (let c = 0; c < map.width; c += 1) {
    if (!isHeaderCell(tableNode.nodeAt(map.map[c]))) return false;
  }
  return map.width > 0;
}

/** True when every cell of the first column below the first row is a header cell. */
export function hasHeaderColumn(tableNode: PMNode): boolean {
  const map = TableMap.get(tableNode);
  if (map.height < 2) return false;
  for (let r = 1; r < map.height; r += 1) {
    if (!isHeaderCell(tableNode.nodeAt(map.map[r * map.width]))) return false;
  }
  return true;
}

/** First grid row that may move, be deleted or have rows inserted above it. */
export function firstBodyRow(tableNode: PMNode): number {
  return hasHeaderRow(tableNode) ? 1 : 0;
}

/**
 * Turns the header row on or off: the first row's cells become header or
 * body cells. A cell that is also in an on header column stays a header.
 */
export function toggleHeaderRow(view: EditorView, tablePos: number): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const map = TableMap.get(tableNode);
  const on = hasHeaderRow(tableNode);
  const keepFirst = on && hasHeaderColumn(tableNode);
  const { tableCell, tableHeader } = view.state.schema.nodes;
  const tr = view.state.tr;
  for (const offset of map.cellsInRect({
    left: 0,
    right: map.width,
    top: 0,
    bottom: 1,
  })) {
    const cell = tableNode.nodeAt(offset);
    if (!cell) continue;
    const header = on ? keepFirst && map.colCount(offset) === 0 : true;
    tr.setNodeMarkup(
      tablePos + 1 + offset,
      header ? tableHeader : tableCell,
      cell.attrs,
    );
  }
  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

/**
 * Turns the header column on or off: the first column's cells become header
 * or body cells. The first row's cell follows the header row instead.
 */
export function toggleHeaderColumn(
  view: EditorView,
  tablePos: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const map = TableMap.get(tableNode);
  if (map.height < 2) return false;
  const on = hasHeaderColumn(tableNode);
  const { tableCell, tableHeader } = view.state.schema.nodes;
  const tr = view.state.tr;
  for (const offset of map.cellsInRect({
    left: 0,
    right: 1,
    top: 1,
    bottom: map.height,
  })) {
    const cell = tableNode.nodeAt(offset);
    if (!cell || map.findCell(offset).top === 0) continue;
    tr.setNodeMarkup(
      tablePos + 1 + offset,
      on ? tableCell : tableHeader,
      cell.attrs,
    );
  }
  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

/** True when the selection is two or more cells that form a rectangle. */
export function canMergeCells(state: EditorState): boolean {
  return mergeCells(state);
}

/** True when the selection is one merged cell (or the caret is in one). */
export function canSplitCell(state: EditorState): boolean {
  return splitCell(state);
}

/**
 * Merges the selected cells into one; their text is kept, one block after
 * another. One Undo step.
 */
export function mergeSelectedCells(view: EditorView): boolean {
  const done = mergeCells(view.state, view.dispatch);
  if (done) view.focus();
  return done;
}

/** Splits the merged cell back into single empty cells. One Undo step. */
export function splitSelectedCell(view: EditorView): boolean {
  const done = splitCell(view.state, view.dispatch);
  if (done) view.focus();
  return done;
}

/** True when any column of the table has a width set by dragging its edge. */
export function hasColumnWidths(tableNode: PMNode): boolean {
  let found = false;
  tableNode.descendants((node) => {
    if (found) return false;
    const width = node.attrs.colwidth as number[] | null | undefined;
    if (Array.isArray(width) && width.some((w) => w > 0)) found = true;
    return node.type.name === "table" || node.type.name === "tableRow";
  });
  return found;
}

/** Writes `widths[col]` (CSS px) onto every cell of the table into `tr`. */
function writeColumnWidths(
  tr: Transaction,
  tableNode: PMNode,
  tablePos: number,
  widths: number[],
) {
  const map = TableMap.get(tableNode);
  const seen = new Set<number>();
  for (const offset of map.map) {
    if (seen.has(offset)) continue;
    seen.add(offset);
    const cell = tableNode.nodeAt(offset);
    if (!cell) continue;
    const { left, right } = map.findCell(offset);
    const colwidth = widths.slice(left, right).map((w) => Math.round(w));
    const old = cell.attrs.colwidth as number[] | null;
    if (old && old.join() === colwidth.join()) continue;
    tr.setNodeMarkup(tablePos + 1 + offset, undefined, {
      ...cell.attrs,
      colwidth,
    });
  }
}

/**
 * Sets every grid column's width (`widths[col]`, CSS px) on the cells, as a
 * column-edge drag would. One Undo step.
 */
export function setColumnWidths(
  view: EditorView,
  tablePos: number,
  widths: number[],
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  if (widths.length !== TableMap.get(tableNode).width) return false;
  const tr = view.state.tr;
  writeColumnWidths(tr, tableNode, tablePos, widths);
  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

/**
 * Turns Fit to page width on or off (D110). Turning it on first stores
 * `measured` (the columns as shown) for columns with no stored width, so the
 * fitted table keeps their proportions; turning it off leaves widths as they are.
 * One Undo step.
 */
export function toggleFitToWidth(
  view: EditorView,
  tablePos: number,
  measured: number[] | null,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const fit = !tableNode.attrs.fit;
  const tr = view.state.tr;
  const width = TableMap.get(tableNode).width;
  if (fit && measured && measured.length === width) {
    // Columns nobody sized take their measured width; sized ones keep theirs.
    const stored = columnWeights(tableNode, 0);
    if (stored.some((w) => w === 0)) {
      writeColumnWidths(
        tr,
        tableNode,
        tablePos,
        stored.map((w, i) => (w > 0 ? w : Math.max(1, measured[i]))),
      );
    }
  }
  tr.setNodeAttribute(tablePos, "fit", fit);
  view.dispatch(tr);
  return true;
}

/** Clears every dragged column width, so the table auto-fits again. One Undo step. */
export function resetColumnWidths(view: EditorView, tablePos: number): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const tr = view.state.tr;
  tableNode.forEach((row, rowOffset) => {
    row.forEach((cell, cellOffset) => {
      if (cell.attrs.colwidth != null) {
        tr.setNodeMarkup(tablePos + 1 + rowOffset + 1 + cellOffset, undefined, {
          ...cell.attrs,
          colwidth: null,
        });
      }
    });
  });
  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

/**
 * Sets the background color (or clears it with null) of the cells in `rect`
 * of the table at `tablePos`, or, without a rect, of the selected cells or
 * the cell with the caret. One Undo step.
 */
export function setCellColor(
  view: EditorView,
  tablePos: number,
  rect: Rect | null,
  color: CellColor | null,
): boolean {
  const { state } = view;
  const tableNode = tableAt(state.doc, tablePos);
  if (!tableNode) return false;
  const positions: number[] = [];
  if (rect) {
    const map = TableMap.get(tableNode);
    for (const offset of map.cellsInRect(rect)) {
      positions.push(tablePos + 1 + offset);
    }
  } else if (state.selection instanceof CellSelection) {
    const inTable = getTableInfoAtPos(
      state.doc,
      state.selection.$anchorCell.pos + 1,
    );
    if (inTable?.tablePos !== tablePos) return false;
    state.selection.forEachCell((_cell, pos) => positions.push(pos));
  } else {
    const info = getTableInfoAtPos(state.doc, state.selection.from);
    if (!info || info.tablePos !== tablePos) return false;
    const pos = gridCellPos(tableNode, tablePos, info.rowIndex, info.colIndex);
    if (pos !== null) positions.push(pos);
  }
  const tr = state.tr;
  for (const pos of positions) {
    const cell = tr.doc.nodeAt(pos);
    if (cell && (cell.attrs.background ?? null) !== color) {
      tr.setNodeMarkup(pos, undefined, { ...cell.attrs, background: color });
    }
  }
  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

/**
 * Finds the table containing `pos` (or starting at `pos`) and the grid
 * row/column of the cell at `pos` (its top-left slot when merged). Null when
 * `pos` is not inside a table.
 */
export function getTableInfoAtPos(
  doc: PMNode,
  pos: number,
): ActiveTableInfo | null {
  if (pos < 0 || pos > doc.content.size) return null;
  const $pos = doc.resolve(pos);
  let tableDepth = -1;
  let cellDepth = -1;
  for (let d = $pos.depth; d >= 1; d -= 1) {
    const name = $pos.node(d).type.name;
    if (cellDepth === -1 && (name === "tableCell" || name === "tableHeader")) {
      cellDepth = d;
    } else if (name === "table") {
      tableDepth = d;
      break;
    }
  }
  if (tableDepth === -1) return null;
  const tablePos = $pos.before(tableDepth);
  const tableNode = $pos.node(tableDepth);
  const map = TableMap.get(tableNode);
  if (map.height === 0 || map.width === 0) return null;
  let rowIndex = 0;
  let colIndex = 0;
  // A cell directly inside this table's rows (not one in a nested table).
  if (cellDepth === tableDepth + 2) {
    const rect = map.findCell($pos.before(cellDepth) - (tablePos + 1));
    rowIndex = rect.top;
    colIndex = rect.left;
  }
  return {
    tablePos,
    tableNode,
    rowCount: map.height,
    colCount: map.width,
    rowIndex,
    colIndex,
  };
}

/** Reads the GFM column alignment (`left` / `center` / `right`) for `colIndex`. */
export function getColumnAlign(
  tableNode: PMNode,
  colIndex: number,
): TableAlign {
  const map = TableMap.get(tableNode);
  if (colIndex < 0 || colIndex >= map.width) return "left";
  for (let r = 0; r < map.height; r += 1) {
    const cell = tableNode.nodeAt(map.map[r * map.width + colIndex]);
    const align = cell?.attrs.align as string | null | undefined;
    if (align === "left" || align === "center" || align === "right") {
      return align;
    }
  }
  return "left";
}

/**
 * Sets column alignment on every cell in `colIndex` in one transaction.
 * Stored on `cell.attrs.align` so `@tiptap/extension-table` writes
 * `:---` / `:---:` / `---:` in Export Markdown. A merged cell that starts in
 * an earlier column keeps its own alignment.
 */
export function setColumnAlign(
  view: EditorView,
  tablePos: number,
  colIndex: number,
  align: TableAlign,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const map = TableMap.get(tableNode);
  if (colIndex < 0 || colIndex >= map.width) return false;
  const value = align === "left" ? null : align;
  const tr = view.state.tr;
  const cells = map.cellsInRect({
    left: colIndex,
    right: colIndex + 1,
    top: 0,
    bottom: map.height,
  });
  for (const offset of cells) {
    const cell = tableNode.nodeAt(offset);
    if (!cell) continue;
    const cellPos = tablePos + 1 + offset;
    if ((cell.attrs.align ?? null) !== value) {
      tr.setNodeMarkup(cellPos, undefined, { ...cell.attrs, align: value });
    }
    // Clear any inner paragraph/heading textAlign so column align wins cleanly.
    cell.descendants((child, childOffset) => {
      if (
        (child.type.name === "paragraph" || child.type.name === "heading") &&
        child.attrs.textAlign
      ) {
        tr.setNodeMarkup(cellPos + 1 + childOffset, undefined, {
          ...child.attrs,
          textAlign: null,
        });
      }
    });
  }

  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

/** Selects all cells in grid row `rowIndex` using ProseMirror's `CellSelection`. */
export function selectTableRow(
  view: EditorView,
  tablePos: number,
  rowIndex: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const { colCount } = tableGridSize(tableNode);
  const first = gridCellPos(tableNode, tablePos, rowIndex, 0);
  const last = gridCellPos(tableNode, tablePos, rowIndex, colCount - 1);
  if (first === null || last === null) return false;
  const { doc } = view.state;
  const selection = CellSelection.rowSelection(
    doc.resolve(first),
    doc.resolve(last),
  );
  view.dispatch(view.state.tr.setSelection(selection));
  return true;
}

/** Selects all cells in grid column `colIndex` using ProseMirror's `CellSelection`. */
export function selectTableColumn(
  view: EditorView,
  tablePos: number,
  colIndex: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const { rowCount } = tableGridSize(tableNode);
  const first = gridCellPos(tableNode, tablePos, 0, colIndex);
  const last = gridCellPos(tableNode, tablePos, rowCount - 1, colIndex);
  if (first === null || last === null) return false;
  const { doc } = view.state;
  const selection = CellSelection.colSelection(
    doc.resolve(first),
    doc.resolve(last),
  );
  view.dispatch(view.state.tr.setSelection(selection));
  return true;
}

/** Puts the caret in the cell at grid `(row, col)` of the table at `tablePos` in `tr`. */
function caretInCell(
  tr: Transaction,
  tablePos: number,
  row: number,
  col: number,
) {
  const table = tableAt(tr.doc, tablePos);
  if (!table) return;
  const pos = gridCellPos(table, tablePos, row, col);
  if (pos !== null) {
    tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
  }
}

/** Builds a new empty cell (header or body) with the column's alignment. */
function emptyCell(
  view: EditorView,
  isHeader: boolean,
  align: TableAlign,
): PMNode {
  const { schema } = view.state;
  const type = isHeader ? schema.nodes.tableHeader : schema.nodes.tableCell;
  const attrs = align === "left" ? null : { align };
  return type.create(attrs, schema.nodes.paragraph.create());
}

/**
 * Inserts a row at grid row `at`. A merged cell that crosses the new row
 * grows by one row; every other column gets the cell `make(col)` returns
 * (with the number of columns it covers).
 */
function insertRowWith(
  view: EditorView,
  tablePos: number,
  tableNode: PMNode,
  at: number,
  make: (col: number) => { cell: PMNode; span: number },
): Transaction {
  const map = TableMap.get(tableNode);
  const tableStart = tablePos + 1;
  const tr = view.state.tr;
  const cells: PMNode[] = [];
  for (let col = 0; col < map.width; col += 1) {
    const index = at * map.width + col;
    if (
      at > 0 &&
      at < map.height &&
      map.map[index] === map.map[index - map.width]
    ) {
      const offset = map.map[index];
      const attrs = tableNode.nodeAt(offset)!.attrs;
      tr.setNodeMarkup(tableStart + offset, null, {
        ...attrs,
        rowspan: attrs.rowspan + 1,
      });
      col += attrs.colspan - 1;
    } else {
      const { cell, span } = make(col);
      cells.push(cell);
      col += span - 1;
    }
  }
  let rowPos = tableStart;
  for (let r = 0; r < at; r += 1) rowPos += tableNode.child(r).nodeSize;
  tr.insert(rowPos, view.state.schema.nodes.tableRow.create(null, cells));
  return tr;
}

/**
 * Inserts a column at grid column `at`. A merged cell that crosses the new
 * column grows by one column; every other row gets the cell `make(row)`
 * returns (with the number of rows it covers).
 */
function insertColumnWith(
  view: EditorView,
  tablePos: number,
  tableNode: PMNode,
  at: number,
  make: (row: number) => { cell: PMNode; span: number },
): Transaction {
  const map = TableMap.get(tableNode);
  const tableStart = tablePos + 1;
  const tr = view.state.tr;
  for (let row = 0; row < map.height; row += 1) {
    const index = row * map.width + at;
    if (at > 0 && at < map.width && map.map[index] === map.map[index - 1]) {
      const offset = map.map[index];
      const attrs = tableNode.nodeAt(offset)!.attrs;
      const colwidth = Array.isArray(attrs.colwidth)
        ? [...(attrs.colwidth as number[])]
        : null;
      colwidth?.splice(at - map.colCount(offset), 0, 0);
      tr.setNodeMarkup(tr.mapping.map(tableStart + offset), null, {
        ...attrs,
        colspan: attrs.colspan + 1,
        colwidth,
      });
      row += attrs.rowspan - 1;
    } else {
      const { cell, span } = make(row);
      const pos = map.positionAt(row, at, tableNode);
      tr.insert(tr.mapping.map(tableStart + pos), cell);
      row += span - 1;
    }
  }
  return tr;
}

/** Inserts an empty body row at grid row `index` (never above the header row). */
export function insertRowAt(
  view: EditorView,
  tablePos: number,
  index: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const { rowCount, colCount } = tableGridSize(tableNode);
  if (colCount === 0) return false;
  const at = Math.max(firstBodyRow(tableNode), Math.min(index, rowCount));
  const headerColumn = hasHeaderColumn(tableNode);
  const tr = insertRowWith(view, tablePos, tableNode, at, (col) => ({
    cell: emptyCell(
      view,
      headerColumn && col === 0,
      getColumnAlign(tableNode, col),
    ),
    span: 1,
  }));
  caretInCell(tr, tablePos, at, 0);
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/**
 * Duplicates grid row `rowIndex` right below it. Duplicating the header row
 * makes body cells (header column cells stay headers), so the table keeps a
 * single header row. A
 * merged cell that reaches below the row grows instead of being copied.
 */
export function duplicateRowAt(
  view: EditorView,
  tablePos: number,
  rowIndex: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const map = TableMap.get(tableNode);
  if (rowIndex < 0 || rowIndex >= map.height) return false;
  const { tableCell, tableHeader } = view.state.schema.nodes;
  const fromHeaderRow = rowIndex === 0 && hasHeaderRow(tableNode);
  const headerColumn = hasHeaderColumn(tableNode);
  const tr = insertRowWith(view, tablePos, tableNode, rowIndex + 1, (col) => {
    const source = tableNode.nodeAt(map.map[rowIndex * map.width + col])!;
    const type = !fromHeaderRow
      ? source.type
      : headerColumn && col === 0
        ? tableHeader
        : tableCell;
    const attrs = { ...source.attrs, rowspan: 1 };
    return {
      cell: type.create(attrs, source.content),
      span: source.attrs.colspan as number,
    };
  });
  caretInCell(tr, tablePos, rowIndex + 1, 0);
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** Deletes body grid row `rowIndex`. The header row and the last row stay. */
export function deleteRowAt(
  view: EditorView,
  tablePos: number,
  rowIndex: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const map = TableMap.get(tableNode);
  if (rowIndex < firstBodyRow(tableNode) || rowIndex >= map.height) {
    return false;
  }
  if (map.height <= 1) return false;
  const tr = view.state.tr;
  removeRow(
    tr,
    {
      map,
      table: tableNode,
      tableStart: tablePos + 1,
      left: 0,
      right: map.width,
      top: rowIndex,
      bottom: rowIndex + 1,
    },
    rowIndex,
  );
  caretInCell(tr, tablePos, Math.min(rowIndex, map.height - 2), 0);
  view.dispatch(tr);
  view.focus();
  return true;
}

/** True when no merged cell spans more than one row, so whole rows can move. */
export function canMoveRows(tableNode: PMNode): boolean {
  let ok = true;
  tableNode.forEach((row) =>
    row.forEach((cell) => {
      if ((cell.attrs.rowspan as number) > 1) ok = false;
    }),
  );
  return ok;
}

/** True when the table has no merged cells, so columns can move. */
export function canMoveColumns(tableNode: PMNode): boolean {
  let ok = true;
  tableNode.forEach((row) =>
    row.forEach((cell) => {
      if (
        (cell.attrs.rowspan as number) > 1 ||
        (cell.attrs.colspan as number) > 1
      ) {
        ok = false;
      }
    }),
  );
  return ok;
}

/** Moves body row `fromIndex` to `toIndex` (both below any header row) in one Undo step. */
export function moveRow(
  view: EditorView,
  tablePos: number,
  fromIndex: number,
  toIndex: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode || !canMoveRows(tableNode)) return false;
  const rowCount = tableNode.childCount;
  const first = firstBodyRow(tableNode);
  if (fromIndex < first || fromIndex >= rowCount) return false;
  const clampedTo = Math.max(first, Math.min(toIndex, rowCount - 1));
  if (fromIndex === clampedTo) return false;

  const rows: PMNode[] = [];
  tableNode.forEach((row) => rows.push(row));
  const [moved] = rows.splice(fromIndex, 1);
  rows.splice(clampedTo, 0, moved);

  const nextTable = tableNode.type.create(tableNode.attrs, rows);
  const tr = view.state.tr.replaceWith(
    tablePos,
    tablePos + tableNode.nodeSize,
    nextTable,
  );
  caretInCell(tr, tablePos, clampedTo, 0);
  view.dispatch(tr.scrollIntoView());
  return true;
}

export type SortDirection = "asc" | "desc";

const collator = new Intl.Collator(["th", "en"], {
  numeric: true,
  sensitivity: "base",
});

/** A number when the whole text reads as one (1,234 · -5 · 12.5% · ฿30), else null. */
function sortNumber(text: string): number | null {
  const clean = text.replace(/[,\s%฿$€£¥]/g, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  return Number(clean);
}

/** True when the table's body rows can be sorted (2+ body rows, no cell spanning rows). */
export function canSortRows(tableNode: PMNode): boolean {
  const { rowCount } = tableGridSize(tableNode);
  return rowCount - firstBodyRow(tableNode) > 1 && canMoveRows(tableNode);
}

/**
 * Sorts the body rows by the text of grid column `colIndex`, in one Undo
 * step; the header row stays on top. Numbers sort as numbers, text in Thai
 * and English order, empty cells last either way; equal rows keep their order.
 */
export function sortRowsByColumn(
  view: EditorView,
  tablePos: number,
  colIndex: number,
  direction: SortDirection,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode || !canSortRows(tableNode)) return false;
  const map = TableMap.get(tableNode);
  if (colIndex < 0 || colIndex >= map.width) return false;
  const first = firstBodyRow(tableNode);
  const sign = direction === "asc" ? 1 : -1;

  const rows: PMNode[] = [];
  tableNode.forEach((row) => rows.push(row));
  const body = rows.slice(first).map((row, i) => {
    const r = first + i;
    const text = (
      tableNode.nodeAt(map.map[r * map.width + colIndex])?.textContent ?? ""
    ).trim();
    return { row, text, num: sortNumber(text), i };
  });
  body.sort((a, b) => {
    if (!a.text || !b.text) {
      return a.text === b.text ? a.i - b.i : a.text ? -1 : 1;
    }
    const diff =
      a.num !== null && b.num !== null
        ? a.num - b.num
        : collator.compare(a.text, b.text);
    return diff !== 0 ? sign * diff : a.i - b.i;
  });
  if (body.every((entry, i) => entry.i === i)) return true;

  const nextTable = tableNode.type.create(tableNode.attrs, [
    ...rows.slice(0, first),
    ...body.map((entry) => entry.row),
  ]);
  const tr = view.state.tr.replaceWith(
    tablePos,
    tablePos + tableNode.nodeSize,
    nextTable,
  );
  caretInCell(tr, tablePos, first, colIndex);
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** Inserts an empty column at grid column `index` (`0..colCount`) across all rows. */
export function insertColumnAt(
  view: EditorView,
  tablePos: number,
  index: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const { colCount } = tableGridSize(tableNode);
  const at = Math.max(0, Math.min(index, colCount));
  const headerRow = hasHeaderRow(tableNode);
  const headerColumn = at === 0 && hasHeaderColumn(tableNode);
  const tr = insertColumnWith(view, tablePos, tableNode, at, (row) => ({
    cell: emptyCell(
      view,
      (headerRow && row === 0) || (headerColumn && row > 0),
      "left",
    ),
    span: 1,
  }));
  if (headerColumn) {
    // The header column stays the first column only: the old first column
    // becomes body cells (its first-row cell follows the header row).
    const map = TableMap.get(tableNode);
    const { tableCell } = view.state.schema.nodes;
    for (const offset of map.cellsInRect({
      left: 0,
      right: 1,
      top: 1,
      bottom: map.height,
    })) {
      const cell = tableNode.nodeAt(offset);
      if (!cell || map.findCell(offset).top === 0) continue;
      tr.setNodeMarkup(
        tr.mapping.map(tablePos + 1 + offset),
        tableCell,
        cell.attrs,
      );
    }
  }
  caretInCell(tr, tablePos, 0, at);
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/**
 * Duplicates grid column `colIndex` right after it, keeping alignment and
 * content. A merged cell that reaches right of the column grows instead of
 * being copied.
 */
export function duplicateColumnAt(
  view: EditorView,
  tablePos: number,
  colIndex: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const map = TableMap.get(tableNode);
  if (colIndex < 0 || colIndex >= map.width) return false;
  const tr = insertColumnWith(
    view,
    tablePos,
    tableNode,
    colIndex + 1,
    (row) => {
      const source = tableNode.nodeAt(map.map[row * map.width + colIndex])!;
      const colwidth = Array.isArray(source.attrs.colwidth)
        ? [
            (source.attrs.colwidth as number[])[
              colIndex - map.colCount(map.map[row * map.width + colIndex])
            ] ?? 0,
          ]
        : null;
      return {
        cell: source.type.create(
          { ...source.attrs, colspan: 1, colwidth },
          source.content,
        ),
        span: source.attrs.rowspan as number,
      };
    },
  );
  caretInCell(tr, tablePos, 0, colIndex + 1);
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** Deletes grid column `colIndex` (or the whole table if it is the last column). */
export function deleteColumnAt(
  view: EditorView,
  tablePos: number,
  colIndex: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const map = TableMap.get(tableNode);
  if (colIndex < 0 || colIndex >= map.width) return false;
  if (map.width <= 1) return deleteTableAt(view, tablePos);
  const tr = view.state.tr;
  removeColumn(
    tr,
    {
      map,
      table: tableNode,
      tableStart: tablePos + 1,
      left: colIndex,
      right: colIndex + 1,
      top: 0,
      bottom: map.height,
    },
    colIndex,
  );
  caretInCell(tr, tablePos, 0, Math.min(colIndex, map.width - 2));
  view.dispatch(tr);
  view.focus();
  return true;
}

/** Moves column `fromIndex` to `toIndex` across all rows in one Undo step. */
export function moveColumn(
  view: EditorView,
  tablePos: number,
  fromIndex: number,
  toIndex: number,
): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode || !canMoveColumns(tableNode)) return false;
  const colCount = tableNode.firstChild?.childCount ?? 0;
  if (fromIndex < 0 || fromIndex >= colCount) return false;
  const clampedTo = Math.max(0, Math.min(toIndex, colCount - 1));
  if (fromIndex === clampedTo) return false;

  const rows: PMNode[] = [];
  for (let r = 0; r < tableNode.childCount; r += 1) {
    const row = tableNode.child(r);
    const cells: PMNode[] = [];
    row.forEach((cell) => cells.push(cell));
    const [moved] = cells.splice(fromIndex, 1);
    if (moved) cells.splice(clampedTo, 0, moved);
    rows.push(row.type.create(row.attrs, cells));
  }

  const nextTable = tableNode.type.create(tableNode.attrs, rows);
  const tr = view.state.tr.replaceWith(
    tablePos,
    tablePos + tableNode.nodeSize,
    nextTable,
  );
  caretInCell(tr, tablePos, 0, clampedTo);
  view.dispatch(tr.scrollIntoView());
  return true;
}

/** Deletes the entire table at `tablePos`. */
export function deleteTableAt(view: EditorView, tablePos: number): boolean {
  const tableNode = tableAt(view.state.doc, tablePos);
  if (!tableNode) return false;
  const tr = view.state.tr.delete(tablePos, tablePos + tableNode.nodeSize);
  const target = Math.min(tablePos, tr.doc.content.size);
  tr.setSelection(TextSelection.near(tr.doc.resolve(target)));
  view.dispatch(tr);
  view.focus();
  return true;
}

const LIST_ITEMS = new Set(["listItem", "taskItem"]);

/**
 * A 3×3 table with a header row at the cursor. On a list line it goes under
 * that line, in the same list item, so the list carries on around it (like an
 * image) instead of splitting in two.
 */
export function insertTableHere(chain: ChainedCommands): ChainedCommands {
  return chain.command(({ tr, dispatch, commands }) => {
    const { $from } = tr.selection;
    const onListLine =
      $from.depth >= 2 &&
      $from.parent.isTextblock &&
      LIST_ITEMS.has($from.node(-1).type.name);
    if (!onListLine) {
      return commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
    }
    if (!dispatch) return true;
    const at = $from.after();
    tr.insert(at, createTable(tr.doc.type.schema, 3, 3, true));
    tr.setSelection(
      TextSelection.near(tr.doc.resolve(at + 1)),
    ).scrollIntoView();
    return true;
  });
}
