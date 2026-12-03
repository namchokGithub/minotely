import { Extension } from "@tiptap/react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    textAlign: {
      /** Aligns the selected paragraphs and headings; "left" clears it (D67). */
      setTextAlign: (align: TextAlign) => ReturnType;
    };
  }
}

export type TextAlign = "left" | "center" | "right";

export const TEXT_ALIGNS: { value: TextAlign; label: string }[] = [
  { value: "left", label: "Align left" },
  { value: "center", label: "Align center" },
  { value: "right", label: "Align right" },
];

const ALIGNED_TYPES = ["paragraph", "heading"];

const isStoredAlign = (value: unknown): value is "center" | "right" =>
  value === "center" || value === "right";

/**
 * Text alignment of paragraphs and headings (D67): left (default, not
 * stored), center or right, as a `textAlign` attribute drawn with CSS
 * `text-align`. Raw Markdown mode keeps it by writing the line as HTML
 * (D73); copy as Markdown and export leave it out.
 */
export const TextAlignment = Extension.create({
  name: "textAlign",

  addGlobalAttributes() {
    return [
      {
        types: ALIGNED_TYPES,
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (element) => {
              const value =
                element.style.textAlign || element.getAttribute("align");
              return isStoredAlign(value) ? value : null;
            },
            renderHTML: (attributes) =>
              isStoredAlign(attributes.textAlign)
                ? { style: `text-align: ${attributes.textAlign}` }
                : {},
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setTextAlign:
        (align) =>
        ({ commands }) => {
          const value = align === "left" ? null : align;
          return ALIGNED_TYPES.map((type) =>
            commands.updateAttributes(type, { textAlign: value }),
          ).some(Boolean);
        },
    };
  },
});
