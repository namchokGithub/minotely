import { MarkdownManager } from "@tiptap/markdown";
import { generateHTML, getSchema, type JSONContent } from "@tiptap/react";
import { Node as PMNode } from "@tiptap/pm/model";
import { editorExtensions, parseContent } from "@/features/editor/extensions";
import { isCodeTheme } from "@/features/editor/code-theme";
import { DEFAULT_INLINE_IMAGE_WIDTH } from "@/features/editor/inline-image";
import { isLinkColor } from "@/features/editor/links";
import { placeDateChips } from "@/features/editor/date-chip";
import type { Note, NoteContentFields } from "@/features/notes/types";

let manager: MarkdownManager | null = null;
const getManager = () =>
  (manager ??= new MarkdownManager({ extensions: editorExtensions }));

/**
 * Tiptap's Markdown writer turns every `&`, `<` and `>` in text into `&amp;`,
 * `&lt;` and `&gt;`, so copied text reads `R&amp;D`. Only the ones Markdown
 * would misread stay encoded: `&` before an entity name (`&copy;`), `<` before
 * a tag, and `>` at the start of a text (a quote). The others pass through the
 * writer as stand-ins and come back as themselves.
 */
const LITERAL = { "&": "\uE000", "<": "\uE001", ">": "\uE002" } as const;
const STAND_INS = /[\uE000-\uE002]/g;
const FROM_STAND_IN: Record<string, string> = {
  "\uE000": "&",
  "\uE001": "<",
  "\uE002": ">",
};

function literalText(node: JSONContent): JSONContent {
  if (node.type === "text" && node.text) {
    const text = node.text
      .replace(
        /&(?![a-zA-Z][a-zA-Z0-9]*;|#[0-9]+;|#[xX][0-9a-fA-F]+;)/g,
        LITERAL["&"],
      )
      .replace(/<(?![a-zA-Z/!?])/g, LITERAL["<"])
      .replace(/(?<!^)>/g, LITERAL[">"]);
    return { ...node, text };
  }
  return node.content
    ? { ...node, content: node.content.map(literalText) }
    : node;
}

/**
 * Footnotes (D123) as GitHub Markdown footnotes: `word[^1]` in the text and
 * `[^1]: source` at the end. A link is written as `[title](url)` or `<url>`,
 * a page as `@Title` (like mentions, D108), text as itself.
 */
const FOOTNOTE_MARK = /\uE003([^\uE004\n]+)\uE004/g;

function footnoteDefinition(attrs: JSONContent["attrs"]): string {
  const text = (value: unknown) =>
    typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  const label = text(attrs?.label);
  const href = text(attrs?.href);
  if (attrs?.kind === "url" && href) {
    return label ? `[${label}](${href})` : `<${href}>`;
  }
  if (attrs?.kind === "note") return `@${label || "Untitled"}`;
  return label;
}

/** `content` with footnotes as numbered stand-ins; their sources in `sources`. */
function withFootnoteMarks(node: JSONContent, sources: string[]): JSONContent {
  if (node.type === "footnote") {
    sources.push(footnoteDefinition(node.attrs));
    return { type: "text", text: `\uE003${sources.length}\uE004` };
  }
  if (!node.content) return node;
  return {
    ...node,
    content: node.content.map((child) => withFootnoteMarks(child, sources)),
  };
}

const serialize = (content: JSONContent) => {
  const sources: string[] = [];
  const markdown = getManager()
    .serialize(literalText(withFootnoteMarks(content, sources)))
    .replace(STAND_INS, (char) => FROM_STAND_IN[char]);
  if (sources.length === 0) return markdown;
  return `${markdown.replace(FOOTNOTE_MARK, "[^$1]").trimEnd()}\n\n${sources
    .map((source, index) => `[^${index + 1}]: ${source}`)
    .join("\n")}\n`;
};

const DEFINITION = /^\[\^([^\]\s]+)\]:[ \t]*(.*)$/gm;

