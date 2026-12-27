import { Extension } from "@tiptap/react";
import type { Mark } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** Markdown for each mark shown while the caret is in it (D117). */
const MARKERS: Record<string, string> = {
  code: "`",
  bold: "**",
  italic: "*",
  strike: "~~",
  highlight: "==",
};

type Range = { mark: Mark; from: number; to: number };

function marker(text: string) {
  return () => {
    const span = document.createElement("span");
    span.className = "mark-reveal";
    span.textContent = text;
    span.setAttribute("aria-hidden", "true");
    return span;
  };
}

/**
 * With the caret inside (or at the edge of) inline code, bold, italic, strike
 * or highlight, its Markdown markers show around it, muted (D117). Drawn as
 * widgets: never part of the note, so nothing is saved, copied or exported.
 * Editable notes only; a range selection shows none.
 */
export const MarkReveal = Extension.create({
  name: "markReveal",

  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        key: new PluginKey("markReveal"),
        props: {
          decorations(state) {
            const { selection } = state;
            if (!editor.isEditable || !selection.empty) return null;
            const $pos = selection.$from;
            const parent = $pos.parent;
            if (!parent.isTextblock || parent.type.spec.code) return null;

            // Runs of each mark in this line, joined across text nodes.
            const start = $pos.start();
            const ranges: Range[] = [];
            const open = new Map<string, Range>();
            parent.forEach((child, offset) => {
              const from = start + offset;
              const to = from + child.nodeSize;
              for (const name of Object.keys(MARKERS)) {
                const mark = child.marks.find((m) => m.type.name === name);
                const run = open.get(name);
                if (!mark) {
                  open.delete(name);
                } else if (run && run.to === from && run.mark.eq(mark)) {
                  run.to = to;
                } else {
                  const next = { mark, from, to };
                  ranges.push(next);
                  open.set(name, next);
                }
              }
            });

            const caret = $pos.pos;
            const around = ranges
              .filter((range) => range.from <= caret && caret <= range.to)
              .sort((a, b) => b.to - b.from - (a.to - a.from));
            if (around.length === 0) return null;

            // Outer markers sit outside inner ones: `**ab *cd***`.
            const last = around.length - 1;
            const decorations = around.flatMap((range, index) => {
              const text = MARKERS[range.mark.type.name];
              const key = `${range.mark.type.name}-${range.from}-${range.to}`;
              return [
                Decoration.widget(range.from, marker(text), {
                  side: 1 + index,
                  marks: [],
                  ignoreSelection: true,
                  key: `${key}-open`,
                }),
                Decoration.widget(range.to, marker(text), {
                  side: -100 + (last - index),
                  marks: [],
                  ignoreSelection: true,
                  key: `${key}-close`,
                }),
              ];
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
