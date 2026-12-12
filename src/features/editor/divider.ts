import { Extension, type Editor } from "@tiptap/react";
import { DOMSerializer } from "@tiptap/pm/model";
import { NodeSelection, Plugin } from "@tiptap/pm/state";

/**
 * Divider styles (D94): one optional `divider` attribute on the existing
 * horizontalRule node. Only values that differ from the default are kept, so a
 * plain `---` stays `{ divider: null }`. Markdown is always `---`: the style
 * does not survive Raw Markdown, like image width. Decorative and Labeled
 * dividers also keep a short `text` (a symbol or a label).
 */

const option = <T extends string>(value: T, label: string) => ({
  value,
  label,
});

export const DIVIDER_STYLES = [
  option("solid", "Solid"),
  option("dashed", "Dashed"),
  option("dotted", "Dotted"),
  option("double", "Double"),
  option("fade", "Fade"),
  option("wavy", "Wavy"),
  option("zigzag", "Zigzag"),
  option("decorative", "Decorative"),
  option("labeled", "Labeled"),
];

/** Colors are keys; CSS maps each to a mid tone that reads in light and dark. */
export const DIVIDER_COLORS = [
  option("default", "Default"),
  option("gray", "Gray"),
  option("brown", "Brown"),
  option("yellow", "Yellow"),
  option("orange", "Orange"),
  option("green", "Green"),
  option("blue", "Blue"),
  option("purple", "Purple"),
  option("pink", "Pink"),
  option("red", "Red"),
];

export const DIVIDER_THICKNESSES = [
  option("thin", "Thin"),
  option("medium", "Medium"),
  option("thick", "Thick"),
];

export const DIVIDER_WIDTHS = [
  option("short", "Short"),
  option("half", "Half"),
  option("full", "Full"),
];

export const DIVIDER_ALIGNS = [
  option("left", "Align left"),
  option("center", "Align center"),
  option("right", "Align right"),
];

export const DIVIDER_SPACINGS = [
  option("compact", "Compact"),
  option("normal", "Normal"),
  option("wide", "Wide"),
];

const FIELDS = {
  style: { options: DIVIDER_STYLES, fallback: "solid" },
  color: { options: DIVIDER_COLORS, fallback: "default" },
  thickness: { options: DIVIDER_THICKNESSES, fallback: "thin" },
  width: { options: DIVIDER_WIDTHS, fallback: "full" },
  align: { options: DIVIDER_ALIGNS, fallback: "center" },
  spacing: { options: DIVIDER_SPACINGS, fallback: "normal" },
} as const;

export type DividerField = keyof typeof FIELDS;
export type Divider = Partial<Record<DividerField | "text", string>>;

const FIELD_NAMES = Object.keys(FIELDS) as DividerField[];

/** Styles that draw `text` in the middle of the line. */
const ORNAMENTS = {
  decorative: "✦",
  labeled: "Section",
} as const;
type OrnamentKind = keyof typeof ORNAMENTS;

const isOrnament = (style: string | undefined): style is OrnamentKind =>
  style !== undefined && style in ORNAMENTS;

export const DIVIDER_TEXT_MAX = 40;

/** Not a control character (U+0000 to U+001F, U+007F). */
const isPrintable = (c: string) => {
  const code = c.codePointAt(0) ?? 0;
  return code > 0x1f && code !== 0x7f;
};

/** One line of text: no control characters, trimmed, at most 40 characters. */
const cleanText = (value: unknown) =>
  typeof value === "string"
    ? Array.from(Array.from(value).filter(isPrintable).join("").trim())
        .slice(0, DIVIDER_TEXT_MAX)
        .join("")
        .trim()
    : "";

/** Keeps known, non-default values only; null when nothing is left. */
export function cleanDivider(value: unknown): Divider | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const result: Divider = {};
  for (const field of FIELD_NAMES) {
    const { options, fallback } = FIELDS[field];
    const v = source[field];
    if (
      typeof v === "string" &&
      v !== fallback &&
      options.some((o) => o.value === v)
    ) {
      result[field] = v;
    }
  }
  if (isOrnament(result.style)) {
    const text = cleanText(source.text);
    if (text) result.text = text;
  }
  return Object.keys(result).length > 0 ? result : null;
}

/** The text drawn in a Decorative or Labeled divider, with its fallback. */
export function ornamentOf(divider: Divider | null) {
  const kind = divider?.style;
  if (!isOrnament(kind)) return null;
  return { kind, text: divider?.text || ORNAMENTS[kind] };
}

/** The value shown for a field, default included. */
export const dividerValue = (divider: Divider | null, field: DividerField) =>
  divider?.[field] ?? FIELDS[field].fallback;

export const DividerAttributes = Extension.create({
  name: "dividerAttributes",
  addGlobalAttributes() {
    return [
      {
        types: ["horizontalRule"],
        attributes: {
          divider: {
            default: null,
            parseHTML: (element) => {
              const value: Record<string, string | null> = {};
              for (const field of [...FIELD_NAMES, "text"]) {
                value[field] = element.getAttribute(`data-divider-${field}`);
              }
              return cleanDivider(value);
            },
            renderHTML: (attributes) => {
              const divider = cleanDivider(attributes.divider);
              if (!divider) return {};
              return Object.fromEntries(
                Object.entries(divider).map(([field, v]) => [
                  `data-divider-${field}`,
                  v,
                ]),
              );
            },
          },
        },
      },
    ];
  },
  // Decorative and Labeled draw line, text, line, which an <hr> cannot hold:
  // they render as a <div> with the same attributes. Other dividers keep the
  // plain <hr> from toDOM.
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          nodeViews: {
            horizontalRule: (node) => {
              const hr = DOMSerializer.renderSpec(
                document,
                node.type.spec.toDOM!(node),
              ).dom as HTMLElement;
              const ornament = ornamentOf(cleanDivider(node.attrs.divider));
              if (!ornament) return { dom: hr };
              const dom = document.createElement("div");
              for (const { name, value } of Array.from(hr.attributes)) {
                dom.setAttribute(name, value);
              }
              dom.classList.add("divider-ornament");
              dom.setAttribute("role", "separator");
              const text = document.createElement("span");
              text.className = "divider-ornament-text";
              text.textContent = ornament.text;
              dom.append(text);
              return { dom };
            },
          },
        },
      }),
    ];
  },
});

/** Selected divider (a NodeSelection on a horizontalRule), if any. */
export function selectedDivider(editor: Editor) {
  const { selection } = editor.state;
  if (!(selection instanceof NodeSelection)) return null;
  if (selection.node.type.name !== "horizontalRule") return null;
  return { pos: selection.from, node: selection.node };
}

/**
 * Merges `patch` into the divider at `pos` (null resets it) and keeps it
 * selected so its toolbar stays open.
 */
export function updateDivider(
  editor: Editor,
  pos: number,
  patch: Divider | null,
) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || node.type.name !== "horizontalRule") return;
  const current = cleanDivider(node.attrs.divider);
  const next = patch === null ? null : cleanDivider({ ...current, ...patch });
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  const tr = editor.state.tr.setNodeAttribute(pos, "divider", next);
  tr.setSelection(NodeSelection.create(tr.doc, pos));
  editor.view.dispatch(tr);
}
