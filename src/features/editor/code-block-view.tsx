import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { ChevronDown } from "lucide-react";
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
import { CODE_LANGUAGES, languageLabel } from "./code-languages";
import {
  CODE_THEMES,
  isCodeTheme,
  toCodeTheme,
  type CodeTheme,
} from "./code-theme";

/**
 * A code block (D70): the code, and at its top right (while editing) a menu
 * for the block's language and its own theme (Default: the device's code
 * theme, set in Page appearance).
 */
export function CodeBlockView({
  node,
  updateAttributes,
  editor,
}: NodeViewProps) {
  const language = (node.attrs.language as string | null) || null;
  // The device's code theme, used when the block has none of its own.
  const deviceTheme = toCodeTheme(useUiStore((state) => state.codeTheme));
  const blockTheme = isCodeTheme(node.attrs.theme) ? node.attrs.theme : null;
  // A language from Markdown that is not highlighted (```mermaid, a `js` alias).
  const unknown =
    language !== null &&
    language !== "plaintext" &&
    !CODE_LANGUAGES.some((l) => l.value === language);

  return (
    <NodeViewWrapper
      as="pre"
      className="code-block"
      data-theme={blockTheme ?? undefined}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            contentEditable={false}
            aria-label={`Code language: ${languageLabel(language)}. Language and theme`}
            className="code-language"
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
      <NodeViewContent<"code">
        as="code"
        className={language ? `language-${language}` : undefined}
      />
    </NodeViewWrapper>
  );
}
