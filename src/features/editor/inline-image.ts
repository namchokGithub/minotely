import Image from "@tiptap/extension-image";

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
  },
  resize: {
    enabled: true,
    directions: ["left", "right", "bottom-left", "bottom-right"],
    minWidth: 48,
    minHeight: 32,
    alwaysPreserveAspectRatio: true,
  },
});
