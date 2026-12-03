import { common, createLowlight } from "lowlight";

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
export const noGuessLowlight = {
  ...lowlight,
  highlightAuto: (code: string) => lowlight.highlight("plaintext", code),
};

/** Menu name of a language key, or the key itself (```mermaid, a `js` alias). */
export const languageLabel = (language: string | null) =>
  !language
    ? "Plain text"
    : (CODE_LANGUAGES.find((l) => l.value === language)?.label ?? language);
