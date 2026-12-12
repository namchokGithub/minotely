import { InputRule } from "@tiptap/core";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { noGuessLowlight } from "./code-languages";
import { CodeBlockView } from "./code-block-view";
import { isCodeTheme } from "./code-theme";
import { liftSelectionOutOfLists } from "./list-normalize";

const BACKTICK_INPUT = /^```([a-zA-Z0-9+#._-]+)?\s$/;
const TILDE_INPUT = /^~~~([a-zA-Z0-9+#._-]+)?\s$/;
const FENCE_LINE = /^(?:```|~~~)([a-zA-Z0-9+#._-]+)?$/;

/**
 * Code blocks with syntax highlighting (D70): lowlight (Highlight.js grammars,
 * the `common` set) colors the text; the theme comes from code-theme.ts. A
 * small menu at the block's top right (while editing) sets the language and
 * the block's own theme (Default: the device's code theme). The language is the `language` attribute, written as
 * ```lang in Markdown.
 *
 * Priority 200 ensures pressing Enter after ``` or ~~~ runs before core Keymap
 * / ListItem Enter handlers, and both Space and Enter lift cleanly out of any
 * enclosing list without disturbing sibling items above.
 */
export const CodeBlock = CodeBlockLowlight.extend({
  priority: 200,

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

  addKeyboardShortcuts() {
    const parent = this.parent?.() ?? {};
    return {
      ...parent,
      Enter: (props) => {
        const { state } = props.editor;
        const { selection } = state;
        if (
          selection.empty &&
          selection.$from.parent.type.name === "paragraph" &&
          selection.$from.parentOffset === selection.$from.parent.content.size
        ) {
          const match = FENCE_LINE.exec(selection.$from.parent.textContent);
          if (match) {
            const language =
              match[1]?.toLowerCase() || this.options.defaultLanguage;
            return props.editor.commands.command(
              ({ state: s, tr, dispatch }) => {
                const from = s.selection.$from.start();
                const to = s.selection.$from.end();
                if (!dispatch) return true;
                tr.delete(from, to);
                liftSelectionOutOfLists(s, tr);
                const $pos = tr.selection.$from;
                if (
                  !$pos
                    .node(-1)
                    .canReplaceWith(
                      $pos.index(-1),
                      $pos.indexAfter(-1),
                      this.type,
                    )
                ) {
                  return false;
                }
                tr.setBlockType($pos.pos, $pos.pos, this.type, { language });
                return true;
              },
            );
          }
        }
        return parent.Enter?.(props) ?? false;
      },
    };
  },

  addInputRules() {
    const makeRule = (find: RegExp) =>
      new InputRule({
        find,
        handler: ({ state, range, match }) => {
          const $start = state.doc.resolve(range.from);
          if ($start.parent.type.name !== "paragraph") return null;
          const language =
            match[1]?.toLowerCase() || this.options.defaultLanguage;
          state.tr.delete(range.from, range.to);
          liftSelectionOutOfLists(state, state.tr);
          const $pos = state.tr.selection.$from;
          if (
            !$pos
              .node(-1)
              .canReplaceWith($pos.index(-1), $pos.indexAfter(-1), this.type)
          ) {
            return null;
          }
          state.tr.setBlockType($pos.pos, $pos.pos, this.type, { language });
        },
      });
    return [makeRule(BACKTICK_INPUT), makeRule(TILDE_INPUT)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
}).configure({ lowlight: noGuessLowlight, defaultLanguage: "plaintext" });
