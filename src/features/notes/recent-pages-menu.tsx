import { useMemo } from "react";
import { useNavigate } from "react-router";
import { Clock, FileText, Lock } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { notePath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useRouteIds } from "@/app/use-route-ids";
import { useUid } from "@/features/auth/auth-context";
import { useBooks } from "@/features/books/api";
import { BookGlyph } from "@/features/books/book-glyph";
import { isSecretClosed, useAllNotes } from "./api";
import { NoteIconView } from "./note-icon-view";
import { clearRecentNotes, useRecentNotes } from "./recent-notes";

/**
 * Dropdown menu listing the 10 most recently opened pages on this device,
 * placed next to Trash in the Library sidebar (expanded and collapsed rail).
 */
export function RecentPagesMenu({
  compact = false,
  side = "top",
}: {
  compact?: boolean;
  side?: "top" | "right";
}) {
  const uid = useUid();
  const navigate = useNavigate();
  const { noteId: activeNoteId } = useRouteIds();
  const entries = useRecentNotes(uid);
  const { data: allNotes = [] } = useAllNotes();
  const { data: books = [] } = useBooks();

  const items = useMemo(() => {
    const notesById = new Map(allNotes.map((n) => [n.id, n]));
    const booksById = new Map(books.map((b) => [b.id, b]));
    return entries
      .map((entry) => {
        const note = notesById.get(entry.noteId);
        if (!note) return null;
        const book = booksById.get(note.bookId);
        return { note, book };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [entries, allNotes, books]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {compact ? (
          <button
            type="button"
            title="Recent pages"
            aria-label="Recent pages"
            className="relative isolate flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) outline-none hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Clock className="size-4" />
          </button>
        ) : (
          <button
            type="button"
            className="flex h-(--row-h) w-full items-center gap-2 rounded-item px-2 text-sm text-muted-foreground transition-colors duration-(--motion-fast) outline-none hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Clock className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-left">Recent</span>
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={side}
        align={side === "right" ? "end" : "start"}
        className="w-72"
      >
        <div className="flex items-center justify-between px-2 py-1">
          <span className="text-xs font-medium text-muted-foreground">
            Recent pages
          </span>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => clearRecentNotes(uid)}
              className="rounded px-1 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Clear
            </button>
          )}
        </div>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">
            No recent pages yet.
          </p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {items.map(({ note, book }) => {
              const secretClosed = isSecretClosed(note);
              const title = secretClosed
                ? "Secret page"
                : note.title.trim() || "Untitled";
              const isCurrent = note.id === activeNoteId;
              return (
                <DropdownMenuItem
                  key={note.id}
                  onSelect={() => navigate(notePath(book, note))}
                  className={cn(
                    "flex items-start gap-2 py-1.5",
                    isCurrent && "bg-accent/60 font-medium",
                  )}
                >
                  <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-muted-foreground">
                    {secretClosed ? (
                      <Lock className="size-3.5" />
                    ) : note.icon ? (
                      <NoteIconView icon={note.icon} className="text-sm" />
                    ) : (
                      <FileText className="size-3.5" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm leading-tight">
                      {title}
                    </span>
                    {book && (
                      <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <BookGlyph
                          icon={book.icon}
                          color={book.color}
                          className="size-3"
                        />
                        <span className="truncate">{book.name}</span>
                      </span>
                    )}
                  </span>
                </DropdownMenuItem>
              );
            })}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
