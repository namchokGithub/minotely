import type { Editor } from "@tiptap/react";
import { toast } from "sonner";
import {
  RemoveFormatting,
  TextQuote,
  Bold,
  BookPlus,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardPaste,
  Code,
  Columns2,
  Copy,
  EyeOff,
  FileCode2,
  FileCode,
  FileDown,
  FileText,
  Highlighter,
  Italic,
  Keyboard,
  Link2,
  Repeat2,
  Save,
  Scissors,
  Search,
  Sparkles,
  SpellCheck2,
  Strikethrough,
  Subscript,
  Superscript,
  TextSelect,
  Type,
  Underline,
} from "lucide-react";
import { clearFormatting } from "./clear-formatting";
import { requestFootnote } from "./footnote";
import {
  ContextMenuCheckboxItem,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import { shortcut } from "@/lib/shortcuts";
import {
  applyMarkToSelectedBlocks,
  blocksHaveMark,
  focusEditorKeepingBlockSelection,
  getSelectedBlockPositions,
  turnSelectedBlocksInto,
} from "./block-selection";
import { BLOCK_TYPE_LIST } from "./block-types";
import {
  applyColumnCount,
  COLUMN_COUNTS,
  resolveColumnsTarget,
} from "./columns";
import { insertOrEditLink } from "./links";
import { collapseAll, expandAll, foldCounts } from "./list-fold";
import { copySelectionAsMarkdown } from "./copy-markdown";
import { pasteAsMarkdown } from "./paste-markdown";
import type { NoteSpellcheckController, SpellingTarget } from "./spellcheck";

/**
 * Right-click menu inside the note (M5.9): clipboard, the most used formatting, Select all, Find (D59),
 * Save. A locked note offers only Copy, Select all, Find and Save.
 */
export function EditorContextItems({
  editor,
  spellingTarget,
  spellcheck,
  spellcheckEnabled,
  onToggleSpellcheck,
  suggestionsEnabled,
  onToggleSuggestions,
  onSpellingAction,
  onFind,
  onSave,
  canSave,
  onViewMarkdown,
  onExportMarkdown,
  onExportHtml,
  onExportText,
}: {
  editor: Editor;
  spellingTarget: SpellingTarget | null;
  spellcheck: NoteSpellcheckController | null;
  spellcheckEnabled: boolean;
  onToggleSpellcheck: () => void;
  /** Inline Autocomplete, this device (D53). */
  suggestionsEnabled: boolean;
  onToggleSuggestions: () => void;
  onSpellingAction: () => void;
  /** Find in note (D59); the bar opens after the menu closes. */
  onFind: () => void;
  /** Same as Ctrl/⌘+S: sync now (D32, D57). */
  onSave: () => void;
  /** False when there is nothing to sync now (Synced, syncing, offline, conflict): Save is grayed out. */
  canSave: boolean;
  /** Downloads this page as Markdown, without its sub-pages. */
  onViewMarkdown: () => void;
  onExportMarkdown: () => void;
  onExportHtml: () => void;
  /** Downloads this page as plain text (.txt). */
  onExportText: () => void;
}) {
  const editable = editor.isEditable;
  const selectedPositions = getSelectedBlockPositions(editor.state);
  const empty = editor.state.selection.empty && selectedPositions.length === 0;
  // Cut and Copy use the editor's DOM selection (or selected blocks via
  // BlockSelection's copy/cut handlers): plain text plus formatting (D52).
  const cut = () => {
    if (selectedPositions.length > 0) {
      focusEditorKeepingBlockSelection(editor.view);
    } else {
      editor.commands.focus();
    }
    document.execCommand("cut");
  };
  const copy = () => {
    if (selectedPositions.length > 0) {
      focusEditorKeepingBlockSelection(editor.view);
    } else {
      editor.commands.focus();
    }
    document.execCommand("copy");
  };
  /** Plain text as is, or parsed as Markdown (D41). */
  const paste = async (asMarkdown: boolean) => {
    try {
      const text = await navigator.clipboard.readText();
      editor.commands.focus();
      if (asMarkdown) pasteAsMarkdown(editor.view, text);
      else editor.view.pasteText(text);
    } catch (error) {
      // Clipboard read needs permission; Ctrl/⌘+V always works.
      console.error("Paste failed", error);
    }
  };
  const chain = () => editor.chain().focus();
  const hasBlocks = () => getSelectedBlockPositions(editor.state).length > 0;
  const columnsTarget = editable
    ? resolveColumnsTarget(editor.state, selectedPositions)
    : null;
  const turnIntoTypes = BLOCK_TYPE_LIST.filter((type) => type.turnInto);
  // Folding lists and code blocks (D97) is a view state, so it works in
  // locked notes too.
  const folds = foldCounts(editor.state);
  const fold = (command: typeof collapseAll) => {
    const tr = command(editor.state);
    if (tr) editor.view.dispatch(tr);
  };
  const hint = (keys: string) => (
    <ContextMenuShortcut>{shortcut(keys).label}</ContextMenuShortcut>
  );

  return (
    <>
      {editable && spellcheckEnabled && spellingTarget && spellcheck && (
        <>
          <ContextMenuLabel>Spelling suggestions</ContextMenuLabel>
          {spellingTarget.suggestions.length ? (
            spellingTarget.suggestions.map((suggestion) => (
              <ContextMenuItem
                key={suggestion}
                onSelect={() => {
                  spellcheck.replace(spellingTarget, suggestion);
                  onSpellingAction();
                }}
              >
                <Check /> {suggestion}
              </ContextMenuItem>
            ))
          ) : (
            <ContextMenuItem disabled>No suggestions</ContextMenuItem>
          )}
          <ContextMenuItem
            onSelect={() => {
              if (!spellcheck.add(spellingTarget.error)) {
                toast.error("Could not add word to this device's dictionary");
              }
              onSpellingAction();
            }}
          >
            <BookPlus /> Add to dictionary
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() => {
              spellcheck.ignore(spellingTarget.error);
              onSpellingAction();
            }}
          >
            <EyeOff /> Ignore word
          </ContextMenuItem>
          <ContextMenuSeparator />
        </>
      )}
      <ContextMenuItem disabled={!canSave} onSelect={onSave}>
        <Save /> Save {hint("Mod+S")}
      </ContextMenuItem>
      <ContextMenuItem onSelect={onViewMarkdown}>
        <Code /> View Markdown source
      </ContextMenuItem>
      <ContextMenuItem onSelect={onExportMarkdown}>
        <FileDown /> Export Markdown
      </ContextMenuItem>
      <ContextMenuItem onSelect={onExportHtml}>
        <FileCode /> Export HTML
      </ContextMenuItem>
      <ContextMenuItem onSelect={onExportText}>
        <FileText /> Export plain text
      </ContextMenuItem>
      {editable && (
        <ContextMenuItem disabled={empty} onSelect={cut}>
          <Scissors /> Cut {hint("Mod+X")}
        </ContextMenuItem>
      )}
      <ContextMenuItem disabled={empty} onSelect={copy}>
        <Copy /> Copy {hint("Mod+C")}
      </ContextMenuItem>
      <ContextMenuItem
        disabled={empty}
        aria-keyshortcuts={shortcut("Mod+Alt+Shift+C").aria}
        onSelect={() => void copySelectionAsMarkdown(editor.view)}
      >
        <FileCode2 /> Copy as Markdown {hint("Mod+Alt+Shift+C")}
      </ContextMenuItem>
      {editable && (
        <>
          <ContextMenuItem onSelect={() => void paste(false)}>
            <ClipboardPaste /> Paste as text {hint("Mod+Shift+V")}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => void paste(true)}>
            <FileCode2 /> Paste as Markdown
          </ContextMenuItem>
        </>
      )}
      {editable && (
        <>
          <ContextMenuSeparator />
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <Type /> Format
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-52">
              <ContextMenuItem
                onSelect={() =>
                  hasBlocks()
                    ? applyMarkToSelectedBlocks(editor, "bold")
                    : chain().toggleBold().run()
                }
              >
                <Bold /> Bold {hint("Mod+B")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  hasBlocks()
                    ? applyMarkToSelectedBlocks(editor, "italic")
                    : chain().toggleItalic().run()
                }
              >
                <Italic /> Italic {hint("Mod+I")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() => {
                  if (hasBlocks()) {
                    if (blocksHaveMark(editor.state, "inserted")) {
                      applyMarkToSelectedBlocks(
                        editor,
                        "inserted",
                        undefined,
                        "unset",
                      );
                    } else {
                      applyMarkToSelectedBlocks(editor, "underline");
                    }
                    return;
                  }
                  if (editor.isActive("inserted")) {
                    chain().unsetMark("inserted").run();
                  } else {
                    chain().toggleUnderline().run();
                  }
                }}
              >
                <Underline /> Underline {hint("Mod+U")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  hasBlocks()
                    ? applyMarkToSelectedBlocks(editor, "strike")
                    : chain().toggleStrike().run()
                }
              >
                <Strikethrough /> Strikethrough {hint("Mod+Shift+S")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  hasBlocks()
                    ? applyMarkToSelectedBlocks(editor, "code")
                    : chain().toggleCode().run()
                }
              >
                <Code /> Inline code {hint("Mod+E")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  hasBlocks()
                    ? applyMarkToSelectedBlocks(editor, "kbd")
                    : chain().toggleKbd().run()
                }
              >
                <Keyboard /> Keyboard key {hint("Mod+Shift+K")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  hasBlocks()
                    ? applyMarkToSelectedBlocks(editor, "superscript")
                    : chain().toggleSuperscript().run()
                }
              >
                <Superscript /> Superscript {hint("Mod+.")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  hasBlocks()
                    ? applyMarkToSelectedBlocks(editor, "subscript")
                    : chain().toggleSubscript().run()
                }
              >
                <Subscript /> Subscript {hint("Mod+,")}
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => requestFootnote(editor)}>
                <TextQuote /> Add footnote
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => clearFormatting(editor)}>
                <RemoveFormatting /> Clear formatting {hint("Mod+\\")}
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem
                onSelect={() =>
                  hasBlocks()
                    ? applyMarkToSelectedBlocks(editor, "highlight")
                    : chain().toggleHighlight().run()
                }
              >
                <Highlighter /> Highlight {hint("Mod+Shift+H")}
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => insertOrEditLink(editor)}>
                <Link2 /> {editor.isActive("link") ? "Edit link" : "Link"}{" "}
                {hint("Mod+K")}
              </ContextMenuItem>
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <Repeat2 /> Turn into
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="max-h-80 w-48 overflow-y-auto">
              {turnIntoTypes.map((type) => {
                const Icon = type.icon;
                return (
                  <ContextMenuItem
                    key={type.id}
                    onSelect={() => {
                      if (hasBlocks()) {
                        turnSelectedBlocksInto(editor, type);
                        return;
                      }
                      type.apply(chain().clearNodes()).run();
                    }}
                  >
                    <Icon /> {type.label}
                  </ContextMenuItem>
                );
              })}
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSub>
            <ContextMenuSubTrigger disabled={!columnsTarget}>
              <Columns2 /> Columns
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-44">
              {COLUMN_COUNTS.map((count) => {
                const current = columnsTarget?.currentCount === count;
                return (
                  <ContextMenuItem
                    key={count}
                    disabled={current}
                    onSelect={() =>
                      applyColumnCount(
                        editor,
                        count,
                        getSelectedBlockPositions(editor.state),
                      )
                    }
                  >
                    {count === 1 ? "1 column" : `${count} columns`}
                    {current && <Check className="ml-auto size-4" />}
                  </ContextMenuItem>
                );
              })}
            </ContextMenuSubContent>
          </ContextMenuSub>
        </>
      )}
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => chain().selectAll().run()}>
        <TextSelect /> Select all {hint("Mod+A")}
      </ContextMenuItem>
      <ContextMenuItem onSelect={onFind}>
        <Search /> Find in note… {hint("Mod+F")}
      </ContextMenuItem>
      {folds.foldable > 0 && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem
            disabled={folds.folded === folds.foldable}
            onSelect={() => fold(collapseAll)}
          >
            <ChevronsDownUp /> Collapse all {hint("Mod+Alt+Shift+[")}
          </ContextMenuItem>
          <ContextMenuItem
            disabled={folds.folded === 0}
            onSelect={() => fold(expandAll)}
          >
            <ChevronsUpDown /> Expand all {hint("Mod+Alt+Shift+]")}
          </ContextMenuItem>
        </>
      )}
      <ContextMenuSeparator />
      <ContextMenuCheckboxItem
        checked={spellcheckEnabled}
        onCheckedChange={onToggleSpellcheck}
      >
        <SpellCheck2 /> Spell check
      </ContextMenuCheckboxItem>
      <ContextMenuCheckboxItem
        checked={suggestionsEnabled}
        onCheckedChange={onToggleSuggestions}
      >
        <Sparkles /> Suggestions
      </ContextMenuCheckboxItem>
    </>
  );
}
