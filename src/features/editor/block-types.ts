import type { ChainedCommands, Editor, Range } from "@tiptap/react";
import { insertTableHere } from "./table-actions";
import {
  CheckSquare,
  Code2,
  Columns2,
  Columns3,
  Columns4,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Info,
  Lightbulb,
  MessageSquareDashed,
  MessageSquareWarning,
  OctagonAlert,
  TriangleAlert,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Table as TableIcon,
  WrapText,
  type LucideIcon,
} from "lucide-react";
import { insertDivider } from "./divider";
import { insertImage } from "./image-upload";
import { LIST_TYPE_FOR_BLOCK_ID, replaceListItemsRun } from "./list-normalize";

/**
 * Block types offered by the `/` menu, the `+` button and "Turn into" (D48).
 * One list so every entry point offers the same blocks. No images yet.
 */
export type BlockType = {
  id: string;
  label: string;
  /** Extra words the `/` filter matches. */
  keywords: string[];
  icon: LucideIcon;
  /** Can an existing block be turned into this (not table or divider). */
  turnInto: boolean;
  /** Applies the type at the current selection. */
  apply: (chain: ChainedCommands) => ChainedCommands;
};

export const BLOCK_TYPE_LIST: BlockType[] = [
  {
    id: "text",
    label: "Text",
    keywords: ["paragraph", "plain"],
    icon: Pilcrow,
    turnInto: true,
    apply: (c) => c.setParagraph(),
  },
  {
    id: "h1",
    label: "Heading 1",
    keywords: ["title", "h1", "#"],
    icon: Heading1,
    turnInto: true,
    apply: (c) => c.setHeading({ level: 1 }),
  },
  {
    id: "h2",
    label: "Heading 2",
    keywords: ["subtitle", "h2", "##"],
    icon: Heading2,
    turnInto: true,
    apply: (c) => c.setHeading({ level: 2 }),
  },
  {
    id: "h3",
    label: "Heading 3",
    keywords: ["h3", "###"],
    icon: Heading3,
    turnInto: true,
    apply: (c) => c.setHeading({ level: 3 }),
  },
  {
    id: "bullet",
    label: "Bulleted list",
    keywords: ["unordered", "ul", "-"],
    icon: List,
    turnInto: true,
    apply: (c) => c.toggleBulletList(),
  },
  {
    id: "numbered",
    label: "Numbered list",
    keywords: ["ordered", "ol", "1."],
    icon: ListOrdered,
    turnInto: true,
    apply: (c) => c.toggleOrderedList(),
  },
  {
    id: "todo",
    label: "Checklist",
    keywords: ["todo", "task", "checkbox", "[ ]"],
    icon: CheckSquare,
    turnInto: true,
    apply: (c) => c.toggleTaskList(),
  },
  {
    id: "quote",
    label: "Quote",
    keywords: ["blockquote", ">"],
    icon: Quote,
    turnInto: true,
    apply: (c) => c.setBlockquote(),
  },
  {
    id: "callout",
    label: "Callout",
    keywords: ["note", "tip", "info", "box", "!>"],
    icon: Lightbulb,
    turnInto: true,
    apply: (c) => c.setCallout(),
  },
  // GitHub alerts (D64): callouts with a kind; `> [!NOTE]` in Markdown.
  ...(
    [
      ["note", "Note", Info, ["alert", "info"]],
      ["tip", "Tip", Lightbulb, ["alert", "hint"]],
      ["important", "Important", MessageSquareWarning, ["alert"]],
      ["warning", "Warning", TriangleAlert, ["alert", "warn"]],
      ["caution", "Caution", OctagonAlert, ["alert", "danger"]],
    ] as const
  ).map(([kind, label, icon, keywords]): BlockType => ({
    id: `alert-${kind}`,
    label,
    keywords: [...keywords, `[!${kind}]`],
    icon,
    turnInto: true,
    apply: (c) => c.setCallout(kind),
  })),
  {
    id: "comment",
    label: "Hidden comment",
    keywords: ["comment", "html", "<!--", "hidden"],
    icon: MessageSquareDashed,
    turnInto: true,
    apply: (c) => c.setNode("htmlComment"),
  },
  {
    id: "code",
    label: "Code block",
    keywords: ["code", "snippet", "```"],
    icon: Code2,
    turnInto: true,
    apply: (c) => c.setCodeBlock(),
  },
  {
    id: "table",
    label: "Table",
    keywords: ["grid", "rows", "columns"],
    icon: TableIcon,
    turnInto: false,
    apply: insertTableHere,
  },
  {
    id: "image",
    label: "Image",
    keywords: ["picture", "photo", "url", "img", "upload"],
    icon: ImageIcon,
    turnInto: false,
    // A link (D55) or an upload (D76), asked in the app's dialog; the image
    // goes where the `/` was.
    apply: (c) =>
      c.command(({ editor }) => {
        insertImage(editor, editor.state.selection.from);
        return true;
      }),
  },
  {
    id: "inline-image",
    label: "Inline image",
    keywords: ["inline", "picture", "photo", "img", "row", "gallery", "flow"],
    icon: WrapText,
    turnInto: false,
    // Inline image in the text flow (D86): multiple images can sit side by side.
    apply: (c) =>
      c.command(({ editor }) => {
        insertImage(editor, editor.state.selection.from, true);
        return true;
      }),
  },
  // Columns side by side (D66): images, or an image with text beside it.
  {
    id: "columns-2",
    label: "2 columns",
    keywords: ["columns", "side", "layout", "beside"],
    icon: Columns2,
    turnInto: false,
    apply: (c) => c.insertColumns(2),
  },
  {
    id: "columns-3",
    label: "3 columns",
    keywords: ["columns", "side", "layout", "beside"],
    icon: Columns3,
    turnInto: false,
    apply: (c) => c.insertColumns(3),
  },
  {
    id: "columns-4",
    label: "4 columns",
    keywords: ["columns", "side", "layout", "beside"],
    icon: Columns4,
    turnInto: false,
    apply: (c) => c.insertColumns(4),
  },
  {
    id: "divider",
    label: "Divider",
    keywords: ["hr", "line", "separator", "---"],
    icon: Minus,
    turnInto: false,
    // With the account's default style for new dividers (D95).
    apply: insertDivider,
  },
];

