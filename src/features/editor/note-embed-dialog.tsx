import { useEffect, useMemo, useState } from "react";
import type { Editor } from "@tiptap/react";
import { FileText } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useBooks } from "@/features/books/api";
import { BookGlyph } from "@/features/books/book-glyph";
import { useAllNotes } from "@/features/notes/api";
import { NoteIconView } from "@/features/notes/note-icon-view";
import { insertNoteEmbed, NOTE_EMBED_EVENT } from "./note-embed";

/**
 * "Embed page" (D125): pick a page to show read only in this one. Secret
 * pages and this page are not offered. A single block is embedded by pasting
 * its link (⠿ → Copy link to block) on an empty line.
 */
export function NoteEmbedDialog({
  editor,
  noteId,
}: {
  editor: Editor;
  noteId: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onRequest = (event: Event) => {
      if (!editor.isDestroyed && event.target === editor.view.dom) {
        setOpen(true);
      }
    };
    document.addEventListener(NOTE_EMBED_EVENT, onRequest);
    return () => document.removeEventListener(NOTE_EMBED_EVENT, onRequest);
  }, [editor]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="gap-0 overflow-hidden p-0 sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!editor.isDestroyed) editor.view.focus();
        }}
      >
        {open && (
          <PickPage
            editor={editor}
            noteId={noteId}
            onDone={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PickPage({
  editor,
  noteId,
  onDone,
}: {
  editor: Editor;
  noteId: string;
  onDone: () => void;
}) {
  const { data: notes } = useAllNotes();
  const { data: books } = useBooks();
  const [input, setInput] = useState("");
  const [active, setActive] = useState(0);

  const options = useMemo(() => {
    const query = input.trim().toLowerCase();
    return (notes ?? [])
      .filter(
        (note) =>
          note.id !== noteId &&
          !note.secret &&
          (note.title.trim() || "Untitled").toLowerCase().includes(query),
      )
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .slice(0, 8);
  }, [notes, input, noteId]);
  const safeActive = Math.min(active, Math.max(options.length - 1, 0));

  const pick = (index: number) => {
    const note = options[index];
    if (!note) return;
    insertNoteEmbed(editor, {
      noteId: note.id,
      blockId: null,
      title: note.title.trim() || "Untitled",
    });
    onDone();
  };

  return (
    <div className="flex max-h-[70dvh] min-w-0 flex-col">
      <div className="min-w-0 px-4 pt-4 pr-12 pb-3">
        <DialogTitle className="text-base">Embed page</DialogTitle>
        <DialogDescription>
          Shown read only and kept up to date. To embed one block, paste its
          link on an empty line.
        </DialogDescription>
      </div>
      <div className="px-3 pb-3">
        <input
          autoFocus
          value={input}
          placeholder="Find a page…"
          aria-label="Find a page"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls="embed-options"
          className="h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-base transition-colors duration-(--motion-fast) outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
          onChange={(event) => {
            setInput(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((i) => Math.min(i + 1, options.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              pick(safeActive);
            }
          }}
        />
      </div>
      <ul
        id="embed-options"
        role="listbox"
        aria-label="Pages"
        className="min-w-0 overflow-y-auto border-t p-1"
      >
        {options.length === 0 && (
          <li className="px-3 py-4 text-center text-sm text-muted-foreground">
            No pages found.
          </li>
        )}
        {options.map((note, index) => {
          const book = books?.find((b) => b.id === note.bookId);
          return (
            <li
              key={note.id}
              role="option"
              aria-selected={index === safeActive}
            >
              <button
                type="button"
                tabIndex={-1}
                className={cn(
                  "flex w-full min-w-0 items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors duration-(--motion-fast)",
                  index === safeActive && "bg-muted",
                )}
                onMouseMove={() => setActive(index)}
                onClick={() => pick(index)}
              >
                {note.icon ? (
                  <NoteIconView icon={note.icon} className="shrink-0" />
                ) : (
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {note.title.trim() || "Untitled"}
                </span>
                {book && <BookGlyph icon={book.icon} color={book.color} />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
