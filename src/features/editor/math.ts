import type { Editor, NodeViewRenderer, Range } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import "katex/dist/katex.min.css";
import { requestMath, type MathKind } from "./math-request";

/** A bad formula shows in red instead of breaking the note. */
const katexOptions = { throwOnError: false, strict: false } as const;

/**
 * Inline `$…$` in pasted or imported Markdown: no space just inside the
 * dollars and no digit right after the closing one, so "$5 and $10" stays text.
 */
const INLINE_MARKDOWN = /^\$(?=\S)([^$\n]*?\S)\$(?!\d)/;

const kindOf = (node: PMNode): MathKind =>
  node.type.name === "blockMath" ? "block" : "inline";

/** Edits (or removes, on an empty answer) the equation at `pos`. */
export async function editMathAt(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || !isMath(node) || !editor.isEditable) return;
  const latex = await requestMath(kindOf(node), node.attrs.latex ?? "", true);
  if (latex === null || editor.isDestroyed) return;
  const now = editor.state.doc.nodeAt(pos);
  if (!now || now.type !== node.type) return;
  if (latex === "") {
    editor
      .chain()
      .focus()
      .deleteRange({ from: pos, to: pos + now.nodeSize })
      .run();
    return;
  }
  editor
    .chain()
    .focus()
    .command(({ tr }) => {
      tr.setNodeMarkup(pos, undefined, { ...now.attrs, latex });
      tr.setSelection(NodeSelection.create(tr.doc, pos));
      return true;
    })
    .run();
}

/** `/` Equation and Inline equation: asks first, then inserts at the trigger. */
export async function insertMath(editor: Editor, range: Range, kind: MathKind) {
  editor.chain().focus().deleteRange(range).run();
  const at = editor.state.selection.from;
  const latex = await requestMath(kind, "", false);
  if (!latex || editor.isDestroyed) {
    editor.commands.focus();
    return;
  }
  editor
    .chain()
    .focus()
    .insertContentAt(at, {
      type: kind === "block" ? "blockMath" : "inlineMath",
      attrs: { latex },
    })
    .run();
}

const isMath = (node: PMNode) =>
  node.type.name === "blockMath" || node.type.name === "inlineMath";

/**
 * Equations (D106): KaTeX, inline (`$$x$$` while typing, `$x$` in Markdown) or
 * a block (`$$$x$$$` on its own line, `$$ … $$` in Markdown). Click one, or
 * select it and press Enter, to edit it in a dialog. The LaTeX is part of the
 * search text.
 */
const mathParts = {
  // Tiptap asks every extension about every node: only equations get this.
  extendNodeSchema(extension: { name: string }) {
    return extension.name === "blockMath" || extension.name === "inlineMath"
      ? { leafText: (node: PMNode) => String(node.attrs.latex ?? "") }
      : {};
  },
};

export const MathBlock = BlockMath.extend({
  ...mathParts,
  addOptions() {
    return { ...this.parent!(), katexOptions };
  },
  addNodeView() {
    const parent = this.parent?.();
    return parent ? clickToEdit(parent, this.editor) : null;
  },
  addKeyboardShortcuts() {
    return { Enter: () => editSelected(this.editor) };
  },
});

export const MathInline = InlineMath.extend({
  ...mathParts,
  addOptions() {
    return { ...this.parent!(), katexOptions };
  },
  addNodeView() {
    const parent = this.parent?.();
    return parent ? clickToEdit(parent, this.editor) : null;
  },
  addKeyboardShortcuts() {
    return { Enter: () => editSelected(this.editor) };
  },
  markdownTokenizer: {
    name: "inlineMath",
    level: "inline",
    start: (src: string) => src.indexOf("$"),
    tokenize: (src: string) => {
      const match = INLINE_MARKDOWN.exec(src);
      if (!match) return undefined;
      return { type: "inlineMath", raw: match[0], latex: match[1].trim() };
    },
  },
});

function editSelected(editor: Editor) {
  const { selection } = editor.state;
  if (!(selection instanceof NodeSelection) || !isMath(selection.node)) {
    return false;
  }
  void editMathAt(editor, selection.from);
  return true;
}

/** Wraps the package's node view: a click opens the edit dialog. */
function clickToEdit(
  parent: NodeViewRenderer,
  editor: Editor,
): NodeViewRenderer {
  return (props) => {
    const view = parent(props);
    const dom = view.dom as HTMLElement;
    dom.classList.toggle("math-editable", editor.isEditable);
    dom.title = editor.isEditable ? "Edit equation" : "";
    const onClick = (event: MouseEvent) => {
      if (!editor.isEditable) return;
      event.preventDefault();
      event.stopPropagation();
      const pos = typeof props.getPos === "function" ? props.getPos() : null;
      if (typeof pos === "number") void editMathAt(editor, pos);
    };
    dom.addEventListener("click", onClick);
    return {
      ...view,
      destroy() {
        dom.removeEventListener("click", onClick);
        view.destroy?.();
      },
    };
  };
}
