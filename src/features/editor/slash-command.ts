import { Extension, type Editor, type Range } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import Suggestion from "@tiptap/suggestion";
import {
  Heading1,
  Heading2,
  Heading3,
  SquareChevronRight,
  Code2,
  Radical,
  Sigma,
  Superscript,
  SquareStack,
  CalendarDays,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import {
  applyBlockTypeAt,
  BLOCK_TYPE_LIST,
  filterBlockTypes,
  type BlockType,
} from "./block-types";
import { CODE_LANGUAGES } from "./code-languages";
import { insertMath } from "./math";
import { requestFootnote } from "./footnote";
import { insertDateChip } from "./date-chip";
import { requestNoteEmbed } from "./note-embed";
import { insertToggleHeading } from "./toggle-block";

/** One entry of the `/` or Markdown trigger menu: a block type, or an action such as Sub-page (D48, D49). */
export type SlashItem = {
  id: string;
  label: string;
  keywords: string[];
  icon: LucideIcon;
  /** Optional short syntax hint shown on the right (e.g. `# `, `[!NOTE]`). */
  hint?: string;
  /** Runs the entry; `range` is the typed trigger text, still in the document. */
  run: (editor: Editor, range: Range) => void;
};

const BLOCK_ITEMS: SlashItem[] = BLOCK_TYPE_LIST.map((type) => ({
  id: type.id,
  label: type.label,
  keywords: type.keywords,
  icon: type.icon,
  run: (editor, range) => applyBlockTypeAt(editor, range, type),
}));

/** `/` entries that are not block types (D106). */
const STATIC_ITEMS: SlashItem[] = [
  {
    id: "toggle",
    label: "Toggle",
    keywords: ["toggle", "details", "collapse", "expand", "accordion", "fold"],
    icon: SquareChevronRight,
    // Wraps the current block; the cursor goes to the summary line (D109).
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).setDetails().run(),
  },
  ...([1, 2, 3] as const).map((level) => ({
    id: `toggle-heading-${level}`,
    label: `Toggle heading ${level}`,
    keywords: ["toggle", "heading", `h${level}`, "collapse", "fold", "section"],
    icon: [Heading1, Heading2, Heading3][level - 1],
    // The line becomes a heading that opens and closes (D119).
    run: (editor: Editor, range: Range) =>
      insertToggleHeading(editor, range, level),
  })),
  {
    id: "math-block",
    label: "Equation",
    keywords: ["math", "latex", "katex", "formula", "equation", "$$"],
    icon: Sigma,
    hint: "$$$",
    run: (editor, range) => void insertMath(editor, range, "block"),
  },
  {
    id: "math-inline",
    label: "Inline equation",
    keywords: ["math", "latex", "katex", "formula", "inline", "$"],
    icon: Radical,
    hint: "$$",
    run: (editor, range) => void insertMath(editor, range, "inline"),
  },
  {
    id: "footnote",
    label: "Footnote",
    keywords: ["footnote", "source", "reference", "cite", "citation", "ref"],
    icon: Superscript,
    hint: "[^1]",
    // Where the text before the caret came from (D123); the dialog picks it.
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).run();
      requestFootnote(editor);
    },
  },
  {
    id: "date",
    label: "Date",
    keywords: ["date", "day", "due", "deadline", "when", "timeline", "@today"],
    icon: CalendarDays,
    hint: "@today",
    // A day or a range for the Timeline view (D128); its editor opens.
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).run();
      insertDateChip(editor);
    },
  },
  {
    id: "embed-page",
    label: "Embed page",
    keywords: ["embed", "page", "note", "transclude", "include", "![["],
    icon: SquareStack,
    hint: "![[",
    // Another page shown read only here (D125); the dialog picks it.
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).run();
      requestNoteEmbed(editor);
    },
  },
  {
    id: "mermaid",
    label: "Mermaid diagram",
    keywords: ["mermaid", "diagram", "flowchart", "chart", "graph", "sequence"],
    icon: Workflow,
    hint: "```mermaid",
    // A code block in Mermaid with a starter diagram; it draws below (D107).
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: "codeBlock",
          attrs: { language: "mermaid" },
          content: [{ type: "text", text: "graph TD\n  A[Start] --> B[End]" }],
        })
        .run(),
  },
];

const BLOCK_BY_ID = new Map<string, BlockType>(
  BLOCK_TYPE_LIST.map((type) => [type.id, type]),
);

