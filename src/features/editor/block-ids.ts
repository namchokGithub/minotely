/** Block node types that get a stable id (D48). Kept apart from the editor so notes code can use it. */
export const BLOCK_TYPES = [
  "paragraph",
  "heading",
  "blockquote",
  "callout",
  "codeBlock",
  "bulletList",
  "orderedList",
  "taskList",
  "table",
  "horizontalRule",
  "pageLink",
  "image",
  "htmlComment",
  "columns",
  "blockMath",
  "details",
  "linkPreview",
  "noteEmbed",
];

const BLOCK_TYPE_SET = new Set(BLOCK_TYPES);

type JsonNode = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: JsonNode[];
};

/**
 * The same content (Tiptap JSON string, D10) with a new id on every block
 * (D48, D118), so a copied page shares no block ids with its source. Other
 * `id` attributes (a mention's page id) are kept. Content that is not valid
 * JSON is returned as it is.
 */
export function withFreshBlockIds(content: string): string {
  let doc: JsonNode;
  try {
    doc = JSON.parse(content) as JsonNode;
  } catch {
    return content;
  }
  const renew = (node: JsonNode): JsonNode => ({
    ...node,
    ...(node.type && BLOCK_TYPE_SET.has(node.type) && node.attrs?.id
      ? { attrs: { ...node.attrs, id: crypto.randomUUID() } }
      : {}),
    ...(node.content ? { content: node.content.map(renew) } : {}),
  });
  return JSON.stringify(renew(doc));
}
