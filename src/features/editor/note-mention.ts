import { Extension, ReactNodeViewRenderer, type Range } from "@tiptap/react";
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
  extendNodeSchema() {
    return { leafText: (node: PMNode) => `@${labelOf(node)}` };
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
 * The `@` menu (D108), drawn by the `/` menu (same store, `source: "mention"`):
 * arrows move, Enter or Tab picks, Escape closes.
 */
export const NoteMentionSuggestion = Extension.create<SuggestionOptions>({
  name: "noteMentionSuggestion",
  priority: 250,

  addOptions() {
    return { store: null };
  },

  addProseMirrorPlugins() {
    const { store } = this.options;
    if (!store) return [];
    let range: Range | null = null;

    const pick = (item: SlashItem) => {
      if (range) item.run(this.editor, range);
      store.set(null);
    };
    const show = (props: {
      range: Range;
      items: SlashItem[];
      clientRect?: (() => DOMRect | null) | null;
    }) => {
      range = props.range;
      const previous = store.get();
      store.set(
        props.items.length === 0
          ? null
          : {
              source: "mention",
              items: props.items,
              selected: Math.min(
                previous?.source === "mention" ? previous.selected : 0,
                props.items.length - 1,
              ),
              rect: props.clientRect?.() ?? null,
              pick,
            },
      );
    };

    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        pluginKey: new PluginKey("noteMention"),
        char: "@",
        // Not in code, and only where an inline node fits.
        allow: ({ state, range: r }) => {
          const $from = state.doc.resolve(r.from);
          const type = state.schema.nodes.mention;
          return (
            !$from.parent.type.spec.code &&
            Boolean(type && $from.parent.type.contentMatch.matchType(type))
          );
        },
        items: ({ query }) => store.getMentions(query),
        command: ({ editor, range: r, props: item }) => item.run(editor, r),
        render: () => ({
          onStart: show,
          onUpdate: show,
          onExit: () => {
            range = null;
            if (store.get()?.source === "mention") store.set(null);
          },
          onKeyDown: ({ event }) => {
            const current = store.get();
            if (!current || current.source !== "mention") return false;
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
    ];
  },
});
