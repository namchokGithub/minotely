import type { Editor } from "@tiptap/react";
import { toast } from "sonner";
import {
  Bold,
  BookPlus,
  Check,
  ClipboardPaste,
  FileDown,
  FileText,
  FileCode2,
  Code2,
  Copy,
  Highlighter,
  EyeOff,
  Italic,
  Link2,
  List,
  ListTodo,
  Scissors,
  Save,
  Search,
  Sparkles,
  SpellCheck2,
  TextSelect,
} from "lucide-react";
import {
  ContextMenuCheckboxItem,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "@/components/ui/context-menu";
import { shortcut } from "@/lib/shortcuts";
import { insertOrEditLink } from "./links";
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
  onExportMarkdown,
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
  onExportMarkdown: () => void;
  /** Downloads this page as plain text (.txt). */
  onExportText: () => void;
}) {
  const editable = editor.isEditable;
  const { empty } = editor.state.selection;
  // Cut and Copy use the editor's DOM selection and its own clipboard
  // behavior: plain text plus formatting, like Ctrl/⌘+X and Ctrl/⌘+C (D52).
  const cut = () => {
    editor.commands.focus();
    document.execCommand("cut");
  };
  const copy = () => {
    editor.commands.focus();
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
      <ContextMenuItem onSelect={onExportMarkdown}>
        <FileDown /> Export Markdown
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
          <ContextMenuItem onSelect={() => chain().toggleBold().run()}>
            <Bold /> Bold {hint("Mod+B")}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => chain().toggleItalic().run()}>
            <Italic /> Italic {hint("Mod+I")}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => chain().toggleHighlight().run()}>
            <Highlighter /> Highlight {hint("Mod+Shift+H")}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => insertOrEditLink(editor)}>
            <Link2 /> {editor.isActive("link") ? "Edit link" : "Link"}{" "}
            {hint("Mod+K")}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => chain().toggleTaskList().run()}>
            <ListTodo /> Checklist {hint("Mod+Shift+9")}
          </ContextMenuItem>
          {/* Also turns a checklist back into a bulleted list. */}
          <ContextMenuItem onSelect={() => chain().toggleBulletList().run()}>
            <List /> Bulleted list {hint("Mod+Shift+8")}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => chain().toggleCodeBlock().run()}>
            <Code2 /> Code block {hint("Mod+Alt+C")}
          </ContextMenuItem>
        </>
      )}
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => chain().selectAll().run()}>
        <TextSelect /> Select all {hint("Mod+A")}
      </ContextMenuItem>
      <ContextMenuItem onSelect={onFind}>
        <Search /> Find in note… {hint("Mod+F")}
      </ContextMenuItem>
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
