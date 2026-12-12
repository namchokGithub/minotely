import type { EditorView } from "@tiptap/pm/view";
import { toast } from "sonner";
import { contentToMarkdown } from "@/features/data/markdown";
import { selectedBlocksSlice } from "./block-selection";

/**
 * "Copy as Markdown" (D52): the selected fragment (or selected blocks) as
 * Markdown text only. Text colors and custom highlights cannot be written in
 * Markdown and are left out.
 */
export async function copySelectionAsMarkdown(view: EditorView) {
  const blockSlice = selectedBlocksSlice(view.state);
  const { selection } = view.state;
  if (!blockSlice && selection.empty) return;
  const content = (blockSlice ?? selection.content()).content.toJSON();
  const markdown = contentToMarkdown({ type: "doc", content }).trimEnd();
  try {
    await navigator.clipboard.writeText(markdown);
  } catch (error) {
    console.error("Copy as Markdown failed", error);
    toast.error("Could not copy as Markdown");
  }
}
