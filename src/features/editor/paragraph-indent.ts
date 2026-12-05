import { Extension } from "@tiptap/react";

/** Deepest paragraph indent; each level is 2rem (D82). */
export const MAX_INDENT = 4;

const toIndent = (value: unknown): number => {
  const level = Math.round(Number(value));
  return Number.isFinite(level) ? Math.min(Math.max(level, 0), MAX_INDENT) : 0;
};

/** Paragraphs that are list items keep the list's own Tab (nesting). */
const LIST_ITEMS = new Set(["listItem", "taskItem"]);

/**
 * Paragraph indent with Tab / Shift+Tab (D82): an `indent` attribute (1–4,
 * none at 0) drawn by CSS from `data-indent`. Raw Markdown mode keeps it by
 * writing the line as HTML (D73); copy as Markdown and export leave it out.
 *
 * Runs after the list, table, `/` menu and suggestion keymaps, and takes Tab
 * in an editable note even when there is nothing to indent, so focus never
 * jumps out of the editor (the first item of a list cannot nest).
 */
export const ParagraphIndent = Extension.create({
  name: "paragraphIndent",
  priority: 50,

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          indent: {
            default: null,
            parseHTML: (element) =>
              toIndent(element.getAttribute("data-indent")) || null,
            renderHTML: (attributes) => {
              const level = toIndent(attributes.indent);
              return level ? { "data-indent": String(level) } : {};
            },
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    const shift = (by: 1 | -1) => () => {
      const { editor } = this;
      if (!editor.isEditable) return false;
      const { state } = editor;
      const { from, to } = state.selection;
      const tr = state.tr;
      state.doc.nodesBetween(from, to, (node, pos, parent) => {
        if (node.type.name !== "paragraph") return true;
        if (parent && LIST_ITEMS.has(parent.type.name)) return false;
        const level = toIndent(toIndent(node.attrs.indent) + by);
        if (level !== toIndent(node.attrs.indent)) {
          tr.setNodeMarkup(pos, undefined, {
            ...node.attrs,
            indent: level || null,
          });
        }
        return false;
      });
      if (tr.docChanged) editor.view.dispatch(tr);
      return true;
    };
    return { Tab: shift(1), "Shift-Tab": shift(-1) };
  },
});
