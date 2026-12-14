import { Extension } from "@tiptap/react";
import type { Node as PMNode, ResolvedPos } from "@tiptap/pm/model";
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { DURATION, EASE_CALM, prefersReducedMotion } from "@/lib/motion";

/**
 * Folding list items (D97): a view state only. The folded set never changes
 * the document, so folding is not saved, synced, versioned or undone. A list
 * item can fold when it has a nested list; its key is its first paragraph's
 * block id (D48), since list items have no id of their own.
 */

const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);
const ITEM_TYPES = new Set(["listItem", "taskItem"]);
/** At most this many folded items are remembered per note. */
const MAX_FOLDS = 500;

type FoldItem = {
  /** Position before the list item. */
  pos: number;
  /** List items hidden when it is folded (all depths). */
  hidden: number;
};

type FoldState = {
  /** Every foldable item in the document, by key. */
  items: ReadonlyMap<string, FoldItem>;
  /** Folded keys; always keys of `items`. */
  folded: ReadonlySet<string>;
  /** Keys just opened by the user, so their lists fade in once. */
  revealed: readonly string[];
  decorations: DecorationSet;
};

type FoldMeta = { folded: ReadonlySet<string>; reveal: boolean };

export const listFoldKey = new PluginKey<FoldState>("listFold");

export const foldStorageKey = (uid: string, noteId: string) =>
  `minotely:folds:${uid}:${noteId}`;

/** The fold key of a list item with a nested list; null for anything else. */
export function foldKeyOf(node: PMNode): string | null {
  if (!ITEM_TYPES.has(node.type.name)) return null;
  const id: unknown = node.firstChild?.attrs.id;
  if (typeof id !== "string" || !id) return null;
  let nested = false;
  node.forEach((child) => {
    if (LIST_TYPES.has(child.type.name)) nested = true;
  });
  return nested ? id : null;
}

export function isFolded(state: EditorState, key: string) {
  return listFoldKey.getState(state)?.folded.has(key) ?? false;
}

/** How many items can fold, and how many are folded. */
export function foldCounts(state: EditorState) {
  const fold = listFoldKey.getState(state);
  return { foldable: fold?.items.size ?? 0, folded: fold?.folded.size ?? 0 };
}

function countItems(node: PMNode) {
  let count = 0;
  node.descendants((child) => {
    if (ITEM_TYPES.has(child.type.name)) count++;
    return !child.isTextblock;
  });
  return count;
}

function collectItems(doc: PMNode): Map<string, FoldItem> {
  const items = new Map<string, FoldItem>();
  doc.descendants((node, pos) => {
    if (node.isTextblock) return false;
    const key = foldKeyOf(node);
    if (key && !items.has(key)) {
      let hidden = 0;
      node.forEach((child) => {
        if (LIST_TYPES.has(child.type.name)) hidden += countItems(child);
      });
      items.set(key, {
        pos,
        hidden,
      });
    }
    return true;
  });
  return items;
}

/** `folded` without keys that are not foldable now; the same set when none drop. */
function onlyKnown(
  folded: ReadonlySet<string>,
  items: ReadonlyMap<string, FoldItem>,
): ReadonlySet<string> {
  let known = true;
  for (const key of folded) if (!items.has(key)) known = false;
  if (known) return folded;
  return new Set([...folded].filter((key) => items.has(key)));
}

/** Depths of folded items whose hidden lists contain `$pos`, outermost first. */
function hiddenBy($pos: ResolvedPos, folded: ReadonlySet<string>) {
  const depths: number[] = [];
  if (folded.size === 0) return depths;
  for (let depth = 1; depth < $pos.depth; depth++) {
    const key = foldKeyOf($pos.node(depth));
    if (
      key &&
      folded.has(key) &&
      LIST_TYPES.has($pos.node(depth + 1).type.name)
    ) {
      depths.push(depth);
    }
  }
  return depths;
}

/**
 * A transaction that only sets the folded keys (no steps, not in history). If
 * the caret would end up hidden, it moves to the end of the folded line.
 */
