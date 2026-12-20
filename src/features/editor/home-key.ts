import { Extension } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { isMac } from "@/lib/shortcuts";

/**
 * Home moves the caret to the start of the line on screen (a wrapped line
 * counts as its own line); Shift+Home selects to there. Windows and Linux
 * browsers already do this; on a Mac, Home scrolls the page instead, so there
 * the browser's own line-boundary move is used.
 */
export const HomeKey = Extension.create({
  name: "homeKey",
  addKeyboardShortcuts() {
    const toLineStart = (extend: boolean) => {
      if (!isMac) return false;
      const { view } = this.editor;
      if (!(view.state.selection instanceof TextSelection)) return false;
      const selection = view.dom.ownerDocument.getSelection();
      if (!selection) return false;
      selection.modify(extend ? "extend" : "move", "backward", "lineboundary");
      return true;
    };
    return {
      Home: () => toLineStart(false),
      "Shift-Home": () => toLineStart(true),
    };
  },
});
