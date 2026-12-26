import { mergeAttributes } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";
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
 * `/` Toggle; Markdown `:::details`.
 */
export const ToggleBlock = Details.extend({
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