function mdBlockItem(id: string, hint: string): SlashItem | null {
  const type = BLOCK_BY_ID.get(id);
  if (!type) return null;
  return {
    id: `md-${type.id}`,
    label: type.label,
    keywords: type.keywords,
    icon: type.icon,
    hint,
    // clearNodes() is a no-op on plain paragraphs and lifts cleanly out of lists.
    run: (editor, range) =>
      type.apply(editor.chain().focus().deleteRange(range).clearNodes()).run(),
  };
}

const ALERT_ITEMS: SlashItem[] = (
  [
    ["alert-note", "[!NOTE]"],
    ["alert-tip", "[!TIP]"],
    ["alert-important", "[!IMPORTANT]"],
    ["alert-warning", "[!WARNING]"],
    ["alert-caution", "[!CAUTION]"],
  ] as const
)
  .map(([id, hint]) => mdBlockItem(id, hint))
  .filter((item): item is SlashItem => item !== null);

const HEADING_ITEMS = [
  mdBlockItem("h1", "#"),
  mdBlockItem("h2", "##"),
  mdBlockItem("h3", "###"),
].filter((item): item is SlashItem => item !== null);

const QUOTE_ITEM = mdBlockItem("quote", ">");
const CALLOUT_ITEM = mdBlockItem("callout", "!>");
const COMMENT_ITEM = mdBlockItem("comment", "<!--");

const POPULAR_LANGUAGES = new Set([
  "plaintext",
  "typescript",
  "javascript",
  "python",
  "sql",
  "json",
  "bash",
  "go",
  "html",
  "xml",
  "css",
]);

const LANGUAGE_ALIASES: Record<string, string[]> = {
  typescript: ["ts", "tsx"],
  javascript: ["js", "jsx"],
  python: ["py"],
  bash: ["sh", "zsh"],
  yaml: ["yml"],
  markdown: ["md"],
  xml: ["html", "svg"],
  csharp: ["cs", "c#"],
  cpp: ["c++"],
  ruby: ["rb"],
  rust: ["rs"],
  kotlin: ["kt"],
  objectivec: ["objc"],
};

function codeBlockItems(query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  const matched = q
    ? CODE_LANGUAGES.filter((lang) => {
        const aliases = LANGUAGE_ALIASES[lang.value] ?? [];
        return (
          lang.value.toLowerCase().includes(q) ||
          lang.label.toLowerCase().includes(q) ||
          aliases.some((alias) => alias.startsWith(q))
        );
      })
    : CODE_LANGUAGES.filter((lang) => POPULAR_LANGUAGES.has(lang.value));

  // Put exact / prefix matches first (e.g. `ts` -> TypeScript, `js` -> JavaScript).
  const ordered = q
    ? [...matched].sort((a, b) => {
        const rank = (lang: (typeof CODE_LANGUAGES)[number]) => {
          const aliases = LANGUAGE_ALIASES[lang.value] ?? [];
          if (lang.value === q || aliases.includes(q)) return 0;
          if (
            lang.value.startsWith(q) ||
            lang.label.toLowerCase().startsWith(q) ||
            aliases.some((alias) => alias.startsWith(q))
          ) {
            return 1;
          }
          return 2;
        };
        return rank(a) - rank(b);
      })
    : matched;

  return ordered.slice(0, 12).map((lang) => ({
    id: `md-code-${lang.value}`,
    label: lang.value === "plaintext" ? "Code block" : lang.label,
    keywords: [lang.value, lang.label],
    icon: Code2,
    hint: lang.value === "plaintext" ? "```" : `\`\`\`${lang.value}`,
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .clearNodes()
        .setCodeBlock({ language: lang.value })
        .run(),
  }));
}

/**
 * Matches start-of-line Markdown formatting prefixes and returns suggested
 * block items, or null when the line is normal text.
 */
