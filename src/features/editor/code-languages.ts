import type { createLowlight } from "lowlight";

type LowlightInstance = ReturnType<typeof createLowlight>;

let lowlight: LowlightInstance | null = null;
let grammarsPromise: Promise<boolean> | null = null;

/**
 * Loads `lowlight` and the 38 common Highlight.js grammars on demand (only when
 * a note actually renders a code block), keeping ~250 KB out of the initial
 * editor bundle on slow links. Resolves to `true` when newly loaded.
 */
export function ensureLowlightGrammars(): Promise<boolean> {
  if (lowlight) return Promise.resolve(false);
  grammarsPromise ??= import("lowlight")
    .then(({ common, createLowlight: makeLowlight }) => {
      lowlight = makeLowlight(common);
      return true;
    })
    .catch((error: unknown) => {
      grammarsPromise = null;
      console.error("Loading code highlight grammars failed", error);
      return false;
    });
  return grammarsPromise;
}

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
export const CODE_LANGUAGES = Object.entries(LABELS)
  .map(([value, label]) => ({ value, label }))
  .sort((a, b) =>
    a.value === "plaintext"
      ? -1
      : b.value === "plaintext"
        ? 1
        : a.label.localeCompare(b.label),
  );

const plainTree = (code: string) => ({
  type: "root" as const,
  children: [{ type: "text" as const, value: code }],
});

/**
 * Highlighting never guesses (D70): a block without a known language (or while
 * grammars are still loading) renders as plain text without throwing.
 */
export const noGuessLowlight = {
  listLanguages: () => lowlight?.listLanguages() ?? [],
  registered: (lang: string) => lowlight?.registered(lang) ?? false,
  highlight: (lang: string, code: string) =>
    lowlight?.registered(lang)
      ? lowlight.highlight(lang, code)
      : plainTree(code),
  highlightAuto: (code: string) => plainTree(code),
};

/** Menu name of a language key, or the key itself (```mermaid, a `js` alias). */
export const languageLabel = (language: string | null) =>
  !language
    ? "Plain text"
    : (CODE_LANGUAGES.find((l) => l.value === language)?.label ?? language);
