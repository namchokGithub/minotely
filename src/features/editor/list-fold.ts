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
 * Folding list items and code blocks (D97): a view state only. The folded set
 * never changes the document, so folding is not saved, synced, versioned or
 * undone. A list item can fold when it has a nested list; its key is its first
 * paragraph's block id (D48), since list items have no id of their own. A code
 * block can fold when it has more than `PREVIEW_LINES` lines; its key is its
 * own block id. A heading folds its section (D120): the blocks after it in the
 * same parent, up to the next heading (or toggle heading) of the same or a
 * higher level; its key is its own block id.
 */

const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);
const ITEM_TYPES = new Set(["listItem", "taskItem"]);
const CODE_TYPE = "codeBlock";
/** A folded code block still shows this many lines. */
const PREVIEW_LINES = 3;
/** At most this many folded items are remembered per note. */
const MAX_FOLDS = 500;

type FoldItem = {
  /** A list item hides its nested lists; a code block, its lines after the preview; a heading, its section. */
  kind: "list" | "code" | "heading";
  /** Position before the list item or code block. */
  pos: number;
  /** List items (all depths), code lines or section blocks hidden when it is folded. */
  hidden: number;
};

type FoldState = {
  /** Every foldable item in the document, by key. */
  items: ReadonlyMap<string, FoldItem>;
  /** Folded keys; always keys of `items`. */
  folded: ReadonlySet<string>;
  /** Optional per-heading fold boundary: block id where that folded heading stops hiding blocks. */
  stops: ReadonlyMap<string, string>;
  /** Keys just opened by the user, so their lists fade in once. */
  revealed: readonly string[];
  decorations: DecorationSet;
};

type FoldMeta = {
  folded: ReadonlySet<string>;
  reveal: boolean;
  stops?: ReadonlyMap<string, string>;
};

const EMPTY_STOPS: ReadonlyMap<string, string> = new Map();

export const listFoldKey = new PluginKey<FoldState>("listFold");

export const foldStorageKey = (uid: string, noteId: string) =>
  `minotely:folds:${uid}:${noteId}`;

function idOf(node: PMNode | null | undefined): string | null {
  const id: unknown = node?.attrs.id;
  return typeof id === "string" && id ? id : null;
}

/** Lines in a code block: one more than its line breaks. */
function codeLines(node: PMNode) {
  let lines = 1;
  node.forEach((child) => {
    const text = child.text ?? "";
    for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) {
      lines++;
    }
  });
  return lines;
}

/** Offset in a code block of the line break after the preview; -1 when none. */
function previewEnd(node: PMNode) {
  let breaks = 0;
  let end = -1;
  let offset = 0;
  node.forEach((child) => {
    const text = child.text ?? "";
    let i = text.indexOf("\n");
    while (end < 0 && i >= 0) {
      if (++breaks === PREVIEW_LINES) end = offset + i;
      i = text.indexOf("\n", i + 1);
    }
    offset += child.nodeSize;
  });
  return end;
}

/**
 * The fold key of a list item with a nested list or of a code block with
 * hidden lines; null for anything else.
 */
/** A heading's level, or a toggle heading's (D119); 0 for other blocks. */
function sectionLevel(node: PMNode): number {
  if (node.type.name === "heading") return Number(node.attrs.level) || 1;
  if (node.type.name === "details") return Number(node.attrs.heading) || 0;
  return 0;
}

/** Headings among `parent`'s children with at least one block in their section. */
function addSections(
  parent: PMNode,
  start: number,
  items: Map<string, FoldItem>,
  stops: ReadonlyMap<string, string>,
) {
  const children: { node: PMNode; pos: number }[] = [];
  parent.forEach((node, offset) =>
    children.push({ node, pos: start + offset }),
  );
  children.forEach(({ node, pos }, index) => {
    if (node.type.name !== "heading") return;
    const key = idOf(node);
    if (!key || items.has(key)) return;
    const level = sectionLevel(node);
    const stopId = stops.get(key);
    let hidden = 0;
    for (let next = index + 1; next < children.length; next++) {
      const child = children[next].node;
      if (stopId && idOf(child) === stopId) break;
      const nextLevel = sectionLevel(child);
      if (nextLevel && nextLevel <= level) break;
      hidden++;
    }
    if (hidden > 0) items.set(key, { kind: "heading", pos, hidden });
  });
}