function foldTransaction(
  state: EditorState,
  folded: ReadonlySet<string>,
  reveal = false,
): Transaction {
  const meta: FoldMeta = { folded, reveal };
  const tr = state.tr.setMeta(listFoldKey, meta).setMeta("addToHistory", false);
  const { $from, $to } = state.selection;
  const $pos = hiddenBy($from, folded).length ? $from : $to;
  const [depth] = hiddenBy($pos, folded);
  if (depth !== undefined) {
    const paragraph = $pos.node(depth).firstChild;
    const end = $pos.start(depth) + 1 + (paragraph?.content.size ?? 0);
    tr.setSelection(TextSelection.create(state.doc, end));
  }
  return tr;
}

/** Folds or unfolds one item; null when it cannot fold. */
export function toggleFold(state: EditorState, key: string) {
  const fold = listFoldKey.getState(state);
  if (!fold?.items.has(key)) return null;
  const folded = new Set(fold.folded);
  const opening = folded.delete(key);
  if (!opening) folded.add(key);
  return foldTransaction(state, folded, opening);
}

/** Foldable items around the cursor, innermost first. */
function itemsAtCursor(state: EditorState) {
  const { $head } = state.selection;
  const keys: string[] = [];
  for (let depth = $head.depth; depth > 0; depth--) {
    const key = foldKeyOf($head.node(depth));
    if (key) keys.push(key);
  }
  return keys;
}

/** Folds the innermost open item around the cursor (pressed again: the next one out). */
export function foldAtCursor(state: EditorState) {
  const fold = listFoldKey.getState(state);
  if (!fold) return null;
  const key = itemsAtCursor(state).find((k) => !fold.folded.has(k));
  if (!key) return null;
  return foldTransaction(state, new Set([...fold.folded, key]));
}

/** Unfolds the innermost folded item around the cursor. */
export function unfoldAtCursor(state: EditorState) {
  const fold = listFoldKey.getState(state);
  if (!fold) return null;
  const key = itemsAtCursor(state).find((k) => fold.folded.has(k));
  if (!key) return null;
  const folded = new Set(fold.folded);
  folded.delete(key);
  return foldTransaction(state, folded, true);
}

export function collapseAll(state: EditorState) {
  const fold = listFoldKey.getState(state);
  if (!fold || fold.folded.size === fold.items.size) return null;
  return foldTransaction(state, new Set(fold.items.keys()));
}

export function expandAll(state: EditorState) {
  const fold = listFoldKey.getState(state);
  if (!fold?.folded.size) return null;
  return foldTransaction(state, new Set(), true);
}

/** Unfolds the items that hide the block with this id (a `#block-…` link). */
export function revealBlock(state: EditorState, id: string) {
  const fold = listFoldKey.getState(state);
  if (!fold?.folded.size) return null;
  let found = -1;
  state.doc.descendants((node, pos) => {
    if (found >= 0) return false;
    if (node.attrs.id === id) found = pos;
    return !node.isTextblock;
  });
  if (found < 0) return null;
  return unhide(state, [state.doc.resolve(found)]);
}

/** Unfolds every item that hides one of these positions; null when none does. */
function unhide(state: EditorState, positions: ResolvedPos[]) {
  const fold = listFoldKey.getState(state);
  if (!fold) return null;
  const open = new Set<string>();
  for (const $pos of positions) {
    for (const depth of hiddenBy($pos, fold.folded)) {
      const key = foldKeyOf($pos.node(depth));
      if (key) open.add(key);
    }
  }
  if (open.size === 0) return null;
  const meta: FoldMeta = {
    folded: new Set([...fold.folded].filter((key) => !open.has(key))),
    reveal: false,
  };
  return state.tr.setMeta(listFoldKey, meta).setMeta("addToHistory", false);
}

/** Saved folds of a note on this device; anything unexpected is ignored. */
function loadFolds(storageKey: string | null): ReadonlySet<string> {
  if (!storageKey) return new Set();
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(storageKey) ?? "[]",
    );
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed
        .filter(
          (id): id is string =>
            typeof id === "string" && id.length > 0 && id.length <= 64,
        )
        .slice(0, MAX_FOLDS),
    );
  } catch {
    return new Set();
  }
}

function saveFolds(storageKey: string | null, folded: ReadonlySet<string>) {
  if (!storageKey) return;
  try {
    if (folded.size === 0) localStorage.removeItem(storageKey);
    else {
      localStorage.setItem(
        storageKey,
        JSON.stringify([...folded].slice(0, MAX_FOLDS)),
      );
    }
  } catch {
    // Storage full or blocked: folding still works until the note closes.
  }
}

