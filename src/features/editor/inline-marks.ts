import { Mark, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    subscript: { toggleSubscript: () => ReturnType };
    superscript: { toggleSuperscript: () => ReturnType };
    kbd: { toggleKbd: () => ReturnType };
  }
}

/**
 * GitHub's inline HTML (D64): <sub>, <sup>, <ins> and <kbd> as marks. Markdown
 * keeps them as the same tags; pasted or imported HTML with these tags becomes
 * the mark (anything else in HTML is never kept as HTML).
 */
function htmlTagMark(name: string, tag: string) {
  return Mark.create({
    name,
    parseHTML() {
      return [{ tag }];
    },
    renderHTML({ HTMLAttributes }) {
      return [tag, mergeAttributes(HTMLAttributes), 0];
    },
    renderMarkdown(node, helpers) {
      return `<${tag}>${helpers.renderChildren(node)}</${tag}>`;
    },
  });
}

export const Subscript = htmlTagMark("subscript", "sub").extend({
  excludes: "superscript",
  addCommands() {
    return {
      toggleSubscript:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
    };
  },
  addKeyboardShortcuts() {
    return { "Mod-,": () => this.editor.commands.toggleSubscript() };
  },
});

export const Superscript = htmlTagMark("superscript", "sup").extend({
  excludes: "subscript",
  addCommands() {
    return {
      toggleSuperscript:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
    };
  },
  addKeyboardShortcuts() {
    return { "Mod-.": () => this.editor.commands.toggleSuperscript() };
  },
});

/** GitHub's underline: `<ins>`. Ctrl/⌘+U keeps making `<u>` (StarterKit). */
export const Inserted = htmlTagMark("inserted", "ins");

/** A key, like <kbd>Ctrl</kbd>: drawn as a small key cap. */
export const Kbd = htmlTagMark("kbd", "kbd").extend({
  excludes: "_",
  addCommands() {
    return {
      toggleKbd:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
    };
  },
  addKeyboardShortcuts() {
    return { "Mod-Shift-k": () => this.editor.commands.toggleKbd() };
  },
});
