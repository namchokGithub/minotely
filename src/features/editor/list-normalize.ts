import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { canJoin } from "@tiptap/pm/transform";

const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);
const listNormalizeKey = new PluginKey("listNormalize");

/** Collects boundary positions between adjacent lists of the same type. */
function findAdjacentListJoins(doc: PMNode): number[] {
  const joins: number[] = [];

  const scanChildren = (parent: PMNode, contentStart: number) => {
    let prev: PMNode | null = null;
    parent.forEach((child, offset) => {
      if (prev && LIST_TYPES.has(prev.type.name) && prev.type === child.type) {
        joins.push(contentStart + offset);
      }
      prev = child;
      if (!child.isLeaf && child.childCount > 0) {
        scanChildren(child, contentStart + offset + 1);
      }
    });
  };

  scanChildren(doc, 0);
  // Join from back to front so earlier positions stay valid.
  joins.sort((a, b) => b - a);
  return joins;
}

/**
 * Keeps adjacent lists of the same kind (`bulletList`, `orderedList`,
 * `taskList`) merged into one list. Without this, deleting or dragging a block
 * between two lists (or turning a block into a list beside another) leaves two
 * separate lists that look continuous, preventing Tab from nesting the first
 * item of the second list.
 */
export const ListNormalize = Extension.create({
  name: "listNormalize",
  // Runs after list keymaps (100) so normal Tab nesting runs first, and before ParagraphIndent (50).
  priority: 75,

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        const { editor } = this;
        if (!editor.isEditable) return false;
        const { state, view } = editor;
        const { $from } = state.selection;
        // Look for an enclosing list whose preceding sibling is the same list type.
        for (let depth = $from.depth; depth >= 1; depth -= 1) {
          const node = $from.node(depth);
          if (!LIST_TYPES.has(node.type.name)) continue;
          const listPos = $from.before(depth);
          const parent = $from.node(depth - 1);
          const indexInParent = $from.index(depth - 1);
          const prev =
            indexInParent > 0 ? parent.child(indexInParent - 1) : null;
          if (
            !prev ||
            prev.type !== node.type ||
            !canJoin(state.doc, listPos)
          ) {
            return false;
          }
          view.dispatch(state.tr.join(listPos));
          const itemType =
            node.type.name === "taskList" ? "taskItem" : "listItem";
          editor.commands.sinkListItem(itemType);
          return true;
        }
        return false;
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: listNormalizeKey,
        appendTransaction(transactions, _old, state) {
          if (!transactions.some((t) => t.docChanged)) return null;
          const joins = findAdjacentListJoins(state.doc);
          if (joins.length === 0) return null;
          const tr = state.tr;
          let joined = false;
          for (const pos of joins) {
            const mapped = tr.mapping.map(pos);
            if (canJoin(tr.doc, mapped)) {
              tr.join(mapped);
              joined = true;
            }
          }
          return joined ? tr : null;
        },
      }),
    ];
  },
});
