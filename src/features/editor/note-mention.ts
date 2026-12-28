import {
  Extension,
  InputRule,
  ReactNodeViewRenderer,
  type Editor,
  type Range,
} from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { PluginKey } from "@tiptap/pm/state";
import Mention from "@tiptap/extension-mention";
import Suggestion from "@tiptap/suggestion";
import type { SlashItem, SlashMenuStore } from "./slash-command";
import { NoteMentionView } from "./note-mention-view";

/** Shown and stored instead of a Secret page's title (D108). */
export const SECRET_MENTION_LABEL = "Secret page";

const labelOf = (node: PMNode) => String(node.attrs.label ?? "") || "Untitled";

/**
 * `@` link to another note (D108): an inline chip that shows the note's live
 * title and opens it. Stores the note id and a title snapshot (Markdown,
 * search, exports); a Secret page is stored as "Secret page". The `@` menu is
 * `NoteMentionSuggestion`, added only by the note editor.
 */
export const NoteMention = Mention.extend({
  // Tiptap asks every extension about every node: only mentions get this.
  extendNodeSchema(extension) {
    return extension.name === "mention"
      ? { leafText: (node: PMNode) => `@${labelOf(node)}` }
      : {};
  },
  renderText({ node }) {
    return `@${labelOf(node)}`;
  },
  renderMarkdown: (node) => `@${String(node.attrs?.label ?? "") || "Untitled"}`,
  addNodeView() {
    return ReactNodeViewRenderer(NoteMentionView, { as: "span" });
  },
  // The `@` menu lives in NoteMentionSuggestion (note editor only).
  addProseMirrorPlugins() {
    return [];
  },
});

type SuggestionOptions = {
  /** Its `getMentions` gives the entries for the typed text after `@`. */
  store: SlashMenuStore | null;
};

/** Inserts a mention of `noteId` over the typed `@query`, then a space. */
export function mentionContent(noteId: string, label: string) {
  return [
    { type: "mention", attrs: { id: noteId, label } },
    { type: "text", text: " " },
  ];
}

/**
 * The `@` and `[[` menus (D108, D114), drawn by the `/` menu (same store,
 * `source: "mention"`): arrows move, Enter or Tab picks, Escape closes. Typing
 * `[[Title]]` in full links the one page with that exact title; otherwise the
 * text stays.
 */
export const NoteMentionSuggestion = Extension.create<SuggestionOptions>({
  name: "noteMentionSuggestion",
  priority: 250,

  addOptions() {
    return { store: null };
  },

  addInputRules() {
    const { store } = this.options;
    if (!store) return [];
    return [
      new InputRule({
        find: /\[\[([^[\]\n]+)\]\]$/,
        handler: ({ state, range, match }) => {
          const type = state.schema.nodes.mention;
          const target = store.findMention(match[1] ?? "");
          if (!type || !target) return null;
          const $from = state.doc.resolve(range.from);
          // `![[Title]]` alone on a top-level line embeds the page (D125).
          const embed = state.schema.nodes.noteEmbed;
          const before = $from.parent.textBetween(0, $from.parentOffset);
          if (
            embed &&
            before === "!" &&
            $from.depth === 1 &&
            range.to === $from.end()
          ) {
            state.tr.replaceWith(
              $from.before(),
              $from.after(),
              embed.create({
                noteId: target.id,
                blockId: null,
                title: target.label,
              }),
            );
            return;
          }
          if (!$from.parent.type.contentMatch.matchType(type)) return null;
          state.tr.replaceWith(
            range.from,
            range.to,
            type.create({ id: target.id, label: target.label }),
          );
        },
      }),
    ];
  },

  addProseMirrorPlugins() {
    const { store } = this.options;
    if (!store) return [];
    return [
      mentionMenu(this.editor, store, "@", "noteMention"),
      mentionMenu(this.editor, store, "[[", "noteLink"),
      mentionMenu(this.editor, store, "#", "tagSuggest"),
    ];
  },
});

/**
 * One inline menu: `@` (no spaces) or `[[` (titles with spaces, until `]]`)
 * for page links, or `#` for existing tags (D121).
 */
function mentionMenu(
  editor: Editor,
  store: SlashMenuStore,
  char: "@" | "[[" | "#",
  key: string,
) {
  const brackets = char === "[[";
  const source = char === "#" ? "tag" : "mention";
  let range: Range | null = null;

  const pick = (item: SlashItem) => {
    if (range) item.run(editor, range);
    store.set(null);
  };
  const show = (props: {
    range: Range;
    items: SlashItem[];
    clientRect?: (() => DOMRect | null) | null;
  }) => {
    range = props.range;
    const previous = store.get();
    // Nothing to show: close only this menu (`#` at a line start keeps the heading menu).
    if (props.items.length === 0) {
      if (previous?.source === source) store.set(null);
      return;
    }
    store.set({
      source,
      items: props.items,
      selected: Math.min(
        previous?.source === source ? previous.selected : 0,
        props.items.length - 1,
      ),
      rect: props.clientRect?.() ?? null,
      pick,
    });
  };

  return Suggestion<SlashItem, SlashItem>({
    editor,
    pluginKey: new PluginKey(key),
    char,
    allowSpaces: brackets,
    // `[[` may follow any character, as in `([[Page]])`.
    allowedPrefixes: brackets ? null : [" "],
    // Not in code; a link only where an inline node fits, a tag in any text.
    allow: ({ state, range: r }) => {
      const $from = state.doc.resolve(r.from);
      if ($from.parent.type.spec.code) return false;
      if (source === "tag") return $from.parent.inlineContent;
      const type = state.schema.nodes.mention;
      return Boolean(type && $from.parent.type.contentMatch.matchType(type));
    },
    // A `]` ends the `[[` menu: `]]` is the input rule's. `#` needs a letter first.
    items: ({ query }) =>
      source === "tag"
        ? query
          ? store.getTags(query)
          : []
        : brackets && query.includes("]")
          ? []
          : store.getMentions(query),
    command: ({ editor: e, range: r, props: item }) => item.run(e, r),
    render: () => ({
      onStart: show,
      onUpdate: show,
      onExit: () => {
        range = null;
        if (store.get()?.source === source) store.set(null);
      },
      onKeyDown: ({ event }) => {
        const current = store.get();
        if (!current || current.source !== source) return false;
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
  });
}
