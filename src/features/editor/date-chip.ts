import {
  InputRule,
  Node,
  mergeAttributes,
  type Editor,
  type JSONContent,
} from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";

/**
 * Date chips (D128): a day or a range in the text, mostly on bullets, read by
 * the Timeline view. An inline atom in the content, `start` and `end` as
 * `YYYY-MM-DD` days without a time zone; `end` is null for one day and always
 * after `start`.
 */

export type DateRange = { start: string; end: string | null };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Days since 1970-01-01 for a valid `YYYY-MM-DD`, else null. */
export function dayNumber(iso: unknown): number | null {
  if (typeof iso !== "string" || !ISO.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const time = Date.UTC(y, m - 1, d);
  const back = new Date(time);
  if (back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return time / DAY_MS;
}

export function isoOfDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Today on this device's calendar. */
export function todayIso(): string {
  const now = new Date();
  return isoOfDay(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS,
  );
}

/** A valid range from anything: bad days give null, an end not after the start is dropped. */
export function toDateRange(start: unknown, end: unknown): DateRange | null {
  const from = dayNumber(start);
  if (from === null) return null;
  const to = dayNumber(end);
  return {
    start: isoOfDay(from),
    end: to !== null && to > from ? isoOfDay(to) : null,
  };
}

export function dateRangeOf(node: PMNode): DateRange | null {
  return toDateRange(node.attrs.start, node.attrs.end);
}

const dayFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayYearFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "27 Dec", with the year when it is not this year: "5 Jan 2027". */
export function formatDay(iso: string): string {
  const day = dayNumber(iso);
  if (day === null) return iso;
  const sameYear = iso.slice(0, 4) === todayIso().slice(0, 4);
  return (sameYear ? dayFormat : dayYearFormat).format(day * DAY_MS);
}

export function formatRange(range: DateRange): string {
  return range.end
    ? `${formatDay(range.start)} → ${formatDay(range.end)}`
    : formatDay(range.start);
}

/** As text: Markdown, search and copy. */
export function rangeText(range: DateRange): string {
  return range.end ? `${range.start} → ${range.end}` : range.start;
}

/** Where a range stands today: drawn on the chip (past only matters while a task is open). */
export function rangeTense(range: DateRange): "past" | "today" | "future" {
  const today = dayNumber(todayIso())!;
  const start = dayNumber(range.start)!;
  const end = dayNumber(range.end ?? range.start)!;
  if (end < today) return "past";
  return start <= today ? "today" : "future";
}

/** A click on a chip in an editor: sent on the editor's DOM. */
export const DATE_CHIP_EVENT = "minotely:date-chip";
export type DateChipEventDetail = { pos: number };

function openChip(editor: Editor, pos: number) {
  // After a menu that asked for it has closed and handed focus back.
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return;
    const detail: DateChipEventDetail = { pos };
    editor.view.dom.dispatchEvent(
      new CustomEvent(DATE_CHIP_EVENT, { detail, bubbles: true }),
    );
  });
}

/** `/date`: today's chip at the caret, then its editor opens. */
export function insertDateChip(editor: Editor) {
  const pos = editor.state.selection.from;
  const ok = editor
    .chain()
    .focus()
    .insertContentAt(pos, [
      { type: "dateChip", attrs: { start: todayIso(), end: null } },
      { type: "text", text: " " },
    ])
    .run();
  if (ok) openChip(editor, pos);
  return ok;
}

export function setDateChip(editor: Editor, pos: number, range: DateRange) {
  const node = editor.state.doc.nodeAt(pos);
  if (node?.type.name !== "dateChip") return false;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, range));
  return true;
}

export function removeDateChip(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos);
  if (node?.type.name !== "dateChip") return false;
  editor.view.dispatch(editor.state.tr.delete(pos, pos + node.nodeSize));
  return true;
}

const DAY = String.raw`\d{4}-\d{2}-\d{2}`;
/** A day or `start..end` in text, as Markdown writes them (`start → end`) or typed. */
const IN_TEXT = new RegExp(
  String.raw`\b(${DAY})(?:(?: → |\.\.)(${DAY}))?\b`,
  "g",
);

