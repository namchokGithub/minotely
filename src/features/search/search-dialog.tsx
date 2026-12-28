import { useEffect, useMemo, useState } from "react";
import { Spinner } from "@/components/spinner";
import { useNavigate } from "react-router";
import { Hash, Search } from "lucide-react";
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
import { normalizeTag } from "@/features/notes/tags";
import { searchNotes, tagCounts } from "./search";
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
  // A clicked #tag opens search with it typed in (D121).
  const [input, setInput] = useState(() => useUiStore.getState().searchQuery);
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

  // Typing a `#…` term lists matching tags with their page counts (D121).
  const allTags = useMemo(() => tagCounts(liveNotes), [liveNotes]);
  const lastTerm = /\s$/.test(input) ? "" : (input.split(/\s+/).pop() ?? "");
  const tagOptions = useMemo(() => {
    if (!lastTerm.startsWith("#")) return [];
    const typed = normalizeTag(lastTerm);
    return allTags.filter(({ tag }) => tag.startsWith(typed)).slice(0, 6);
  }, [allTags, lastTerm]);

  const total = tagOptions.length + results.length;
  const safeActive = total === 0 ? 0 : Math.min(Math.max(active, 0), total - 1);
  const activeId =
    safeActive < tagOptions.length
      ? `search-tag-${tagOptions[safeActive]?.tag}`
      : results[safeActive - tagOptions.length]
        ? `search-result-${results[safeActive - tagOptions.length].note.id}`
        : undefined;

  useEffect(() => {
    if (!activeId) return;
    document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  const pickTag = (tag: string) => {
    setInput(`${input.slice(0, input.length - lastTerm.length)}#${tag} `);
    setActive(0);
  };

  const openResult = (index: number) => {
    if (index < tagOptions.length) {
      pickTag(tagOptions[index].tag);
      return;
    }
    const result = results[index - tagOptions.length];
    if (!result) return;
    const book = books?.find((b) => b.id === result.note.bookId);
    navigate(notePath(book, result.note));
    onDone();
  };

  const showEmpty = input.trim() !== "" && total === 0 && !notes.isPending;
  // Empty search: the input alone, without a divider over an empty list.
  const showList = total > 0 || showEmpty;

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
          aria-expanded={total > 0}
          aria-controls="search-results"
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          className="h-12 flex-1 bg-transparent text-base outline-none sm:text-sm"
          onChange={(event) => {
            setInput(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              if (total > 0) {
                setActive((i) => Math.min(Math.max(i, 0) + 1, total - 1));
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
        {tagOptions.map(({ tag, count }, index) => (
          <li
            key={tag}
            id={`search-tag-${tag}`}
            role="option"
            aria-selected={index === safeActive}
          >
            <button
              type="button"
              tabIndex={-1}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors duration-(--motion-fast)",
                index === safeActive && "bg-muted",
              )}
              onMouseMove={() => setActive(index)}
              onClick={() => pickTag(tag)}
            >
              <Hash className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-medium">{tag}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {count} {count === 1 ? "page" : "pages"}
              </span>
            </button>
          </li>
        ))}
        {results.map(({ note, snippet }, resultIndex) => {
          const index = resultIndex + tagOptions.length;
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
                  "grid w-full grid-cols-[minmax(0,1fr)] gap-0.5 rounded-md px-3 py-2 text-left transition-colors duration-(--motion-fast)",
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
