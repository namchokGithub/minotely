import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer, type Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
} from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { embedFor } from "./embeds";
import { noteLinkParts } from "./note-embed";
import { LinkPreviewView } from "./link-preview-view";

/**
 * A link shown as a Banner card or an embedded player (D124): a block that
 * stores the link and, for a Banner, the page's title, description, picture
 * and site name looked up once (`link-metadata.ts`). In Markdown, search and
 * exports it is the link.
 */

export type LinkView = "banner" | "embed";

export type LinkPreviewAttrs = {
  href: string;
  view: LinkView;
  title: string;
  description: string;
  image: string;
  site: string;
  width: number | null;
  align: LinkAlign;
};

export type LinkAlign = "left" | "center" | "right";

/** A pasted link waiting for Link / Banner / Embed: its line and choice. */
export type PasteOffer = {
  /** Position before the paragraph holding only the link. */
  pos: number;
  href: string;
  /** Index in `offerChoices`. */
  selected: number;
};

export type OfferChoice = "link" | "banner" | "embed" | "page";

export const linkPasteKey = new PluginKey<PasteOffer | null>("linkPaste");

const isWebUrl = (text: string) => {
  if (!/^https?:\/\/\S+$/i.test(text) || text.length > 2048) return false;
  try {
    new URL(text);
    return true;
  } catch {
    return false;
  }
};

/** The choices for a pasted link: Embed only for sites that can embed. */
export function offerChoices(href: string): OfferChoice[] {
  // A link to a page of this app embeds that page or block (D125).
  if (noteLinkParts(href)) return ["link", "page"];
  return embedFor(href) ? ["link", "banner", "embed"] : ["link", "banner"];
}

export function pasteOffer(state: EditorState): PasteOffer | null {
  return linkPasteKey.getState(state) ?? null;
}

/** Turns the pasted link's line into a Banner or an embed; a link stays a link. */
export function choosePasted(view: EditorView, choice: OfferChoice) {
  const offer = linkPasteKey.getState(view.state);
  if (!offer) return false;
  const tr = view.state.tr.setMeta(linkPasteKey, null);
  const line = view.state.doc.nodeAt(offer.pos);
  const parts = choice === "page" ? noteLinkParts(offer.href) : null;
  const type =
    choice === "page"
      ? view.state.schema.nodes.noteEmbed
      : view.state.schema.nodes.linkPreview;
  if (choice !== "link" && line && type) {
    const node =
      choice === "page"
        ? type.create({
            noteId: parts?.note ?? null,
            blockId: parts?.blockId ?? null,
            title: "",
          })
        : type.create({ href: offer.href, view: choice });
    tr.replaceWith(offer.pos, offer.pos + line.nodeSize, node);
    // The caret goes to a new line after it, so writing goes on.
    const after = offer.pos + node.nodeSize;
    const $after = tr.doc.resolve(after);
    if (!$after.nodeAfter || !$after.nodeAfter.isTextblock) {
      tr.insert(after, view.state.schema.nodes.paragraph.create());
    }
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
  }
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** Position before the top-level line holding only the link at `from…to`; null otherwise. */
export function linkLineAt(editor: Editor, from: number, to: number) {
  const $from = editor.state.doc.resolve(from);
  const line = $from.parent;
  if ($from.depth !== 1 || line.type.name !== "paragraph") return null;
  const linkText = editor.state.doc.textBetween(from, to);
  return line.textContent.trim() === linkText.trim() ? $from.before() : null;
}

/** A line holding only a link becomes a Banner or an embed (D124). */
export function linkLineToPreview(
  editor: Editor,
  pos: number,
  href: string,
  view: LinkView,
) {
  const line = editor.state.doc.nodeAt(pos);
  const type = editor.schema.nodes.linkPreview;
  if (!line || !type) return false;
  editor.view.dispatch(
    editor.state.tr.replaceWith(
      pos,
      pos + line.nodeSize,
      type.create({ href, view }),
    ),
  );
  return true;
}

/** A Banner or embed back to a plain link line. */
export function previewToLink(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos);
  const { paragraph } = editor.schema.nodes;
  const { link } = editor.schema.marks;
  if (node?.type.name !== "linkPreview" || !paragraph || !link) return false;
  const href = String(node.attrs.href);
  const line = paragraph.create(
    null,
    editor.schema.text(String(node.attrs.title || href), [
      link.create({ href }),
    ]),
  );
  editor.view.dispatch(
    editor.state.tr.replaceWith(pos, pos + node.nodeSize, line),
  );
  return true;
}