function matchMarkdownTrigger(text: string): SlashItem[] | null {
  if (!text) return null;
  if (/^#{1,3}$/.test(text)) {
    return HEADING_ITEMS.slice(text.length - 1);
  }
  if (text === ">") {
    return [...(QUOTE_ITEM ? [QUOTE_ITEM] : []), ...ALERT_ITEMS];
  }
  if (text === "!" || text === "!>") {
    return [...(CALLOUT_ITEM ? [CALLOUT_ITEM] : []), ...ALERT_ITEMS];
  }
  const alertMatch = /^\[!([a-zA-Z]*)\]?$/.exec(text);
  if (alertMatch) {
    const q = alertMatch[1].toLowerCase();
    const filtered = q
      ? ALERT_ITEMS.filter((item) => item.label.toLowerCase().includes(q))
      : ALERT_ITEMS;
    return filtered.length > 0 ? filtered : null;
  }
  if (/^<!(?:-{0,2})$/.test(text)) {
    return COMMENT_ITEM ? [COMMENT_ITEM] : null;
  }
  const codeMatch = /^```([a-zA-Z0-9+#._-]*)$/.exec(text);
  if (codeMatch) {
    const items = codeBlockItems(codeMatch[1]);
    return items.length > 0 ? items : null;
  }
  return null;
}

/** What the `/` or Markdown trigger menu shows; null when it is closed (D48). */
export type SlashMenuState = {
  /** `/` menu, start-of-line Markdown trigger, `@` note mention (D108) or `#` tag (D121). */
  source: "slash" | "markdown" | "mention" | "tag";
  items: SlashItem[];
  selected: number;
  /** Where the typed trigger text is, in viewport coordinates. */
  rect: DOMRect | null;
  pick: (item: SlashItem) => void;
} | null;

export type MentionTarget = { id: string; label: string };

/**
 * Tiny store between the ProseMirror plugin and the React menu, one per editor
 * (several editors can exist: the note and version previews).
 */
export class SlashMenuStore {
  private state: SlashMenuState = null;
  /** Entries that depend on the open note (Sub-page, D49), read each time the menu filters. */
  private extras: () => SlashItem[] = () => [];

  setExtras(extras: () => SlashItem[]) {
    this.extras = extras;
  }

  getExtras = () => this.extras();

  /** `@` menu entries for the typed text (D108), set by the note editor. */
  private mentions: (query: string) => SlashItem[] = () => [];

  /** The one page titled exactly `title`, for a typed `[[title]]` (D114). */
  private exactMention: (title: string) => MentionTarget | null = () => null;

  setMentions(
    mentions: (query: string) => SlashItem[],
    exact: (title: string) => MentionTarget | null,
  ) {
    this.mentions = mentions;
    this.exactMention = exact;
  }

  getMentions = (query: string) => this.mentions(query);

  /** `#` menu entries: existing tags for the typed text (D121), set by the note editor. */
  private tags: (query: string) => SlashItem[] = () => [];

  setTags(tags: (query: string) => SlashItem[]) {
    this.tags = tags;
  }

  getTags = (query: string) => this.tags(query);
  findMention = (title: string) => this.exactMention(title);
  private listeners = new Set<() => void>();

