import { useEffect, useReducer } from "react";
import { createPortal } from "react-dom";
import { useEditorState, type Editor } from "@tiptap/react";
import { cn } from "@/lib/utils";
import { acceptSuggestion, ghostSuggestKey } from "./ghost-suggest";

/** Gap between the bar and the top of the cursor line. */
const GAP_PX = 6;
/** Keep the bar this far from the window's left and right edges. */
const EDGE_PX = 8;
/** Room the bar needs to the right of the cursor before it is drawn to its left. */
const RIGHT_ROOM_PX = 280;

/**
 * Up to three suggestions above the cursor (D63), like Windows text
 * suggestions: ↑ enters the bar, ←/→ choose, Enter accepts, ↓ or Esc leave.
 * A click accepts too; the editor keeps focus. Fixed to the window, just above
 * the cursor line, so it never covers the text being typed.
 */
export function SuggestionBar({ editor }: { editor: Editor }) {
  const suggestion = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      // No view before mount and after unmount: Tiptap throws on `view` then.
      !e.isDestroyed && e.isEditable && e.view.hasFocus()
        ? (ghostSuggestKey.getState(e.state)?.suggestion ?? null)
        : null,
  });
  // Scrolling and resizing move the cursor on screen: measure again.
  const [, remeasure] = useReducer((n: number) => n + 1, 0);
  const shown = Boolean(suggestion?.items.length);
  useEffect(() => {
    if (!shown) return;
    window.addEventListener("scroll", remeasure, true);
    window.addEventListener("resize", remeasure);
    return () => {
      window.removeEventListener("scroll", remeasure, true);
      window.removeEventListener("resize", remeasure);
    };
  }, [shown]);

  if (!suggestion || !shown || editor.isDestroyed) return null;
  let caret: { left: number; top: number };
  try {
    caret = editor.view.coordsAtPos(suggestion.pos);
  } catch {
    return null;
  }
  // Near the right edge, the bar ends at the cursor instead of starting there.
  const nearRight = caret.left > window.innerWidth - RIGHT_ROOM_PX;
  const position = nearRight
    ? { right: Math.max(EDGE_PX, window.innerWidth - caret.left) }
    : { left: Math.max(EDGE_PX, caret.left) };

  return createPortal(
    <div
      role="listbox"
      aria-label="Suggestions"
      aria-orientation="horizontal"
      // Keep the editor focused (a blur would hide the suggestions).
      onMouseDown={(event) => event.preventDefault()}
      style={{ ...position, top: caret.top - GAP_PX }}
      className="motion-pop fixed z-50 flex max-w-[calc(100vw-1rem)] origin-bottom-left -translate-y-full items-center gap-0.5 rounded-md border bg-popover p-0.5 text-sm text-popover-foreground shadow-md"
    >
      {suggestion.items.map((item, index) => (
        <button
          key={`${index}:${item.rest}`}
          type="button"
          role="option"
          aria-selected={suggestion.active === index}
          tabIndex={-1}
          className={cn(
            "rounded px-2.5 py-0.5 whitespace-nowrap transition-colors duration-(--motion-fast) hover:bg-muted",
            suggestion.active === index &&
              "bg-primary text-primary-foreground hover:bg-primary",
          )}
          onClick={() => {
            acceptSuggestion(editor.view, index);
            editor.view.focus();
          }}
        >
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}
