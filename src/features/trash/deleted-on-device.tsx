import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronRight, HardDrive, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportWriteError } from "@/lib/firestore-error";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import { BookGlyph } from "@/features/books/book-glyph";
import type { Book } from "@/features/books/types";
import type { DeletedNote } from "@/lib/db";
import {
  listDeletedNotes,
  onDeletedNotesChanged,
  restoreDeletedNote,
} from "./forever-delete";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/**
 * Pages deleted forever from this device in the last 30 days (D126), kept
 * only here. Restore brings one back as a page in its book (or the first book).
 */
export function DeletedOnDevice({ books }: { books: Book[] }) {
  const uid = useUid();
  const [entries, setEntries] = useState<DeletedNote[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = () =>
      listDeletedNotes(uid)
        .then((list) => {
          if (live) setEntries(list);
        })
        .catch(() => undefined);
    load();
    const stop = onDeletedNotesChanged(load);
    return () => {
      live = false;
      stop();
    };
  }, [uid]);

  if (entries.length === 0) return null;

  const restore = async (entry: DeletedNote) => {
    setBusy(entry.noteId);
    try {
      const bookId = await restoreDeletedNote(
        uid,
        entry,
        new Set(books.map((book) => book.id)),
        books[0]?.id ?? null,
      );
      const book = books.find((b) => b.id === bookId);
      toast.success(
        `Restored “${entry.title}”${book ? ` to ${book.name}` : ""}`,
      );
    } catch (error) {
      reportWriteError("Restore deleted page", error);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="mt-3 border-t pt-2">
      <button
        type="button"
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground"
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronRight
          className={cn(
            "size-3.5 transition-transform duration-(--motion-fast)",
            open && "rotate-90",
          )}
        />
        <HardDrive className="size-3.5" />
        <span className="flex-1">Deleted forever on this device</span>
        <span>{entries.length}</span>
      </button>
      {open && (
        <ul className="motion-fade grid gap-0.5 pt-1">
          {entries.map((entry) => {
            const book = books.find((b) => b.id === entry.bookId);
            return (
              <li
                key={entry.noteId}
                className="flex min-w-0 items-center gap-2 rounded-md px-3 py-1.5 hover:bg-muted"
              >
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate text-sm">{entry.title}</span>
                  <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    {book ? (
                      <>
                        <BookGlyph
                          icon={book.icon}
                          color={book.color}
                          className="size-3"
                        />
                        <span className="truncate">{book.name}</span>
                      </>
                    ) : (
                      <span>Book deleted</span>
                    )}
                    <span>· {dateFormat.format(entry.deletedAt)}</span>
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={busy !== null || books.length === 0}
                  onClick={() => void restore(entry)}
                >
                  <RotateCcw /> Restore
                </Button>
              </li>
            );
          })}
          <li className="px-3 pt-1 text-xs text-muted-foreground">
            Kept only on this device for 30 days.
          </li>
        </ul>
      )}
    </section>
  );
}
