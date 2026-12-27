import { Extension } from "@tiptap/react";
import {
  Table,
  TableView,
  renderTableToMarkdown,
} from "@tiptap/extension-table";
import type { JSONContent } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { TableMap, columnResizingPluginKey } from "@tiptap/pm/tables";
import type { EditorView } from "@tiptap/pm/view";

/**
 * Each grid column's weight for Fit to page width: its stored width, or
 * `fallback` for a column nobody sized.
 */
export function columnWeights(tableNode: PMNode, fallback: number): number[] {
  const weights: number[] = [];
  const row = tableNode.firstChild;
  row?.forEach((cell) => {
    const span = (cell.attrs.colspan as number) || 1;
    const widths = cell.attrs.colwidth as number[] | null;
    for (let i = 0; i < span; i += 1) {
      const w = widths?.[i];
      weights.push(w && w > 0 ? w : fallback);
    }
  });
  return weights;
}

/**
 * Tiptap's table view, plus Fit to page width (D110): a table with `fit` is
 * as wide as the page column and its columns share that width in the
 * proportions of their stored widths, so it follows page width and zoom.
 */
class FitTableView extends TableView {
  constructor(...args: ConstructorParameters<typeof TableView>) {
    super(...args);
    this.applyFit();
  }

  update(node: PMNode) {
    if (!super.update(node)) return false;
    this.applyFit();
    return true;
  }

  private applyFit() {
    if (!this.node.attrs.fit) return;
    const weights = columnWeights(this.node, this.cellMinWidth);
    const total = weights.reduce((sum, w) => sum + w, 0);
    const cols = Array.from(this.colgroup.children) as HTMLElement[];
    cols.forEach((col, i) => {
      col.style.minWidth = "";
      col.style.width =
        total > 0 ? `${((weights[i] ?? 0) / total) * 100}%` : "";
    });
    this.table.style.width = "100%";
    this.table.style.minWidth = "";
  }
}

/**
 * The table with every merged cell spread back over its grid: the cell keeps
 * its text in its first slot, the slots it covered become empty cells, so
 * Markdown columns stay in place (GFM has no merged cells).
 */
function expandMergedCells(table: JSONContent): JSONContent {
  const rows = table.content ?? [];
  const taken: boolean[][] = rows.map(() => []);
  const out: JSONContent[][] = rows.map(() => []);
  rows.forEach((row, r) => {
    let col = 0;
    for (const cell of row.content ?? []) {
      while (taken[r][col]) col += 1;
      const colspan = Number(cell.attrs?.colspan) || 1;
      const rowspan = Number(cell.attrs?.rowspan) || 1;
      for (let dr = 0; dr < rowspan && r + dr < rows.length; dr += 1) {
        for (let dc = 0; dc < colspan; dc += 1) {
          taken[r + dr][col + dc] = true;
          out[r + dr][col + dc] =
            dr === 0 && dc === 0
              ? { ...cell, attrs: { ...cell.attrs, colspan: 1, rowspan: 1 } }
              : {
                  type: cell.type,
                  attrs: { align: cell.attrs?.align ?? null },
                };
        }
      }
      col += colspan;
    }
  });
  return {
    ...table,
    content: rows.map((row, r) => ({
      ...row,
      content: out[r].filter(Boolean),
    })),
  };
}

/** Tables with a `fit` switch (Fit to page width), drawn by FitTableView. */
export const FitTable = Table.extend({
  addOptions() {
    return { ...this.parent!(), View: FitTableView };
  },
  renderMarkdown: (node, h) =>
    renderTableToMarkdown(expandMergedCells(node), h),
  addAttributes() {
    return {
      ...this.parent?.(),
      fit: {
        default: false,
        parseHTML: (el: HTMLElement) => el.hasAttribute("data-fit"),
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.fit ? { "data-fit": "" } : {},
      },
    };
  },
});

const EDGE_WIDTH = 5; // px from a cell edge that grabs it (Tiptap's handleWidth)

/**
 * Finds the column edge under the pointer from the cell element itself.
 * prosemirror-tables uses `view.posAtCoords`, which misses cells inside a
 * page with CSS `zoom` (page zoom ≠ 100%), so column resize never started.
 * Runs before it and sets the same resize handle.
 */
export const TableResizeHover = Extension.create({
  name: "tableResizeHover",
  priority: 1000,
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            mousemove: (view, event) => {
              const state = columnResizingPluginKey.getState(view.state);
              if (!state || state.dragging || !view.editable) return false;
              const cellEl =
                event.target instanceof Element
                  ? event.target.closest("td, th")
                  : null;
              let handle = -1;
              if (cellEl instanceof HTMLElement && view.dom.contains(cellEl)) {
                const { left, right } = cellEl.getBoundingClientRect();
                const side =
                  event.clientX - left <= EDGE_WIDTH
                    ? "left"
                    : right - event.clientX <= EDGE_WIDTH
                      ? "right"
                      : null;
                if (side) handle = edgeCellPos(view, cellEl, side);
              }
              if (handle !== state.activeHandle) {
                view.dispatch(
                  view.state.tr.setMeta(columnResizingPluginKey, {
                    setHandle: handle,
                  }),
                );
              }
              return true;
            },
          },
        },
      }),
    ];
  },
});

/** Position of the cell whose right edge is at `side` of `cellEl`, or -1. */
function edgeCellPos(
  view: EditorView,
  cellEl: HTMLElement,
  side: "left" | "right",
): number {
  let $pos;
  try {
    $pos = view.state.doc.resolve(view.posAtDOM(cellEl, 0));
  } catch {
    return -1;
  }
  for (let d = $pos.depth; d > 0; d -= 1) {
    const name = $pos.node(d).type.name;
    if (name !== "tableCell" && name !== "tableHeader") continue;
    const cellPos = $pos.before(d);
    if (side === "right") return cellPos;
    const table = $pos.node(d - 2);
    const start = $pos.start(d - 2);
    const map = TableMap.get(table);
    const index = map.map.indexOf(cellPos - start);
    return index % map.width === 0 ? -1 : start + map.map[index - 1];
  }
  return -1;
}
