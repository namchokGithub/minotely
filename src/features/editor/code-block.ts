import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { noGuessLowlight } from "./code-languages";
import { CodeBlockView } from "./code-block-view";
import { isCodeTheme } from "./code-theme";

/**
 * Code blocks with syntax highlighting (D70): lowlight (Highlight.js grammars,
 * the `common` set) colors the text; the theme comes from code-theme.ts. A
 * small menu at the block's top right (while editing) sets the language and
 * the block's own theme (Default: the device's code theme). The language is the `language` attribute, written as
 * ```lang in Markdown.
 */
export const CodeBlock = CodeBlockLowlight.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      // This block's theme; null uses the device's code theme (D70).
      theme: {
        default: null,
        parseHTML: (element) => {
          const value = element.getAttribute("data-theme");
          return isCodeTheme(value) ? value : null;
        },
        renderHTML: (attributes) =>
          isCodeTheme(attributes.theme)
            ? { "data-theme": attributes.theme }
            : {},
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
}).configure({ lowlight: noGuessLowlight, defaultLanguage: "plaintext" });
