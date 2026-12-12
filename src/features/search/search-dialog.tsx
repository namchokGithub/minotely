import { useEffect, useMemo, useState } from "react";
import { Spinner } from "@/components/spinner";
import { useNavigate } from "react-router";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { notePath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import { useBooks } from "@/features/books/api";
import { BookGlyph } from "@/features/books/book-glyph";
import { useAllNotes } from "@/features/notes/api";
import { useLocalEdits, withLocalEdits } from "@/features/notes/local-edits";
import { pathOf } from "@/features/notes/tree";
import { useUiStore } from "@/stores/ui-store";
import { searchNotes } from "./search";
import { NoteIconView } from "@/features/notes/note-icon-view";

export function SearchDialog() {
  const open = useUiStore((state) => state.searchOpen);
  const setOpen = useUiStore((state) => state.setSearchOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton={false}
        className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <DialogTitle className="sr-only">Search notes</DialogTitle>
        {open && <SearchBody onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function SearchBody({ onDone }: { onDone: () => void }) {
  const uid = useUid();
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const [active, setActive] = useState(0);
  const notes = useAllNotes();
  const localEdits = useLocalEdits(uid);
  const { data: books } = useBooks();

  const liveNotes = useMemo(
    () => withLocalEdits(notes.data ?? [], localEdits),
    [notes.data, localEdits],
  );

  const results = useMemo(
    () => searchNotes(liveNotes, input),
    [liveNotes, input],
  );

  const safeActive =
    results.length === 0
      ? 0
      : Math.min(Math.max(active, 0), results.length - 1);
  const activeResult = results[safeActive];

  useEffect(() => {
    if (!activeResult) return;
    document
      .getElementById(`search-result-${activeResult.note.id}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeResult]);

  const openResult = (index: number) => {
    const result = results[index];
    if (!result) return;
    const book = books?.find((b) => b.id === result.note.bookId);
    navigate(notePath(book, result.note));
    onDone();
  };

  const showEmpty =
    input.trim() !== "" && results.length === 0 && !notes.isPending;
  // Empty search: the input alone, without a divider over an empty list.
  const showList = results.length > 0 || showEmpty;

  return (
    <div className="flex max-h-[70dvh] flex-col">
      <div
        className={cn("flex items-center gap-2 px-3", showList && "border-b")}
      >
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          value={input}
          placeholder="Search titles, content, #tags…"
          aria-label="Search notes"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="search-results"
          aria-autocomplete="list"
          aria-activedescendant={
            activeResult ? `search-result-${activeResult.note.id}` : undefined
          }
          className="h-12 flex-1 bg-transparent text-base outline-none sm:text-sm"
          onChange={(event) => {
            setInput(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              if (results.length > 0) {
                setActive((i) =>
                  Math.min(Math.max(i, 0) + 1, results.length - 1),
                );
              }
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              openResult(safeActive);
            }
          }}
        />
        {notes.isPending && (
          <Spinner className="text-muted-foreground" label="Searching…" />
        )}
      </div>

      <ul
        id="search-results"
        className={cn("overflow-y-auto p-1", !showList && "hidden")}
        role="listbox"
        aria-label="Results"
      >
        {showEmpty && (
          <li className="px-3 py-6 text-center text-sm text-muted-foreground">
            No notes found.
          </li>
        )}
        {results.map(({ note, snippet }, index) => {
          const book = books?.find((b) => b.id === note.bookId);
          return (
            <li
              key={note.id}
              id={`search-result-${note.id}`}
              role="option"
              aria-selected={index === safeActive}
            >
              <button
                type="button"
                tabIndex={-1}
                className={cn(
                  "grid w-full grid-cols-[minmax(0,1fr)] gap-0.5 rounded-md px-3 py-2 text-left transition-colors duration-150",
                  index === safeActive && "bg-muted",
                )}
                onMouseMove={() => setActive(index)}
                onClick={() => openResult(index)}
              >
                <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                  {book && <BookGlyph icon={book.icon} color={book.color} />}
                  <span className="truncate">
                    <NoteIconView icon={note.icon} className="mr-[0.3em]" />
                    {note.title.trim() || "Untitled"}
                  </span>
                </span>
                {/* Sub-page path (D49). */}
                {pathOf(note.id, liveNotes).length > 0 && (
                  <span className="truncate text-xs text-muted-foreground">
                    {pathOf(note.id, liveNotes)
                      .map((n) => n.title.trim() || "Untitled")
                      .join(" / ")}
                  </span>
                )}
                {snippet && (
                  <span className="truncate text-xs text-muted-foreground">
                    {snippet}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
