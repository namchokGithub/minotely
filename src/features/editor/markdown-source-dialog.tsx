import { useMemo } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { noteToMarkdown } from "@/features/data/markdown";
import type { Note } from "@/features/notes/types";

/**
 * View Markdown source (D105): the page as Export Markdown writes it, read
 * only. Nothing here edits the note; the editor stays rich text (D102).
 */
export function MarkdownSourceDialog({
  open,
  onOpenChange,
  note,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Read when the dialog opens: the page as it is on screen now. */
  note: () => Pick<Note, "title" | "content">;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(720px,calc(100dvh-2rem))] flex-col gap-3 sm:max-w-3xl">
        {open && <SourceView note={note} />}
      </DialogContent>
    </Dialog>
  );
}

function SourceView({ note }: { note: () => Pick<Note, "title" | "content"> }) {
  // Built once per opening; later edits show the next time it opens.
  const markdown = useMemo(() => {
    try {
      return noteToMarkdown(note());
    } catch (error) {
      console.error("Markdown source failed", error);
      return null;
    }
  }, [note]);
  const lines = markdown ? markdown.trimEnd().split("\n").length : 0;

  const copy = () => {
    if (markdown === null) return;
    navigator.clipboard.writeText(markdown).then(
      () => toast.success("Copied Markdown"),
      () => toast.error("Could not copy"),
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Markdown source</DialogTitle>
        <DialogDescription className="text-xs">
          Read only, as Export Markdown writes it. Colors, fonts, alignment and
          image sizes are not in Markdown.
        </DialogDescription>
      </DialogHeader>
      {markdown === null ? (
        <p className="text-sm text-muted-foreground">
          This page could not be shown as Markdown.
        </p>
      ) : (
        <pre
          tabIndex={0}
          aria-label="Markdown source"
          className="min-h-0 flex-1 overflow-auto rounded-md border bg-muted/50 p-3 font-mono text-xs leading-5 break-words whitespace-pre-wrap select-text"
        >
          {markdown}
        </pre>
      )}
      <DialogFooter className="items-center sm:justify-between">
        <span className="text-xs text-muted-foreground tabular-nums">
          {lines} {lines === 1 ? "line" : "lines"}
        </span>
        <Button size="sm" disabled={markdown === null} onClick={copy}>
          <Copy /> Copy all
        </Button>
      </DialogFooter>
    </>
  );
}
