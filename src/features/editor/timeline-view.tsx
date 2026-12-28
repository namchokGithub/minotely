import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { CalendarRange, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  dateRangeOf,
  dayNumber,
  formatDay,
  isoOfDay,
  setDateChip,
  todayIso,
  toDateRange,
} from "./date-chip";
import { readTimeline, type Span, type TimelineRow } from "./timeline";

type Zoom = "week" | "month" | "quarter";

const ZOOMS: { zoom: Zoom; label: string; px: number; pad: number }[] = [
  { zoom: "week", label: "Week", px: 40, pad: 3 },
  { zoom: "month", label: "Month", px: 14, pad: 7 },
  { zoom: "quarter", label: "Quarter", px: 5, pad: 14 },
];

const ROW = 32;
const DAY_MS = 24 * 60 * 60 * 1000;
const monthFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const dateOf = (day: number) => new Date(day * DAY_MS);
const spanText = (span: Span) =>
  span.end > span.start
    ? `${formatDay(isoOfDay(span.start))} → ${formatDay(isoOfDay(span.end))}`
    : formatDay(isoOfDay(span.start));

type Drag = {
  key: string;
  chipPos: number;
  mode: "move" | "start" | "end";
  x: number;
  from: Span;
  now: Span;
};

/**
 * Timeline view (D128): the page's dated lines on a time scale. Reads the
 * open editor's document, so it is always current; dragging a bar (or arrow
 * keys on it) changes that line's date chip in the note, saved by Auto Save.
 */
