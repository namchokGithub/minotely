import {
  InputRule,
  mergeAttributes,
  type Editor,
  type KeyboardShortcutCommand,
  type Range,
} from "@tiptap/react";
import { Fragment } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import {
  Details,
  DetailsContent,
  DetailsSummary,
} from "@tiptap/extension-details";

const OPEN_KEY = "minotely:toggle-open";
const OPEN_MAX = 500;

/** Toggle blocks open on this device, by block id (D109). */
function readOpen(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function rememberOpen(id: string, open: boolean) {
  const others = readOpen().filter((other) => other !== id);
  const list = open ? [...others, id].slice(-OPEN_MAX) : others;
  try {
    localStorage.setItem(OPEN_KEY, JSON.stringify(list));
  } catch {
    // Storage full or blocked: the state lasts until the note reloads.
  }
}

/** Opens a closed toggle block from outside (the cursor moved into it). */
const openers = new WeakMap<HTMLElement, () => void>();

/**
 * Toggle block (D109): a summary line and content that opens and closes, like
 * Notion's. Open or closed is a view state on this device, kept by block id
 * like folds (D97): toggling saves nothing, syncs nothing and adds no undo
 * step. A toggle opens by itself when the cursor or a Find match goes inside.
 * `/` Toggle; Markdown `:::details`. With `heading` (1–3) it is a toggle
 * heading (D119): the summary line looks like H1–H3 and is listed in the
 * Outline.
 */
export const ToggleBlock = Details.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      heading: {
        default: null,
        parseHTML: (element) =>
          toggleHeadingLevel(element.getAttribute("data-heading")),
        renderHTML: (attributes) =>
          attributes.heading
            ? { "data-heading": String(attributes.heading) }
            : {},
      },
    };
  },

  addInputRules() {
    // `# `, `## ` or `### ` at the start of a toggle's summary makes it a toggle heading.
    return [
      new InputRule({
        find: /^(#{1,3})\s$/,
        handler: ({ state, range, match }) => {
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.name !== "detailsSummary") return null;
          const depth = $from.depth - 1;
          if ($from.node(depth).type !== this.type) return null;
          state.tr
            .delete(range.from, range.to)
            .setNodeAttribute($from.before(depth), "heading", match[1].length);
        },
      }),
    ];
  },

  addKeyboardShortcuts() {
    const parent = this.parent?.() ?? {};
    const backspace: KeyboardShortcutCommand = (props) => {
      // At the start of a toggle heading: back to a plain toggle first.
      const { selection } = this.editor.state;
      const { $anchor } = selection;
      if (
        selection.empty &&
        $anchor.parent.type.name === "detailsSummary" &&
        $anchor.parentOffset === 0
      ) {
        const depth = $anchor.depth - 1;
        const details = $anchor.node(depth);
        if (details.type === this.type && details.attrs.heading) {
          return this.editor.commands.command(({ tr }) => {
            tr.setNodeAttribute($anchor.before(depth), "heading", null);
            return true;
          });
        }
      }
      return parent.Backspace?.(props) ?? false;
    };
    return { ...parent, Backspace: backspace };
  },

  addNodeView() {
    return ({ editor, node, HTMLAttributes }) => {
      const openClass = this.options.openClassName;
      const dom = document.createElement("div");
      const attributes = mergeAttributes(
        this.options.HTMLAttributes,
        HTMLAttributes,
        { "data-type": this.name },
      );
      for (const [key, value] of Object.entries(attributes)) {
        dom.setAttribute(key, String(value));
      }
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "toggle-block-button";
      toggle.contentEditable = "false";
      const content = document.createElement("div");
      content.className = "toggle-block-body";
      dom.append(toggle, content);

      let id = typeof node.attrs.id === "string" ? node.attrs.id : null;
      const render = () => {
        const open = dom.classList.contains(openClass);
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute(
          "aria-label",
          open ? "Close toggle" : "Open toggle",
        );
      };
      const setOpen = (open: boolean, remember: boolean) => {
        if (dom.classList.contains(openClass) === open) return;
        dom.classList.toggle(openClass, open);
        content
          .querySelector(':scope > div[data-type="detailsContent"]')
          ?.dispatchEvent(new Event("toggleDetailsContent"));
        render();
        if (remember && id) rememberOpen(id, open);
      };
      render();
      // The content view mounts hidden after this one: open it once it exists.
      if (id && readOpen().includes(id)) {
        setTimeout(() => setOpen(true, false));
      }
      openers.set(dom, () => setOpen(true, true));

      toggle.addEventListener("mousedown", (event) => event.preventDefault());
      toggle.addEventListener("click", () => {
        setOpen(!dom.classList.contains(openClass), true);
        if (editor.isEditable) {
          editor.commands.focus(undefined, { scrollIntoView: false });
        }
      });

      return {
        dom,
        contentDOM: content,
        ignoreMutation(mutation) {
          if (mutation.type === "selection") return false;
          return (
            toggle.contains(mutation.target) ||
            !dom.contains(mutation.target) ||
            dom === mutation.target
          );
        },
        update: (updated) => {
          if (updated.type !== this.type) return false;
          id = typeof updated.attrs.id === "string" ? updated.attrs.id : null;
          if (updated.attrs.heading) {
            dom.setAttribute("data-heading", String(updated.attrs.heading));
          } else {
            dom.removeAttribute("data-heading");
          }
          return true;
        },
        destroy: () => openers.delete(dom),
      };
    };
  },

  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        key: new PluginKey("toggleBlockReveal"),
        view: () => ({
          update: (view, previous) => {
            if (previous && previous.selection.eq(view.state.selection)) return;
            const { $from } = view.state.selection;
            for (let depth = $from.depth; depth > 0; depth--) {
              if ($from.node(depth).type.name !== "detailsContent") continue;
              const dom = view.nodeDOM($from.before(depth - 1));
              if (dom instanceof HTMLElement) openers.get(dom)?.();
            }
          },
        }),
      }),
    ];
  },
});

