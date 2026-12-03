import { mergeAttributes, Node, textblockTypeInputRule } from "@tiptap/core";

/**
 * Hidden comment (D64), GitHub's `<!-- … -->`: a faint dashed line of plain
 * text that stays in the note and in Markdown, but is left out of search text
 * and suggestions. Typing `<!-- ` at the start of a line makes one.
 */
export const HtmlComment = Node.create({
  name: "htmlComment",
  group: "block",
  content: "text*",
  marks: "",
  // Plain text: no Markdown shortcuts or suggestions inside (D53 skips code).
  code: true,
  defining: true,

  parseHTML() {
    return [
      { tag: 'div[data-type="html-comment"]', preserveWhitespace: "full" },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "html-comment",
        class: "html-comment",
      }),
      0,
    ];
  },

  // Left out of the note's search text.
  renderText: () => "",

  markdownTokenizer: {
    name: "htmlComment",
    level: "block",
    start: (src: string) => src.indexOf("<!--"),
    tokenize(src: string) {
      const match = /^ {0,3}<!--([\s\S]*?)-->[ \t]*(?:\n|$)/.exec(src);
      if (!match) return undefined;
      return { type: "htmlComment", raw: match[0], text: match[1].trim() };
    },
  },

  parseMarkdown(token) {
    const text = String(token.text ?? "");
    return {
      type: "htmlComment",
      content: text ? [{ type: "text", text }] : [],
    };
  },

  renderMarkdown(node) {
    const text = (node.content ?? [])
      .map((child) => child.text ?? "")
      .join("")
      // "-->" inside would end the comment early.
      .replace(/--(?=>)/g, "- -");
    return `<!-- ${text} -->`;
  },

  addInputRules() {
    return [textblockTypeInputRule({ find: /^<!--\s$/, type: this.type })];
  },

  addKeyboardShortcuts() {
    return {
      // Enter leaves the comment for a new paragraph below.
      Enter: () => {
        if (!this.editor.isActive(this.name)) return false;
        return this.editor
          .chain()
          .insertContentAt(this.editor.state.selection.$from.after(), {
            type: "paragraph",
          })
          .focus(this.editor.state.selection.$from.after() + 1)
          .run();
      },
    };
  },
});