export function TimelineView({
  editor,
  canEdit,
  onOpen,
}: {
  editor: Editor;
  canEdit: boolean;
  onOpen: (pos: number) => void;
}) {
  const timeline = useEditorState({
    editor,
    selector: ({ editor: e }) => readTimeline(e.state.doc),
  });
  const [zoom, setZoom] = useState<Zoom>("month");
  const [drag, setDrag] = useState<Drag | null>(null);
  const [undatedOpen, setUndatedOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const { px, pad } = ZOOMS.find((z) => z.zoom === zoom)!;

  const today = dayNumber(todayIso())!;
  const total = timeline.span ?? { start: today, end: today };
  const first = Math.min(total.start, today) - pad;
  const last = Math.max(total.end, today) + pad;
  const days = last - first + 1;
  const width = days * px;
  const x = (day: number) => (day - first) * px;

  // Today in view when the scale changes.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    element.scrollLeft = Math.max(0, x(today) - element.clientWidth / 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  const save = (chipPos: number, span: Span) => {
    const node = editor.state.doc.nodeAt(chipPos);
    if (node?.type.name !== "dateChip") return;
    const range = toDateRange(isoOfDay(span.start), isoOfDay(span.end));
    const old = dateRangeOf(node);
    if (!range || (old?.start === range.start && old.end === range.end)) return;
    setDateChip(editor, chipPos, range);
  };

  const shifted = (d: Drag, delta: number): Span => {
    if (d.mode === "move") {
      return { start: d.from.start + delta, end: d.from.end + delta };
    }
    if (d.mode === "start") {
      return {
        start: Math.min(d.from.start + delta, d.from.end),
        end: d.from.end,
      };
    }
    return {
      start: d.from.start,
      end: Math.max(d.from.end + delta, d.from.start),
    };
  };

  const onPointerDown = (
    event: PointerEvent<HTMLElement>,
    row: Extract<TimelineRow, { kind: "item" }>,
    mode: Drag["mode"],
  ) => {
    if (!canEdit || !row.chip || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      key: row.key,
      chipPos: row.chip.pos,
      mode,
      x: event.clientX,
      from: row.chip.span,
      now: row.chip.span,
    });
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!drag) return;
    const delta = Math.round((event.clientX - drag.x) / px);
    const now = shifted(drag, delta);
    if (now.start !== drag.now.start || now.end !== drag.now.end) {
      setDrag({ ...drag, now });
    }
  };

  const onPointerUp = () => {
    if (!drag) return;
    save(drag.chipPos, drag.now);
    setDrag(null);
  };

  const months: { start: number; end: number }[] = [];
  for (let day = first; day <= last;) {
    const date = dateOf(day);
    const next =
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / DAY_MS;
    months.push({ start: day, end: Math.min(next - 1, last) });
    day = next;
  }
  const ticks: number[] = [];
  for (let day = first; day <= last; day++) {
    const weekday = dateOf(day).getUTCDay();
    if (zoom === "week" || (zoom === "month" && weekday === 1)) ticks.push(day);
    if (zoom === "quarter" && dateOf(day).getUTCDate() === 1) ticks.push(day);
  }
  const weekends: number[] = [];
  if (zoom !== "quarter") {
    for (let day = first; day <= last; day++) {
      const weekday = dateOf(day).getUTCDay();
      if (weekday === 0 || weekday === 6) weekends.push(day);
    }
  }

  return (
    <div className="timeline-view mt-2 pb-[30dvh]">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          <CalendarRange className="size-4 text-muted-foreground" />
          Timeline
        </span>
        <div
          role="radiogroup"
          aria-label="Scale"
          className="ml-auto flex items-center gap-0.5 rounded-md bg-muted/60 p-0.5"
        >
          {ZOOMS.map((z) => (
            <button
              key={z.zoom}
              type="button"
              role="radio"
              aria-checked={zoom === z.zoom}
              onClick={() => setZoom(z.zoom)}
              className={cn(
                "h-6 rounded px-2 text-xs transition-colors duration-(--motion-fast) focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
                zoom === z.zoom
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {z.label}
            </button>
          ))}
        </div>
      </div>

      {timeline.rows.length === 0 ? (
        <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          No dated lines yet. Add a date to a bullet with{" "}
          <kbd className="rounded border px-1 text-xs">/date</kbd>, or type{" "}
          <kbd className="rounded border px-1 text-xs">@today</kbd> or{" "}
          <kbd className="rounded border px-1 text-xs">2026-12-27</kbd> and a
          space.
        </div>
      ) : (
        <div
          ref={scroller}
          className="overflow-x-auto rounded-lg border"
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setDrag(null)}
        >
          <div
            className="relative"
            style={{ width: `calc(var(--timeline-label) + ${width}px)` }}
          >
            {/* Scale */}
            <div className="flex border-b bg-muted/30 text-xs text-muted-foreground">
              <div className="sticky left-0 z-20 w-(--timeline-label) shrink-0 border-r bg-muted/30 backdrop-blur" />
              <div className="relative h-11" style={{ width }}>
                {months.map((m) => (
                  <span
                    key={m.start}
                    className="absolute top-1 truncate border-l px-1.5 font-medium text-foreground/80"
                    style={{
                      left: x(m.start),
                      width: (m.end - m.start + 1) * px,
                    }}
                  >
                    {monthFormat.format(dateOf(m.start))}
                  </span>
                ))}
                {ticks.map((day) => (
                  <span
                    key={day}
                    className="absolute bottom-1 -translate-x-1/2 tabular-nums"
                    style={{ left: x(day) + px / 2 }}
                  >
                    {dateOf(day).getUTCDate()}
                  </span>
                ))}
              </div>
            </div>

            {/* Rows */}
            <div className="relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-(--timeline-label)"
                style={{ width }}
              >
                {weekends.map((day) => (
                  <span
                    key={day}
                    className="absolute inset-y-0 bg-muted/40"
                    style={{ left: x(day), width: px }}
                  />
                ))}
                <span
                  className="absolute inset-y-0 z-10 w-0.5 bg-red-500/70"
                  style={{ left: x(today) + px / 2 - 1 }}
                  title="Today"
                />
              </div>
              {timeline.rows.map((row) => (
                <Row
                  key={row.key}
                  row={row}
                  today={today}
                  px={px}
                  x={x}
                  width={width}
                  canEdit={canEdit}
                  drag={drag?.key === row.key ? drag.now : null}
                  onOpen={onOpen}
                  onPointerDown={onPointerDown}
                  onNudge={(chipPos, span) => save(chipPos, span)}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {timeline.undated.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            aria-expanded={undatedOpen}
            className="flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground"
            onClick={() => setUndatedOpen((open) => !open)}
          >
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-(--motion-fast)",
                !undatedOpen && "-rotate-90",
              )}
            />
            Undated ({timeline.undated.length})
          </button>
          {undatedOpen && (
            <ul className="motion-fade mt-1 grid gap-0.5">
              {timeline.undated.map((line) => (
                <li key={line.pos}>
                  <button
                    type="button"
                    className="w-full truncate rounded-md px-3 py-1 text-left text-sm hover:bg-muted"
                    onClick={() => onOpen(line.pos)}
                  >
                    {line.text}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Row({
  row,
  today,
  px,
  x,
  width,
  canEdit,
  drag,
  onOpen,
  onPointerDown,
  onNudge,
}: {
  row: TimelineRow;
  today: number;
  px: number;
  x: (day: number) => number;
  width: number;
  canEdit: boolean;
  drag: Span | null;
  onOpen: (pos: number) => void;
  onPointerDown: (
    event: PointerEvent<HTMLElement>,
    row: Extract<TimelineRow, { kind: "item" }>,
    mode: Drag["mode"],
  ) => void;
  onNudge: (chipPos: number, span: Span) => void;
}) {
  const span = drag ?? row.span;
  const item = row.kind === "item" ? row : null;
  const own = Boolean(item?.chip);
  const movable = canEdit && own;
  const done = item?.checked === true;
  const late = item?.checked === false && span !== null && span.end < today;

  return (
    <div className="group/row flex" style={{ height: ROW }}>
      <button
        type="button"
        className={cn(
          "sticky left-0 z-20 flex w-(--timeline-label) shrink-0 items-center gap-1.5 truncate border-r bg-background pr-2 text-left text-sm transition-colors duration-(--motion-fast) hover:bg-muted",
          row.kind === "heading" && "font-semibold",
          done && "text-muted-foreground line-through",
        )}
        style={{
          paddingLeft: 8 + (item ? item.depth * 14 : 0),
        }}
        title={row.text}
        onClick={() => onOpen(row.pos)}
      >
        {item?.checked !== null && item && (
          <span
            aria-hidden="true"
            className={cn(
              "size-3 shrink-0 rounded-sm border",
              done && "border-transparent bg-muted-foreground/40",
            )}
          />
        )}
        <span className="truncate">{row.text}</span>
      </button>
      <div className="relative" style={{ width }}>
        {span && (
          <div
            role={movable ? "slider" : undefined}
            tabIndex={movable ? 0 : undefined}
            aria-label={movable ? `${row.text}: ${spanText(span)}` : undefined}
            aria-valuetext={movable ? spanText(span) : undefined}
            title={spanText(span)}
            className={cn(
              "absolute top-1/2 -translate-y-1/2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              own
                ? "h-5 bg-blue-500/75 dark:bg-blue-400/70"
                : "h-1.5 rounded-full bg-muted-foreground/35",
              own &&
                done &&
                "bg-muted-foreground/35 dark:bg-muted-foreground/35",
              own && late && "bg-red-500/75 dark:bg-red-400/70",
              movable && "cursor-grab touch-none active:cursor-grabbing",
              drag && "shadow-md ring-2 ring-ring/40",
            )}
            style={{
              left: x(span.start) + 1,
              width: Math.max((span.end - span.start + 1) * px - 2, 4),
            }}
            onPointerDown={(event) =>
              item && onPointerDown(event, item, "move")
            }
            onKeyDown={(event) => {
              if (!movable || !item?.chip) return;
              const step =
                event.key === "ArrowLeft"
                  ? -1
                  : event.key === "ArrowRight"
                    ? 1
                    : 0;
              if (!step) return;
              event.preventDefault();
              const from = item.chip.span;
              // Shift+arrows change the end; arrows move the whole bar.
              onNudge(
                item.chip.pos,
                event.shiftKey
                  ? {
                      start: from.start,
                      end: Math.max(from.end + step, from.start),
                    }
                  : { start: from.start + step, end: from.end + step },
              );
            }}
          >
            {movable && (
              <>
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-2 cursor-ew-resize rounded-l-md hover:bg-black/15"
                  onPointerDown={(event) =>
                    item && onPointerDown(event, item, "start")
                  }
                />
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 right-0 w-2 cursor-ew-resize rounded-r-md hover:bg-black/15"
                  onPointerDown={(event) =>
                    item && onPointerDown(event, item, "end")
                  }
                />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
