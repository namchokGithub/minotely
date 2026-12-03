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
  }, [editor, search, caseSensitive, anchor]);

  const run = (command: typeof findNext) =>
    command(editor.view.state, editor.view.dispatch);

  const close = () => {
    onChange({ open: false });
    editor.commands.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent, inReplace: boolean) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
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
    <div
      role="search"
      aria-label="Find in note"
      className="absolute top-2 right-2 z-30 flex w-[min(24rem,calc(100%-1rem))] animate-in gap-1 rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-md duration-150 fade-in-0 slide-in-from-top-1"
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