/** A `[^id]: …` source back into footnote attributes. */
function footnoteFromDefinition(source: string): JSONContent["attrs"] {
  const text = source.trim();
  const link = /^\[([^\]]*)\]\((\S+?)\)$/.exec(text);
  const bare = /^<?(https?:\/\/[^\s>]+)>?$/.exec(text);
  if (link && /^https?:\/\//.test(link[2])) {
    return { kind: "url", href: link[2], noteId: null, label: link[1] };
  }
  if (bare) return { kind: "url", href: bare[1], noteId: null, label: "" };
  return { kind: "text", href: null, noteId: null, label: text };
}

/**
 * GitHub footnotes in `markdown` as stand-ins the parser keeps as text; the
 * sources by id. Only references with a source become footnotes.
 */
function readFootnotes(markdown: string) {
  const sources = new Map<string, JSONContent["attrs"]>();
  const body = markdown.replace(
    DEFINITION,
    (_line, id: string, source: string) => {
      sources.set(id, footnoteFromDefinition(source));
      return "";
    },
  );
  if (sources.size === 0) return { markdown, sources };
  return {
    markdown: body.replace(/\[\^([^\]\s]+)\]/g, (match, id: string) =>
      sources.has(id) ? `\uE003${id}\uE004` : match,
    ),
    sources,
  };
}

/** Text with footnote stand-ins split into footnote nodes. */
function placeFootnotes(
  node: JSONContent,
  sources: Map<string, JSONContent["attrs"]>,
): JSONContent {
  if (!node.content) return node;
  const content: JSONContent[] = [];
  for (const child of node.content) {
    if (child.type !== "text" || !child.text?.includes("\uE003")) {
      content.push(placeFootnotes(child, sources));
      continue;
    }
    child.text.split(/(\uE003[^\uE004\n]+\uE004)/).forEach((part) => {
      const id = /^\uE003(.+)\uE004$/.exec(part)?.[1];
      if (id !== undefined && sources.has(id)) {
        content.push({ type: "footnote", attrs: sources.get(id) });
      } else if (part) {
        content.push({ ...child, text: part });
      }
    });
  }
  return { ...node, content };
}

/**
 * Convert only the note body; the title stays in its own field. With
 * `keepStyles` (the conflict view, D58), what Markdown has no syntax for still
 * shows up in the compare: aligned or indented lines and lines with a text
 * font or color are written as HTML, a code block's own theme as `theme=…`
 * after its language. Exports and copies leave it out.
 */
export function contentToMarkdown(
  content: JSONContent,
  { keepStyles = false }: { keepStyles?: boolean } = {},
): string {
  if (!keepStyles) return serialize(content);
  const html: string[] = [];
  const markdown = serialize(withStyles(content, html, false));
  return markdown.replace(
    RAW_PLACEHOLDER,
    (_match, index: string) => html[Number(index)],
  );
}

/** Stands for a line written as HTML until serializing is done. */
const RAW_PLACEHOLDER = /MINOTELYRAWBLOCK(\d+)X/g;
const TEXT_BLOCKS = new Set(["paragraph", "heading"]);
const CELLS = new Set(["tableCell", "tableHeader"]);

/** A line whose look Markdown cannot write: alignment, indent, or a text font or color. */
function needsHtml(node: JSONContent): boolean {
  const align = node.attrs?.textAlign;
  if (align === "center" || align === "right") return true;
  if (Number(node.attrs?.indent) > 0) return true;
  const styled = (child: JSONContent): boolean =>
    (child.marks ?? []).some(
      (mark) =>
        (mark.type === "textStyle" &&
          Boolean(mark.attrs?.font || mark.attrs?.color)) ||
        (mark.type === "highlight" && Boolean(mark.attrs?.color)) ||
        (mark.type === "link" && isLinkColor(mark.attrs?.color)),
    ) || (child.content ?? []).some(styled);
  return styled(node);
}

