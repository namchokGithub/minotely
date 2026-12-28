import type { Mark, Node as PMNode } from "@tiptap/pm/model";

/** One piece of Source mode text (D116); the kind picks its color. */
export type SourceToken = {
  kind: "tag" | "attr" | "value" | "text";
  text: string;
};

/** Short tags for stored node names; any other node uses its name in kebab case. */
const NODE_TAGS: Record<string, string> = {
  paragraph: "p",
  bulletList: "ul",
  orderedList: "ol",
  listItem: "li",
  taskList: "checklist",
  taskItem: "task",
  blockquote: "quote",
  codeBlock: "pre",
  horizontalRule: "hr",
  hardBreak: "br",
  image: "img",
  inlineImage: "inline-img",
  tableRow: "tr",
  tableHeader: "th",
  tableCell: "td",
  details: "toggle",
  detailsSummary: "summary",
  detailsContent: "body",
  inlineMath: "math",
  blockMath: "math-block",
  pageLink: "page",
  htmlComment: "comment",
};

const MARK_TAGS: Record<string, string> = {
  bold: "b",
  italic: "i",
  strike: "s",
  underline: "u",
  highlight: "mark",
  link: "a",
  subscript: "sub",
  superscript: "sup",
  textStyle: "style",
};

const kebab = (name: string) =>
  name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);

function nodeTag(node: PMNode) {
  if (node.type.name === "heading") return `h${Number(node.attrs.level) || 1}`;
  return NODE_TAGS[node.type.name] ?? kebab(node.type.name);
}

/** Text as typed; only `&` before an entity name and `<` before a tag are encoded, so it cannot read as markup. */
const escapeText = (text: string) =>
  text
    .replace(/&(?=[a-zA-Z][a-zA-Z0-9]*;|#[0-9]+;|#[xX][0-9a-fA-F]+;)/g, "&amp;")
    .replace(/<(?=[a-zA-Z/!?])/g, "&lt;");
const escapeValue = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

/**
 * The note as our own tags (D116): every node, mark and attribute that differs
 * from its default, so it shows what Markdown cannot (colors, fonts, merged
 * cells, columns…). Block ids (D48) and a heading's level (in its tag) are left
 * out. Read only: nothing parses it back.
 */
export function toSourceTokens(doc: PMNode): SourceToken[] {
  const out: SourceToken[] = [];
  const push = (kind: SourceToken["kind"], text: string) => {
    const last = out[out.length - 1];
    if (last?.kind === kind) last.text += text;
    else out.push({ kind, text });
  };

  const attrs = (item: PMNode | Mark) => {
    const specs = item.type.spec.attrs ?? {};
    for (const [name, value] of Object.entries(item.attrs)) {
      if (name === "id" && "isBlock" in item && item.isBlock) continue;
      if (name === "level" && item.type.name === "heading") continue;
      if (value === null || value === undefined) continue;
      const fallback = (specs[name] as { default?: unknown } | undefined)
        ?.default;
      if (JSON.stringify(value) === JSON.stringify(fallback)) continue;
      push("text", " ");
      push("attr", name);
      if (value === true) continue;
      const text =
        typeof value === "object" ? JSON.stringify(value) : String(value);
      push("text", "=");
      push("value", `"${escapeValue(text)}"`);
    }
  };
  const open = (tag: string, item: PMNode | Mark, selfClose = false) => {
    push("tag", `<${tag}`);
    attrs(item);
    push("tag", selfClose ? " />" : ">");
  };
  const close = (tag: string) => push("tag", `</${tag}>`);

  const inline = (parent: PMNode) => {
    const stack: Mark[] = [];
    parent.forEach((child) => {
      let keep = 0;
      while (
        keep < stack.length &&
        keep < child.marks.length &&
        stack[keep].eq(child.marks[keep])
      ) {
        keep += 1;
      }
      while (stack.length > keep) {
        const mark = stack.pop();
        if (mark) close(MARK_TAGS[mark.type.name] ?? kebab(mark.type.name));
      }
      for (const mark of child.marks.slice(keep)) {
        open(MARK_TAGS[mark.type.name] ?? kebab(mark.type.name), mark);
        stack.push(mark);
      }
      if (child.isText) push("text", escapeText(child.text ?? ""));
      else open(nodeTag(child), child, true);
    });
    while (stack.length > 0) {
      const mark = stack.pop();
      if (mark) close(MARK_TAGS[mark.type.name] ?? kebab(mark.type.name));
    }
  };

  const block = (node: PMNode, depth: number) => {
    const indent = "  ".repeat(depth);
    const tag = nodeTag(node);
    push("text", indent);
    if (node.isLeaf) {
      open(tag, node, true);
    } else if (node.type.spec.code) {
      // Code keeps its own lines, so it is not indented.
      open(tag, node);
      push("text", escapeText(node.textContent));
      close(tag);
    } else if (node.isTextblock) {
      open(tag, node);
      inline(node);
      close(tag);
    } else {
      open(tag, node);
      push("text", "\n");
      node.forEach((child) => block(child, depth + 1));
      push("text", indent);
      close(tag);
    }
    push("text", "\n");
  };

  doc.forEach((child) => block(child, 0));
  return out;
}
