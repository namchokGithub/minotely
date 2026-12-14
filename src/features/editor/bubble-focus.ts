import type { Editor } from "@tiptap/react";
import type { EditorView } from "@tiptap/pm/view";

/** Class on every floating editor menu (text, link, image, divider). */
export const BUBBLE_CLASS = "editor-bubble";

const BUBBLE_KEYS = [
  "floatingToolbar",
  "linkBubble",
  "imageToolbar",
  "dividerToolbar",
];

/**
 * Focus is in the editor, a floating menu, or a dropdown or popover opened
 * from one. Our `shouldShow` checks replace Tiptap's default, which held this
 * check; without it a menu came back after the editor lost focus.
 */
export function editorFocusScope(view: EditorView) {
  if (view.hasFocus()) return true;
  const active = document.activeElement;
  return (
    active instanceof Element &&
    active.closest(`.${BUBBLE_CLASS}, [data-radix-popper-content-wrapper]`) !==
      null
  );
}

/**
 * Hides the floating menus once focus has left the editor and its menus.
 * Tiptap skips one blur after any mousedown on a menu, so a click on a
 * menu that kept focus in the editor left the next real blur ignored and the
 * menu stuck on screen. A meta-only transaction: no save, no history.
 */
export function hideMenusOnBlur(editor: Editor) {
  let timer = 0;
  const onBlur = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (editor.isDestroyed || editorFocusScope(editor.view)) return;
      const tr = editor.state.tr.setMeta("addToHistory", false);
      for (const key of BUBBLE_KEYS) tr.setMeta(key, "hide");
      editor.view.dispatch(tr);
    });
  };
  editor.on("blur", onBlur);
  return () => {
    window.clearTimeout(timer);
    editor.off("blur", onBlur);
  };
}
