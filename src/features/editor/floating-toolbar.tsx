import type { Editor } from "@tiptap/react";
import { PictureInPicture2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HintTooltip } from "@/components/ui/tooltip";
import { useReferenceStore } from "@/features/reference/reference-store";
import { editorFocusScope } from "./bubble-focus";
import { BubbleMenu } from "@tiptap/react/menus";
import { NodeSelection } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import { getSelectedBlockPositions } from "./block-selection";
import { EditorToolbar } from "./editor-toolbar";

function enclosingBlockId(editor: Editor): string | null {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth >= 1; depth -= 1) {
    const id = $from.node(depth).attrs?.id;
    if (typeof id === "string" && id) return id;
  }
  return null;
}

/**
 * Floating toolbar over a text selection (D48): Bold, Italic, Text color,
 * Highlight and Link, the same controls as the top toolbar. Not shown for an
 * empty selection, a whole selected block, a multi-block selection, inside
 * code blocks, or on a link (the link bar shows there).
 */
export function FloatingToolbar({
  editor,
  noteId,
}: {
  editor: Editor;
  noteId?: string;
}) {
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
        className="flex items-center"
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
        {noteId && (
          <>
            <span className="mx-0.5 h-4 w-px bg-border" aria-hidden />
            <HintTooltip label="Open in Reference View" side="top">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Open in Reference View"
                onClick={() =>
                  useReferenceStore.getState().openReference(noteId, {
                    blockId: enclosingBlockId(editor),
                  })
                }
              >
                <PictureInPicture2 />
              </Button>
            </HintTooltip>
          </>
        )}
      </div>
    </BubbleMenu>
  );
}
