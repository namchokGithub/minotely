import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { TableRow } from "@tiptap/extension-table";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import UniqueID from "@tiptap/extension-unique-id";
import { Callout, CalloutAlertMarkdown } from "./callout";
import { Column, Columns, ColumnsNormalize } from "./columns";
import { ListNormalize } from "./list-normalize";
import { HtmlComment } from "./html-comment";
import {
  HtmlTagInputRules,
  Inserted,
  Kbd,
  Subscript,
  Superscript,
} from "./inline-marks";
import { PageLink } from "./page-link";
import { MathBlock, MathInline } from "./math";
import { NoteMention } from "./note-mention";
import { ToggleBlockParts } from "./toggle-block";
import { ColoredTableCell, ColoredTableHeader } from "./table-cell-color";
import { FitTable, TableResizeHover } from "./table-view";
import { NoteImage } from "./image";
import { InlineImage } from "./inline-image";
import { TextAlignment } from "./text-align";
import { ParagraphIndent } from "./paragraph-indent";
import { ChecklistMotion } from "./checklist-motion";
import { TextFont } from "./text-font";
import { CodeBlock } from "./code-block";
import { LayoutShortcuts } from "./layout-shortcuts";
import { DividerAttributes } from "./divider";
import { HomeKey } from "./home-key";
import { Extension, getSchema, type JSONContent } from "@tiptap/react";
import type { Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import {
  ensureLinkFavicon,
  insertOrEditLink,
  isLinkColor,
  openLink,
} from "./links";
import { BLOCK_TYPES } from "./block-ids";
import { Hashtag } from "./hashtag";
import { ClearFormatting } from "./clear-formatting";
import { Footnote } from "./footnote";
import { LinkPreview } from "./link-preview";
import { DateChip } from "./date-chip";
import { NoteEmbed } from "./note-embed";

/**
 * ⌥Enter / Alt+Enter opens the link under the cursor in a new tab (M5.7).
 * Ctrl/⌘+Click opens any link in a new tab (D87).
 * Ctrl/⌘+K inserts a link or moves focus to the link bar (D27).
 * Optional per-link `color` attribute (`data-link-color`) overrides the device link color (D87).
 */
const LinkShortcuts = Extension.create({
  name: "linkShortcuts",
  addGlobalAttributes() {
    return [
      {
        types: ["link"],
        attributes: {
          color: {
            default: null,
            parseHTML: (element) => {
              const value = element.getAttribute("data-link-color");
              return isLinkColor(value) ? value : null;
            },
            renderHTML: (attributes) =>
              isLinkColor(attributes.color)
                ? { "data-link-color": attributes.color }
                : {},
          },
        },
      },
    ];
  },
  addKeyboardShortcuts() {
    return {
      "Mod-k": () => insertOrEditLink(this.editor),
      "Alt-Enter": () => {
        if (!this.editor.isActive("link")) return false;
        openLink(this.editor.getAttributes("link").href);
        return true;
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("linkModClick"),
        props: {
          handleDOMEvents: {
            click: (view, event) => {
              if (!(event.metaKey || event.ctrlKey)) return false;
              const target =
                event.target instanceof Element
                  ? event.target.closest("a[href]")
                  : null;
              if (!target || !view.dom.contains(target)) return false;
              event.preventDefault();
              openLink(target.getAttribute("href"));
              return true;
            },
          },
        },
        view: (initialView) => {
          const scanDoc = (doc: typeof initialView.state.doc) => {
            const linkMark = initialView.state.schema.marks.link;
            if (!linkMark) return;
            doc.descendants((node) => {
              if (!node.isText) return;
              const mark = node.marks.find((m) => m.type === linkMark);
              const href = mark?.attrs.href;
              if (typeof href === "string" && href) ensureLinkFavicon(href);
            });
          };
          scanDoc(initialView.state.doc);
          return {
            update(view, prevState) {
              if (view.state.doc !== prevState.doc) scanDoc(view.state.doc);
            },
          };
        },
      }),
    ];
  },
});

export { BLOCK_TYPES };

