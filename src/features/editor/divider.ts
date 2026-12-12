import {
  Extension,
  InputRule,
  nodeInputRule,
  type ChainedCommands,
  type Editor,
} from "@tiptap/react";
import { DOMSerializer } from "@tiptap/pm/model";
import { NodeSelection, Plugin, type Transaction } from "@tiptap/pm/state";
import {
  cleanDivider,
  DIVIDER_FIELDS,
  ornamentOf,
  type Divider,
} from "./divider-model";

/** The style new dividers get (D95), set from the account's settings. */
type DividerStorage = { default: Divider | null };

declare module "@tiptap/core" {
  interface Storage {
    dividerAttributes: DividerStorage;
  }
}

/** Same pattern as Tiptap's HorizontalRule input rule (v3.32.2). */
const DIVIDER_INPUT = /^(?:---|—-|___\s|\*\*\*\s)$/;

/**
 * Styles the divider that setHorizontalRule just put before the selection
 * (D95). Its own cursor logic leaves the selection in, or on, the block right
 * after the new divider.
 */
function styleInsertedDivider(editor: Editor, tr: Transaction) {
  const divider = editor.storage.dividerAttributes.default;
  if (!divider) return;
  const { selection } = tr;
  const after =
    selection instanceof NodeSelection || selection.$from.depth === 0
      ? selection.from
      : selection.$from.before();
  const node = tr.doc.resolve(after).nodeBefore;
  if (node?.type.name === "horizontalRule" && node.attrs.divider === null) {
    tr.setNodeAttribute(after - node.nodeSize, "divider", divider);
  }
}

/** Sets the style new dividers get in this editor (D95). */
export function setDividerDefault(editor: Editor, divider: Divider | null) {
  editor.storage.dividerAttributes.default = divider;
}

/**
 * The slash command and block menus insert a divider through this: the same
 * as setHorizontalRule, then the default style in the same transaction, so
 * undo removes both at once.
 */
export const insertDivider = (chain: ChainedCommands) =>
  chain.command(({ commands, editor, tr, dispatch }) => {
    if (!commands.setHorizontalRule()) return false;
    if (dispatch) styleInsertedDivider(editor, tr);
    return true;
  });

export const DividerAttributes = Extension.create<object, DividerStorage>({
  name: "dividerAttributes",
  // Above StarterKit's horizontalRule (100): this extension's input rule
  // plugin comes first, so `---` meets the rule below before Tiptap's own.
  priority: 101,
  addStorage() {
    return { default: null };
  },
  // `---` with a default style makes a styled divider. Without one the rule
  // returns null, so Tiptap's own rule runs exactly as before.
  addInputRules() {
    const type = this.editor.schema.nodes.horizontalRule;
    if (!type) return [];
    const storage = () => this.editor.storage.dividerAttributes;
    const styled = nodeInputRule({
      find: DIVIDER_INPUT,
      type,
      getAttributes: () => ({ divider: storage().default }),
    });
    return [
      new InputRule({
        find: DIVIDER_INPUT,
        handler: (props) => (storage().default ? styled.handler(props) : null),
      }),
    ];
  },
  addGlobalAttributes() {
    return [
      {
        types: ["horizontalRule"],
        attributes: {
          divider: {
            default: null,
            parseHTML: (element) => {
              const value: Record<string, string | null> = {};
              for (const field of [...DIVIDER_FIELDS, "text"]) {
                value[field] = element.getAttribute(`data-divider-${field}`);
              }
              return cleanDivider(value);
            },
            renderHTML: (attributes) => {
              const divider = cleanDivider(attributes.divider);
              if (!divider) return {};
              return Object.fromEntries(
                Object.entries(divider).map(([field, v]) => [
                  `data-divider-${field}`,
                  v,
                ]),
              );
            },
          },
        },
      },
    ];
  },
  // Decorative and Labeled draw line, text, line, which an <hr> cannot hold:
  // they render as a <div> with the same attributes. Other dividers keep the
  // plain <hr> from toDOM.
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          nodeViews: {
            horizontalRule: (node) => {
              const hr = DOMSerializer.renderSpec(
                document,
                node.type.spec.toDOM!(node),
              ).dom as HTMLElement;
              const ornament = ornamentOf(cleanDivider(node.attrs.divider));
              if (!ornament) return { dom: hr };
              const dom = document.createElement("div");
              for (const { name, value } of Array.from(hr.attributes)) {
                dom.setAttribute(name, value);
              }
              dom.classList.add("divider-ornament");
              dom.setAttribute("role", "separator");
              const text = document.createElement("span");
              text.className = "divider-ornament-text";
              text.textContent = ornament.text;
              dom.append(text);
              return { dom };
            },
          },
        },
      }),
    ];
  },
});

/** Selected divider (a NodeSelection on a horizontalRule), if any. */
export function selectedDivider(editor: Editor) {
  const { selection } = editor.state;
  if (!(selection instanceof NodeSelection)) return null;
  if (selection.node.type.name !== "horizontalRule") return null;
  return { pos: selection.from, node: selection.node };
}

/**
 * Merges `patch` into the divider at `pos` (null resets it; `replace` swaps
 * the whole style, as a preset does) and keeps it selected so its toolbar
 * stays open. One transaction, so one undo step.
 */
export function updateDivider(
  editor: Editor,
  pos: number,
  patch: Divider | null,
  replace = false,
) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || node.type.name !== "horizontalRule") return;
  const current = cleanDivider(node.attrs.divider);
  const next =
    patch === null
      ? null
      : cleanDivider(replace ? patch : { ...current, ...patch });
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  const tr = editor.state.tr.setNodeAttribute(pos, "divider", next);
  tr.setSelection(NodeSelection.create(tr.doc, pos));
  editor.view.dispatch(tr);
}
