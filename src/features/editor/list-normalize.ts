import { createChainableState, Extension, InputRule } from "@tiptap/core";
import type { Node as PMNode, NodeType } from "@tiptap/pm/model";
import { liftListItem } from "@tiptap/pm/schema-list";
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { canJoin, findWrapping, liftTarget } from "@tiptap/pm/transform";

const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);
const LIST_ITEM_TYPES = new Set(["listItem", "taskItem"]);
const listNormalizeKey = new PluginKey("listNormalize");

export const LIST_TYPE_FOR_BLOCK_ID: Record<
  string,
  {
    list: "bulletList" | "orderedList" | "taskList";
    item: "listItem" | "taskItem";
  }
> = {
  bullet: { list: "bulletList", item: "listItem" },
  numbered: { list: "orderedList", item: "listItem" },
  todo: { list: "taskList", item: "taskItem" },
};

/** Recursively converts a list or list item (and all nested sub-lists) to the target list type. */
function convertListNode(
  node: PMNode,
  targetListType: NodeType,
  targetItemType: NodeType,
): PMNode {
  if (LIST_TYPES.has(node.type.name)) {
    const children: PMNode[] = [];
    node.forEach((child) => {
      children.push(convertListNode(child, targetListType, targetItemType));
    });
    return targetListType.create(null, children);
  }
  if (LIST_ITEM_TYPES.has(node.type.name)) {
    const children: PMNode[] = [];
    node.forEach((child) => {
      children.push(convertListNode(child, targetListType, targetItemType));
    });
    const attrs =
      targetItemType.name === "taskItem" ? { checked: false } : null;
    return targetItemType.create(attrs, children);
  }
  return node;
}

/**
 * Converts a contiguous run of sibling list items (from `firstItemPos` through
 * `lastItemPos`, inside the same parent list) to `target`, preserving all
 * nested sub-lists and splitting the parent list around unselected siblings.
 */
export function replaceListItemsRun(
  tr: Transaction,
  firstItemPos: number,
  lastItemPos: number,
  target: {
    list: "bulletList" | "orderedList" | "taskList";
    item: "listItem" | "taskItem";
  },
): boolean {
  const { schema } = tr.doc.type;
  const targetListType = schema.nodes[target.list];
  const targetItemType = schema.nodes[target.item];
  if (!targetListType || !targetItemType) return false;

  const $first = tr.doc.resolve(firstItemPos);
  if ($first.depth < 1 || !LIST_TYPES.has($first.parent.type.name)) {
    return false;
  }
  const listPos = $first.before();
  const list = $first.parent;

  const before: PMNode[] = [];
  const converted: PMNode[] = [];
  const after: PMNode[] = [];

  list.forEach((child, offset) => {
    const childPos = listPos + 1 + offset;
    if (childPos < firstItemPos) {
      before.push(child);
    } else if (childPos <= lastItemPos) {
      converted.push(convertListNode(child, targetListType, targetItemType));
    } else {
      after.push(child);
    }
  });

  if (converted.length === 0) return false;

  const replacement: PMNode[] = [];
  if (before.length > 0) replacement.push(list.type.create(list.attrs, before));
  replacement.push(targetListType.create(null, converted));
  if (after.length > 0) replacement.push(list.type.create(list.attrs, after));

  tr.replaceWith(listPos, listPos + list.nodeSize, replacement);
  return true;
}

/** Finds the innermost enclosing `listItem` or `taskItem` type name, or null. */
function innermostListItemType(
  doc: PMNode,
  pos: number,
): "listItem" | "taskItem" | null {
  const $pos = doc.resolve(pos);
  for (let depth = $pos.depth; depth >= 1; depth -= 1) {
    const name = $pos.node(depth).type.name;
    if (name === "listItem" || name === "taskItem") return name;
  }
  return null;
}

/**
 * Lifts only the selected list item(s) out of all enclosing lists, one level at
 * a time, into the given transaction. Unlike Tiptap's default `clearNodes`,
 * this never lifts a whole nested list container, so sibling items above and
 * below keep their nesting intact.
 */
