import { useEffect, useRef, useState } from "react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { TableMap } from "@tiptap/pm/tables";
import type { EditorView } from "@tiptap/pm/view";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowDownToLine,
  ArrowDownZA,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Copy,
  GripHorizontal,
  GripVertical,
  PaintBucket,
  Plus,
  Settings2,
  TableCellsMerge,
  TableCellsSplit,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { HintTooltip } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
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
import { isMac, shortcut, shortcutKey } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { cssZoom } from "./page-zoom";
import {
  canMergeCells,
  canMoveColumns,
  canSplitCell,
  canMoveRows,
  canSortRows,
  deleteColumnAt,
  deleteRowAt,
  deleteTableAt,
  duplicateColumnAt,
  duplicateRowAt,
  firstBodyRow,
  getColumnAlign,
  getTableInfoAtPos,
  hasColumnWidths,
  hasHeaderColumn,
  hasHeaderRow,
  insertColumnAt,
  insertRowAt,
  mergeSelectedCells,
  moveColumn,
  moveRow,
  selectTableColumn,
  selectTableRow,
  resetColumnWidths,
  setCellColor,
  setColumnAlign,
  sortRowsByColumn,
  splitSelectedCell,
  tableGridSize,
  toggleFitToWidth,
  toggleHeaderColumn,
  toggleHeaderRow,
  type TableAlign,
} from "./table-actions";
import { CELL_COLORS, type CellColor } from "./table-cell-color";

type OpenMenu = "row" | "col" | "color" | "options";

