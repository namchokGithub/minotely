import type { Editor } from "@tiptap/react";
import { editorFocusScope } from "./bubble-focus";
import { BubbleMenu } from "@tiptap/react/menus";
import { NodeSelection } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import { getSelectedBlockPositions } from "./block-selection";
import { EditorToolbar } from "./editor-toolbar";

/**
 * Floating toolbar over a text selection (D48): Bold, Italic, Text color,
 * Highlight and Link, the same controls as the top toolbar. Not shown for an
 * empty selection, a whole selected block, a multi-block selection, inside
 * code blocks, or on a link (the link bar shows there).
 */
export function FloatingToolbar({ editor }: { editor: Editor }) {
  return (
    <BubbleMenu
      editor={editor}
      pluginKey="floatingToolbar"
      shouldShow={({ editor: e, state }) =>
        e.isEditable &&
        editorFocusScope(e.view) &&
        !state.selection.empty &&
        !(state.selection instanceof NodeSelection) &&
        !(state.selection instanceof CellSelection) &&
        getSelectedBlockPositions(state).length === 0 &&
        !e.isActive("codeBlock") &&
        !e.isActive("link")
      }
      options={{
        placement: "top",
        offset: 8,
        flip: true,
        shift: { padding: 8 },
      }}
      className="editor-bubble motion-pop z-40 origin-bottom rounded-lg border bg-popover p-0.5 shadow-md"
    >
      {/* A dropdown trigger (Text color, Highlight, Text alignment) cancels
          pointerdown, so the browser sends no mousedown, and the BubbleMenu
          only stays through the editor's blur after a mousedown on it. Without
          one, opening the menu hid the toolbar and the menu lost its anchor
          (top-left of the window). Send it the mousedown it waits for. */}
      <div
        data-floating-toolbar=""
        onPointerDownCapture={(event) =>
          event.currentTarget.dispatchEvent(
            new MouseEvent("mousedown", {
              bubbles: true,
              clientX: event.clientX,
              clientY: event.clientY,
            }),
          )
        }
      >
        <EditorToolbar editor={editor} inline />
      </div>
    </BubbleMenu>
  );
}