/**
 * `content` with lines Markdown cannot write replaced by placeholders (their
 * HTML collected in `html`) and code block themes moved into the language.
 * Table cells keep Markdown: a table row is one line.
 */
function withStyles(
  node: JSONContent,
  html: string[],
  inCell: boolean,
): JSONContent {
  if (!inCell && node.type && TEXT_BLOCKS.has(node.type) && needsHtml(node)) {
    html.push(generateHTML({ type: "doc", content: [node] }, editorExtensions));
    return {
      type: "paragraph",
      content: [{ type: "text", text: `MINOTELYRAWBLOCK${html.length - 1}X` }],
    };
  }
  if (node.type === "codeBlock" && isCodeTheme(node.attrs?.theme)) {
    const language = node.attrs?.language as string | null | undefined;
    return {
      ...node,
      attrs: {
        ...node.attrs,
        language: [language, `theme=${node.attrs?.theme}`]
          .filter(Boolean)
          .join(" "),
      },
    };
  }
  if (!node.content) return node;
  const cell = inCell || (node.type !== undefined && CELLS.has(node.type));
  return {
    ...node,
    content: node.content.map((child) => withStyles(child, html, cell)),
  };
}

/** Code block info strings like `js theme=monokai` (see `withStyles`) back into language and theme. */
function readCodeThemes(node: JSONContent): JSONContent {
  if (node.type === "codeBlock" && typeof node.attrs?.language === "string") {
    const words = node.attrs.language.trim().split(/\s+/);
    const theme = words
      .map((word) => /^theme=(.+)$/.exec(word)?.[1])
      .find(isCodeTheme);
    const language = words.find((word) => word && !word.includes("="));
    if (theme || words.length > 1) {
      return {
        ...node,
        attrs: {
          ...node.attrs,
          language: language ?? null,
          theme: theme ?? null,
        },
      };
    }
    return node;
  }
  if (!node.content) return node;
  return { ...node, content: node.content.map(readCodeThemes) };
}

export function markdownToContent(text: string): JSONContent {
  const { markdown, sources } = readFootnotes(text);
  const parsed = getManager().parse(markdown);
  const content = fixColumns(
    liftBlockNodes(
      readCodeThemes(
        placeDateChips(sources.size ? placeFootnotes(parsed, sources) : parsed),
      ),
    ),
  );
  try {
    PMNode.fromJSON(getSchema(editorExtensions), content).check();
    return content;
  } catch (error) {
    // Last resort: the text as plain paragraphs, never a document the editor rejects.
    console.error("Markdown did not fit the editor schema", error);
    return {
      type: "doc",
      content: text
        .split("\n")
        .map((line) =>
          line
            ? { type: "paragraph", content: [{ type: "text", text: line }] }
            : { type: "paragraph" },
        ),
    };
  }
}

/** Block nodes the Markdown parser can put inside a line of text (`hello ![](url)`). */
const BLOCKS_IN_TEXT = new Set(["image"]);
const ITEMS = new Set(["listItem", "taskItem"]);

/**
 * Keeps a single image alone on a line as a block `image` (D55), and converts
 * images sharing a line with other images or text into `inlineImage` (D86).
 * Without this, block `image` nodes inside a paragraph fail schema validation.
 */
