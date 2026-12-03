import {
  createBlockMarkdownSpec,
  Extension,
  InputRule,
  mergeAttributes,
  Node,
  wrappingInputRule,
  type JSONContent,
} from "@tiptap/core";
import { findWrapping } from "@tiptap/pm/transform";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: {
      /** Wraps the selected blocks in a callout; with a kind, a GitHub alert (D64). */
      setCallout: (kind?: AlertKind) => ReturnType;
      /** Wraps the selected blocks in a callout, or lifts them out of one. */
      toggleCallout: () => ReturnType;
    };
  }
}

/** GitHub alert kinds (D64): `> [!NOTE]` and so on. */
export const ALERT_KINDS = [
  "note",
  "tip",
  "important",
  "warning",
  "caution",
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

const isAlertKind = (value: unknown): value is AlertKind =>
  ALERT_KINDS.includes(value as AlertKind);

const fenced = createBlockMarkdownSpec({
  nodeName: "callout",
  content: "block",
});

/**
 * Callout (D48): a highlighted box around one or more blocks, with a 💡 mark
 * drawn by CSS. Markdown: a `:::callout` … `:::` fenced block, so Raw mode,
 * copy, paste and export keep it. Typing `!> ` at the start of a line makes one.
 * With a `kind` it is a GitHub alert (D64): Note, Tip, Important, Warning or
 * Caution, written `> [!NOTE]` … in Markdown.
 */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      kind: {
        default: null,
        parseHTML: (element) => {
          const kind =
            element.getAttribute("data-kind") ??
            // Copied from a GitHub page: <div class="markdown-alert markdown-alert-note">.
            /markdown-alert-(\w+)/.exec(element.className)?.[1];
          return isAlertKind(kind) ? kind : null;
        },
        renderHTML: (attributes) =>
          isAlertKind(attributes.kind) ? { "data-kind": attributes.kind } : {},
      },
    };
  },

  parseHTML() {
    return [
      { tag: 'div[data-type="callout"]' },
      {
        tag: "div.markdown-alert",
        // GitHub's title line ("Note") is drawn by CSS here.
        contentElement: (element) => {
          element.querySelector(".markdown-alert-title")?.remove();
          return element;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "callout",
        class: "callout",
      }),
      0,
    ];
  },

  markdownTokenizer: fenced.markdownTokenizer,
  parseMarkdown: fenced.parseMarkdown,
  renderMarkdown: (node, helpers) => {
    const kind = node.attrs?.kind;
    if (!isAlertKind(kind)) return fenced.renderMarkdown(node, helpers);
    const body = helpers.renderChildren(node.content ?? [], "\n\n");
    const quoted = body
      .split("\n")
      .map((line) => (line ? `> ${line}` : ">"))
      .join("\n");
    return `> [!${kind.toUpperCase()}]\n${quoted}`;
  },

  addCommands() {
    return {
      setCallout:
        (kind) =>
        ({ commands }) =>
          commands.wrapIn(this.name, kind ? { kind } : {}),
      toggleCallout:
        () =>
        ({ commands }) =>
          commands.toggleWrap(this.name),
    };
  },

  addInputRules() {
    return [
      wrappingInputRule({ find: /^\s*!>\s$/, type: this.type }),
      // `[!NOTE] ` typed at the start of a quote turns the quote into that alert;
      // at the start of any other line it wraps that line in the alert.
      new InputRule({
        find: /^\[!(note|tip|important|warning|caution)\]\s$/i,
        handler: ({ state, range, match }) => {
          const { $from } = state.selection;
          const kind = match[1].toLowerCase();
          const quoteDepth = $from.depth - 1;
          if (
            quoteDepth >= 1 &&
            $from.node(quoteDepth).type.name === "blockquote" &&
            $from.index(quoteDepth) === 0
          ) {
            const tr = state.tr.delete(range.from, range.to);
            tr.setNodeMarkup($from.before(quoteDepth), this.type, { kind });
            return;
          }
          // Checked before deleting the typed text, so a refusal leaves it as typed.
          const before = $from.blockRange();
          if (!before || !findWrapping(before, this.type, { kind }))
            return null;
          const tr = state.tr.delete(range.from, range.to);
          const blockRange = tr.doc
            .resolve(tr.mapping.map(range.from))
            .blockRange();
          const wrapping =
            blockRange && findWrapping(blockRange, this.type, { kind });
          if (blockRange && wrapping) tr.wrap(blockRange, wrapping);
        },
      }),
    ];
  },
});

/**
 * Reads GitHub alerts in Markdown (D64): a quote whose first line is `[!NOTE]`
 * (or TIP, IMPORTANT, WARNING, CAUTION) becomes a callout of that kind. Other
 * quotes stay quotes.
 */
export const CalloutAlertMarkdown = Extension.create({
  name: "calloutAlert",
  markdownTokenName: "calloutAlert",

  markdownTokenizer: {
    name: "calloutAlert",
    level: "block",
    start: (src: string) => src.search(/^ {0,3}> ?\[!/m),
    tokenize(src, _tokens, lexer) {
      const head =
        /^ {0,3}> ?\[!(note|tip|important|warning|caution)\][ \t]*(?:\n|$)/i.exec(
          src,
        );
      if (!head) return undefined;
      const lines: string[] = [];
      let raw = head[0];
      for (const line of src.slice(head[0].length).split("\n")) {
        const quoted = /^ {0,3}> ?(.*)$/.exec(line);
        if (!quoted) break;
        lines.push(quoted[1]);
        raw += `${line}\n`;
      }
      if (!src.startsWith(raw)) raw = raw.replace(/\n$/, "");
      return {
        type: "calloutAlert",
        raw,
        kind: head[1].toLowerCase(),
        tokens: lexer.blockTokens(lines.join("\n")),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const content = helpers.parseChildren(token.tokens ?? []) as JSONContent[];
    return {
      type: "callout",
      attrs: { kind: token.kind },
      content: content.length ? content : [{ type: "paragraph" }],
    };
  },
});