/** Block types whose label or keywords start with, or contain, the query. */
export function filterBlockTypes(query: string): BlockType[] {
  const q = query.trim().toLowerCase();
  if (!q) return BLOCK_TYPE_LIST;
  return BLOCK_TYPE_LIST.filter(
    (type) =>
      type.label.toLowerCase().includes(q) ||
      type.keywords.some((word) => word.toLowerCase().startsWith(q)),
  );
}

/** Replaces the typed `/query` with a block of this type. */
export function applyBlockTypeAt(
  editor: Editor,
  range: Range,
  type: BlockType,
) {
  type.apply(editor.chain().focus().deleteRange(range)).run();
}

/**
 * "Turn into": converts the top-level block at `pos` (size `size`) to the type.
 * Lists, quotes and callouts are first unwrapped to plain paragraphs.
 */
export function turnBlockInto(
  editor: Editor,
  pos: number,
  size: number,
  type: BlockType,
) {
  const listTarget = LIST_TYPE_FOR_BLOCK_ID[type.id];
  const node =
    pos >= 0 && pos < editor.state.doc.content.size
      ? editor.state.doc.nodeAt(pos)
      : null;
  if (
    listTarget &&
    node &&
    (node.type.name === "listItem" || node.type.name === "taskItem")
  ) {
    editor
      .chain()
      .focus()
      .command(({ tr, dispatch }) => {
        if (!dispatch) return true;
        return replaceListItemsRun(tr, pos, pos, listTarget);
      })
      .run();
    return;
  }
  const chain = editor
    .chain()
    .focus()
    .setTextSelection({ from: pos + 1, to: pos + size - 1 })
    .clearNodes();
  type.apply(chain).run();
}