function liftBlockNodes(node: JSONContent): JSONContent {
  if (!node.content) return node;
  const content: JSONContent[] = [];
  for (const child of node.content.map(liftBlockNodes)) {
    const inText =
      (child.type === "paragraph" || child.type === "heading") &&
      child.content?.some((c) => c.type && BLOCKS_IN_TEXT.has(c.type));
    if (!inText) {
      content.push(child);
      continue;
    }
    const items = child.content ?? [];
    const imageCount = items.filter(
      (c) => c.type && BLOCKS_IN_TEXT.has(c.type),
    ).length;
    const hasText = items.some(
      (c) =>
        (!c.type || !BLOCKS_IN_TEXT.has(c.type)) &&
        (c.type !== "text" || Boolean(c.text?.trim())),
    );
    // Standalone single image on its own line: lift to a block image (D55).
    if (imageCount === 1 && !hasText) {
      const onlyImage = items.find((c) => c.type && BLOCKS_IN_TEXT.has(c.type));
      if (onlyImage) content.push(onlyImage);
      continue;
    }
    // Multiple images on one line or image(s) mixed with text: keep inline (D86).
    content.push({
      ...child,
      content: items.map((c) =>
        c.type === "image"
          ? {
              ...c,
              type: "inlineImage",
              attrs: {
                width: DEFAULT_INLINE_IMAGE_WIDTH,
                ...c.attrs,
              },
            }
          : c,
      ),
    });
  }
  if (node.type && ITEMS.has(node.type) && content[0]?.type !== "paragraph") {
    content.unshift({ type: "paragraph" });
  }
  return { ...node, content };
}

/**
 * Repairs `:::columns` written by hand (D66): a `:::column` outside columns
 * gives its blocks to the page, blocks between columns join the column before
 * them, and columns with fewer than two columns become their blocks.
 */
function fixColumns(node: JSONContent): JSONContent {
  if (!node.content) return node;
  const content: JSONContent[] = [];
  for (const child of node.content.map(fixColumns)) {
    if (child.type === "column" && node.type !== "columns") {
      content.push(...(child.content ?? []));
    } else if (child.type === "columns") {
      const columns: JSONContent[] = [];
      for (const part of child.content ?? []) {
        if (part.type === "column") columns.push(part);
        else if (columns.length) {
          const last = columns[columns.length - 1];
          columns[columns.length - 1] = {
            ...last,
            content: [...(last.content ?? []), part],
          };
        } else columns.push({ type: "column", content: [part] });
      }
      const filled = columns.map((column) =>
        column.content?.length
          ? column
          : { ...column, content: [{ type: "paragraph" }] },
      );
      if (filled.length >= 2) content.push({ ...child, content: filled });
      else content.push(...filled.flatMap((column) => column.content ?? []));
    } else {
      content.push(child);
    }
  }
  return { ...node, content };
}

/** Note → Markdown file text. Text colors are not representable and are dropped. */
export function noteToMarkdown(note: Pick<Note, "title" | "content">): string {
  const body = serialize(parseContent(note.content)).trim();
  const title = note.title.trim();
  return `${title ? `# ${title}\n\n` : ""}${body}\n`;
}

/** Markdown file → note fields. A leading `# Heading` becomes the title. */
export function markdownToNote(
  markdown: string,
  fileName: string,
): NoteContentFields {
  const doc = markdownToContent(markdown);
  const blocks = [...(doc.content ?? [])];
  let title = fileName.replace(/\.(md|markdown|txt)$/i, "");

  const first = blocks[0];
  if (first?.type === "heading" && first.attrs?.level === 1) {
    title = textOf(first) || title;
    blocks.shift();
  }

  const content: JSONContent = { type: "doc", content: blocks };
  return {
    // Same limit as the title field and firestore.rules.
    title: title.slice(0, 200),
    content: JSON.stringify(content),
    plainText: plainTextOf(content),
  };
}

function textOf(node: JSONContent): string {
  if (node.text) return node.text;
  return (node.content ?? []).map(textOf).join("");
}

/** Same text the editor stores on save (`getText` with "\n" between blocks). */
export function plainTextOf(content: JSONContent): string {
  const node = PMNode.fromJSON(
    getSchema(editorExtensions),
    withoutComments(content),
  );
  return node.textBetween(0, node.content.size, "\n");
}

/** Hidden comments (D64) are not part of the search text. */
function withoutComments(node: JSONContent): JSONContent {
  if (!node.content) return node;
  return {
    ...node,
    content: node.content
      .filter((child) => child.type !== "htmlComment")
      .map(withoutComments),
  };
}