  get = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  set(next: SlashMenuState) {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}

type SlashOptions = { store: SlashMenuStore };

const markdownTriggerKey = new PluginKey("markdownTrigger");

/**
 * `/` at the start of a block or after a space opens a filterable menu of
 * block types (D48), and start-of-line Markdown prefixes (`#`, `>`, `!>`, `[!`,
 * `<!--`, ```` ``` ````) show matching formatting suggestions in the same menu.
 * Arrow keys move, Enter or Tab picks, Escape closes.
 */
export const SlashCommand = Extension.create<SlashOptions>({
  name: "slashCommand",
  // Runs before CodeBlock (200) and core Keymap (100) so Enter/Tab/Arrows pick
  // the highlighted suggestion when a menu is open.
  priority: 250,

  addOptions() {
    return { store: new SlashMenuStore() };
  },

  addProseMirrorPlugins() {
    const { store } = this.options;
    let range: Range | null = null;
    let editor: Editor | null = null;

    const pick = (item: SlashItem) => {
      if (editor && range) item.run(editor, range);
      store.set(null);
    };

    const show = (props: {
      editor: Editor;
      range: Range;
      items: SlashItem[];
      clientRect?: (() => DOMRect | null) | null;
    }) => {
      editor = props.editor;
      range = props.range;
      const previous = store.get();
      store.set(
        props.items.length === 0
          ? null
          : {
              source: "slash",
              items: props.items,
              selected: Math.min(
                previous?.source === "slash" ? previous.selected : 0,
                props.items.length - 1,
              ),
              rect: props.clientRect?.() ?? null,
              pick,
            },
      );
    };

    // Tracks dismissed Markdown trigger text so Escape stays closed until the
    // user changes the line or moves to another block.
    let dismissed: { pos: number; text: string } | null = null;
    let mdRange: Range | null = null;
    const hostEditor = this.editor;

    const pickMarkdown = (item: SlashItem) => {
      const targetRange = mdRange;
      mdRange = null;
      dismissed = null;
      store.set(null);
      if (targetRange) item.run(hostEditor, targetRange);
    };

    const closeMarkdownMenu = () => {
      mdRange = null;
      if (store.get()?.source === "markdown") store.set(null);
    };

    const markdownPlugin = new Plugin({
      key: markdownTriggerKey,
      view: () => ({
        update(view) {
          // Do not interfere when the `/` or `@` menu is active.
          const open = store.get()?.source;
          if (open === "slash" || open === "mention") return;
          if (!hostEditor.isEditable || !view.hasFocus()) {
            closeMarkdownMenu();
            return;
          }
          const { selection } = view.state;
          const { $from, empty } = selection;
          if (
            !empty ||
            $from.parent.type.name !== "paragraph" ||
            $from.parentOffset !== $from.parent.content.size
          ) {
            dismissed = null;
            closeMarkdownMenu();
            return;
          }
          const text = $from.parent.textContent;
          const start = $from.start();
          if (dismissed && dismissed.pos === start && dismissed.text === text) {
            return;
          }
          const items = matchMarkdownTrigger(text);
          if (!items) {
            dismissed = null;
            closeMarkdownMenu();
            return;
          }
          mdRange = { from: start, to: $from.end() };
          let rect: DOMRect | null;
          try {
            const coords = view.coordsAtPos(start);
            rect = new DOMRect(
              coords.left,
              coords.top,
              Math.max(0, coords.right - coords.left),
              Math.max(0, coords.bottom - coords.top),
            );
          } catch {
            rect = null;
          }
          const previous = store.get();
          store.set({
            source: "markdown",
            items,
            selected: Math.min(
              previous?.source === "markdown" ? previous.selected : 0,
              items.length - 1,
            ),
            rect,
            pick: pickMarkdown,
          });
        },
        destroy() {
          closeMarkdownMenu();
        },
      }),
      props: {
        handleKeyDown(view, event) {
          const current = store.get();
          if (!current || current.source !== "markdown") return false;
          const count = current.items.length;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            const step = event.key === "ArrowDown" ? 1 : -1;
            store.set({
              ...current,
              selected: (current.selected + step + count) % count,
            });
            return true;
          }
          if (event.key === "Enter" || event.key === "Tab") {
            current.pick(current.items[current.selected]);
            return true;
          }
          if (event.key === "Escape") {
            const { $from } = view.state.selection;
            dismissed = {
              pos: $from.start(),
              text: $from.parent.textContent,
            };
            closeMarkdownMenu();
            return true;
          }
          return false;
        },
        handleDOMEvents: {
          blur: () => {
            closeMarkdownMenu();
            return false;
          },
        },
      },
    });

    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        pluginKey: new PluginKey("slashCommand"),
        char: "/",
        // Not inside code blocks, where "/" is ordinary text.
        allow: ({ state, range: r }) =>
          !state.doc.resolve(r.from).parent.type.spec.code,
        items: ({ query }) => {
          const ids = new Set(filterBlockTypes(query).map((type) => type.id));
          const q = query.trim().toLowerCase();
          const extra = [...STATIC_ITEMS, ...store.getExtras()].filter(
            (item) =>
              !q ||
              item.label.toLowerCase().includes(q) ||
              item.keywords.some((word) => word.startsWith(q)),
          );
          return [...BLOCK_ITEMS.filter((item) => ids.has(item.id)), ...extra];
        },
        command: ({ editor: e, range: r, props: item }) => item.run(e, r),
        render: () => ({
          onStart: (props) => {
            store.set(null);
            show(props);
          },
          onUpdate: show,
          onExit: () => {
            range = null;
            if (store.get()?.source === "slash") store.set(null);
          },
          onKeyDown: ({ event }) => {
            const current = store.get();
            if (!current || current.source !== "slash") return false;
            const count = current.items.length;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              const step = event.key === "ArrowDown" ? 1 : -1;
              store.set({
                ...current,
                selected: (current.selected + step + count) % count,
              });
              return true;
            }
            if (event.key === "Enter" || event.key === "Tab") {
              current.pick(current.items[current.selected]);
              return true;
            }
            if (event.key === "Escape") {
              store.set(null);
              return true;
            }
            return false;
          },
        }),
      }),
      markdownPlugin,
    ];
  },
});