const CHEVRON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

function labelToggle(button: HTMLElement, fold: FoldState) {
  const key = button.dataset.foldId ?? "";
  const folded = fold.folded.has(key);
  const hidden = fold.items.get(key)?.hidden ?? 0;
  button.setAttribute("aria-expanded", String(!folded));
  button.setAttribute(
    "aria-label",
    folded
      ? `Expand list (${hidden} hidden ${hidden === 1 ? "item" : "items"})`
      : "Collapse list",
  );
}

function toggleWidget(key: string) {
  return (view: EditorView) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "list-fold-toggle";
    button.contentEditable = "false";
    // Tab indents in the editor; keyboard users have the shortcuts and menus.
    button.tabIndex = -1;
    button.dataset.foldId = key;
    button.innerHTML = CHEVRON;
    const fold = listFoldKey.getState(view.state);
    if (fold) labelToggle(button, fold);
    return button;
  };
}

/** Every step edits inside a single textblock, before and after. */
function textOnly(tr: Transaction, oldDoc: PMNode) {
  let docs = oldDoc;
  for (let i = 0; i < tr.steps.length; i++) {
    const step = tr.steps[i];
    const next = tr.docs[i + 1] ?? tr.doc;
    let ok = true;
    step.getMap().forEach((oldStart, oldEnd, newStart, newEnd) => {
      if (!ok) return;
      const $a = docs.resolve(oldStart);
      const $b = docs.resolve(oldEnd);
      const $c = next.resolve(newStart);
      const $d = next.resolve(newEnd);
      ok =
        $a.parent.isTextblock &&
        $a.sameParent($b) &&
        $c.parent.isTextblock &&
        $c.sameParent($d);
    });
    if (!ok) return false;
    docs = next;
  }
  return true;
}

function mapItems(items: ReadonlyMap<string, FoldItem>, tr: Transaction) {
  const mapped = new Map<string, FoldItem>();
  for (const [key, item] of items) {
    mapped.set(key, { ...item, pos: tr.mapping.map(item.pos) });
  }
  return mapped;
}

function buildDecorations(
  doc: PMNode,
  items: ReadonlyMap<string, FoldItem>,
  folded: ReadonlySet<string>,
) {
  if (items.size === 0) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  for (const [key, item] of items) {
    const node = doc.nodeAt(item.pos);
    if (!node) continue;
    const isFoldedItem = folded.has(key);
    decorations.push(
      Decoration.node(item.pos, item.pos + node.nodeSize, {
        class: isFoldedItem ? "list-foldable is-folded" : "list-foldable",
      }),
      Decoration.widget(item.pos + 1, toggleWidget(key), {
        side: -1,
        ignoreSelection: true,
        key: `fold-${key}`,
      }),
    );
    if (isFoldedItem) {
      decorations.push(
        Decoration.node(
          item.pos + 1,
          item.pos + 1 + (node.firstChild?.nodeSize ?? 0),
          {
            "data-fold-count": String(item.hidden),
          },
        ),
      );
    }
  }
  return DecorationSet.create(doc, decorations);
}

/** The nested lists of a list item's DOM (a checklist item keeps them in its content div). */
function nestedLists(item: Element) {
  return item.querySelectorAll(
    ":scope > :is(ul, ol), :scope > div > :is(ul, ol)",
  );
}

/** Lists just opened by the user fade and slide in (D84); no height animation. */
function revealLists(view: EditorView, fold: FoldState) {
  if (prefersReducedMotion()) return;
  for (const key of fold.revealed) {
    const item = fold.items.get(key);
    const dom = item ? view.nodeDOM(item.pos) : null;
    if (!(dom instanceof Element)) continue;
    for (const list of nestedLists(dom)) {
      list.animate(
        [
          { opacity: 0, translate: "0 -0.25rem" },
          { opacity: 1, translate: "0 0" },
        ],
        {
          duration: DURATION.base * 1000,
          easing: `cubic-bezier(${EASE_CALM.join(", ")})`,
        },
      );
    }
  }
}