/**
 * The fold key of a block in `state`: a list line with nested lines, a long
 * code block, or a heading with a section; null when it cannot fold.
 */
export function foldableKey(state: EditorState, node: PMNode): string | null {
  if (node.type.name !== "heading") return foldKeyOf(node);
  const key = idOf(node);
  return key && listFoldKey.getState(state)?.items.has(key) ? key : null;
}

export function foldKeyOf(node: PMNode): string | null {
  if (node.type.name === CODE_TYPE) {
    return codeLines(node) > PREVIEW_LINES ? idOf(node) : null;
  }
  if (!ITEM_TYPES.has(node.type.name)) return null;
  const id = idOf(node.firstChild);
  if (!id) return null;
  let nested = false;
  node.forEach((child) => {
    if (LIST_TYPES.has(child.type.name)) nested = true;
  });
  return nested ? id : null;
}

export function isFolded(state: EditorState, key: string) {
  return listFoldKey.getState(state)?.folded.has(key) ?? false;
}

/** A code block's fold state for its view; null when it cannot fold. */
export function foldInfo(state: EditorState, key: string) {
  const fold = listFoldKey.getState(state);
  const item = fold?.items.get(key);
  if (!fold || !item) return null;
  return { folded: fold.folded.has(key), hidden: item.hidden };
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

function collectItems(
  doc: PMNode,
  stops: ReadonlyMap<string, string>,
): Map<string, FoldItem> {
  const items = new Map<string, FoldItem>();
  addSections(doc, 0, items, stops);
  doc.descendants((node, pos) => {
    if (node.type.name === CODE_TYPE) {
      const key = idOf(node);
      const hidden = codeLines(node) - PREVIEW_LINES;
      if (key && hidden > 0 && !items.has(key)) {
        items.set(key, { kind: "code", pos, hidden });
      }
      return false;
    }
    if (node.isTextblock) return false;
    if (node.type.name !== "table" && node.type.name !== "tableRow") {
      addSections(node, pos + 1, items, stops);
    }
    const key = foldKeyOf(node);
    if (key && !items.has(key)) {
      let hidden = 0;
      node.forEach((child) => {
        if (LIST_TYPES.has(child.type.name)) hidden += countItems(child);
      });
      items.set(key, {
        kind: "list",
        pos,
        hidden,
      });
    }
    return true;
  });
  return items;
}

/** Keeps only stop boundaries for currently folded headings whose target block still exists. */
function pruneStops(
  stops: ReadonlyMap<string, string>,
  folded: ReadonlySet<string>,
  doc: PMNode,
): ReadonlyMap<string, string> {
  if (stops.size === 0 || folded.size === 0) return EMPTY_STOPS;
  const wanted = new Set<string>();
  for (const [key, stopId] of stops) {
    if (folded.has(key)) wanted.add(stopId);
  }
  if (wanted.size === 0) return EMPTY_STOPS;
  const found = new Set<string>();
  doc.descendants((node) => {
    const id = idOf(node);
    if (id && wanted.has(id)) found.add(id);
    return !node.isTextblock && found.size < wanted.size;
  });
  let unchanged = true;
  for (const [key, stopId] of stops) {
    if (!folded.has(key) || !found.has(stopId)) {
      unchanged = false;
      break;
    }
  }
  if (unchanged) return stops;
  const next = new Map<string, string>();
  for (const [key, stopId] of stops) {
    if (folded.has(key) && found.has(stopId)) next.set(key, stopId);
  }
  return next.size === 0 ? EMPTY_STOPS : next;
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

/**
 * Folded items that hide `$pos`, outermost first, each with `end`: the end of
 * its visible part (the folded list line, or the code preview's last line).
 */
function hidersOf(
  $pos: ResolvedPos,
  folded: ReadonlySet<string>,
  stops: ReadonlyMap<string, string> = EMPTY_STOPS,
) {
  const hiders: { key: string; end: number }[] = [];
  if (folded.size === 0) return hiders;
  for (let depth = 1; depth < $pos.depth; depth++) {
    const node = $pos.node(depth);
    const key = foldKeyOf(node);
    if (
      key &&
      folded.has(key) &&
      LIST_TYPES.has($pos.node(depth + 1).type.name)
    ) {
      const line = node.firstChild?.content.size ?? 0;
      hiders.push({ key, end: $pos.start(depth) + 1 + line });
    }
  }
  // Blocks in a folded heading's section, at any depth (D120).
  for (let depth = 1; depth <= $pos.depth; depth++) {
    const parent = $pos.node(depth - 1);
    const index = $pos.index(depth - 1);
    const start = $pos.start(depth - 1);
    // A heading ends any preceding section of the same or lower level, so only
    // strictly higher-level headings (smaller level number) can hide it.
    let lowest = sectionLevel($pos.node(depth)) || Infinity;
    let offset = 0;
    const before: { node: PMNode; pos: number }[] = [];
    for (let i = 0; i < index; i++) {
      const child = parent.child(i);
      before.push({ node: child, pos: start + offset });
      offset += child.nodeSize;
    }
    const seenIds = new Set<string>();
    const currentId = idOf($pos.node(depth));
    if (currentId) seenIds.add(currentId);
    for (let i = before.length - 1; i >= 0 && lowest > 1; i--) {
      const { node, pos } = before[i];
      const level = sectionLevel(node);
      if (level && level < lowest) {
        lowest = level;
        const key = node.type.name === "heading" ? idOf(node) : null;
        if (key && folded.has(key)) {
          const stopId = stops.get(key);
          if (!stopId || !seenIds.has(stopId)) {
            hiders.push({ key, end: pos + 1 + node.content.size });
          }
        }
      }
      const nodeId = idOf(node);
      if (nodeId) seenIds.add(nodeId);
    }
  }
  const code = $pos.parent;
  const key = code.type.name === CODE_TYPE ? idOf(code) : null;
  if (key && folded.has(key)) {
    const end = previewEnd(code);
    if (end >= 0 && $pos.parentOffset > end) {
      hiders.push({ key, end: $pos.start() + end });
    }
  }
  return hiders;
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
  const prevStops = listFoldKey.getState(state)?.stops ?? EMPTY_STOPS;
  const meta: FoldMeta = { folded, reveal };
  const tr = state.tr.setMeta(listFoldKey, meta).setMeta("addToHistory", false);
  const { $from, $to } = state.selection;
  const [hider] = [
    ...hidersOf($from, folded, prevStops),
    ...hidersOf($to, folded, prevStops),
  ];
  if (hider) tr.setSelection(TextSelection.create(state.doc, hider.end));
  return tr;
}

/**
 * Inserts a new paragraph at the end of the document outside any collapsed
 * heading section, placing the cursor in it without expanding those headings.
 * Returns null when the end of the document is not hidden by a collapsed heading.
 */
export function appendAfterFoldedEnd(state: EditorState): Transaction | null {
  const fold = listFoldKey.getState(state);
  if (!fold || fold.folded.size === 0) return null;
  const endPos = state.doc.content.size;
  const $end = TextSelection.near(state.doc.resolve(endPos), -1).$from;
  const headingHiders = hidersOf($end, fold.folded, fold.stops).filter(
    (h) => fold.items.get(h.key)?.kind === "heading",
  );
  if (headingHiders.length === 0) return null;
  const stopId = crypto.randomUUID();
  const nextStops = new Map(fold.stops);
  for (const hider of headingHiders) nextStops.set(hider.key, stopId);
  const tr = state.tr
    .insert(endPos, state.schema.nodes.paragraph.create({ id: stopId }))
    .setMeta(listFoldKey, {
      folded: fold.folded,
      stops: nextStops,
      reveal: false,
    } satisfies FoldMeta);
  tr.setSelection(TextSelection.create(tr.doc, endPos + 1));
  return tr.scrollIntoView();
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
    const node = $head.node(depth);
    const key = node.type.name === "heading" ? idOf(node) : foldKeyOf(node);
    if (key) keys.push(key);
  }
  return keys;
}

/** Folds the innermost open item around the cursor (pressed again: the next one out). */
export function foldAtCursor(state: EditorState) {
  const fold = listFoldKey.getState(state);
  if (!fold) return null;
  const key = itemsAtCursor(state).find(
    (k) => fold.items.has(k) && !fold.folded.has(k),
  );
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
    for (const { key } of hidersOf($pos, fold.folded, fold.stops)) {
      open.add(key);
    }
  }
  if (open.size === 0) return null;
  const meta: FoldMeta = {
    folded: new Set([...fold.folded].filter((key) => !open.has(key))),
    reveal: false,
  };
  return state.tr.setMeta(listFoldKey, meta).setMeta("addToHistory", false);
}