/** Color swatches plus "No color", as menu items. */
function CellColorItems({
  onPick,
}: {
  onPick: (color: CellColor | null) => void;
}) {
  return (
    <>
      {CELL_COLORS.map((c) => (
        <DropdownMenuItem key={c.key} onSelect={() => onPick(c.key)}>
          <span
            aria-hidden="true"
            className="size-3 rounded-sm border border-current/10"
            style={{ background: c.value }}
          />
          {c.label}
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => onPick(null)}>
        <span
          aria-hidden="true"
          className="size-3 rounded-sm border border-dashed border-current/40"
        />
        No color
      </DropdownMenuItem>
    </>
  );
}

type ColumnRect = { left: number; right: number; width: number };

/**
 * Screen position of each grid column of the table at `tablePos`: taken from
 * a cell that covers only that column, or an even share of a merged cell when
 * every row merges it.
 */
function columnRects(
  view: EditorView,
  tablePos: number,
  tableNode: PMNode,
): ColumnRect[] {
  const map = TableMap.get(tableNode);
  const rectOf = (offset: number) => {
    const dom = view.nodeDOM(tablePos + 1 + offset);
    return dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
  };
  const rects: ColumnRect[] = [];
  for (let c = 0; c < map.width; c += 1) {
    let rect: ColumnRect | null = null;
    for (let r = 0; r < map.height && !rect; r += 1) {
      const offset = map.map[r * map.width + c];
      if (tableNode.nodeAt(offset)?.attrs.colspan !== 1) continue;
      const box = rectOf(offset);
      if (box) rect = { left: box.left, right: box.right, width: box.width };
    }
    if (!rect) {
      const offset = map.map[c];
      const box = rectOf(offset);
      const span = (tableNode.nodeAt(offset)?.attrs.colspan as number) || 1;
      if (box) {
        const width = box.width / span;
        const left = box.left + (c - map.colCount(offset)) * width;
        rect = { left, right: left + width, width };
      }
    }
    rects.push(rect ?? { left: 0, right: 0, width: 0 });
  }
  return rects;
}

type TableCursor = {
  tablePos: number;
  rowIndex: number;
  colIndex: number;
};

type DragState =
  | {
      kind: "row";
      tablePos: number;
      fromIndex: number;
      toIndex: number;
      lineTop: number;
      lineLeft: number;
      lineWidth: number;
    }
  | {
      kind: "col";
      tablePos: number;
      fromIndex: number;
      toIndex: number;
      lineTop: number;
      lineLeft: number;
      lineHeight: number;
    };

const ALIGN_OPTIONS: Array<{
  value: TableAlign;
  label: string;
  icon: typeof AlignLeft;
}> = [
  { value: "left", label: "Align left", icon: AlignLeft },
  { value: "center", label: "Align center", icon: AlignCenter },
  { value: "right", label: "Align right", icon: AlignRight },
];

type TableControlsProps = {
  editor: Editor;
  /** The page column; controls are positioned inside it using `cssZoom`. */
  container: HTMLElement | null;
};

/**
 * Contextual Table Controls (D85): shown only when hovering or focusing a
 * table. Offers column & row drag-to-reorder handles, action menus (insert,
 * duplicate, GFM column alignment, delete), quick `+` row/column bars, and a
 * compact top-right alignment/delete bar.
 */
export function TableControls({ editor, container }: TableControlsProps) {
  const [hovered, setHovered] = useState<TableCursor | null>(null);
  const [openMenu, setOpenMenu] = useState<OpenMenu | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const openMenuRef = useRef<OpenMenu | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => dragCleanupRef.current?.(), []);

  useEffect(() => {
    openMenuRef.current = openMenu;
  }, [openMenu]);

  // A menu kept open (Table options switches) shows the table as it is now:
  // redraw on every document change while one is open.
  const [, setDocVersion] = useState(0);
  useEffect(() => {
    if (!openMenu) return;
    const onChange = ({
      transaction,
    }: {
      transaction: { docChanged: boolean };
    }) => {
      if (transaction.docChanged) setDocVersion((n) => n + 1);
    };
    editor.on("transaction", onChange);
    return () => {
      editor.off("transaction", onChange);
    };
  }, [editor, openMenu]);

  useEffect(() => {
    dragRef.current = drag;
  }, [drag]);

  // Keyboard shortcuts while editing inside a table: Mod+Alt+Arrow inserts row/column.
  useEffect(() => {
    const dom = editor.view.dom;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!editor.isEditable || editor.isDestroyed) return;
      const mod = isMac ? event.metaKey : event.ctrlKey;
      if (!mod || !event.altKey || event.shiftKey) return;
      const info = getTableInfoAtPos(
        editor.state.doc,
        editor.state.selection.$from.pos,
      );
      if (!info) return;
      if (event.key === "ArrowUp") {
        if (info.rowIndex < 1) return;
        event.preventDefault();
        insertRowAt(editor.view, info.tablePos, info.rowIndex);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        insertRowAt(editor.view, info.tablePos, info.rowIndex + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        insertColumnAt(editor.view, info.tablePos, info.colIndex);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        insertColumnAt(editor.view, info.tablePos, info.colIndex + 1);
      }
    };
    dom.addEventListener("keydown", onKeyDown);
    return () => dom.removeEventListener("keydown", onKeyDown);
  }, [editor]);

  // Focused cell inside a table (also triggers re-render when table content/structure changes).
  const focusedState = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e.isEditable) return null;
      const info = getTableInfoAtPos(e.state.doc, e.state.selection.$from.pos);
      if (!info) return null;
      return {
        tablePos: info.tablePos,
        rowIndex: info.rowIndex,
        colIndex: info.colIndex,
        rowCount: info.rowCount,
        colCount: info.colCount,
        canMerge: canMergeCells(e.state),
        canSplit: canSplitCell(e.state),
      };
    },
  });

  // Track hovered table cell on fine-pointer devices.
  useEffect(() => {
    if (!container) return;
    const finePointer = window.matchMedia("(pointer: fine)");

    const onMove = (event: MouseEvent) => {
      if (openMenuRef.current || dragRef.current || !finePointer.matches) {
        return;
      }
      if (!editor.isEditable) {
        setHovered(null);
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest("[data-table-controls]")
      ) {
        clearTimeout(hideTimer.current);
        return;
      }
      const cellEl =
        event.target instanceof Element ? event.target.closest("td, th") : null;
      if (cellEl && editor.view.dom.contains(cellEl)) {
        try {
          const pos = editor.view.posAtDOM(cellEl, 0);
          const info = getTableInfoAtPos(editor.state.doc, pos);
          if (info) {
            clearTimeout(hideTimer.current);
            setHovered((prev) =>
              prev &&
              prev.tablePos === info.tablePos &&
              prev.rowIndex === info.rowIndex &&
              prev.colIndex === info.colIndex
                ? prev
                : {
                    tablePos: info.tablePos,
                    rowIndex: info.rowIndex,
                    colIndex: info.colIndex,
                  },
            );
            return;
          }
        } catch {
          // Ignore transient DOM states while ProseMirror updates.
        }
      }
      clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => {
        if (!openMenuRef.current && !dragRef.current) setHovered(null);
      }, 250);
    };

    const onLeave = () => {
      clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => {
        if (!openMenuRef.current && !dragRef.current) setHovered(null);
      }, 250);
    };

    container.addEventListener("mousemove", onMove);
    container.addEventListener("mouseleave", onLeave);
    return () => {
      clearTimeout(hideTimer.current);
      container.removeEventListener("mousemove", onMove);
      container.removeEventListener("mouseleave", onLeave);
    };
  }, [container, editor]);

  // Clear hover if the editor updates and the hovered table is gone.
  useEffect(() => {
    const onUpdate = () => {
      if (openMenuRef.current || dragRef.current) return;
      setHovered((prev) => {
        if (!prev) return null;
        const { doc } = editor.state;
        const node =
          prev.tablePos >= 0 && prev.tablePos < doc.content.size
            ? doc.nodeAt(prev.tablePos)
            : null;
        if (!node || node.type.name !== "table") return null;
        const { rowCount, colCount } = tableGridSize(node);
        if (rowCount === 0 || colCount === 0) return null;
        return {
          tablePos: prev.tablePos,
          rowIndex: Math.min(prev.rowIndex, rowCount - 1),
          colIndex: Math.min(prev.colIndex, colCount - 1),
        };
      });
    };
    editor.on("update", onUpdate);
    return () => {
      editor.off("update", onUpdate);
    };
  }, [editor]);

  if (!container || !editor.isEditable) return null;

  const cursor: TableCursor | null = hovered ?? focusedState;
  if (!cursor) return null;

  const { doc } = editor.state;
  const tableNode =
    cursor.tablePos >= 0 && cursor.tablePos < doc.content.size
      ? doc.nodeAt(cursor.tablePos)
      : null;
  if (!tableNode || tableNode.type.name !== "table") return null;
  const { rowCount, colCount } = tableGridSize(tableNode);
  if (rowCount === 0 || colCount === 0) return null;

  const rowIndex = Math.min(cursor.rowIndex, rowCount - 1);
  const colIndex = Math.min(cursor.colIndex, colCount - 1);

  const wrapperDom = editor.view.nodeDOM(cursor.tablePos);
  if (!(wrapperDom instanceof HTMLElement)) return null;
  const tableEl =
    wrapperDom instanceof HTMLTableElement
      ? wrapperDom
      : wrapperDom.querySelector("table");
  if (!(tableEl instanceof HTMLTableElement)) return null;

  const rowEl = tableEl.rows[rowIndex];
  const colRect = columnRects(editor.view, cursor.tablePos, tableNode)[
    colIndex
  ];
  if (!rowEl || !colRect || colRect.width === 0) return null;

  const box = container.getBoundingClientRect();
  const zoom = cssZoom(container);
  const wrapperRect = wrapperDom.getBoundingClientRect();
  const tableRect = tableEl.getBoundingClientRect();
  const rowRect = rowEl.getBoundingClientRect();

  // Visible horizontal bounds of the table (clamped to .tableWrapper when scrolled).
  const visLeft =
    (Math.max(tableRect.left, wrapperRect.left) - box.left) / zoom;
  const visRight =
    (Math.min(tableRect.right, wrapperRect.right) - box.left) / zoom;
  const visWidth = Math.max(0, visRight - visLeft);
  const tableTop = (tableRect.top - box.top) / zoom;
  const tableBottom = (tableRect.bottom - box.top) / zoom;
  const tableHeight = tableRect.height / zoom;

  const colCenterX = Math.max(
    visLeft + 14,
    Math.min(
      visRight - 14,
      (colRect.left + colRect.width / 2 - box.left) / zoom,
    ),
  );
  const rowCenterY = (rowRect.top + rowRect.height / 2 - box.top) / zoom;
  const activeAlign = getColumnAlign(tableNode, colIndex);
  // Merge and Split act on the selection, so only in the table that has it.
  const selectionHere =
    focusedState?.tablePos === cursor.tablePos ? focusedState : null;
  const headerRow = hasHeaderRow(tableNode);
  const headerColumn = hasHeaderColumn(tableNode);
  const firstRow = firstBodyRow(tableNode);
  const isHeaderRow = rowIndex < firstRow;
  const canDeleteRow = !isHeaderRow && rowCount > 1;
  const canDragRows = rowCount - firstRow > 1 && canMoveRows(tableNode);
  const rowCells = {
    left: 0,
    right: colCount,
    top: rowIndex,
    bottom: rowIndex + 1,
  };
  const colCells = {
    left: colIndex,
    right: colIndex + 1,
    top: 0,
    bottom: rowCount,
  };

  const startColPointer = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const tablePos = cursor.tablePos;
    const fromIndex = colIndex;
    // Merged cells pin columns in place; the handle still opens the menu.
    const canDragCol = canMoveColumns(tableNode);
    let dragging = false;
    let latestTo = fromIndex;

    const onMove = (e: PointerEvent) => {
      if (!canDragCol) return;
      if (!dragging && Math.hypot(e.clientX - startX, e.clientY - startY) < 4) {
        return;
      }
      dragging = true;
      const cells = columnRects(editor.view, tablePos, tableNode);
      if (cells.length === 0) return;
      let targetIdx = cells.length;
      let lineViewportX = cells[cells.length - 1].right;
      for (let i = 0; i < cells.length; i += 1) {
        const r = cells[i];
        if (e.clientX < r.left + r.width / 2) {
          targetIdx = i;
          lineViewportX = r.left;
          break;
        }
      }
      // Adjust destination index when dragging rightwards past the source column.
      latestTo = Math.max(
        0,
        Math.min(
          cells.length - 1,
          targetIdx > fromIndex ? targetIdx - 1 : targetIdx,
        ),
      );
      const currentBox = container.getBoundingClientRect();
      const currentZoom = cssZoom(container);
      const tRect = tableEl.getBoundingClientRect();
      setDrag({
        kind: "col",
        tablePos,
        fromIndex,
        toIndex: latestTo,
        lineTop: (tRect.top - currentBox.top) / currentZoom,
        lineLeft: (lineViewportX - currentBox.left) / currentZoom,
        lineHeight: tRect.height / currentZoom,
      });
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      dragCleanupRef.current = null;
    };

    const onCancel = () => {
      cleanup();
      setDrag(null);
    };

    const onUp = () => {
      cleanup();
      if (editor.isDestroyed) return;
      if (dragging) {
        setDrag(null);
        if (latestTo !== fromIndex) {
          moveColumn(editor.view, tablePos, fromIndex, latestTo);
          setHovered({ tablePos, rowIndex, colIndex: latestTo });
        }
      } else {
        selectTableColumn(editor.view, tablePos, fromIndex);
        setOpenMenu("col");
      }
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = onCancel;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const startRowPointer = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const tablePos = cursor.tablePos;
    const fromIndex = rowIndex;
    const canDragRow = fromIndex >= firstRow && canDragRows;
    let dragging = false;
    let latestTo = fromIndex;

    const onMove = (e: PointerEvent) => {
      if (!canDragRow) return;
      if (!dragging && Math.hypot(e.clientX - startX, e.clientY - startY) < 4) {
        return;
      }
      dragging = true;
      const rows = Array.from(tableEl.rows);
      if (rows.length < 2) return;
      // Only drop among body rows, below the header row when there is one.
      let targetIdx = rows.length;
      let lineViewportY = rows[rows.length - 1].getBoundingClientRect().bottom;
      for (let i = firstRow; i < rows.length; i += 1) {
        const r = rows[i].getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) {
          targetIdx = i;
          lineViewportY = r.top;
          break;
        }
      }
      latestTo = Math.max(
        firstRow,
        Math.min(
          rows.length - 1,
          targetIdx > fromIndex ? targetIdx - 1 : targetIdx,
        ),
      );
      const currentBox = container.getBoundingClientRect();
      const currentZoom = cssZoom(container);
      const wRect = wrapperDom.getBoundingClientRect();
      const tRect = tableEl.getBoundingClientRect();
      const leftPx = Math.max(tRect.left, wRect.left);
      const rightPx = Math.min(tRect.right, wRect.right);
      setDrag({
        kind: "row",
        tablePos,
        fromIndex,
        toIndex: latestTo,
        lineTop: (lineViewportY - currentBox.top) / currentZoom,
        lineLeft: (leftPx - currentBox.left) / currentZoom,
        lineWidth: Math.max(0, rightPx - leftPx) / currentZoom,
      });
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      dragCleanupRef.current = null;
    };

    const onCancel = () => {
      cleanup();
      setDrag(null);
    };

    const onUp = () => {
      cleanup();
      if (editor.isDestroyed) return;
      if (dragging) {
        setDrag(null);
        if (latestTo !== fromIndex) {
          moveRow(editor.view, tablePos, fromIndex, latestTo);
          setHovered({ tablePos, rowIndex: latestTo, colIndex });
        }
      } else {
        selectTableRow(editor.view, tablePos, fromIndex);
        setOpenMenu("row");
      }
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = onCancel;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  return (
    <div
      data-table-controls=""
      onMouseEnter={() => clearTimeout(hideTimer.current)}
      onMouseDown={(event) => event.stopPropagation()}
    >
      {/* Blue drop indicator while dragging a row or column. */}
      {drag?.kind === "col" && (
        <div
          aria-hidden="true"
          className="block-drop-line pointer-events-none absolute z-30 w-[3px] -translate-x-1/2 rounded-full"
          style={{
            top: drag.lineTop,
            left: drag.lineLeft,
            height: drag.lineHeight,
          }}
        />
      )}
      {drag?.kind === "row" && (
        <div
          aria-hidden="true"
          className="block-drop-line pointer-events-none absolute z-30 h-[3px] -translate-y-1/2 rounded-full"
          style={{
            top: drag.lineTop,
            left: drag.lineLeft,
            width: drag.lineWidth,
          }}
        />
      )}

      {/* Compact top-right contextual bar: column alignment + delete table. */}
      <div
        className="absolute z-20 flex items-center gap-0.5 rounded-md border bg-popover/95 px-1 py-0.5 shadow-xs backdrop-blur-xs"
        style={{
          top: Math.max(2, tableTop - 32),
          left: Math.max(visLeft, visRight - 224),
        }}
      >
        {ALIGN_OPTIONS.map(({ value, label, icon: Icon }) => (
          <HintTooltip key={value} label={label} side="top">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              aria-pressed={activeAlign === value}
              className={cn(
                "size-6 text-muted-foreground",
                activeAlign === value && "bg-muted text-foreground",
              )}
              onClick={() =>
                setColumnAlign(editor.view, cursor.tablePos, colIndex, value)
              }
            >
              <Icon className="size-3.5" />
            </Button>
          </HintTooltip>
        ))}
        <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-border" />
        <HintTooltip label="Merge cells (select cells first)" side="top">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Merge cells"
            disabled={!selectionHere?.canMerge}
            className="size-6 text-muted-foreground"
            onClick={() => mergeSelectedCells(editor.view)}
          >
            <TableCellsMerge className="size-3.5" />
          </Button>
        </HintTooltip>
        <HintTooltip label="Split cell" side="top">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Split cell"
            disabled={!selectionHere?.canSplit}
            className="size-6 text-muted-foreground"
            onClick={() => splitSelectedCell(editor.view)}
          >
            <TableCellsSplit className="size-3.5" />
          </Button>
        </HintTooltip>
        <DropdownMenu
          open={openMenu === "color"}
          onOpenChange={(open) => setOpenMenu(open ? "color" : null)}
        >
          <HintTooltip label="Cell color (selected cells)" side="top">
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Cell color"
                className="size-6 text-muted-foreground"
              >
                <PaintBucket className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent align="end" className="w-auto min-w-40">
            <CellColorItems
              onPick={(color) =>
                setCellColor(editor.view, cursor.tablePos, null, color)
              }
            />
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu
          open={openMenu === "options"}
          onOpenChange={(open) => setOpenMenu(open ? "options" : null)}
        >
          <HintTooltip label="Table options" side="top">
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Table options"
                className="size-6 text-muted-foreground"
              >
                <Settings2 className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
          </HintTooltip>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuCheckboxItem
              checked={headerRow}
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() =>
                toggleHeaderRow(editor.view, cursor.tablePos)
              }
            >
              Header row
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={headerColumn}
              disabled={rowCount < 2}
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() =>
                toggleHeaderColumn(editor.view, cursor.tablePos)
              }
            >
              Header column
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={tableNode.attrs.fit === true}
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() => {
                const zoomNow = cssZoom(container);
                const measured = columnRects(
                  editor.view,
                  cursor.tablePos,
                  tableNode,
                ).map((rect) => rect.width / zoomNow);
                toggleFitToWidth(editor.view, cursor.tablePos, measured);
              }}
            >
              Fit to page width
            </DropdownMenuCheckboxItem>
            <DropdownMenuItem
              disabled={!hasColumnWidths(tableNode)}
              onSelect={() => resetColumnWidths(editor.view, cursor.tablePos)}
            >
              Reset column widths
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-border" />
        <HintTooltip label="Delete table" side="top">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Delete table"
            className="size-6 text-muted-foreground hover:text-destructive"
            onClick={() => deleteTableAt(editor.view, cursor.tablePos)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </HintTooltip>
      </div>

      {/* Column Handle: drag to reorder column, click for column menu. */}
      <DropdownMenu
        open={openMenu === "col"}
        onOpenChange={(open) => setOpenMenu(open ? "col" : null)}
      >
        <DropdownMenuTrigger asChild>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-4 w-7 -translate-x-1/2 -translate-y-1/2"
            style={{ top: tableTop, left: colCenterX }}
          />
        </DropdownMenuTrigger>
        <button
          type="button"
          aria-label={`Column ${colIndex + 1} actions (drag to reorder)`}
          title="Drag to reorder column · Click for actions"
          className={cn(
            "absolute z-20 flex h-4 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-xs transition-colors duration-(--motion-fast) hover:border-primary/40 hover:bg-muted hover:text-foreground",
            canMoveColumns(tableNode)
              ? "cursor-grab active:cursor-grabbing"
              : "cursor-pointer",
          )}
          style={{ top: tableTop, left: colCenterX }}
          onPointerDown={startColPointer}
        >
          <GripHorizontal className="size-3" />
        </button>
        <DropdownMenuContent
          align="center"
          side="top"
          className="w-56"
          onKeyDown={(event) => {
            if (event.key === "Backspace" || event.key === "Delete") {
              event.preventDefault();
              deleteColumnAt(editor.view, cursor.tablePos, colIndex);
              setOpenMenu(null);
            } else if (
              (event.metaKey || event.ctrlKey) &&
              !event.altKey &&
              !event.shiftKey &&
              shortcutKey(event.nativeEvent) === "d"
            ) {
              event.preventDefault();
              duplicateColumnAt(editor.view, cursor.tablePos, colIndex);
              setOpenMenu(null);
            }
          }}
        >
          <DropdownMenuLabel>Column {colIndex + 1}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() =>
              insertColumnAt(editor.view, cursor.tablePos, colIndex)
            }
          >
            <ArrowLeftToLine /> Insert left
            <DropdownMenuShortcut>
              {shortcut("Mod+Alt+←").label}
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              insertColumnAt(editor.view, cursor.tablePos, colIndex + 1)
            }
          >
            <ArrowRightToLine /> Insert right
            <DropdownMenuShortcut>
              {shortcut("Mod+Alt+→").label}
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              duplicateColumnAt(editor.view, cursor.tablePos, colIndex)
            }
          >
            <Copy /> Duplicate column
            <DropdownMenuShortcut>
              {shortcut("Mod+D").label}
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {ALIGN_OPTIONS.map(({ value, label, icon: Icon }) => (
            <DropdownMenuItem
              key={value}
              onSelect={() =>
                setColumnAlign(editor.view, cursor.tablePos, colIndex, value)
              }
            >
              <Icon /> {label}
              {activeAlign === value && " ✓"}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem
            disabled={!canSortRows(tableNode)}
            onSelect={() =>
              sortRowsByColumn(editor.view, cursor.tablePos, colIndex, "asc")
            }
          >
            <ArrowDownAZ /> Sort A → Z
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!canSortRows(tableNode)}
            onSelect={() =>
              sortRowsByColumn(editor.view, cursor.tablePos, colIndex, "desc")
            }
          >
            <ArrowDownZA /> Sort Z → A
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <PaintBucket /> Column color
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <CellColorItems
                onPick={(color) =>
                  setCellColor(editor.view, cursor.tablePos, colCells, color)
                }
              />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() =>
              deleteColumnAt(editor.view, cursor.tablePos, colIndex)
            }
          >
            <Trash2 /> Delete column
            <DropdownMenuShortcut>{isMac ? "⌫" : "Del"}</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Row Handle: drag body rows to reorder, click for row menu. */}
      <DropdownMenu
        open={openMenu === "row"}
        onOpenChange={(open) => setOpenMenu(open ? "row" : null)}
      >
        <DropdownMenuTrigger asChild>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-7 w-4 -translate-x-1/2 -translate-y-1/2"
            style={{ top: rowCenterY, left: visLeft }}
          />
        </DropdownMenuTrigger>
        <button
          type="button"
          aria-label={
            isHeaderRow
              ? "Header row actions"
              : `Row ${rowIndex + 1} actions (drag to reorder)`
          }
          title={
            isHeaderRow
              ? "Header row · Click for actions"
              : "Drag to reorder row · Click for actions"
          }
          className={cn(
            "absolute z-20 flex h-7 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-xs transition-colors duration-(--motion-fast) hover:border-primary/40 hover:bg-muted hover:text-foreground",
            !isHeaderRow && canDragRows
              ? "cursor-grab active:cursor-grabbing"
              : "cursor-pointer",
          )}
          style={{ top: rowCenterY, left: visLeft }}
          onPointerDown={startRowPointer}
        >
          <GripVertical className="size-3" />
        </button>
        <DropdownMenuContent
          align="start"
          side="left"
          className="w-56"
          onKeyDown={(event) => {
            if (event.key === "Backspace" || event.key === "Delete") {
              if (!canDeleteRow) return;
              event.preventDefault();
              deleteRowAt(editor.view, cursor.tablePos, rowIndex);
              setOpenMenu(null);
            } else if (
              (event.metaKey || event.ctrlKey) &&
              !event.altKey &&
              !event.shiftKey &&
              shortcutKey(event.nativeEvent) === "d"
            ) {
              event.preventDefault();
              duplicateRowAt(editor.view, cursor.tablePos, rowIndex);
              setOpenMenu(null);
            }
          }}
        >
          <DropdownMenuLabel>
            {isHeaderRow ? "Header row" : `Row ${rowIndex + 1}`}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {!isHeaderRow && (
            <DropdownMenuItem
              onSelect={() =>
                insertRowAt(editor.view, cursor.tablePos, rowIndex)
              }
            >
              <ArrowUpToLine /> Insert above
              <DropdownMenuShortcut>
                {shortcut("Mod+Alt+↑").label}
              </DropdownMenuShortcut>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() =>
              insertRowAt(editor.view, cursor.tablePos, rowIndex + 1)
            }
          >
            <ArrowDownToLine /> Insert below
            <DropdownMenuShortcut>
              {shortcut("Mod+Alt+↓").label}
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              duplicateRowAt(editor.view, cursor.tablePos, rowIndex)
            }
          >
            <Copy /> Duplicate row
            <DropdownMenuShortcut>
              {shortcut("Mod+D").label}
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <PaintBucket /> Row color
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <CellColorItems
                onPick={(color) =>
                  setCellColor(editor.view, cursor.tablePos, rowCells, color)
                }
              />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={!canDeleteRow}
            onSelect={() => deleteRowAt(editor.view, cursor.tablePos, rowIndex)}
          >
            <Trash2 /> Delete row
            <DropdownMenuShortcut>{isMac ? "⌫" : "Del"}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => deleteTableAt(editor.view, cursor.tablePos)}
          >
            <Trash2 /> Delete table
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Quick + Add Row button along bottom edge. */}
      <button
        type="button"
        aria-label="Add row"
        title="Add row"
        className="absolute z-10 flex h-4 items-center justify-center rounded-sm border border-transparent bg-muted/60 text-muted-foreground transition-colors duration-(--motion-fast) hover:border-border hover:bg-muted hover:text-foreground"
        style={{
          top: tableBottom + 4,
          left: visLeft,
          width: visWidth,
        }}
        onClick={() => insertRowAt(editor.view, cursor.tablePos, rowCount)}
      >
        <Plus className="size-3" />
      </button>

      {/* Quick + Add Column button along right edge. */}
      <button
        type="button"
        aria-label="Add column"
        title="Add column"
        className="absolute z-10 flex w-4 items-center justify-center rounded-sm border border-transparent bg-muted/60 text-muted-foreground transition-colors duration-(--motion-fast) hover:border-border hover:bg-muted hover:text-foreground"
        style={{
          top: tableTop,
          left: visRight + 4,
          height: tableHeight,
        }}
        onClick={() => insertColumnAt(editor.view, cursor.tablePos, colCount)}
      >
        <Plus className="size-3" />
      </button>
    </div>
  );
}
