import type { Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import type { EditorView } from "@tiptap/pm/view";

export type TableAlign = "left" | "center" | "right";

export type ActiveTableInfo = {
  tablePos: number;
  tableNode: PMNode;
  rowCount: number;
  colCount: number;
  rowIndex: number;
  colIndex: number;
};

/**
 * Finds the table containing `pos` (or starting at `pos`) and the row/column
 * index of the cell at `pos`. Null when `pos` is not inside a table.
 */
export function getTableInfoAtPos(
  doc: PMNode,
  pos: number,
): ActiveTableInfo | null {
  if (pos < 0 || pos > doc.content.size) return null;
  const $pos = doc.resolve(pos);
  let tableDepth = -1;
  let rowDepth = -1;
  let cellDepth = -1;
  for (let d = $pos.depth; d >= 1; d -= 1) {
    const name = $pos.node(d).type.name;
    if (cellDepth === -1 && (name === "tableCell" || name === "tableHeader")) {
      cellDepth = d;
    } else if (rowDepth === -1 && name === "tableRow") {
      rowDepth = d;
    } else if (name === "table") {
      tableDepth = d;
      break;
    }
  }
  if (tableDepth === -1) return null;
  const tablePos = $pos.before(tableDepth);
  const tableNode = $pos.node(tableDepth);
  const rowCount = tableNode.childCount;
  const colCount = tableNode.firstChild?.childCount ?? 0;
  if (rowCount === 0 || colCount === 0) return null;
  const rowIndex = rowDepth !== -1 ? $pos.index(tableDepth) : 0;
  const colIndex =
    cellDepth !== -1 && rowDepth !== -1 ? $pos.index(rowDepth) : 0;
  return {
    tablePos,
    tableNode,
    rowCount,
    colCount,
    rowIndex: Math.min(rowIndex, rowCount - 1),
    colIndex: Math.min(colIndex, colCount - 1),
  };
}

/** Reads the GFM column alignment (`left` / `center` / `right`) for `colIndex`. */
export function getColumnAlign(
  tableNode: PMNode,
  colIndex: number,
): TableAlign {
  for (let r = 0; r < tableNode.childCount; r += 1) {
    const row = tableNode.child(r);
    if (colIndex >= row.childCount) continue;
    const align = row.child(colIndex).attrs.align as string | null | undefined;
    if (align === "left" || align === "center" || align === "right") {
      return align;
    }
  }
  return "left";
}

/** Returns the document position of the cell at `(rowIndex, colIndex)`. */
function cellPosAt(
  tableNode: PMNode,
  tablePos: number,
  rowIndex: number,
  colIndex: number,
): number | null {
  if (rowIndex < 0 || rowIndex >= tableNode.childCount) return null;
  let rowPos = tablePos + 1;
  for (let r = 0; r < rowIndex; r += 1) {
    rowPos += tableNode.child(r).nodeSize;
  }
  const row = tableNode.child(rowIndex);
  if (colIndex < 0 || colIndex >= row.childCount) return null;
  let cellPos = rowPos + 1;
  for (let c = 0; c < colIndex; c += 1) {
    cellPos += row.child(c).nodeSize;
  }
  return cellPos;
}

/**
 * Sets GFM column alignment on every cell in `colIndex` in one transaction.
 * Stored on `cell.attrs.align` so `@tiptap/extension-table` serializes and
 * parses `:---` / `:---:` / `---:` natively in Raw & Export Markdown.
 */
export function setColumnAlign(
  view: EditorView,
  tablePos: number,
  colIndex: number,
  align: TableAlign,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  const value = align === "left" ? null : align;
  const tr = view.state.tr;

  let rowPos = tablePos + 1;
  for (let r = 0; r < tableNode.childCount; r += 1) {
    const row = tableNode.child(r);
    let cellPos = rowPos + 1;
    for (let c = 0; c < row.childCount; c += 1) {
      const cell = row.child(c);
      if (c === colIndex) {
        if ((cell.attrs.align ?? null) !== value) {
          tr.setNodeMarkup(cellPos, undefined, { ...cell.attrs, align: value });
        }
        // Clear any inner paragraph/heading textAlign so column align wins cleanly.
        cell.descendants((child, offset) => {
          if (
            (child.type.name === "paragraph" ||
              child.type.name === "heading") &&
            child.attrs.textAlign
          ) {
            tr.setNodeMarkup(cellPos + 1 + offset, undefined, {
              ...child.attrs,
              textAlign: null,
            });
          }
        });
      }
      cellPos += cell.nodeSize;
    }
    rowPos += row.nodeSize;
  }

  if (tr.steps.length > 0) view.dispatch(tr);
  return true;
}

/** Selects all cells in `rowIndex` using ProseMirror's `CellSelection`. */
export function selectTableRow(
  view: EditorView,
  tablePos: number,
  rowIndex: number,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  const row = tableNode.child(rowIndex);
  if (!row || row.childCount === 0) return false;
  const firstPos = cellPosAt(tableNode, tablePos, rowIndex, 0);
  const lastPos = cellPosAt(tableNode, tablePos, rowIndex, row.childCount - 1);
  if (firstPos === null || lastPos === null) return false;
  const selection = CellSelection.create(view.state.doc, firstPos, lastPos);
  view.dispatch(view.state.tr.setSelection(selection));
  return true;
}

/** Selects all cells in `colIndex` using ProseMirror's `CellSelection`. */
export function selectTableColumn(
  view: EditorView,
  tablePos: number,
  colIndex: number,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  const firstPos = cellPosAt(tableNode, tablePos, 0, colIndex);
  const lastPos = cellPosAt(
    tableNode,
    tablePos,
    tableNode.childCount - 1,
    colIndex,
  );
  if (firstPos === null || lastPos === null) return false;
  const selection = CellSelection.create(view.state.doc, firstPos, lastPos);
  view.dispatch(view.state.tr.setSelection(selection));
  return true;
}

/** Builds a new empty cell matching the column's alignment. */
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

/** Inserts an empty body row at `index` (clamped >= 1 to keep GFM header row 0). */
export function insertRowAt(
  view: EditorView,
  tablePos: number,
  index: number,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  const colCount = tableNode.firstChild?.childCount ?? 0;
  if (colCount === 0) return false;
  const targetIndex = Math.max(1, Math.min(index, tableNode.childCount));

  const cells: PMNode[] = [];
  for (let c = 0; c < colCount; c += 1) {
    cells.push(emptyCell(view, false, getColumnAlign(tableNode, c)));
  }
  const newRow = view.state.schema.nodes.tableRow.create(null, cells);

  let insertPos = tablePos + 1;
  for (let r = 0; r < targetIndex; r += 1) {
    insertPos += tableNode.child(r).nodeSize;
  }

  const tr = view.state.tr.insert(insertPos, newRow);
  tr.setSelection(TextSelection.near(tr.doc.resolve(insertPos + 2)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/**
 * Duplicates `rowIndex` right below it. Duplicating the header row converts
 * its cells to `tableCell` so the table keeps a single GFM header row.
 */
export function duplicateRowAt(
  view: EditorView,
  tablePos: number,
  rowIndex: number,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  if (rowIndex < 0 || rowIndex >= tableNode.childCount) return false;
  const sourceRow = tableNode.child(rowIndex);
  const { tableCell, tableRow } = view.state.schema.nodes;

  let copyRow = sourceRow;
  if (rowIndex === 0) {
    const bodyCells: PMNode[] = [];
    sourceRow.forEach((cell) => {
      bodyCells.push(tableCell.create(cell.attrs, cell.content));
    });
    copyRow = tableRow.create(sourceRow.attrs, bodyCells);
  }

  let insertPos = tablePos + 1;
  for (let r = 0; r <= rowIndex; r += 1) {
    insertPos += tableNode.child(r).nodeSize;
  }

  const tr = view.state.tr.insert(insertPos, copyRow);
  tr.setSelection(TextSelection.near(tr.doc.resolve(insertPos + 2)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** Deletes body row `rowIndex` (>= 1). Header row 0 stays to keep valid GFM. */
export function deleteRowAt(
  view: EditorView,
  tablePos: number,
  rowIndex: number,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  if (rowIndex <= 0 || rowIndex >= tableNode.childCount) return false;

  let rowPos = tablePos + 1;
  for (let r = 0; r < rowIndex; r += 1) {
    rowPos += tableNode.child(r).nodeSize;
  }
  const rowSize = tableNode.child(rowIndex).nodeSize;
  const tr = view.state.tr.delete(rowPos, rowPos + rowSize);
  const nextPos = Math.min(rowPos, tr.doc.content.size - 1);
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(1, nextPos))));
  view.dispatch(tr);
  view.focus();
  return true;
}

/** Moves body row `fromIndex` (>= 1) to `toIndex` (>= 1) in one Undo step. */
export function moveRow(
  view: EditorView,
  tablePos: number,
  fromIndex: number,
  toIndex: number,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  const rowCount = tableNode.childCount;
  if (fromIndex < 1 || fromIndex >= rowCount) return false;
  const clampedTo = Math.max(1, Math.min(toIndex, rowCount - 1));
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
  const movedCellPos = cellPosAt(nextTable, tablePos, clampedTo, 0);
  if (movedCellPos !== null) {
    tr.setSelection(TextSelection.near(tr.doc.resolve(movedCellPos + 1)));
  }
  view.dispatch(tr.scrollIntoView());
  return true;
}

/** Inserts an empty column at `index` (`0..colCount`) across all rows. */
export function insertColumnAt(
  view: EditorView,
  tablePos: number,
  index: number,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  const colCount = tableNode.firstChild?.childCount ?? 0;
  const targetIndex = Math.max(0, Math.min(index, colCount));

  const rows: PMNode[] = [];
  for (let r = 0; r < tableNode.childCount; r += 1) {
    const row = tableNode.child(r);
    const cells: PMNode[] = [];
    row.forEach((cell) => cells.push(cell));
    cells.splice(targetIndex, 0, emptyCell(view, r === 0, "left"));
    rows.push(row.type.create(row.attrs, cells));
  }

  const nextTable = tableNode.type.create(tableNode.attrs, rows);
  const tr = view.state.tr.replaceWith(
    tablePos,
    tablePos + tableNode.nodeSize,
    nextTable,
  );
  const focusPos = cellPosAt(nextTable, tablePos, 0, targetIndex);
  if (focusPos !== null) {
    tr.setSelection(TextSelection.near(tr.doc.resolve(focusPos + 1)));
  }
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** Duplicates column `colIndex` right after it, preserving alignment and content. */
export function duplicateColumnAt(
  view: EditorView,
  tablePos: number,
  colIndex: number,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  const colCount = tableNode.firstChild?.childCount ?? 0;
  if (colIndex < 0 || colIndex >= colCount) return false;

  const rows: PMNode[] = [];
  for (let r = 0; r < tableNode.childCount; r += 1) {
    const row = tableNode.child(r);
    const cells: PMNode[] = [];
    row.forEach((cell) => cells.push(cell));
    const source = cells[colIndex];
    if (source) cells.splice(colIndex + 1, 0, source);
    rows.push(row.type.create(row.attrs, cells));
  }

  const nextTable = tableNode.type.create(tableNode.attrs, rows);
  const tr = view.state.tr.replaceWith(
    tablePos,
    tablePos + tableNode.nodeSize,
    nextTable,
  );
  const focusPos = cellPosAt(nextTable, tablePos, 0, colIndex + 1);
  if (focusPos !== null) {
    tr.setSelection(TextSelection.near(tr.doc.resolve(focusPos + 1)));
  }
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** Deletes column `colIndex` (or the whole table if it is the last column). */
export function deleteColumnAt(
  view: EditorView,
  tablePos: number,
  colIndex: number,
): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  const colCount = tableNode.firstChild?.childCount ?? 0;
  if (colIndex < 0 || colIndex >= colCount) return false;
  if (colCount <= 1) return deleteTableAt(view, tablePos);

  const rows: PMNode[] = [];
  for (let r = 0; r < tableNode.childCount; r += 1) {
    const row = tableNode.child(r);
    const cells: PMNode[] = [];
    row.forEach((cell, _offset, idx) => {
      if (idx !== colIndex) cells.push(cell);
    });
    rows.push(row.type.create(row.attrs, cells));
  }

  const nextTable = tableNode.type.create(tableNode.attrs, rows);
  const tr = view.state.tr.replaceWith(
    tablePos,
    tablePos + tableNode.nodeSize,
    nextTable,
  );
  const focusCol = Math.min(colIndex, colCount - 2);
  const focusPos = cellPosAt(nextTable, tablePos, 0, focusCol);
  if (focusPos !== null) {
    tr.setSelection(TextSelection.near(tr.doc.resolve(focusPos + 1)));
  }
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
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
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
  const focusPos = cellPosAt(nextTable, tablePos, 0, clampedTo);
  if (focusPos !== null) {
    tr.setSelection(TextSelection.near(tr.doc.resolve(focusPos + 1)));
  }
  view.dispatch(tr.scrollIntoView());
  return true;
}

/** Deletes the entire table at `tablePos`. */
export function deleteTableAt(view: EditorView, tablePos: number): boolean {
  const tableNode = view.state.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== "table") return false;
  const tr = view.state.tr.delete(tablePos, tablePos + tableNode.nodeSize);
  const target = Math.min(tablePos, tr.doc.content.size);
  tr.setSelection(TextSelection.near(tr.doc.resolve(target)));
  view.dispatch(tr);
  view.focus();
  return true;
}