/** Text of an imported note with its days turned into chips (not in code). */
export function placeDateChips(node: JSONContent): JSONContent {
  if (!node.content || node.type === "codeBlock") return node;
  const content: JSONContent[] = [];
  for (const child of node.content) {
    const code = child.marks?.some((mark) => mark.type === "code");
    if (child.type !== "text" || !child.text || code) {
      content.push(placeDateChips(child));
      continue;
    }
    let last = 0;
    for (const match of child.text.matchAll(IN_TEXT)) {
      const range = toDateRange(match[1], match[2]);
      if (!range) continue;
      if (match.index > last) {
        content.push({ ...child, text: child.text.slice(last, match.index) });
      }
      content.push({ type: "dateChip", attrs: range });
      last = match.index + match[0].length;
    }
    if (last === 0) content.push(child);
    else if (last < child.text.length) {
      content.push({ ...child, text: child.text.slice(last) });
    }
  }
  return { ...node, content };
}

const inCode = (state: EditorState) =>
  state.selection.$from.parent.type.spec.code === true ||
  state.selection.$from.marks().some((mark) => mark.type.name === "code");

export const DateChip = Node.create({
  name: "dateChip",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      start: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-start"),
        renderHTML: (attrs) => ({ "data-start": attrs.start }),
      },
      end: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-end"),
        renderHTML: (attrs) => (attrs.end ? { "data-end": attrs.end } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "time[data-date-chip]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const range = dateRangeOf(node);
    return [
      "time",
      mergeAttributes(HTMLAttributes, {
        "data-date-chip": "",
        datetime: range?.start ?? "",
        class: `date-chip is-${range ? rangeTense(range) : "future"}`,
      }),
      range ? formatRange(range) : "Date",
    ];
  },

  renderText: ({ node }) => {
    const range = dateRangeOf(node);
    return range ? rangeText(range) : "";
  },

  // Plain text outside the editor (import, backup) reads it the same way.
  extendNodeSchema(extension) {
    return extension.name === "dateChip"
      ? {
          leafText: (node: PMNode) => {
            const range = dateRangeOf(node);
            return range ? rangeText(range) : "";
          },
        }
      : {};
  },

  renderMarkdown: (node) => {
    const range = toDateRange(node.attrs?.start, node.attrs?.end);
    return range ? rangeText(range) : "";
  },

  addInputRules() {
    const type = this.type;
    return [
      // `2026-12-27 ` or `2026-12-27..2027-01-05 `
      new InputRule({
        find: new RegExp(String.raw`(?:^|\s)(${DAY})(?:\.\.(${DAY}))?\s$`),
        handler: ({ state, range, match }) => {
          if (inCode(state)) return null;
          const value = toDateRange(match[1], match[2]);
          if (!value) return null;
          // `range.from` is where the match starts, its leading space included.
          const from =
            range.from + match[0].length - match[0].trimStart().length;
          state.tr.replaceWith(from, range.to, [
            type.create(value),
            state.schema.text(" "),
          ]);
        },
      }),
      // `@today ` and `@tomorrow `
      new InputRule({
        find: /(?:^|\s)@(today|tomorrow)\s$/i,
        handler: ({ state, range, match }) => {
          if (inCode(state)) return null;
          const today = dayNumber(todayIso())!;
          const day = match[1].toLowerCase() === "today" ? today : today + 1;
          // `range.from` is where the match starts, its leading space included.
          const from =
            range.from + match[0].length - match[0].trimStart().length;
          state.tr.replaceWith(from, range.to, [
            type.create({ start: isoOfDay(day), end: null }),
            state.schema.text(" "),
          ]);
        },
      }),
    ];
  },

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: new PluginKey("dateChip"),
        props: {
          handleClickOn: (view, _pos, node, nodePos) => {
            if (node.type.name !== "dateChip" || !view.editable) return false;
            openChip(editor, nodePos);
            return true;
          },
        },
      }),
    ];
  },
});
