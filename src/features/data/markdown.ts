import { MarkdownManager } from "@tiptap/markdown";
import { getSchema, type JSONContent } from "@tiptap/react";
import { Node as PMNode } from "@tiptap/pm/model";
import { editorExtensions, parseContent } from "@/features/editor/extensions";
import type { Note, NoteContentFields } from "@/features/notes/types";

let manager: MarkdownManager | null = null;
const getManager = () =>
  (manager ??= new MarkdownManager({ extensions: editorExtensions }));

/** Convert only the note body; the title stays in its own field. */
export function contentToMarkdown(content: JSONContent): string {
  return getManager().serialize(content);
}

export function markdownToContent(markdown: string): JSONContent {
  const content = fixColumns(liftBlockNodes(getManager().parse(markdown)));
  try {
    PMNode.fromJSON(getSchema(editorExtensions), content).check();
    return content;
  } catch (error) {
    // Last resort: the text as plain paragraphs, never a document the editor rejects.
    console.error("Markdown did not fit the editor schema", error);
    return {
      type: "doc",
      content: markdown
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
 * Moves block nodes (images, D55) out of paragraphs and headings: the line is
 * split around them, empty pieces dropped. A list item still starts with a
 * paragraph. Without this the editor rejects the content (RangeError).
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
    let run: JSONContent[] = [];
    const flush = () => {
      if (run.some((c) => c.type !== "text" || c.text?.trim())) {
        content.push({ ...child, content: run });
      }
      run = [];
    };
    for (const c of child.content ?? []) {
      if (c.type && BLOCKS_IN_TEXT.has(c.type)) {
        flush();
        content.push(c);
      } else {
        run.push(c);
      }
    }
    flush();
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
  const body = getManager().serialize(parseContent(note.content)).trim();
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
