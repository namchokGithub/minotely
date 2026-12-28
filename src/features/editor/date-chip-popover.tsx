import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import {
  DATE_CHIP_EVENT,
  dateRangeOf,
  dayNumber,
  isoOfDay,
  removeDateChip,
  setDateChip,
  toDateRange,
  type DateChipEventDetail,
  type DateRange,
} from "./date-chip";

type Open = { pos: number; range: DateRange };

/** Edits the date chip that was clicked (D128): start, an optional end, remove. */
export function DateChipPopover({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState<Open | null>(null);

  useEffect(() => {
    const onChip = (event: Event) => {
      // Only this editor's own chips: positions belong to it (D125).
      if (editor.isDestroyed || event.target !== editor.view.dom) return;
      const { pos } = (event as CustomEvent<DateChipEventDetail>).detail;
      const node = editor.state.doc.nodeAt(pos);
      const anchor = editor.view.nodeDOM(pos);
      const range = node?.type.name === "dateChip" ? dateRangeOf(node) : null;
      if (!range || !(anchor instanceof HTMLElement)) return;
      chipRef.current = anchor;
      setOpen({ pos, range });
    };
    document.addEventListener(DATE_CHIP_EVENT, onChip);
    return () => document.removeEventListener(DATE_CHIP_EVENT, onChip);
  }, [editor]);

  // The clicked chip, read when the popover places itself.
  const chipRef = useRef<HTMLElement | null>(null);
  const anchorRef = useRef({
    getBoundingClientRect: () =>
      chipRef.current?.getBoundingClientRect() ?? new DOMRect(),
  });

  const save = (range: DateRange | null) => {
    if (!open || !range) return;
    if (setDateChip(editor, open.pos, range)) setOpen({ ...open, range });
  };

  return (
    <Popover
      open={open !== null}
      onOpenChange={(next) => !next && setOpen(null)}
    >
      <PopoverAnchor virtualRef={anchorRef} />
      <PopoverContent
        className="w-64 p-3"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!editor.isDestroyed && editor.isEditable) editor.view.focus();
        }}
      >
        {open && (
          <div className="grid gap-2.5 text-sm">
            <label className="grid gap-1">
              <span className="text-xs text-muted-foreground">Start</span>
              <input
                type="date"
                value={open.range.start}
                className="h-8 rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                onChange={(event) => {
                  const start = dayNumber(event.target.value);
                  if (start === null) return;
                  // Moving the start keeps the length of a range.
                  const length = open.range.end
                    ? dayNumber(open.range.end)! - dayNumber(open.range.start)!
                    : 0;
                  save(
                    toDateRange(
                      isoOfDay(start),
                      length ? isoOfDay(start + length) : null,
                    ),
                  );
                }}
              />
            </label>
            {open.range.end ? (
              <label className="grid gap-1">
                <span className="flex items-center justify-between text-xs text-muted-foreground">
                  End
                  <button
                    type="button"
                    aria-label="Remove end date"
                    className="inline-flex size-5 items-center justify-center rounded hover:bg-muted hover:text-foreground [&_svg]:size-3.5"
                    onClick={() => save({ ...open.range, end: null })}
                  >
                    <X />
                  </button>
                </span>
                <input
                  type="date"
                  value={open.range.end}
                  min={isoOfDay(dayNumber(open.range.start)! + 1)}
                  className="h-8 rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                  onChange={(event) =>
                    save(toDateRange(open.range.start, event.target.value))
                  }
                />
              </label>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  save({
                    ...open.range,
                    end: isoOfDay(dayNumber(open.range.start)! + 1),
                  })
                }
              >
                Add end date
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="justify-start text-destructive hover:text-destructive"
              onClick={() => {
                removeDateChip(editor, open.pos);
                setOpen(null);
              }}
            >
              <Trash2 /> Remove date
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
