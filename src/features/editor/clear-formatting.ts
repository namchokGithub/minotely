import { Extension, type Editor } from "@tiptap/react";
import {
  getSelectedBlockPositions,
  KEEP_BLOCK_SELECTION,
} from "./block-selection";

/** Links stay: clearing formatting keeps where the text points. */
const KEPT_MARKS = new Set(["link"]);

/**
 * Removes inline formatting from the selected text, or from every selected
 * block (block selection, D48): bold, italic, underline, strike, code,
 * highlight, color and font, super/subscript, keys. Blocks (headings, lists)
 * and links stay. One undo step; false when nothing is selected.
 */
export function clearFormatting(editor: Editor): boolean {
  const { state, view } = editor;
  const blocks = getSelectedBlockPositions(state);
  const ranges =
    blocks.length > 0
      ? blocks.map((pos) => ({
          from: pos,
          to: pos + (state.doc.nodeAt(pos)?.nodeSize ?? 0),
        }))
      : state.selection.empty
        ? []
        : state.selection.ranges.map((r) => ({
            from: r.$from.pos,
            to: r.$to.pos,
          }));
  if (ranges.length === 0) return false;
  const types = Object.values(state.schema.marks).filter(
    (type) => !KEPT_MARKS.has(type.name),
  );
  const tr = state.tr;
  for (const { from, to } of ranges) {
    for (const type of types) tr.removeMark(from, to, type);
  }
  tr.setStoredMarks(null);
  if (blocks.length > 0) tr.setMeta(KEEP_BLOCK_SELECTION, true);
  if (!tr.docChanged) return false;
  view.dispatch(tr);
  return true;
}

/** Ctrl/⌘+\ clears formatting, as in Google Docs. */
export const ClearFormatting = Extension.create({
  name: "clearFormatting",

  addKeyboardShortcuts() {
    return { "Mod-\\": () => clearFormatting(this.editor) };
  },
});
