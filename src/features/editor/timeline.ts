import type { Node as PMNode } from "@tiptap/pm/model";
import { dateRangeOf, dayNumber } from "./date-chip";

/**
 * Timeline rows of a page (D128), read from the document: every bullet,
 * numbered or task line with a date chip in its own line, its parents (with
 * the span of their dated lines when they have no date), and the headings
 * above them as groups. Nothing is stored; the chips are the data.
 */

/** Inclusive days since 1970-01-01. */
export type Span = { start: number; end: number };

export type TimelineRow =
  | {
      kind: "heading";
      key: string;
      pos: number;
      level: number;
      text: string;
      span: Span | null;
    }
  | {
      kind: "item";
      key: string;
      /** The list item, for opening it in the editor. */
      pos: number;
      depth: number;
      text: string;
      /** Its own chip: dragging the bar changes it. */
      chip: { pos: number; span: Span } | null;
      /** Its chip, or else the span of its dated lines below. */
      span: Span | null;
      /** A task line's checkbox; null for bullets. */
      checked: boolean | null;
    };

export type Timeline = {
  rows: TimelineRow[];
  /** List lines without a date anywhere in them. */
  undated: { pos: number; text: string }[];
  span: Span | null;
};

const ITEMS = new Set(["listItem", "taskItem"]);
const LISTS = new Set(["bulletList", "orderedList", "taskList"]);

const join = (a: Span | null, b: Span | null): Span | null =>
  !a
    ? b
    : !b
      ? a
      : { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end) };

/** The line's own text, chips left out. */
function lineText(line: PMNode | null): string {
  if (!line) return "";
  let text = "";
  line.forEach((child) => {
    if (child.isText) text += child.text;
    else if (child.type.name !== "dateChip") text += child.textContent;
  });
  return text.replace(/\s+/g, " ").trim();
}

function chipIn(line: PMNode | null, linePos: number) {
  let found: { pos: number; span: Span } | null = null;
  line?.forEach((child, offset) => {
    if (found || child.type.name !== "dateChip") return;
    const range = dateRangeOf(child);
    if (!range) return;
    found = {
      pos: linePos + 1 + offset,
      span: {
        start: dayNumber(range.start)!,
        end: dayNumber(range.end ?? range.start)!,
      },
    };
  });
  return found as { pos: number; span: Span } | null;
}

export function readTimeline(doc: PMNode): Timeline {
  const rows: TimelineRow[] = [];
  const undated: Timeline["undated"] = [];

  /** Rows of one list item and its sub-lists; null when nothing in it is dated. */
  const item = (node: PMNode, pos: number, depth: number) => {
    const first = node.firstChild?.isTextblock ? node.firstChild : null;
    const chip = chipIn(first, pos + 1);
    const own: TimelineRow = {
      kind: "item",
      key: `i${pos}`,
      pos,
      depth,
      text: lineText(first) || "Untitled",
      chip,
      span: chip?.span ?? null,
      checked:
        node.type.name === "taskItem" ? Boolean(node.attrs.checked) : null,
    };
    const below: TimelineRow[] = [];
    let span = own.span;
    node.forEach((child, offset) => {
      if (!LISTS.has(child.type.name)) return;
      const result = list(child, pos + 1 + offset, depth + 1);
      below.push(...result.rows);
      span = join(span, result.span);
    });
    if (!span) {
      undated.push({ pos, text: own.text });
      return { rows: [] as TimelineRow[], span: null };
    }
    own.span = span;
    return { rows: [own, ...below], span };
  };

  const list = (node: PMNode, pos: number, depth: number) => {
    const out: TimelineRow[] = [];
    let span: Span | null = null;
    node.forEach((child, offset) => {
      if (!ITEMS.has(child.type.name)) return;
      const result = item(child, pos + 1 + offset, depth);
      out.push(...result.rows);
      span = join(span, result.span);
    });
    return { rows: out, span };
  };

  /** Lists anywhere in a block (callouts, toggles, columns), not inside other lists. */
  const block = (node: PMNode, pos: number) => {
    if (LISTS.has(node.type.name)) return list(node, pos, 0);
    const out: TimelineRow[] = [];
    let span: Span | null = null;
    if (node.isTextblock || node.isAtom) return { rows: out, span };
    node.forEach((child, offset) => {
      const result = block(child, pos + 1 + offset);
      out.push(...result.rows);
      span = join(span, result.span);
    });
    return { rows: out, span };
  };

  let heading: Extract<TimelineRow, { kind: "heading" }> | null = null;
  let headingRows: TimelineRow[] = [];
  let total: Span | null = null;
  const closeHeading = () => {
    if (heading && headingRows.length > 0) rows.push(heading, ...headingRows);
    else rows.push(...headingRows);
    heading = null;
    headingRows = [];
  };

  doc.forEach((node, pos) => {
    if (node.type.name === "heading") {
      closeHeading();
      heading = {
        kind: "heading",
        key: `h${pos}`,
        pos,
        level: Number(node.attrs.level) || 1,
        text: lineText(node) || "Untitled",
        span: null,
      };
      return;
    }
    const result = block(node, pos);
    headingRows.push(...result.rows);
    if (heading) heading.span = join(heading.span, result.span);
    total = join(total, result.span);
  });
  closeHeading();

  return { rows, undated, span: total };
}
