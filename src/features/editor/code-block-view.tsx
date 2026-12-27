import {
  NodeViewContent,
  NodeViewWrapper,
  useEditorState,
  type NodeViewProps,
} from "@tiptap/react";
import { useEffect, useState, type MouseEvent } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUiStore } from "@/stores/ui-store";
import {
  CODE_LANGUAGES,
  ensureLowlightGrammars,
  languageLabel,
} from "./code-languages";
import {
  CODE_THEMES,
  isCodeTheme,
  toCodeTheme,
  type CodeTheme,
} from "./code-theme";
import { foldInfo, toggleFold } from "./list-fold";
import { MermaidPreview } from "./mermaid-preview";
import { useDiagramCodeHidden } from "./diagram-code-hidden";

/** Mousedown on a fold control: focus and the caret stay in the editor. */
const keepCaret = (event: MouseEvent) => event.preventDefault();

/**
 * A code block (D70): the code, and at its top right a menu for the
 * block's language and its own theme (Default: the device's code theme, set
 * in Page appearance), Copy (also in locked notes) and Delete (while editing).
 * A block with more than three lines folds to a preview of them (D97), also in
 * locked notes.
 */
export function CodeBlockView({
  node,
  updateAttributes,
  deleteNode,
  editor,
  getPos,
}: NodeViewProps) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  // Load Highlight.js grammars on first code block render, then trigger a
  // silent re-highlight without adding to history or triggering Auto Save.
  useEffect(() => {
    const lang = node.attrs.language as string | null;
    if (!lang || lang === "plaintext") return;
    let active = true;
    void ensureLowlightGrammars().then((loadedNow) => {
      if (!active || !loadedNow || editor.isDestroyed) return;
      const pos = typeof getPos === "function" ? getPos() : undefined;
      if (typeof pos !== "number") return;
      const current = editor.state.doc.nodeAt(pos);
      if (!current || current.type.name !== "codeBlock") return;
      editor.view.dispatch(
        editor.state.tr
          .setNodeMarkup(pos, undefined, { ...current.attrs })
          .setMeta("addToHistory", false),
      );
    });
    return () => {
      active = false;
    };
  }, [editor, getPos, node.attrs.language]);

  // Folding is a view state of the fold plugin (D97), not of the node. Only
  // the plugin's decorations change on a fold, and the React node view does
  // not re-render for those, so read the state here.
  const id = typeof node.attrs.id === "string" ? node.attrs.id : "";
  const fold = useEditorState({
    editor,
    selector: ({ editor: current }) => foldInfo(current.state, id),
  });
  const toggle = () => {
    const tr = toggleFold(editor.state, id);
    if (tr) editor.view.dispatch(tr);
  };
  const hiddenLines = fold
    ? `${fold.hidden} hidden ${fold.hidden === 1 ? "line" : "lines"}`
    : "";

  const copy = () => {
    navigator.clipboard.writeText(node.textContent).then(
      () => setCopied(true),
      (error: unknown) => {
        console.error("Copying code failed", error);
        toast.error("Could not copy");
      },
    );
  };

  const language = (node.attrs.language as string | null) || null;
  // The device's code theme, used when the block has none of its own.
  const deviceTheme = toCodeTheme(useUiStore((state) => state.codeTheme));
  const blockTheme = isCodeTheme(node.attrs.theme) ? node.attrs.theme : null;
  // A language from Markdown that is not highlighted (```mermaid, a `js` alias).
  const unknown =
    language !== null &&
    language !== "plaintext" &&
    !CODE_LANGUAGES.some((l) => l.value === language);

  // ```mermaid draws its diagram under the code (D107).
  const diagram = language === "mermaid";
  const [codeHidden, toggleCode] = useDiagramCodeHidden(
    typeof node.attrs.id === "string" ? node.attrs.id : null,
  );

  return (
    <NodeViewWrapper
      as="pre"
      className="code-block"
      data-theme={blockTheme ?? undefined}
      data-diagram={diagram ? "" : undefined}
      data-code-hidden={diagram && codeHidden ? "" : undefined}
    >
      <div contentEditable={false} className="code-tools">
        {fold && (
          <button
            type="button"
            aria-expanded={!fold.folded}
            aria-label={
              fold.folded ? `Expand code (${hiddenLines})` : "Collapse code"
            }
            title={fold.folded ? "Expand code" : "Collapse code"}
            className="code-tool code-fold"
            onMouseDown={keepCaret}
            onClick={toggle}
          >
            <ChevronRight aria-hidden className="size-3.5" />
          </button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Code language: ${languageLabel(language)}. Language and theme`}
              className="code-tool code-language"
            >
              {languageLabel(language)}
              <ChevronDown aria-hidden className="size-3" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="max-h-80 w-56"
            // Back to the editor without moving: `commands.focus()` scrolls to the
            // cursor, which may be far from this block.
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              editor.view.focus();
            }}
          >
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                Theme: {blockTheme ? CODE_THEMES[blockTheme] : "Default"}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-60">
                <DropdownMenuLabel>Theme (this block)</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={blockTheme ?? "default"}
                  onValueChange={(value) =>
                    updateAttributes({
                      theme: isCodeTheme(value) ? value : null,
                    })
                  }
                >
                  <DropdownMenuRadioItem value="default">
                    Default ({CODE_THEMES[deviceTheme]})
                  </DropdownMenuRadioItem>
                  <DropdownMenuSeparator />
                  {(Object.keys(CODE_THEMES) as CodeTheme[]).map((key) => (
                    <DropdownMenuRadioItem key={key} value={key}>
                      {CODE_THEMES[key]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Language</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={language ?? "plaintext"}
              onValueChange={(value) =>
                updateAttributes({
                  language: value === "plaintext" ? null : value,
                })
              }
            >
              {unknown && (
                <DropdownMenuRadioItem value={language}>
                  {language}
                </DropdownMenuRadioItem>
              )}
              {CODE_LANGUAGES.map(({ value, label }) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {diagram && (
          <button
            type="button"
            aria-pressed={!codeHidden}
            aria-label={codeHidden ? "Show diagram code" : "Hide diagram code"}
            title={codeHidden ? "Show code" : "Hide code"}
            className="code-tool code-diagram-toggle"
            onMouseDown={keepCaret}
            onClick={toggleCode}
          >
            <Code2 aria-hidden className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          aria-label={copied ? "Copied" : "Copy code"}
          title={copied ? "Copied" : "Copy code"}
          className="code-tool"
          onClick={copy}
        >
          {copied ? (
            <Check aria-hidden className="size-3.5" />
          ) : (
            <Copy aria-hidden className="size-3.5" />
          )}
        </button>
        <button
          type="button"
          aria-label="Delete code block"
          title="Delete code block (Ctrl/⌘+Z to undo)"
          className="code-tool code-delete"
          onClick={() => {
            deleteNode();
            editor.view.focus();
          }}
        >
          <Trash2 aria-hidden className="size-3.5" />
        </button>
      </div>
      <NodeViewContent<"code">
        as="code"
        className={language ? `language-${language}` : undefined}
      />
      {fold?.folded && (
        <button
          type="button"
          contentEditable={false}
          aria-label={`Expand code (${hiddenLines})`}
          className="code-fold-more"
          onMouseDown={keepCaret}
          onClick={toggle}
        >
          +{fold.hidden} {fold.hidden === 1 ? "line" : "lines"}
        </button>
      )}
      {diagram && <MermaidPreview code={node.textContent} />}
    </NodeViewWrapper>
  );
}
