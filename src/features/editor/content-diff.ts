import { diffLines, diffWordsWithSpace } from "diff";

/**
 * Line diff of two Markdown texts for the conflict dialog (D58), like a unified
 * git diff: unchanged lines around each change, longer unchanged runs folded,
 * and the changed words of a replaced line marked. Loaded only when needed.
 */

/** A piece of a line; `changed` marks words that differ from the paired line. */
export type DiffPart = { text: string; changed: boolean };

export type DiffRow =
  | { kind: "same"; parts: DiffPart[] }
  | { kind: "removed"; parts: DiffPart[] }
  | { kind: "added"; parts: DiffPart[] }
  | { kind: "folded"; count: number };

type LineRow = Exclude<DiffRow, { kind: "folded" }>;

export type ContentDiff = {
  rows: DiffRow[];
  added: number;
  removed: number;
};

/** Unchanged lines kept around each change. */
const CONTEXT_LINES = 2;

const thaiWords = new Intl.Segmenter("th", { granularity: "word" });

function splitLines(value: string): string[] {
  const lines = value.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

const whole = (text: string): DiffPart[] => [{ text, changed: false }];

/** Marks the changed words of a removed line and the line that replaced it. */
function pairWords(before: string, after: string): [DiffPart[], DiffPart[]] {
  const removed: DiffPart[] = [];
  const added: DiffPart[] = [];
  for (const change of diffWordsWithSpace(before, after, {
    intlSegmenter: thaiWords,
  })) {
    if (!change.added) {
      removed.push({ text: change.value, changed: change.removed });
    }
    if (!change.removed) {
      added.push({ text: change.value, changed: change.added });
    }
  }
  return [removed, added];
}

/** `before` is the other device's text, `after` this device's. */
export function diffMarkdown(before: string, after: string): ContentDiff {
  const changes = diffLines(before, after);
  const full: LineRow[] = [];
  let added = 0;
  let removed = 0;

  for (let i = 0; i < changes.length; i += 1) {
    const change = changes[i];
    const lines = splitLines(change.value);
    if (!change.added && !change.removed) {
      for (const line of lines) full.push({ kind: "same", parts: whole(line) });
      continue;
    }
    if (change.removed) {
      const next = changes[i + 1];
      const addedLines = next?.added ? splitLines(next.value) : [];
      if (next?.added) i += 1;
      removed += lines.length;
      added += addedLines.length;
      // A removed line followed by an added one: mark the changed words in both.
      const paired = Math.min(lines.length, addedLines.length);
      const removedRows: LineRow[] = [];
      const addedRows: LineRow[] = [];
      lines.forEach((line, index) => {
        if (index < paired) {
          const [r, a] = pairWords(line, addedLines[index]);
          removedRows.push({ kind: "removed", parts: r });
          addedRows.push({ kind: "added", parts: a });
        } else {
          removedRows.push({ kind: "removed", parts: whole(line) });
        }
      });
      for (const line of addedLines.slice(paired)) {
        addedRows.push({ kind: "added", parts: whole(line) });
      }
      full.push(...removedRows, ...addedRows);
      continue;
    }
    added += lines.length;
    for (const line of lines) full.push({ kind: "added", parts: whole(line) });
  }

  // Keep unchanged lines near a change; fold the rest.
  const keep = full.map(() => false);
  full.forEach((row, index) => {
    if (row.kind === "same") return;
    const from = Math.max(0, index - CONTEXT_LINES);
    const to = Math.min(full.length - 1, index + CONTEXT_LINES);
    for (let k = from; k <= to; k += 1) keep[k] = true;
  });
  const rows: DiffRow[] = [];
  let folded = 0;
  full.forEach((row, index) => {
    if (keep[index]) {
      if (folded) rows.push({ kind: "folded", count: folded });
      folded = 0;
      rows.push(row);
    } else {
      folded += 1;
    }
  });
  if (folded) rows.push({ kind: "folded", count: folded });

  return { rows, added, removed };
}
