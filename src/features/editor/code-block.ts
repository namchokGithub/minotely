import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { common, createLowlight } from "lowlight";
import type { Node as PMNode } from "@tiptap/pm/model";

const lowlight = createLowlight(common);

/** Names shown in the language menu; other registered languages show their key. */
const LABELS: Record<string, string> = {
  plaintext: "Plain text",
  arduino: "Arduino",
  bash: "Bash",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  css: "CSS",
  diff: "Diff",
  go: "Go",
  graphql: "GraphQL",
  ini: "INI / TOML",
  java: "Java",
  javascript: "JavaScript",
  json: "JSON",
  kotlin: "Kotlin",
  less: "Less",
  lua: "Lua",
  makefile: "Makefile",
  markdown: "Markdown",
  objectivec: "Objective-C",
  perl: "Perl",
  php: "PHP",
  "php-template": "PHP template",
  python: "Python",
  "python-repl": "Python REPL",
  r: "R",
  ruby: "Ruby",
  rust: "Rust",
  scss: "SCSS",
  shell: "Shell session",
  sql: "SQL",
  swift: "Swift",
  typescript: "TypeScript",
  vbnet: "VB.NET",
  wasm: "WebAssembly",
  xml: "HTML / XML",
  yaml: "YAML",
};

/** Every language in the menu, Plain text first, then by name. */
export const CODE_LANGUAGES = lowlight
  .listLanguages()
  .map((value) => ({ value, label: LABELS[value] ?? value }))
  .sort((a, b) =>
    a.value === "plaintext"
      ? -1
      : b.value === "plaintext"
        ? 1
        : a.label.localeCompare(b.label),
  );

/**
 * Highlighting never guesses (D70): a block without a known language is plain
 * text, because guessing is slow and often wrong.
 */
const noGuessLowlight = {
  ...lowlight,
  highlightAuto: (code: string) => lowlight.highlight("plaintext", code),
};

/**
 * Code blocks with syntax highlighting (D70): lowlight (Highlight.js grammars,
 * the `common` set) colors the text; the theme comes from code-theme.ts. A
 * small language menu sits at the block's top right while editing. The
 * language is the `language` attribute, written as ```lang in Markdown.
 */
export const CodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement("pre");
      dom.classList.add("code-block");
      const content = document.createElement("code");
      const select = document.createElement("select");
      select.className = "code-language";
      select.setAttribute("aria-label", "Code language");
      select.contentEditable = "false";

      let current: PMNode = node;
      const fill = () => {
        const language = (current.attrs.language as string | null) ?? "";
        const known = CODE_LANGUAGES.some((l) => l.value === language);
        select.replaceChildren(
          ...CODE_LANGUAGES.map(({ value, label }) => new Option(label, value)),
          // A language from Markdown that is not highlighted (```mermaid, ```js alias).
          ...(language && !known ? [new Option(language, language)] : []),
        );
        select.value = language || "plaintext";
        content.className = language ? `language-${language}` : "";
      };
      fill();

      select.addEventListener("change", () => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos === undefined) return;
        const language = select.value === "plaintext" ? null : select.value;
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(pos, undefined, {
            ...current.attrs,
            language,
          }),
        );
        editor.commands.focus();
      });

      dom.append(select, content);
      return {
        dom,
        contentDOM: content,
        update: (updated) => {
          if (updated.type !== current.type) return false;
          const changed = updated.attrs.language !== current.attrs.language;
          current = updated;
          if (changed) fill();
          return true;
        },
        // The menu is not part of the text.
        stopEvent: (event) => event.target === select,
        ignoreMutation: (mutation) =>
          mutation.type !== "selection" && !content.contains(mutation.target),
      };
    };
  },
}).configure({ lowlight: noGuessLowlight, defaultLanguage: "plaintext" });
