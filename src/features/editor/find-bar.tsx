import { useEffect, useRef } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Replace,
  ReplaceAll,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { shortcut } from "@/lib/shortcuts";
import {
  findCounts,
  findNext,
  findPrev,
  replaceAll,
  replaceNext,
  revealMatchFrom,
  scrollToActiveMatch,
  setFindQuery,
  type FindState,
} from "./find-replace";

type FindBarProps = {
  editor: Editor;
  state: FindState;
  onChange: (patch: Partial<FindState>) => void;
  /** Locked note: find only. */
  readOnly: boolean;
};

const inputClass =
  "h-7 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

/**
 * Find in note (D59): Ctrl/⌘+F opens it at the top right of the editor. Enter
 * and Shift+Enter move between matches, Esc closes it and leaves the cursor
 * on the current match. Replace and Replace all (one undo step) when editable.
 */
export function FindBar({ editor, state, onChange, readOnly }: FindBarProps) {
  const searchInput = useRef<HTMLInputElement>(null);
  const { search, replace, caseSensitive, anchor, focusKey } = state;
  const showReplace = state.showReplace && !readOnly;

  const counts = useEditorState({
    editor,
    selector: ({ editor: e }) => findCounts(e.state),
  });

  useEffect(() => {
    searchInput.current?.focus();
    searchInput.current?.select();
  }, [focusKey]);

  // Highlights follow the query; closing the bar clears them.
  useEffect(() => {
    setFindQuery(editor.view, { search, replace, caseSensitive });
  }, [editor, search, replace, caseSensitive]);
  useEffect(
    () => () => {
      if (!editor.isDestroyed) {
        setFindQuery(editor.view, {
          search: "",
          replace: "",
          caseSensitive: false,
        });
      }
    },
    [editor],
  );

  // Typing jumps to the first match from where the cursor was.
  useEffect(() => {
    revealMatchFrom(editor.view, anchor);
    scrollToActiveMatch(editor.view);
  }, [editor, search, caseSensitive, anchor]);

  const run = (command: typeof findNext) => {
    command(editor.view.state, editor.view.dispatch);
    scrollToActiveMatch(editor.view);
  };

  const close = () => {
    onChange({ open: false });
    editor.commands.focus();
  };

  // Esc closes the bar wherever focus is (editor, title, page, sidebar),
  // unless something else used the key first (slash menu, block selection)
  // or it belongs to an open dialog or menu.
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.isComposing) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(
          '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper]',
        )
      ) {
        return;
      }
      event.preventDefault();
      onChange({ open: false });
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [onChange]);

  const onKeyDown = (event: React.KeyboardEvent, inReplace: boolean) => {
    if (event.nativeEvent.isComposing) return;
    // Arrow keys move between matches, like Enter and Shift+Enter.
    if (
      !inReplace &&
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      !event.altKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey
    ) {
      event.preventDefault();
      run(event.key === "ArrowUp" ? findPrev : findNext);
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (!inReplace) run(event.shiftKey ? findPrev : findNext);
    else if (event.metaKey || event.ctrlKey) run(replaceAll);
    else run(replaceNext);
  };

  const status = !search
    ? ""
    : counts.total === 0
      ? "No results"
      : `${counts.current || "?"}/${counts.total}`;

  return (
    // Esc anywhere in the bar (inputs, buttons) closes it.
    <div
      role="search"
      aria-label="Find in note"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        close();
      }}
      className="absolute top-2 right-2 z-30 flex w-[min(24rem,calc(100%-1rem))] origin-top-right gap-1 rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-md motion-pop"
    >
      {!readOnly && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0 self-start"
          aria-label={showReplace ? "Hide replace" : "Show replace"}
          aria-expanded={showReplace}
          title={showReplace ? "Hide replace" : "Replace"}
          onClick={() => onChange({ showReplace: !state.showReplace })}
        >
          {showReplace ? <ChevronDown /> : <ChevronRight />}
        </Button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-1">
          <input
            ref={searchInput}
            value={search}
            onChange={(event) => onChange({ search: event.target.value })}
            onKeyDown={(event) => onKeyDown(event, false)}
            placeholder="Find"
            aria-label="Find"
            spellCheck={false}
            className={inputClass}
          />
          <span
            aria-live="polite"
            className={cn(
              "w-16 shrink-0 text-center text-xs tabular-nums text-muted-foreground",
              search && counts.total === 0 && "text-destructive",
            )}
          >
            {status}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            className={cn(
              "shrink-0",
              caseSensitive && "bg-muted text-foreground",
            )}
            aria-pressed={caseSensitive}
            aria-label="Match case"
            title="Match case"
            onClick={() => onChange({ caseSensitive: !caseSensitive })}
          >
            <CaseSensitive />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label="Previous match"
            title="Previous match (Shift+Enter)"
            disabled={counts.total === 0}
            onClick={() => run(findPrev)}
          >
            <ChevronUp />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label="Next match"
            title="Next match (Enter)"
            disabled={counts.total === 0}
            onClick={() => run(findNext)}
          >
            <ChevronDown />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label="Close find"
            title="Close (Esc)"
            onClick={close}
          >
            <X />
          </Button>
        </div>
        {showReplace && (
          <div className="flex items-center gap-1">
            <input
              value={replace}
              onChange={(event) => onChange({ replace: event.target.value })}
              onKeyDown={(event) => onKeyDown(event, true)}
              placeholder="Replace"
              aria-label="Replace with"
              spellCheck={false}
              className={inputClass}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              aria-label="Replace"
              title="Replace (Enter)"
              disabled={counts.total === 0}
              onClick={() => run(replaceNext)}
            >
              <Replace />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              aria-label="Replace all"
              title={`Replace all (${shortcut("Mod+Enter").label})`}
              disabled={counts.total === 0}
              onClick={() => run(replaceAll)}
            >
              <ReplaceAll />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
