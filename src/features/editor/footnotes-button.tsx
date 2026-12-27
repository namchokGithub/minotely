import { useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { prefersReducedMotion } from "@/lib/motion";
import {
  FOOTNOTE_EVENT,
  footnoteContext,
  footnoteEntries,
  footnoteSource,
  removeFootnote,
  type FootnoteEntry,
  type FootnoteEventDetail,
} from "./footnote";
import { SourceIcon } from "./footnote-dialog";

/** "Footnotes N" in the bottom bar (D123): the page's sources, in order. */
export function FootnotesButton({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const entries = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e && !e.isDestroyed ? footnoteEntries(e.state) : [],
  });
  if (entries.length === 0) return null;

  const show = (entry: FootnoteEntry) => {
    setOpen(false);
    const { view } = editor;
    // Selecting it opens a fold or zoom (D97, D122) that hides it.
    if (editor.isEditable) {
      view.dispatch(
        view.state.tr.setSelection(
          NodeSelection.create(view.state.doc, entry.pos),
        ),
      );
      view.focus();
    }
    requestAnimationFrame(() => {
      const dom = view.nodeDOM(entry.pos);
      if (dom instanceof HTMLElement) {
        dom.scrollIntoView({
          block: "center",
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      }
    });
  };

  const edit = (entry: FootnoteEntry) => {
    setOpen(false);
    const detail: FootnoteEventDetail = { pos: entry.pos, attrs: entry.attrs };
    editor.view.dom.dispatchEvent(
      new CustomEvent(FOOTNOTE_EVENT, { detail, bubbles: true }),
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Footnotes (${entries.length})`}
          className="inline-flex h-5 shrink-0 items-center gap-1 rounded px-1.5 text-[11px] text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <sup className="text-[9px] font-semibold">1</sup>
          Footnotes {entries.length}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="top"
        sideOffset={8}
        className="w-[min(23rem,calc(100vw-1rem))] p-1"
      >
        <p className="px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
          Footnotes
        </p>
        <ol className="max-h-[50dvh] overflow-y-auto">
          {entries.map((entry) => (
            <li key={entry.pos} className="group flex items-center gap-1">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors duration-150 hover:bg-muted"
                onClick={() => show(entry)}
              >
                <span className="w-4 shrink-0 pt-0.5 text-right text-xs text-muted-foreground tabular-nums">
                  {entry.n}
                </span>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <SourceIcon attrs={entry.attrs} />
                    <span className="truncate">
                      {footnoteSource(entry.attrs) || "No source"}
                    </span>
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {footnoteContext(editor.state, entry.pos) || "—"}
                  </span>
                </span>
              </button>
              {editor.isEditable && (
                <span className="flex shrink-0 opacity-100 transition-opacity duration-150 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Edit footnote ${entry.n}`}
                    onClick={() => edit(entry)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove footnote ${entry.n}`}
                    onClick={() => removeFootnote(editor, entry.pos)}
                  >
                    <Trash2 />
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ol>
      </PopoverContent>
    </Popover>
  );
}