export const ToggleBlockParts = [ToggleBlock, DetailsSummary, DetailsContent];

/** A toggle heading level (D119): 1, 2 or 3, or null for a plain toggle. */
export function toggleHeadingLevel(value: unknown): 1 | 2 | 3 | null {
  const level = Number(value);
  return level === 1 || level === 2 || level === 3 ? level : null;
}

/**
 * `/` Toggle heading 1–3 (D119). In a toggle's summary it sets the level.
 * Otherwise the current line becomes the heading (its text moves into the
 * summary) with an empty line inside; a line holding more than text (a
 * mention, an equation) goes inside the toggle instead, as `/` Toggle does.
 */
export function insertToggleHeading(
  editor: Editor,
  range: Range,
  level: 1 | 2 | 3,
) {
  editor
    .chain()
    .focus()
    .deleteRange(range)
    .command(({ tr, commands }) => {
      const { $from } = tr.selection;
      const { schema } = tr.doc.type;
      if ($from.parent.type.name === "detailsSummary") {
        tr.setNodeAttribute($from.before($from.depth - 1), "heading", level);
        return true;
      }
      const block = $from.parent;
      let textOnly = block.isTextblock && !block.type.spec.code;
      block.forEach((child) => {
        if (!child.isText) textOnly = false;
      });
      const at = $from.depth > 0 ? $from.depth - 1 : 0;
      const canPlace =
        $from.depth > 0 &&
        $from
          .node(at)
          .canReplaceWith(
            $from.index(at),
            $from.indexAfter(at),
            schema.nodes.details,
          );
      if (!textOnly || !canPlace) {
        if (!commands.setDetails()) return false;
        const $in = tr.selection.$from;
        for (let depth = $in.depth; depth > 0; depth--) {
          if ($in.node(depth).type.name !== "details") continue;
          tr.setNodeAttribute($in.before(depth), "heading", level);
          return true;
        }
        return false;
      }
      let summary;
      try {
        summary = schema.nodes.detailsSummary.createChecked(
          null,
          block.content,
        );
      } catch {
        return false;
      }
      const from = $from.before();
      const details = schema.nodes.details.create({ heading: level }, [
        summary,
        schema.nodes.detailsContent.create(
          null,
          Fragment.from(schema.nodes.paragraph.create()),
        ),
      ]);
      tr.replaceWith(from, $from.after(), details);
      tr.setSelection(
        TextSelection.create(tr.doc, from + 2 + block.content.size),
      );
      return true;
    })
    .run();
}