function listFoldPlugin(storageKey: string | null) {
  return new Plugin<FoldState>({
    key: listFoldKey,
    state: {
      init: (_config, state) => {
        const items = collectItems(state.doc);
        const folded = onlyKnown(loadFolds(storageKey), items);
        return {
          items,
          folded,
          revealed: [],
          decorations: buildDecorations(state.doc, items, folded),
        };
      },
      apply: (tr, prev, oldState, state) => {
        const meta = tr.getMeta(listFoldKey) as FoldMeta | undefined;
        if (!meta && !tr.docChanged) return prev;
        // Typing inside one line changes no list: move what is there instead
        // of walking the whole note again (a long note took ~12 ms a key).
        if (!meta && textOnly(tr, oldState.doc)) {
          return {
            ...prev,
            items: mapItems(prev.items, tr),
            revealed: [],
            decorations: prev.decorations.map(tr.mapping, tr.doc),
          };
        }
        let items = tr.docChanged ? collectItems(state.doc) : prev.items;
        if (items.size === 0 && prev.items.size === 0) items = prev.items;
        const folded = onlyKnown(meta ? meta.folded : prev.folded, items);
        if (!meta && items === prev.items && folded === prev.folded) {
          return prev;
        }
        return {
          items,
          folded,
          revealed: meta?.reveal
            ? [...prev.folded].filter((key) => !folded.has(key))
            : [],
          decorations: buildDecorations(state.doc, items, folded),
        };
      },
    },
    // Auto expand: a caret or selection that lands in hidden lines (Find,
    // arrow keys, undo, Tab) unfolds the items hiding it.
    appendTransaction: (transactions, _oldState, state) => {
      if (transactions.some((tr) => tr.getMeta(listFoldKey))) return null;
      if (!transactions.some((tr) => tr.selectionSet || tr.docChanged)) {
        return null;
      }
      return unhide(state, [state.selection.$from, state.selection.$to]);
    },
    props: {
      decorations: (state) => listFoldKey.getState(state)?.decorations,
      handleDOMEvents: {
        // Mousedown, not click: the caret and focus stay where they are.
        mousedown: (view, event) => {
          const toggle =
            event.target instanceof Element
              ? event.target.closest(".list-fold-toggle")
              : null;
          if (!(toggle instanceof HTMLElement) || event.button !== 0) {
            return false;
          }
          event.preventDefault();
          const tr = toggleFold(view.state, toggle.dataset.foldId ?? "");
          if (tr) view.dispatch(tr);
          return true;
        },
      },
    },
    view: () => ({
      update: (view, prevState) => {
        const prev = listFoldKey.getState(prevState);
        const next = listFoldKey.getState(view.state);
        if (!prev || !next || prev === next) return;
        if (prev.folded !== next.folded) {
          saveFolds(storageKey, next.folded);
          revealLists(view, next);
        }
        // Widgets keep their element (key per item); refresh their labels.
        if (prev.folded !== next.folded || next.folded.size > 0) {
          view.dom
            .querySelectorAll<HTMLElement>(".list-fold-toggle")
            .forEach((button) => labelToggle(button, next));
        }
      },
    }),
  });
}

/**
 * List folding (D97). `storageKey` (from `foldStorageKey`) keeps the folds of
 * one note on this device; without it folds last until the editor closes.
 */
export const ListFold = Extension.create<{ storageKey: string | null }>({
  name: "listFold",

  addOptions() {
    return { storageKey: null };
  },

  addProseMirrorPlugins() {
    return [listFoldPlugin(this.options.storageKey)];
  },

  addKeyboardShortcuts() {
    const run = (command: (state: EditorState) => Transaction | null) => () => {
      const tr = command(this.editor.state);
      if (!tr) return false;
      this.editor.view.dispatch(tr);
      return true;
    };
    // Shift+[ is `{` on Windows and Linux, where ProseMirror does not retry
    // by key position for Ctrl+Alt, so both names are bound.
    return {
      "Mod-Alt-[": run(foldAtCursor),
      "Mod-Alt-]": run(unfoldAtCursor),
      "Mod-Alt-Shift-[": run(collapseAll),
      "Mod-Alt-Shift-{": run(collapseAll),
      "Mod-Alt-Shift-]": run(expandAll),
      "Mod-Alt-Shift-}": run(expandAll),
    };
  },
});
