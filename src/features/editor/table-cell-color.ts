import { TableCell, TableHeader } from "@tiptap/extension-table";

/**
 * Cell background colors. The note stores the key; the color is translucent
 * so it reads on light and dark pages and over paper styles.
 */
export const CELL_COLORS = [
  { key: "gray", label: "Gray", value: "rgb(113 113 122 / 0.16)" },
  { key: "red", label: "Red", value: "rgb(239 68 68 / 0.16)" },
  { key: "orange", label: "Orange", value: "rgb(249 115 22 / 0.18)" },
  { key: "yellow", label: "Yellow", value: "rgb(250 204 21 / 0.25)" },
  { key: "green", label: "Green", value: "rgb(34 197 94 / 0.18)" },
  { key: "blue", label: "Blue", value: "rgb(59 130 246 / 0.16)" },
  { key: "purple", label: "Purple", value: "rgb(168 85 247 / 0.16)" },
  { key: "pink", label: "Pink", value: "rgb(236 72 153 / 0.16)" },
] as const;

export type CellColor = (typeof CELL_COLORS)[number]["key"];

const COLOR_VALUE = new Map<string, string>(
  CELL_COLORS.map((c) => [c.key, c.value]),
);

const background = {
  default: null,
  parseHTML: (el: HTMLElement) => {
    const key = el.getAttribute("data-cell-color");
    return key && COLOR_VALUE.has(key) ? key : null;
  },
  renderHTML: (attrs: Record<string, unknown>) => {
    const value =
      typeof attrs.background === "string"
        ? COLOR_VALUE.get(attrs.background)
        : undefined;
    return value
      ? {
          "data-cell-color": attrs.background,
          style: `background-color: ${value}`,
        }
      : {};
  },
};

/** Table cells with a `background` color key. Markdown leaves it out. */
export const ColoredTableCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), background };
  },
});

/** Header cells with a `background` color key. Markdown leaves it out. */
export const ColoredTableHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), background };
  },
});