/**
 * Markdown shortcuts (# heading, - list, 1. list, [ ] task, > quote, ``` code,
 * **bold**, *italic*, ==highlight==) come from each extension's input rules.
 */
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4, 5, 6] },
    // Replaced by the highlighted code block below (D70).
    codeBlock: false,
    // Drop line while dragging a block (D48): drawn by the `.block-drop-cursor` class.
    dropcursor: { color: false, width: 3, class: "block-drop-cursor" },
    // Editing: clicks place the cursor; locked notes are not editable, so links open as normal anchors.
    link: {
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      defaultProtocol: "https",
    },
  }),
  CodeBlock,
  TaskList,
  TaskItem.configure({
    nested: true,
    a11y: {
      checkboxLabel: (node, checked) =>
        `${checked ? "Done" : "To do"}: ${node.textContent || "empty task"}`,
    },
  }),
  // Draws the check when a box is ticked (D84).
  ChecklistMotion,
  LinkShortcuts,
  LayoutShortcuts,
  // Home goes to the start of the line on a Mac too.
  HomeKey,
  Highlight.configure({ multicolor: true }),
  TextStyle,
  Color,
  // Font of selected text (D69).
  TextFont,
  // Drag a column's right edge to set its width (D110); 96px = the cells' CSS minimum.
  // FitTable adds Fit to page width.
  FitTable.configure({ resizable: true, cellMinWidth: 96 }),
  // Finds column edges under page zoom, where posAtCoords misses cells.
  TableResizeHover,
  TableRow,
  // Cells with a background color key (stage 1 of Advanced Tables).
  ColoredTableHeader,
  ColoredTableCell,
  // Divider styles on horizontalRule (D94).
  DividerAttributes,
  Callout,
  CalloutAlertMarkdown,
  HtmlComment,
  MathBlock,
  MathInline,
  NoteMention,
  ...ToggleBlockParts,
  // Columns side by side (D66).
  Columns,
  Column,
  ColumnsNormalize,
  // Merge adjacent lists of the same kind so Tab nesting always works.
  ListNormalize,
  // GitHub inline HTML (D64).
  Subscript,
  Superscript,
  Inserted,
  Kbd,
  HtmlTagInputRules,
  PageLink,
  NoteImage,
  InlineImage,
  // Left / center / right for paragraphs and headings (D67).
  TextAlignment,
  // Tab / Shift+Tab indent paragraphs (D82).
  ParagraphIndent,
  // Stable block ids for "Copy link to block" (D48); rendered as data-id.
  UniqueID.configure({ types: BLOCK_TYPES }),
  // `#tag` in the text drawn as a tag (D121); nothing stored.
  Hashtag,
  // Ctrl/⌘+\\ clears inline formatting.
  ClearFormatting,
  // Footnotes: where a word came from (D123).
  Footnote,
  // A day or a range in the text, for the Timeline view (D128).
  DateChip,
  // A link as a Banner card or an embed (D124).
  LinkPreview,
  // Another note or one block of it, read only (D125).
  NoteEmbed,
  Placeholder.configure({ placeholder: "Start writing…  Type / for blocks" }),
];

export const TEXT_COLORS = [
  { label: "Red", value: "#ef4444" },
  { label: "Orange", value: "#f97316" },
  { label: "Green", value: "#22c55e" },
  { label: "Blue", value: "#3b82f6" },
  { label: "Purple", value: "#a855f7" },
  { label: "Gray", value: "#71717a" },
];

/** Translucent so highlights read in both light and dark themes. */
export const HIGHLIGHT_COLORS = [
  { label: "Yellow", value: "rgb(250 204 21 / 0.4)" },
  { label: "Green", value: "rgb(34 197 94 / 0.3)" },
  { label: "Blue", value: "rgb(59 130 246 / 0.3)" },
  { label: "Pink", value: "rgb(236 72 153 / 0.3)" },
];

let contentSchema: Schema | null = null;

/**
 * True when stored note content (a Tiptap JSON string) can be opened by this
 * build. Tiptap replaces content with an unknown node or mark type (from a
 * newer build) by an empty document, and the first edit would then save that
 * empty document over the note; such a note must not open in the editor.
 * Content that is not JSON at all keeps parseContent's empty-doc fallback.
 */
export function contentFitsSchema(content: string): boolean {
  contentSchema ??= getSchema(editorExtensions);
  try {
    contentSchema.nodeFromJSON(parseContent(content));
    return true;
  } catch {
    return false;
  }
}

export function parseContent(content: string): JSONContent {
  try {
    return JSON.parse(content) as JSONContent;
  } catch {
    return { type: "doc", content: [] };
  }
}
