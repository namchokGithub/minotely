import { Extension } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  fontStack,
  isFontFamily,
  type FontFamily,
} from "@/features/settings/fonts";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    textFont: {
      /** Sets the font of the selected text (D69). */
      setTextFont: (font: FontFamily) => ReturnType;
      /** Back to the note's font. */
      unsetTextFont: () => ReturnType;
    };
  }
}

/**
 * Font of selected text (D69), like text color: a `font` attribute on the
 * `textStyle` mark holding a font key (`inter`, `sarabun`, …), drawn with the
 * font's CSS stack. Only keys are kept, so `font-family` from pasted pages is
 * dropped. Markdown has no fonts, so Raw Markdown and Markdown export drop it.
 */
export const TextFont = Extension.create({
  name: "textFont",

  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          font: {
            default: null,
            parseHTML: (element) => {
              const value = element.getAttribute("data-font");
              return isFontFamily(value) ? value : null;
            },
            renderHTML: (attributes) =>
              isFontFamily(attributes.font)
                ? {
                    "data-font": attributes.font,
                    style: `font-family: ${fontStack(attributes.font)}`,
                  }
                : {},
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setTextFont:
        (font) =>
        ({ chain }) =>
          chain().setMark("textStyle", { font }).run(),
      unsetTextFont:
        () =>
        ({ chain }) =>
          chain()
            .setMark("textStyle", { font: null })
            .removeEmptyTextStyle()
            .run(),
    };
  },
});

/** The fonts used in the text of `doc`, space-separated and sorted, for loading. */
export function textFontsOf(doc: PMNode): string {
  const found = new Set<string>();
  doc.descendants((node) => {
    for (const mark of node.marks) {
      const font: unknown = mark.attrs.font;
      if (mark.type.name === "textStyle" && isFontFamily(font)) {
        found.add(font);
      }
    }
    return true;
  });
  return [...found].sort().join(" ");
}
