import { Extension } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { findInlineTags, TAG_SEARCH_EVENT } from "@/features/notes/tags";

const hashtagKey = new PluginKey<DecorationSet>("hashtag");

function tagDecorations(doc: PMNode) {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos, parent) => {
    if (node.isTextblock) return !node.type.spec.code;
    if (!node.isText) return true;
    const text = node.text ?? "";
    if (!text.includes("#") || parent?.type.spec.code) return false;
    // Not in inline code or a link: those are not tags.
    if (
      node.marks.some((m) => m.type.name === "code" || m.type.name === "link")
    ) {
      return false;
    }
    for (const found of findInlineTags(text)) {
      decorations.push(
        Decoration.inline(pos + found.from, pos + found.to, {
          class: "hashtag",
          "data-tag": found.tag,
        }),
      );
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * `#tag` in the text drawn as a tag (D121). The text stays plain text: nothing
 * new is stored. In the note editor Ctrl/⌘+click (or a click while read only)
 * opens search for the tag; elsewhere (shared pages) nothing listens.
 */
export const Hashtag = Extension.create({
  name: "hashtag",

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: hashtagKey,
        state: {
          init: (_config, state) => tagDecorations(state.doc),
          apply: (tr, previous) =>
            tr.docChanged ? tagDecorations(tr.doc) : previous,
        },
        props: {
          decorations: (state) => hashtagKey.getState(state),
          handleClick: (view, _pos, event) => {
            const target =
              event.target instanceof Element
                ? event.target.closest<HTMLElement>(".hashtag")
                : null;
            const tag = target?.dataset.tag;
            if (!tag) return false;
            if (view.editable && !event.metaKey && !event.ctrlKey) return false;
            window.dispatchEvent(
              new CustomEvent(TAG_SEARCH_EVENT, { detail: tag }),
            );
            return true;
          },
        },
      }),
    ];
  },
});