function isValidFoldId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 64;
}

/** Saved folds of a note on this device; anything unexpected is ignored. */
function loadFolds(storageKey: string | null): {
  folded: ReadonlySet<string>;
  stops: ReadonlyMap<string, string>;
} {
  if (!storageKey) return { folded: new Set(), stops: EMPTY_STOPS };
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(storageKey) ?? "[]",
    );
    if (Array.isArray(parsed)) {
      return {
        folded: new Set(parsed.filter(isValidFoldId).slice(0, MAX_FOLDS)),
        stops: EMPTY_STOPS,
      };
    }
    if (parsed && typeof parsed === "object") {
      const record = parsed as { folded?: unknown; stops?: unknown };
      const folded = new Set(
        Array.isArray(record.folded)
          ? record.folded.filter(isValidFoldId).slice(0, MAX_FOLDS)
          : [],
      );
      const stops = new Map<string, string>();
      if (record.stops && typeof record.stops === "object") {
        for (const [k, v] of Object.entries(
          record.stops as Record<string, unknown>,
        )) {
          if (folded.has(k) && isValidFoldId(v)) stops.set(k, v);
        }
      }
      return { folded, stops: stops.size === 0 ? EMPTY_STOPS : stops };
    }
    return { folded: new Set(), stops: EMPTY_STOPS };
  } catch {
    return { folded: new Set(), stops: EMPTY_STOPS };
  }
}

