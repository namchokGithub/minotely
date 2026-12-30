import Image from "@tiptap/extension-image";
import { cloudinaryUrl } from "@/lib/cloudinary";

/** Default display width (px) for a new inline image so multiple images sit side by side. */
export const DEFAULT_INLINE_IMAGE_WIDTH = 240;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    inlineImage: {
      /** Inserts an inline image into the current text flow (D86). */
      setInlineImage: (options: {
        src: string;
        alt?: string;
        title?: string;
        width?: number | null;
        height?: number | null;
      }) => ReturnType;
    };
  }
}

/**
 * Inline Image (D86): an image that lives inside the text flow (`inline: true`,
 * `group: "inline"`) so any number of images can sit side by side, wrap
 * automatically onto new lines, resize independently with aspect ratio locked,
 * and reorder via ProseMirror drag-and-drop without affecting block `image`
 * nodes or Column Layout.
 */
export const InlineImage = Image.extend({
  name: "inlineImage",
  priority: 110,

  addAttributes() {
    return {
      ...this.parent?.(),
      // Upload in progress in this tab (D76); never read from HTML, never saved.
      uploadId: {
        default: null,
        parseHTML: () => null,
        renderHTML: () => ({}),
      },
      uploadReplaces: {
        default: null,
        parseHTML: () => null,
        renderHTML: () => ({}),
      },
      naturalWidth: {
        default: null,
        parseHTML: (el) => {
          const n = Number(el.getAttribute("data-natural-width"));
          return Number.isFinite(n) && n > 0 ? n : null;
        },
        renderHTML: (attrs) =>
          attrs.naturalWidth
            ? { "data-natural-width": String(attrs.naturalWidth) }
            : {},
      },
      naturalHeight: {
        default: null,
        parseHTML: (el) => {
          const n = Number(el.getAttribute("data-natural-height"));
          return Number.isFinite(n) && n > 0 ? n : null;
        },
        renderHTML: (attrs) =>
          attrs.naturalHeight
            ? { "data-natural-height": String(attrs.naturalHeight) }
            : {},
      },
      uploadState: {
        default: null,
        parseHTML: () => null,
        renderHTML: (attributes) =>
          attributes.uploadState
            ? { "data-upload": attributes.uploadState }
            : {},
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'img[data-inline-image][src]:not([src^="data:"])',
      },
    ];
  },

  // Markdown parsing stays on block `image`; `markdownToContent` converts
  // multi-image or text+image lines into `inlineImage` nodes cleanly.
  parseMarkdown: undefined,

  addCommands() {
    return {
      setInlineImage:
        (options) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              width: DEFAULT_INLINE_IMAGE_WIDTH,
              ...options,
            },
          }),
    };
  },

  renderHTML({ HTMLAttributes }) {
    const rawSrc =
      typeof HTMLAttributes.src === "string" ? HTMLAttributes.src : "";
    const nw = Number(HTMLAttributes["data-natural-width"]);
    const nh = Number(HTMLAttributes["data-natural-height"]);
    const aspectStyle =
      Number.isFinite(nw) && nw > 0 && Number.isFinite(nh) && nh > 0
        ? `aspect-ratio: ${nw} / ${nh};`
        : undefined;
    const existingStyle =
      typeof HTMLAttributes.style === "string" ? HTMLAttributes.style : "";
    return [
      "img",
      {
        ...this.options.HTMLAttributes,
        ...HTMLAttributes,
        ...(rawSrc ? { src: cloudinaryUrl(rawSrc, 640) } : {}),
        ...(aspectStyle
          ? { style: `${existingStyle} ${aspectStyle}`.trim() }
          : {}),
      },
    ];
  },

  // Keep `![alt](src)` typing rule on block `NoteImage`.
  addInputRules() {
    return [];
  },
}).configure({
  inline: true,
  HTMLAttributes: {
    "data-inline-image": "",
    referrerpolicy: "no-referrer",
    loading: "lazy",
    decoding: "async",
  },
  resize: {
    enabled: true,
    directions: ["left", "right", "bottom-left", "bottom-right"],
    minWidth: 48,
    minHeight: 32,
    alwaysPreserveAspectRatio: true,
  },
});
