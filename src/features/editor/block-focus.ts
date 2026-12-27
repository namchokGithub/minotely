import { Extension, type Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  Plugin,
  PluginKey,
  Selection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { prefersReducedMotion } from "@/lib/motion";

/**
 * Focus and Zoom in (D122): a view state only, like folding (D97). One block
 * (a list line with its sub-lines, a heading with its section, or any other
 * block) stays as it is; everything else on the page is dimmed (Focus) or
 * hidden (Zoom in). Nothing is saved, synced, versioned or undone, and it ends
 * when the caret leaves the block, the block goes away, or on Esc.
 */

export type FocusMode = "focus" | "zoom";

type Target = {
  mode: FocusMode;
  /** Position before the focused block. */
  pos: number;
  /** Its node type, to notice when the block is gone. */
  type: string;
};

type FocusState = {
  target: Target | null;
  /** The focused range: the block, or a heading and its section. */
  from: number;
  to: number;
  decorations: DecorationSet;
};

const EMPTY: FocusState = {
  target: null,
  from: 0,
  to: 0,
  decorations: DecorationSet.empty,
};

export const blockFocusKey = new PluginKey<FocusState>("blockFocus");

const ITEM_TYPES = new Set(["listItem", "taskItem"]);

/** A heading's level, or a toggle heading's (D119); 0 for other blocks. */
function sectionLevel(node: PMNode): number {
  if (node.type.name === "heading") return Number(node.attrs.level) || 1;
  if (node.type.name === "details") return Number(node.attrs.heading) || 0;
  return 0;
}

/** The range a target covers in `doc`; null when its block is gone. */
function rangeOf(doc: PMNode, pos: number, type: string) {
  if (pos < 0 || pos >= doc.content.size) return null;
  const node = doc.nodeAt(pos);
  if (!node || node.isInline || node.type.name !== type) return null;
  let to = pos + node.nodeSize;
  if (node.type.name === "heading") {
    // A heading takes its section (D120): up to the next heading of the same
    // or a higher level in the same parent.
    const $pos = doc.resolve(pos);
    const parent = $pos.parent;
    const level = sectionLevel(node);
    for (let i = $pos.index() + 1; i < parent.childCount; i++) {
      const next = parent.child(i);
      const nextLevel = sectionLevel(next);
      if (nextLevel && nextLevel <= level) break;
      to += next.nodeSize;
    }
  }
  return { from: pos, to };
}

/** The labels of the list lines and toggles around `pos`, outermost first. */
function crumbsOf(doc: PMNode, pos: number) {
  const $pos = doc.resolve(pos);
  const crumbs: { pos: number; label: string }[] = [];
  for (let depth = 1; depth <= $pos.depth; depth++) {
    const node = $pos.node(depth);
    if (!ITEM_TYPES.has(node.type.name) && node.type.name !== "details") {
      continue;
    }
    const label = (node.firstChild?.textContent ?? "").trim();
    crumbs.push({
      pos: $pos.before(depth),
      label: label.length > 40 ? `${label.slice(0, 40)}…` : label || "Untitled",
    });
  }
  return crumbs;
}

function crumbsWidget(crumbs: { pos: number; label: string }[]) {
  return () => {
    const bar = document.createElement("div");
    bar.className = "zoom-crumbs";
    bar.contentEditable = "false";
    const add = (label: string, pos: number | null) => {
      if (bar.childElementCount > 0) {
        const slash = document.createElement("span");
        slash.className = "zoom-crumbs-sep";
        slash.textContent = "/";
        slash.setAttribute("aria-hidden", "true");
        bar.append(slash);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.tabIndex = -1;
      button.className = "zoom-crumb";
      button.textContent = label;
      if (pos === null) {
        button.dataset.zoomExit = "true";
        button.setAttribute("aria-label", "Zoom out to the whole page");
      } else {
        button.dataset.zoomPos = String(pos);
      }
      bar.append(button);
    };
    add("← Whole page", null);
    for (const crumb of crumbs) add(crumb.label, crumb.pos);
    return bar;
  };
}

/**
 * Every block outside `[from, to)`: the target's siblings, then the siblings
 * of each block around it, up to the page. Tables keep their cells.
 */
function buildDecorations(
  doc: PMNode,
  target: Target,
  from: number,
  to: number,
) {
  const className = target.mode === "zoom" ? "zoom-hidden" : "focus-dimmed";
  const decorations: Decoration[] = [];
  const $from = doc.resolve(from);
  const mark = (
    parent: PMNode,
    start: number,
    skip: (pos: number) => boolean,
  ) => {
    if (parent.type.name === "table" || parent.type.name === "tableRow") return;
    parent.forEach((child, offset) => {
      const pos = start + offset;
      if (skip(pos)) return;
      decorations.push(
        Decoration.node(pos, pos + child.nodeSize, { class: className }),
      );
    });
  };
  mark($from.parent, $from.start(), (pos) => pos >= from && pos < to);
  for (let depth = $from.depth; depth > 0; depth--) {
    const own = $from.before(depth);
    mark($from.node(depth - 1), $from.start(depth - 1), (pos) => pos === own);
  }
  if (target.mode === "zoom") {
    const crumbs = crumbsOf(doc, from);
    decorations.push(
      Decoration.widget(0, crumbsWidget(crumbs), {
        side: -1,
        ignoreSelection: true,
        key: `zoom-crumbs:${crumbs.map((c) => `${c.pos}:${c.label}`).join("|")}`,
      }),
    );
  }
  return DecorationSet.create(doc, decorations);
}

function stateFor(doc: PMNode, target: Target | null): FocusState {
  if (!target) return EMPTY;
  const range = rangeOf(doc, target.pos, target.type);
  if (!range) return EMPTY;
  return {
    target,
    ...range,
    decorations: buildDecorations(doc, target, range.from, range.to),
  };
}

/** The current Focus or Zoom in mode; null when the whole page shows. */
export function focusMode(state: EditorState): FocusMode | null {
  return blockFocusKey.getState(state)?.target?.mode ?? null;
}

/**
 * The block a Focus or Zoom in from the caret uses: the innermost list line,
 * else a heading (with its section) or the top-level block holding the caret.
 */
function blockAtCursor(state: EditorState): number | null {
  const { $head } = state.selection;
  for (let depth = $head.depth; depth > 0; depth--) {
    if (ITEM_TYPES.has($head.node(depth).type.name)) return $head.before(depth);
  }
  if ($head.depth === 0) return null;
  if ($head.parent.type.name === "heading") return $head.before();
  return $head.before(1);
}

/**
 * Focuses or zooms into the block at `pos` (the caret's block without it);
 * the same mode on the same block again shows the whole page.
 */
export function setFocus(
  state: EditorState,
  mode: FocusMode,
  pos: number | null = null,
): Transaction | null {
  const current = blockFocusKey.getState(state)?.target ?? null;
  const at = pos ?? current?.pos ?? blockAtCursor(state);
  if (at === null) return null;
  if (current && current.mode === mode && current.pos === at) {
    return exitFocus(state);
  }
  const node = state.doc.nodeAt(at);
  if (!node || node.isInline) return null;
  const target: Target = { mode, pos: at, type: node.type.name };
  const tr = state.tr
    .setMeta(blockFocusKey, { target })
    .setMeta("addToHistory", false);
  const range = rangeOf(state.doc, at, target.type);
  const { from, to } = state.selection;
  if (range && (from < range.from || to > range.to)) {
    // The caret moves into the block, so typing stays inside it.
    tr.setSelection(Selection.near(state.doc.resolve(at + 1)));
  }
  return tr;
}

export function exitFocus(state: EditorState): Transaction | null {
  if (!blockFocusKey.getState(state)?.target) return null;
  return state.tr
    .setMeta(blockFocusKey, { target: null })
    .setMeta("addToHistory", false);
}

/** Brings the focused block into view when Focus or Zoom in starts. */
function reveal(view: EditorView, focus: FocusState) {
  const dom = view.nodeDOM(focus.from);
  if (!(dom instanceof HTMLElement)) return;
  dom.scrollIntoView({
    block: focus.target?.mode === "zoom" ? "nearest" : "center",
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  });
}

function blockFocusPlugin() {
  return new Plugin<FocusState>({
    key: blockFocusKey,
    state: {
      init: () => EMPTY,
      apply: (tr, prev) => {
        const meta = tr.getMeta(blockFocusKey) as
          { target: Target | null } | undefined;
        if (meta) return stateFor(tr.doc, meta.target);
        if (!prev.target || !tr.docChanged) return prev;
        // Follow the block through edits; it ends when the block is gone.
        const target = { ...prev.target, pos: tr.mapping.map(prev.target.pos) };
        return stateFor(tr.doc, target);
      },
    },
    // A caret or selection that leaves the block (a click, arrow keys, Find,
    // undo) shows the whole page again.
    appendTransaction: (transactions, _oldState, state) => {
      if (transactions.some((tr) => tr.getMeta(blockFocusKey))) return null;
      const focus = blockFocusKey.getState(state);
      if (!focus?.target) return null;
      if (!transactions.some((tr) => tr.selectionSet || tr.docChanged)) {
        return null;
      }
      const { from, to } = state.selection;
      if (from >= focus.from && to <= focus.to) return null;
      return exitFocus(state);
    },
    props: {
      decorations: (state) => blockFocusKey.getState(state)?.decorations,
      attributes: (state): Record<string, string> => {
        const mode = focusMode(state);
        return mode ? { "data-focus-mode": mode } : {};
      },
      handleDOMEvents: {
        mousedown: (view, event) => {
          const crumb =
            event.target instanceof Element
              ? event.target.closest<HTMLElement>(".zoom-crumb")
              : null;
          if (!crumb || event.button !== 0) return false;
          event.preventDefault();
          const pos = Number(crumb.dataset.zoomPos);
          const tr =
            crumb.dataset.zoomExit || !Number.isFinite(pos)
              ? exitFocus(view.state)
              : setFocus(view.state, "zoom", pos);
          if (tr) view.dispatch(tr);
          return true;
        },
      },
    },
    view: () => ({
      update: (view, prevState) => {
        const prev = blockFocusKey.getState(prevState);
        const next = blockFocusKey.getState(view.state);
        if (!next?.target || prev === next) return;
        if (
          prev?.target?.mode !== next.target.mode ||
          prev.target.pos !== next.target.pos
        ) {
          requestAnimationFrame(() => {
            if (!view.isDestroyed) reveal(view, next);
          });
        }
      },
    }),
  });
}

/** Focus (Mod+Shift+.) and Zoom in (Mod+Alt+Z) on one block (D122); Esc ends both. */
export const BlockFocus = Extension.create({
  name: "blockFocus",
  // After menus (`/`, `@`, `#`) so their Esc closes them first.
  priority: 50,

  addProseMirrorPlugins() {
    return [blockFocusPlugin()];
  },

  addKeyboardShortcuts() {
    const run = (tr: Transaction | null) => {
      if (!tr) return false;
      this.editor.view.dispatch(tr);
      return true;
    };
    // Not Mod+. (Superscript), Mod+Alt+. (taken by browser extensions) or
    // Mod+Alt+F (Find and replace on macOS, D59).
    return {
      "Mod-Shift-.": () => run(setFocus(this.editor.state, "focus")),
      "Mod-Alt-z": () => run(setFocus(this.editor.state, "zoom")),
      Escape: () => run(exitFocus(this.editor.state)),
    };
  },
});

/** Runs a Focus command on an editor (the ⠿ menu, the stats bar). */
export function runFocus(
  editor: Editor,
  command: (state: EditorState) => Transaction | null,
) {
  const tr = command(editor.state);
  if (tr) editor.view.dispatch(tr);
}