export function liftSelectionOutOfLists(
  state: EditorState,
  tr: Transaction,
): boolean {
  let lifted = false;
  const chainState = createChainableState({ state, transaction: tr });
  const liftAtSelection = () => {
    for (let guard = 0; guard < 20; guard += 1) {
      const itemTypeName = innermostListItemType(tr.doc, tr.selection.from);
      if (!itemTypeName) break;
      const itemType = state.schema.nodes[itemTypeName];
      if (!itemType) break;
      // Reading `.tr` refreshes chainState's cached doc and selection from `tr`.
      void chainState.tr;
      let stepped = false;
      const ok = liftListItem(itemType)(chainState, () => {
        stepped = true;
      });
      if (!ok || !stepped) break;
      lifted = true;
    }
  };

  liftAtSelection();

  // If the selection spans nested list items (e.g. a parent item + its nested
  // sub-list), lift any remaining list items inside the selected range too.
  if (tr.selection.from < tr.selection.to) {
    let rangeFrom = tr.selection.from;
    let rangeTo = tr.selection.to;
    for (let guard = 0; guard < 40; guard += 1) {
      let foundPos: number | null = null;
      tr.doc.nodesBetween(rangeFrom, rangeTo, (node, pos) => {
        if (foundPos !== null) return false;
        if (LIST_ITEM_TYPES.has(node.type.name)) {
          foundPos = pos + 1;
          return false;
        }
      });
      if (foundPos === null) break;
      const beforeSteps = tr.steps.length;
      tr.setSelection(TextSelection.near(tr.doc.resolve(foundPos)));
      liftAtSelection();
      if (tr.steps.length === beforeSteps) break;
      const map = tr.mapping.slice(beforeSteps);
      rangeFrom = map.map(rangeFrom, -1);
      rangeTo = map.map(rangeTo, 1);
    }
    const clampedFrom = Math.max(0, Math.min(rangeFrom, tr.doc.content.size));
    const clampedTo = Math.max(
      clampedFrom,
      Math.min(rangeTo, tr.doc.content.size),
    );
    tr.setSelection(TextSelection.create(tr.doc, clampedFrom, clampedTo));
  }

  return lifted;
}

/** Input rule that lifts a fresh list item out of its list before converting it. */
function listItemBlockRule(
  find: RegExp,
  apply: (tr: Transaction, match: RegExpMatchArray) => boolean,
) {
  return new InputRule({
    find,
    handler: ({ state, range, match }) => {
      const $start = state.doc.resolve(range.from);
      if ($start.parent.type.name !== "paragraph") return null;
      if (!innermostListItemType(state.doc, range.from)) return null;
      state.tr.delete(range.from, range.to);
      if (!liftSelectionOutOfLists(state, state.tr)) return null;
      if (!apply(state.tr, match)) return null;
    },
  });
}

function setLiftedBlockType(
  tr: Transaction,
  type: NodeType | undefined,
  attrs?: Record<string, unknown>,
): boolean {
  if (!type) return false;
  const $pos = tr.selection.$from;
  if (!$pos.node(-1).canReplaceWith($pos.index(-1), $pos.indexAfter(-1), type))
    return false;
  tr.setBlockType($pos.pos, $pos.pos, type, attrs);
  return true;
}

function wrapLiftedBlock(tr: Transaction, type: NodeType | undefined): boolean {
  if (!type) return false;
  const blockRange = tr.selection.$from.blockRange();
  const wrapping = blockRange && findWrapping(blockRange, type);
  if (!blockRange || !wrapping) return false;
  tr.wrap(blockRange, wrapping);
  return true;
}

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
 * `taskList`) merged into one list, makes `clearNodes` lift only the selected
 * item(s) out of nested lists without breaking sibling items above, and lets
 * block Markdown shortcuts (`# `, `> `, `!> `, `<!-- `) lift cleanly out of a
 * list item.
 */
export const ListNormalize = Extension.create({
  name: "listNormalize",
  // Runs after list keymaps (100) so normal Tab nesting runs first, and before ParagraphIndent (50).
  priority: 75,

  addCommands() {
    return {
      clearNodes:
        () =>
        ({ state, tr, dispatch }) => {
          if (!dispatch) return true;
          liftSelectionOutOfLists(state, tr);
          const startDoc = tr.doc;
          const baseStep = tr.steps.length;
          const { ranges } = tr.selection;
          ranges.forEach(({ $from, $to }) => {
            startDoc.nodesBetween($from.pos, $to.pos, (node, pos) => {
              if (node.type.isText) return;
              const { doc } = tr;
              const mapping = tr.mapping.slice(baseStep);
              const $mappedFrom = doc.resolve(mapping.map(pos));
              const $mappedTo = doc.resolve(mapping.map(pos + node.nodeSize));
              const nodeRange = $mappedFrom.blockRange($mappedTo);
              if (!nodeRange) return;
              const targetLiftDepth = liftTarget(nodeRange);
              if (node.type.isTextblock) {
                const { defaultType } = $mappedFrom.parent.contentMatchAt(
                  $mappedFrom.index(),
                );
                tr.setNodeMarkup(nodeRange.start, defaultType);
              }
              if (targetLiftDepth || targetLiftDepth === 0) {
                tr.lift(nodeRange, targetLiftDepth);
              }
            });
          });
          return true;
        },
    };
  },

  addInputRules() {
    const { heading, blockquote, callout, htmlComment } =
      this.editor.schema.nodes;
    return [
      listItemBlockRule(/^(#{1,3})\s$/, (tr, match) =>
        setLiftedBlockType(tr, heading, { level: match[1].length }),
      ),
      listItemBlockRule(/^\s*>\s$/, (tr) => wrapLiftedBlock(tr, blockquote)),
      listItemBlockRule(/^\s*!>\s$/, (tr) => wrapLiftedBlock(tr, callout)),
      listItemBlockRule(/^<!--\s$/, (tr) =>
        setLiftedBlockType(tr, htmlComment),
      ),
    ];
  },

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
