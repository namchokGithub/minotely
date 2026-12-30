import { useRef, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { Link } from "react-router";
import { ChevronLeft, Star } from "lucide-react";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import { useBooks } from "@/features/books/api";
import { useUiStore } from "@/stores/ui-store";
import { useAllNotes } from "./api";
import { NoteItem } from "./note-item";
import { pathOf } from "./tree";
import { sortNotes } from "./sort";
import { useLocalEdits, withLocalEdits } from "./local-edits";
import { useNotesLayoutMotion, useNotesListFlip } from "./layout-motion";

/**
 * Starred (D88): every starred note outside Trash, from all books, as a flat
 * list in the Notes column's sort and view. Each row names its book and
 * parent pages; opening a note opens it in its book. No new note, no reorder.
 */
export function StarredPanel() {
  const uid = useUid();
  const toggleCollapsed = useUiStore((state) => state.toggleNotesPanel);
  const noteSort = useUiStore((state) => state.noteSort);
  const storedView = useUiStore((state) => state.noteView);
  const view =
    storedView === "gallery" || storedView === "grid" ? storedView : "list";
  const cards = view !== "list";
  const { data: books } = useBooks();
  const notes = useAllNotes();
  const localEdits = useLocalEdits(uid);
  const all = withLocalEdits(notes.data ?? [], localEdits);
  const starred = sortNotes(
    all.filter((note) => note.isStarred),
    noteSort,
  );
  const layoutMotion = useNotesLayoutMotion();
  // Starred rows glide to new places with the same FLIP as the Notes column (D84).
  const listRef = useRef<HTMLUListElement>(null);
  useNotesListFlip(
    listRef,
    `${view}|${noteSort}|${starred.map((note) => note.id).join(",")}`,
  );

  const contextOf = (noteId: string, bookId: string) => {
    const bookName =
      books?.find((book) => book.id === bookId)?.name.trim() || "Untitled";
    const parents = pathOf(noteId, all).map(
      (n) => n.title.trim() || "Untitled",
    );
    return [bookName, ...parents].join(" / ");
  };

  const icon = <Star className="size-4 fill-amber-400 text-amber-400" />;

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 items-center gap-1 px-2">
        <Button variant="ghost" size="icon-sm" asChild className="md:hidden">
          <Link to="/" aria-label="Back to books">
            <ChevronLeft />
          </Link>
        </Button>
        <h2 className="min-w-0 flex-1 font-semibold">
          {/* The title collapses the column on 768px and up; on phones it is plain text. */}
          <button
            type="button"
            title="Collapse Starred"
            aria-expanded={true}
            aria-controls="notes-column"
            className="pointer-events-none flex max-w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-events-auto"
            onClick={toggleCollapsed}
          >
            {icon}
            <span className="truncate">Starred</span>
          </button>
        </h2>
      </header>

      <div
        data-panel-scroll="starred"
        className="flex-1 overflow-y-auto px-2 pb-2"
      >
        {notes.isPending ? (
          <PanelMessage>
            <Spinner />
          </PanelMessage>
        ) : notes.isError ? (
          <PanelMessage>Could not load notes.</PanelMessage>
        ) : starred.length === 0 ? (
          <PanelMessage>
            No starred notes. Use Add to Starred in a note&apos;s menu, or the
            star in its header.
          </PanelMessage>
        ) : (
          <ul
            ref={listRef}
            className={cn(
              "grid",
              view === "list" && "gap-0.5",
              view === "gallery" &&
                "grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))] gap-2",
              view === "grid" &&
                "grid-cols-[repeat(auto-fill,minmax(min(10.5rem,100%),1fr))] gap-3",
            )}
          >
            <AnimatePresence
              initial={false}
              custom={{ animate: layoutMotion, order: 0, card: cards }}
            >
              {starred.map((note) => (
                <NoteItem
                  key={note.id}
                  view={view}
                  note={note}
                  books={books ?? []}
                  context={contextOf(note.id, note.bookId)}
                  rowMotion={{ animate: layoutMotion, order: 0, card: cards }}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </div>
  );
}

function PanelMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