function linkPastePlugin() {
  return new Plugin<PasteOffer | null>({
    key: linkPasteKey,
    state: {
      init: () => null,
      apply: (tr, prev) => {
        const meta = tr.getMeta(linkPasteKey) as PasteOffer | null | undefined;
        if (meta !== undefined) return meta;
        // Typing, clicking elsewhere or any other edit keeps the plain link.
        if (prev && (tr.docChanged || tr.selectionSet)) return null;
        return prev;
      },
    },
    props: {
      handlePaste: (view, event) => {
        const data = event.clipboardData;
        if (!data || data.files.length > 0) return false;
        const href = data.getData("text/plain").trim();
        if (!isWebUrl(href)) return false;
        const { selection, schema } = view.state;
        const $from = selection.$from;
        const line = $from.parent;
        // Only a link pasted alone on an empty line; elsewhere Tiptap's own
        // paste makes a link in the text.
        if (
          !selection.empty ||
          line.type.name !== "paragraph" ||
          line.content.size > 0 ||
          !schema.nodes.linkPreview ||
          !schema.marks.link ||
          // Inside a list, table or other container the line stays a link.
          $from.depth > 1
        ) {
          return false;
        }
        const pos = $from.before();
        const tr = view.state.tr.insert(
          $from.pos,
          schema.text(href, [schema.marks.link.create({ href })]),
        );
        tr.setMeta(linkPasteKey, { pos, href, selected: 0 });
        view.dispatch(tr.scrollIntoView());
        return true;
      },
      handleKeyDown: (view, event) => {
        const offer = linkPasteKey.getState(view.state);
        if (!offer) return false;
        const choices = offerChoices(offer.href);
        if (event.key === "Escape") {
          view.dispatch(view.state.tr.setMeta(linkPasteKey, null));
          return true;
        }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const step = event.key === "ArrowDown" ? 1 : -1;
          view.dispatch(
            view.state.tr.setMeta(linkPasteKey, {
              ...offer,
              selected:
                (offer.selected + step + choices.length) % choices.length,
            }),
          );
          return true;
        }
        if (event.key === "Enter") {
          return choosePasted(view, choices[offer.selected] ?? "link");
        }
        return false;
      },
    },
  });
}

const attr = (name: string, fallback = "") => ({
  default: fallback,
  parseHTML: (element: HTMLElement) =>
    element.getAttribute(`data-${name}`) ?? fallback,
  renderHTML: (attrs: Record<string, unknown>) =>
    attrs[name] ? { [`data-${name}`]: attrs[name] } : {},
});

const labelOf = (node: PMNode) =>
  String(node.attrs.title || node.attrs.href || "");

export const LinkPreview = Node.create({
  name: "linkPreview",
  // Its paste handler runs before Tiptap's link paste.
  priority: 110,
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      href: attr("href"),
      view: attr("view", "banner"),
      title: attr("title"),
      description: attr("description"),
      image: attr("image"),
      site: attr("site"),
      /** Width in px chosen by dragging the edge; null fills the line. */
      width: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const width = Number(element.getAttribute("data-width"));
          return Number.isFinite(width) && width > 0 ? Math.round(width) : null;
        },
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.width ? { "data-width": attrs.width } : {},
      },
      align: attr("align", "left"),
    };
  },

  parseHTML() {
    return [{ tag: "div[data-link-preview]" }];
  },

  // Exports and copies: a link, with its picture and description for a Banner.
  renderHTML({ node, HTMLAttributes }) {
    const href = String(node.attrs.href);
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-link-preview": "" }),
      [
        "a",
        { href, target: "_blank", rel: "noopener noreferrer" },
        labelOf(node),
      ],
    ];
  },

  // Search text: the title, or the link when it has none.
  renderText: ({ node }) => labelOf(node),
  // Tiptap asks every extension about every node: only this one gets it.
  extendNodeSchema(extension) {
    return extension.name === "linkPreview" ? { leafText: labelOf } : {};
  },

  renderMarkdown: (node) => {
    const attrs = node.attrs ?? {};
    const href = String(attrs.href ?? "");
    const title = String(attrs.title ?? "").replace(/[[\]]/g, "");
    return title ? `[${title}](${href})` : `<${href}>`;
  },

  addNodeView() {
    return ReactNodeViewRenderer(LinkPreviewView);
  },

  addProseMirrorPlugins() {
    return [linkPastePlugin()];
  },
});
