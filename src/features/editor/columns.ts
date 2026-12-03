import { createBlockMarkdownSpec, Extension, Node } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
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