function saveFolds(
  storageKey: string | null,
  folded: ReadonlySet<string>,
  stops: ReadonlyMap<string, string>,
) {
  if (!storageKey) return;
  try {
    if (folded.size === 0) localStorage.removeItem(storageKey);
    else if (stops.size === 0) {
      localStorage.setItem(
        storageKey,
        JSON.stringify([...folded].slice(0, MAX_FOLDS)),
      );
    } else {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          folded: [...folded].slice(0, MAX_FOLDS),
          stops: Object.fromEntries(stops),
        }),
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
  const item = fold.items.get(key);
  const hidden = item?.hidden ?? 0;
  const section = item?.kind === "heading";
  const what = section ? "section" : "list";
  const unit = section
    ? hidden === 1
      ? "block"
      : "blocks"
    : hidden === 1
      ? "item"
      : "items";
  button.setAttribute("aria-expanded", String(!folded));
  button.setAttribute(
    "aria-label",
    folded ? `Expand ${what} (${hidden} hidden ${unit})` : `Collapse ${what}`,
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

/**
 * When every step edits inside a single textblock, before and after: the
 * positions in `tr.doc` of the code blocks that gained or lost a line break.
 * Null when a step crosses a block boundary.
 */
function textOnly(tr: Transaction, oldDoc: PMNode): number[] | null {
  const code: number[] = [];
  let docs = oldDoc;
  for (let i = 0; i < tr.steps.length; i++) {
    const step = tr.steps[i];
    const next = tr.docs[i + 1] ?? tr.doc;
    let ok = true;
    let sawRange = false;
    step.getMap().forEach((oldStart, oldEnd, newStart, newEnd) => {
      sawRange = true;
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
      if (
        ok &&
        $c.parent.type.name === CODE_TYPE &&
        ($a.parent
          .textBetween($a.parentOffset, $b.parentOffset)
          .includes("\n") ||
          $c.parent
            .textBetween($c.parentOffset, $d.parentOffset)
            .includes("\n"))
      ) {
        code.push(tr.mapping.slice(i + 1).map($c.before()));
      }
    });
    // Empty step maps (AttrStep from UniqueID or heading level changes) can
    // change fold keys or section boundaries and must re-collect items.
    if (!ok || !sawRange) return null;
    docs = next;
  }
  return code;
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
    // A code block's own view draws its chevron and hidden-line count.
    if (item.kind === "code") {
      if (isFoldedItem) {
        decorations.push(
          Decoration.node(item.pos, item.pos + node.nodeSize, {
            class: "code-folded",
          }),
        );
      }
      continue;
    }
    if (item.kind === "heading") {
      decorations.push(
        Decoration.node(item.pos, item.pos + node.nodeSize, {
          class: isFoldedItem
            ? "heading-foldable is-folded"
            : "heading-foldable",
          ...(isFoldedItem ? { "data-fold-count": String(item.hidden) } : {}),
        }),
        Decoration.widget(item.pos + 1, toggleWidget(key), {
          side: -1,
          ignoreSelection: true,
          key: `fold-${key}`,
        }),
      );
      if (isFoldedItem) {
        // The section's blocks are hidden by CSS; the document is unchanged.
        let pos = item.pos + node.nodeSize;
        for (let i = 0; i < item.hidden; i++) {
          const block = doc.nodeAt(pos);
          if (!block) break;
          decorations.push(
            Decoration.node(pos, pos + block.nodeSize, {
              class: "section-folded",
            }),
          );
          pos += block.nodeSize;
        }
      }
      continue;
    }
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
  let pointerHeadingPos: { pos: number; at: number } | null = null;
  return new Plugin<FoldState>({
    key: listFoldKey,
    state: {
      init: (_config, state) => {
        const saved = loadFolds(storageKey);
        const initialStops = pruneStops(saved.stops, saved.folded, state.doc);
        const items = collectItems(state.doc, initialStops);
        const folded = onlyKnown(saved.folded, items);
        const stops = pruneStops(initialStops, folded, state.doc);
        return {
          items,
          folded,
          stops,
          revealed: [],
          decorations: buildDecorations(state.doc, items, folded),
        };
      },
      apply: (tr, prev, oldState, state) => {
        const meta = tr.getMeta(listFoldKey) as FoldMeta | undefined;
        if (!meta && !tr.docChanged) return prev;
        // Typing inside one line changes no list: move what is there instead
        // of walking the whole note again (a long note took ~12 ms a key).
        const code = meta ? null : textOnly(tr, oldState.doc);
        if (code) {
          const items = mapItems(prev.items, tr);
          // A line break typed or deleted in a code block: recount its lines.
          for (const pos of code) {
            const node = tr.doc.nodeAt(pos);
            const key = idOf(node);
            if (!node || !key) continue;
            const hidden = codeLines(node) - PREVIEW_LINES;
            if (hidden > 0) items.set(key, { kind: "code", pos, hidden });
            else items.delete(key);
          }
          const folded = onlyKnown(prev.folded, items);
          const stops =
            folded === prev.folded
              ? prev.stops
              : pruneStops(prev.stops, folded, tr.doc);
          return {
            items,
            folded,
            stops,
            revealed: [],
            // A code block's decoration has no count; only a dropped fold
            // (the block is down to three lines) changes them.
            decorations:
              folded === prev.folded
                ? prev.decorations.map(tr.mapping, tr.doc)
                : buildDecorations(tr.doc, items, folded),
          };
        }
        const candidateFolded = meta ? meta.folded : prev.folded;
        const candidateStops = pruneStops(
          meta?.stops ?? prev.stops,
          candidateFolded,
          state.doc,
        );
        let items =
          tr.docChanged || candidateStops !== prev.stops
            ? collectItems(state.doc, candidateStops)
            : prev.items;
        if (items.size === 0 && prev.items.size === 0) items = prev.items;
        const folded = onlyKnown(candidateFolded, items);
        const stops =
          folded === candidateFolded
            ? candidateStops
            : pruneStops(candidateStops, folded, state.doc);
        if (
          !meta &&
          items === prev.items &&
          folded === prev.folded &&
          stops === prev.stops
        ) {
          return prev;
        }
        return {
          items,
          folded,
          stops,
          revealed: meta?.reveal
            ? [...prev.folded].filter((key) => !folded.has(key))
            : [],
          decorations: buildDecorations(state.doc, items, folded),
        };
      },
    },
    // Auto expand: a caret or selection that lands in hidden lines (Find,
    // arrow keys, undo, Tab) unfolds the items or code blocks hiding it.
    // Pointer clicks cannot target `display: none` blocks, so if a click near a
    // heading's margin/widget leaks into a preceding folded section, snap the
    // caret to the clicked heading (or the folded heading's end) without
    // expanding the folded section.
    appendTransaction: (transactions, _oldState, state) => {
      if (transactions.some((tr) => tr.getMeta(listFoldKey))) return null;
      const docChanged = transactions.some((tr) => tr.docChanged);
      const selectionSet = transactions.some((tr) => tr.selectionSet);
      if (!selectionSet && !docChanged) return null;
      const pointerOnly =
        !docChanged &&
        selectionSet &&
        state.selection.empty &&
        transactions.some((tr) => Boolean(tr.getMeta("pointer")));
      if (pointerOnly) {
        const fold = listFoldKey.getState(state);
        const hiders = fold
          ? hidersOf(state.selection.$from, fold.folded, fold.stops)
          : [];
        if (fold && hiders.length > 0) {
          const clicked =
            pointerHeadingPos && Date.now() - pointerHeadingPos.at < 300
              ? pointerHeadingPos.pos
              : null;
          pointerHeadingPos = null;
          let targetPos = hiders[0].end;
          if (
            clicked !== null &&
            clicked >= 0 &&
            clicked <= state.doc.content.size
          ) {
            const $clicked = state.doc.resolve(clicked);
            if (hidersOf($clicked, fold.folded, fold.stops).length === 0) {
              targetPos = clicked;
            }
          }
          return state.tr
            .setSelection(TextSelection.near(state.doc.resolve(targetPos)))
            .setMeta("addToHistory", false);
        }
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
          if (toggle instanceof HTMLElement && event.button === 0) {
            pointerHeadingPos = null;
            event.preventDefault();
            const tr = toggleFold(view.state, toggle.dataset.foldId ?? "");
            if (tr) view.dispatch(tr);
            return true;
          }
          if (event.button === 0 && event.target instanceof Element) {
            const headingEl = event.target.closest("h1, h2, h3, h4, h5, h6");
            if (
              headingEl &&
              view.dom.contains(headingEl) &&
              !headingEl.classList.contains("section-folded")
            ) {
              try {
                pointerHeadingPos = {
                  pos: view.posAtDOM(headingEl, 0),
                  at: Date.now(),
                };
              } catch {
                pointerHeadingPos = null;
              }
            } else {
              pointerHeadingPos = null;
            }
          }
          return false;
        },
      },
    },
    view: () => ({
      update: (view, prevState) => {
        const prev = listFoldKey.getState(prevState);
        const next = listFoldKey.getState(view.state);
        if (!prev || !next || prev === next) return;
        if (prev.folded !== next.folded || prev.stops !== next.stops) {
          saveFolds(storageKey, next.folded, next.stops);
        }
        if (prev.folded !== next.folded) {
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
 * List and code block folding (D97). `storageKey` (from `foldStorageKey`)
 * keeps the folds of one note on this device; without it folds last until the
 * editor closes.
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
