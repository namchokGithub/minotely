import { Table, TableView } from "@tiptap/extension-table";
import type { Node as PMNode } from "@tiptap/pm/model";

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

/** Tables with a `fit` switch (Fit to page width), drawn by FitTableView. */
export const FitTable = Table.extend({
  addOptions() {
    return { ...this.parent!(), View: FitTableView };
  },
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
