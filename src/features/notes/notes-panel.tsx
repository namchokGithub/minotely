import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AnimatePresence } from "motion/react";
import { toast } from "sonner";
import {
  pulseNotesLayout,
  useNotesFlip,
  withNotesLayout,
  withNotesViewTransition,
} from "./layout-motion";
import { Spinner } from "@/components/spinner";
import { Link, useNavigate } from "react-router";
import {
  ArrowUpDown,
  ChevronLeft,
  CircleDot,
  FileUp,
  GalleryVerticalEnd,
  LayoutGrid,
  List,
  MoreHorizontal,
  NotebookText,
  Plus,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { allowAction, CREATE_GAP_MS } from "@/lib/action-gate";
import { cn } from "@/lib/utils";
import { MessageDialog, type Message } from "@/components/message-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUid } from "@/features/auth/auth-context";
import { useBooks } from "@/features/books/api";
import { BookGlyph } from "@/features/books/book-glyph";
import {
  useGalleryMode,
  useNoteSort,
  useNoteView,
  useUiStore,
} from "@/stores/ui-store";
import { useRouteIds } from "@/app/use-route-ids";
import { createNote, importNotes, useNotes } from "./api";
import { useBookEnterMotion } from "./book-motion";
import { NoteItem } from "./note-item";
import {
  BOOK_PAGE_LIMIT_MESSAGE,
  MAX_PAGES_PER_BOOK,
  bookPageRoom,
  buildNoteTree,
  effectiveParentId,
  flattenTree,
  pathOf,
  type TreeNode,
} from "./tree";
import { sortNotes } from "./sort";
import { useLocalEdits, withLocalEdits } from "./local-edits";
import { collectTags } from "./tags";
import type { NoteSort, NoteView } from "./types";
import { useSettings } from "@/features/settings/api";
import {
  customStatusKey,
  NOTE_STATUSES,
  statusInfoOf,
  type NoteStatus,
} from "./note-properties";
import { StatusChip } from "./status-chip";
import {
  distributeMasonryColumns,
  estimateCardHeight,
  GALLERY_MODES,
  GALLERY_MODE_LABELS,
  resolveGallerySizes,
  type CardSize,
  type GalleryMode,
} from "./gallery-layout";
import { readActivitySnapshot } from "./note-activity";

const SORT_LABELS: Record<NoteSort, string> = {
  updated: "Last updated",
  created: "Date created",
  title: "Title A–Z",
  custom: "Custom",
};

const VIEWS: { value: NoteView; label: string; icon: ReactNode }[] = [
  { value: "list", label: "List", icon: <List /> },
  { value: "gallery", label: "Gallery", icon: <GalleryVerticalEnd /> },
  { value: "grid", label: "Grid", icon: <LayoutGrid /> },
];

export function NotesPanel({ bookId }: { bookId: string | undefined }) {
  const uid = useUid();
  const { customStatuses } = useSettings();
  const navigate = useNavigate();
  const notesPanelOpen = useUiStore((state) => state.notesPanelOpen);
  const toggleCollapsed = useUiStore((state) => state.toggleNotesPanel);
  // View, sort, and gallery layout mode are remembered per book (D129).
  const noteSort = useNoteSort(bookId);
  const storedView = useNoteView(bookId);
  const galleryMode = useGalleryMode(bookId);
  const cardSizes = useUiStore((state) => state.cardSizes);
  const setBookLayout = useUiStore((state) => state.setBookLayout);
  const setNoteSort = (sort: NoteSort) =>
    bookId && setBookLayout(bookId, { sort });
  const setNoteView = (view: NoteView) =>
    bookId && setBookLayout(bookId, { view });
  const setGalleryMode = (mode: GalleryMode) =>
    bookId && setBookLayout(bookId, { galleryMode: mode });
  const view = VIEWS.find((v) => v.value === storedView) ?? VIEWS[0];
  const cards = view.value !== "list";
  const markdownInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<Message | null>(null);
  // Tag filter belongs to one book; switching books clears it.
  const [filter, setFilter] = useState<{ bookId?: string; tag: string }>();
  const tagFilter = filter?.bookId === bookId ? filter?.tag : undefined;
  // Filter by page status (D89), like the tag filter: for this book only.
  const [statusPick, setStatusPick] = useState<{
    bookId?: string;
    status: NoteStatus;
  }>();
  const statusFilter =
    statusPick?.bookId === bookId ? statusPick?.status : undefined;
  const flatFilter = Boolean(tagFilter || statusFilter);

  const { data: books } = useBooks();
  const bookIndex = books ? books.findIndex((b) => b.id === bookId) : -1;
  const book = bookIndex >= 0 ? books?.[bookIndex] : undefined;
  const notes = useNotes(bookId);
  const tags = collectTags(notes.data ?? []);
  const collapsedNotes = useUiStore((state) => state.collapsedNotes);
  const toggleNoteCollapsed = useUiStore((state) => state.toggleNoteCollapsed);
  // Expand / collapse (D84): rows under the page that was toggled move for a
  // moment; everything else in the list changes at once.
  const [treeMotion, setTreeMotion] = useState<string | null>(null);
  const treeMotionTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(treeMotionTimer.current), []);
  const toggleTree = (noteId: string) => {
    setTreeMotion(noteId);
    clearTimeout(treeMotionTimer.current);
    treeMotionTimer.current = setTimeout(() => setTreeMotion(null), 500);
    toggleNoteCollapsed(noteId);
  };
  // This device's unsynced edits move notes up under Updated at once (D60).
  const localEdits = useLocalEdits(uid);
  const bookNotes = withLocalEdits(notes.data ?? [], localEdits);
  const { noteId: openNoteId } = useRouteIds();
  const openPath = openNoteId
    ? pathOf(openNoteId, bookNotes).map((n) => n.id)
    : [];
  // Sub-pages (D49): a tree, or a flat list with paths while a tag filter is on.
  // Gallery and Grid (D75) show top-level pages only, each with its sub-page count.
  const rows: TreeNode[] = flatFilter
    ? sortNotes(
        bookNotes.filter(
          (n) =>
            (!tagFilter || n.tags.includes(tagFilter)) &&
            (!statusFilter || n.status === statusFilter),
        ),
        noteSort,
      ).map((note) => ({ note, depth: 1, children: [] }))
    : cards
      ? buildNoteTree(bookNotes, noteSort)
      : flattenTree(
          buildNoteTree(bookNotes, noteSort),
          // The open note is never hidden under a collapsed parent.
          new Set(collapsedNotes.filter((id) => !openPath.includes(id))),
        );
  const visible = rows.map((row) => row.note);
  const toggledIndex = rows.findIndex((row) => row.note.id === treeMotion);
  // Rows slide to new places only right after the user acts (D84).
  // WAAPI FLIP handles sort/pin/reorder/card-size; no Motion layout tracking needed here.
  const hasTree =
    !flatFilter &&
    !cards &&
    bookNotes.some((n) => effectiveParentId(n.id, bookNotes));

  const importMarkdown = async (files: File[]) => {
    if (!book) return;
    const room = bookPageRoom(book.id, bookNotes);
    if (room === 0) {
      setMessage({
        title: "Book is full",
        body: `“${book.name}” has reached the limit of ${MAX_PAGES_PER_BOOK} pages.`,
      });
      return;
    }
    if (files.length > room) {
      setMessage({
        title: "Too many pages for this book",
        body: `“${book.name}” has room for ${room} more page(s) (limit ${MAX_PAGES_PER_BOOK}), but you selected ${files.length}.`,
      });
      return;
    }
    const failed: string[] = [];
    try {
      // Loaded on demand: pulls in the Tiptap schema and Markdown parser.
      const { markdownToNote } = await import("@/features/data/markdown");
      const notes = [];
      for (const file of files) {
        try {
          notes.push(markdownToNote(await file.text(), file.name));
        } catch (error) {
          console.error(`Reading ${file.name} failed`, error);
          failed.push(file.name);
        }
      }
      await importNotes(uid, book.id, notes);
      setMessage({
        title: notes.length ? "Import complete" : "Nothing imported",
        body:
          `Added ${notes.length} note(s) to “${book.name}”.` +
          (failed.length ? `\nCould not read: ${failed.join(", ")}` : ""),
      });
    } catch (error) {
      console.error("Markdown import failed", error);
      setMessage({
        title: "Import failed",
        body: error instanceof Error ? error.message : "Please try again.",
      });
    }
  };

  // Book and filter transitions (D130).
  const scrollRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const glyphRef = useRef<HTMLSpanElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);

  // Measure the persistent scroll container once here so MasonryGallery and
  // VirtualizedNotesList always get the real width on render 1 (no 1-column
  // flash and no broken book-switch cascade). When the column count changes
  // during resize, capture positions first so Masonry/Grid cards glide across
  // columns with FLIP.
  const viewValueRef = useRef(view.value);
  useLayoutEffect(() => {
    viewValueRef.current = view.value;
  }, [view.value]);
  const [scrollInnerWidth, setScrollInnerWidth] = useState(0);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let lastWidth = 0;
    const update = () => {
      const next = readScrollInnerWidth(el);
      if (next === lastWidth) return;
      if (lastWidth > 0 && next > 0) {
        const prevCols = columnsForWidth(viewValueRef.current, lastWidth);
        const nextCols = columnsForWidth(viewValueRef.current, next);
        if (prevCols !== nextCols) pulseNotesLayout();
      }
      lastWidth = next;
      setScrollInnerWidth(next);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useBookEnterMotion({
    bookId,
    bookIndex,
    filterKey: `${tagFilter ?? ""}|${statusFilter ?? ""}`,
    panelOpen: notesPanelOpen,
    ready: !notes.isPending && visible.length > 0,
    rowIds: visible.map((note) => note.id),
    listRef,
    glyphRef,
    titleRef,
  });

  // Snapshot access frequency once per book session so cards stay stable while
  // browsing notes in the same book and update cleanly on book switch / reload.
  const activitySnapshot = useMemo(
    () => readActivitySnapshot(uid),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid, bookId, galleryMode],
  );
  const resolvedCardSizes =
    view.value === "gallery"
      ? resolveGallerySizes(
          visible,
          galleryMode,
          activitySnapshot.activity,
          cardSizes,
          activitySnapshot.now,
        )
      : new Map();
  const adaptiveGallery = view.value === "gallery" && galleryMode !== "uniform";

  const layoutColumns = columnsForWidth(view.value, scrollInnerWidth);

  // WAAPI Position-Only FLIP (sort, pin, reorder, card size, gallery mode, and
  // column reflow) and Soft View Wave (List / Grid / Gallery view switches).
  const flipKey = `${view.value}|${galleryMode}|${layoutColumns}|${noteSort}|${rows.map((r) => `${r.note.id}:${resolvedCardSizes.get(r.note.id) ?? ""}`).join(",")}`;
  useNotesFlip(listRef, flipKey);

  // Pre-group siblings in O(N) once per render instead of filtering per row (O(N^2)).
  const siblingsByKey = new Map<string, TreeNode[]>();
  for (const row of rows) {
    const key = `${row.depth}:${effectiveParentId(row.note.id, bookNotes) ?? ""}`;
    const bucket = siblingsByKey.get(key);
    if (bucket) bucket.push(row);
    else siblingsByKey.set(key, [row]);
  }

  const renderNoteItem = (row: TreeNode, index: number) => {
    const { note } = row;
    const canReorder = noteSort === "custom";
    const sibling = (other: TreeNode | undefined) =>
      canReorder && other?.note.isPinned === note.isPinned
        ? other?.note
        : undefined;
    const key = `${row.depth}:${effectiveParentId(note.id, bookNotes) ?? ""}`;
    const siblings = siblingsByKey.get(key) ?? [];
    const at = siblings.indexOf(row);
    return (
      <NoteItem
        key={note.id}
        view={view.value}
        note={note}
        books={books ?? []}
        previous={sibling(siblings[at - 1])}
        next={sibling(siblings[at + 1])}
        showReorder={canReorder}
        depth={row.depth}
        childCount={row.children.length}
        collapsed={collapsedNotes.includes(note.id)}
        onToggle={() => toggleTree(note.id)}
        reserveToggle={hasTree}
        path={flatFilter ? pathOf(note.id, bookNotes) : []}
        cardSize={resolvedCardSizes.get(note.id) ?? "standard"}
        manualCardSize={cardSizes[note.id]}
        rowMotion={{
          // Enter/exit variants only for sub-page tree expand/collapse — never
          // replay entrance animations during layout/sort/view recalculation.
          animate: treeMotion !== null,
          order:
            treeMotion !== null ? Math.max(0, index - toggledIndex - 1) : 0,
          card: cards,
        }}
      />
    );
  };

  const titleIcon = book ? (
    <BookGlyph icon={book.icon} color={book.color} />
  ) : (
    <NotebookText className="size-4" />
  );

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 items-center gap-1 px-3">
        <Button variant="ghost" size="icon-sm" asChild className="md:hidden">
          <Link to="/" aria-label="Back to books">
            <ChevronLeft />
          </Link>
        </Button>

        <h2 className="min-w-0 flex-1 font-semibold">
          {/* The title collapses the column on 768px and up; on phones it is plain text. */}
          <button
            type="button"
            title="Collapse notes list"
            aria-expanded={true}
            aria-controls="notes-column"
            className="pointer-events-none flex max-w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-events-auto"
            onClick={toggleCollapsed}
          >
            {book && (
              <span ref={glyphRef} className="inline-flex">
                {titleIcon}
              </span>
            )}
            <span ref={titleRef} className="truncate">
              {book?.name ?? "Notes"}
            </span>
          </button>
        </h2>

        {book && (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Notes options"
                  title="Notes options"
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-44">
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <ArrowUpDown /> Sort: {SORT_LABELS[noteSort]}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={noteSort}
                      onValueChange={(value) =>
                        withNotesLayout(() => setNoteSort(value as NoteSort))
                      }
                    >
                      {(Object.keys(SORT_LABELS) as NoteSort[]).map((key) => (
                        <DropdownMenuRadioItem key={key} value={key}>
                          {SORT_LABELS[key]}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    {view.icon} View: {view.label}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={view.value}
                      onValueChange={(value) =>
                        withNotesViewTransition(() =>
                          setNoteView(value as NoteView),
                        )
                      }
                    >
                      {VIEWS.map((v) => (
                        <DropdownMenuRadioItem key={v.value} value={v.value}>
                          {v.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                {view.value === "gallery" && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <Sparkles /> Layout: {GALLERY_MODE_LABELS[galleryMode]}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropdownMenuRadioGroup
                        value={galleryMode}
                        onValueChange={(value) =>
                          withNotesLayout(() =>
                            setGalleryMode(value as GalleryMode),
                          )
                        }
                      >
                        {GALLERY_MODES.map((mode) => (
                          <DropdownMenuRadioItem key={mode} value={mode}>
                            {GALLERY_MODE_LABELS[mode]}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger disabled={tags.length === 0}>
                    <Tag /> Filter by tag
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                    <DropdownMenuRadioGroup
                      value={tagFilter ?? ""}
                      onValueChange={(tag) =>
                        setFilter(tag ? { bookId, tag } : undefined)
                      }
                    >
                      <DropdownMenuRadioItem value="">
                        All notes
                      </DropdownMenuRadioItem>
                      {tags.map((tag) => (
                        <DropdownMenuRadioItem key={tag} value={tag}>
                          #{tag}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <CircleDot /> Filter by status
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-h-80 overflow-y-auto">
                    <DropdownMenuRadioGroup
                      value={statusFilter ?? ""}
                      onValueChange={(status) =>
                        setStatusPick(
                          status
                            ? { bookId, status: status as NoteStatus }
                            : undefined,
                        )
                      }
                    >
                      <DropdownMenuRadioItem value="">
                        All notes
                      </DropdownMenuRadioItem>
                      {NOTE_STATUSES.map((status) => (
                        <DropdownMenuRadioItem key={status} value={status}>
                          <StatusChip status={status} size="sm" />
                        </DropdownMenuRadioItem>
                      ))}
                      {customStatuses.length > 0 && (
                        <>
                          <DropdownMenuSeparator />
                          {customStatuses.map((item) => {
                            const key = customStatusKey(item.id);
                            return (
                              <DropdownMenuRadioItem key={key} value={key}>
                                <StatusChip status={key} size="sm" />
                              </DropdownMenuRadioItem>
                            );
                          })}
                        </>
                      )}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => markdownInput.current?.click()}
                >
                  <FileUp /> Import Markdown…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="New note"
              title={
                bookNotes.length >= MAX_PAGES_PER_BOOK
                  ? BOOK_PAGE_LIMIT_MESSAGE
                  : "New note"
              }
              disabled={bookNotes.length >= MAX_PAGES_PER_BOOK}
              onClick={() => {
                if (bookNotes.length >= MAX_PAGES_PER_BOOK) {
                  toast.error(BOOK_PAGE_LIMIT_MESSAGE);
                  return;
                }
                if (!allowAction("create", CREATE_GAP_MS)) return;
                navigate(`/books/${book.id}/notes/${createNote(uid, book.id)}`);
              }}
            >
              <Plus />
            </Button>
            <input
              ref={markdownInput}
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              multiple
              hidden
              onChange={(event) => {
                // Copy first: clearing the input empties the live FileList.
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (files.length) void importMarkdown(files);
              }}
            />
          </>
        )}
      </header>

      {flatFilter && (
        <div className="flex flex-wrap gap-1.5 px-3 pb-2">
          {tagFilter && (
            <button
              type="button"
              onClick={() => setFilter(undefined)}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs transition-colors duration-(--motion-fast) hover:bg-muted/70"
              aria-label={`Clear tag filter #${tagFilter}`}
            >
              #{tagFilter} <X className="size-3" />
            </button>
          )}
          {statusFilter && (
            <button
              type="button"
              onClick={() => setStatusPick(undefined)}
              className="inline-flex items-center gap-1 rounded-full text-xs transition-opacity duration-(--motion-fast) hover:opacity-80"
              aria-label={`Clear status filter ${statusInfoOf(statusFilter, customStatuses).label}`}
            >
              <StatusChip status={statusFilter} size="sm" />
              <X className="size-3 text-muted-foreground" />
            </button>
          )}
        </div>
      )}

      {book && (
        // View switch (D129): the same choice as Notes options > View, one tap away.
        <div className="flex items-center gap-2 px-3 pb-2">
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            {flatFilter ? "Filtered" : "All notes"} ·{" "}
            <span className="tabular-nums">{visible.length}</span>
          </span>
          {view.value === "gallery" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`Gallery layout: ${GALLERY_MODE_LABELS[galleryMode]}`}
                  title={`Gallery layout: ${GALLERY_MODE_LABELS[galleryMode]}`}
                  className="inline-flex h-8 items-center gap-1 rounded-item bg-muted/70 px-2 text-2xs font-medium text-muted-foreground transition-colors duration-(--motion-fast) outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <Sparkles className="size-3 shrink-0" />
                  <span className="truncate">
                    {GALLERY_MODE_LABELS[galleryMode]}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-40">
                <DropdownMenuRadioGroup
                  value={galleryMode}
                  onValueChange={(value) =>
                    withNotesLayout(() => setGalleryMode(value as GalleryMode))
                  }
                >
                  {GALLERY_MODES.map((mode) => (
                    <DropdownMenuRadioItem key={mode} value={mode}>
                      {GALLERY_MODE_LABELS[mode]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <div
            role="group"
            aria-label="View"
            className="flex items-center gap-0.5 rounded-item bg-muted/70 p-0.5"
          >
            {VIEWS.map((v) => (
              <button
                key={v.value}
                type="button"
                aria-label={v.label}
                aria-pressed={view.value === v.value}
                title={v.label}
                onClick={() =>
                  withNotesViewTransition(() => setNoteView(v.value))
                }
                className={cn(
                  "flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-3.5",
                  view.value === v.value &&
                    "bg-background text-foreground shadow-xs",
                )}
              >
                {v.icon}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        ref={scrollRef}
        data-panel-scroll={bookId ?? ""}
        className="@container flex-1 overflow-y-auto px-3 pb-3 [scrollbar-width:none]"
      >
        {!bookId ? (
          <PanelMessage>
            <span className="grid justify-items-center gap-2">
              Select a book.
              <Link
                to="/"
                className="inline-flex h-10 items-center rounded-md px-4 text-foreground underline underline-offset-4 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 md:hidden"
              >
                Browse books
              </Link>
            </span>
          </PanelMessage>
        ) : books && !book ? (
          <PanelMessage>Book not found.</PanelMessage>
        ) : notes.isPending ? (
          <PanelMessage>
            <Spinner />
          </PanelMessage>
        ) : notes.isError ? (
          <PanelMessage>Could not load notes.</PanelMessage>
        ) : visible.length === 0 ? (
          <PanelMessage>
            {flatFilter ? "No notes match this filter." : "No notes yet."}
          </PanelMessage>
        ) : adaptiveGallery ? (
          <MasonryGallery
            key={bookId}
            rows={rows}
            sizes={resolvedCardSizes}
            innerWidth={scrollInnerWidth}
            listRef={listRef}
            renderItem={renderNoteItem}
          />
        ) : rows.length >= VIRTUALIZE_THRESHOLD ? (
          <VirtualizedNotesList
            key={`${bookId ?? ""}:${view.value}`}
            rows={rows}
            view={view.value}
            innerWidth={scrollInnerWidth}
            scrollRef={scrollRef}
            listRef={listRef}
            renderItem={renderNoteItem}
          />
        ) : (
          <ul
            key={bookId}
            ref={listRef}
            className={cn(
              "grid",
              view.value === "list" && "gap-[calc(0.25rem*var(--density))]",
              view.value === "gallery" &&
                "grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))] gap-3",
              view.value === "grid" &&
                "grid-cols-[repeat(auto-fill,minmax(min(10.5rem,100%),1fr))] gap-3",
            )}
          >
            <AnimatePresence
              initial={false}
              custom={{
                animate: treeMotion !== null,
                order: 0,
                card: cards,
              }}
            >
              {rows.map((row, index) => renderNoteItem(row, index))}
            </AnimatePresence>
          </ul>
        )}
      </div>
      <MessageDialog message={message} onClose={() => setMessage(null)} />
    </div>
  );
}

function readScrollInnerWidth(el: HTMLElement | null): number {
  return el ? Math.max(0, el.clientWidth - 24) : 0;
}

/**
 * True Balanced Masonry using Shortest-Column Placement:
 * Uses `innerWidth` measured by the persistent parent scroll container so the
 * right column count renders on frame 1 with zero 1-column flash and zero
 * mid-cascade remounts.
 */
function MasonryGallery({
  rows,
  sizes,
  innerWidth,
  listRef,
  renderItem,
}: {
  rows: TreeNode[];
  sizes: Map<string, CardSize>;
  innerWidth: number;
  listRef: RefObject<HTMLUListElement | null>;
  renderItem: (row: TreeNode, index: number) => ReactNode;
}) {
  const gap = 12;
  const columns = columnsForWidth("gallery", innerWidth);
  const colWidth =
    columns > 0 && innerWidth > 0
      ? (innerWidth - gap * (columns - 1)) / columns
      : 240;

  const buckets = useMemo(
    () =>
      distributeMasonryColumns(
        rows,
        columns,
        (row) =>
          estimateCardHeight(
            row.note,
            sizes.get(row.note.id) ?? "standard",
            colWidth,
          ),
        gap,
      ),
    [rows, columns, sizes, colWidth],
  );

  return (
    <ul
      ref={listRef}
      style={{
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      }}
      className="grid items-start gap-3"
    >
      {buckets.map((bucket, colIdx) => (
        <div key={colIdx} className="flex min-w-0 flex-col gap-3">
          {bucket.map(({ item, index }) => renderItem(item, index))}
        </div>
      ))}
    </ul>
  );
}

/** Virtualize large books so DOM, image fetches, and 3D fold compositing stay bounded. */
const VIRTUALIZE_THRESHOLD = 40;

function columnsForWidth(view: NoteView, width: number): number {
  if (view === "list" || width <= 0) return 1;
  const minCol = view === "gallery" ? 208 : 168;
  const gap = 12;
  return Math.max(1, Math.floor((width + gap) / (minCol + gap)));
}

function VirtualizedNotesList({
  rows,
  view,
  innerWidth,
  scrollRef,
  listRef,
  renderItem,
}: {
  rows: TreeNode[];
  view: NoteView;
  innerWidth: number;
  scrollRef: RefObject<HTMLDivElement | null>;
  listRef: RefObject<HTMLUListElement | null>;
  renderItem: (row: TreeNode, index: number) => ReactNode;
}) {
  const columns = columnsForWidth(view, innerWidth);

  const gap = view === "list" ? 4 : 12;
  const estimateSize = view === "gallery" ? 220 : view === "grid" ? 168 : 72;
  const rowCount = Math.ceil(rows.length / columns);

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => estimateSize,
    overscan: 4,
    gap,
  });

  const virtualRows = virtualizer.getVirtualItems();

  return (
    <ul
      ref={listRef}
      style={{ height: `${virtualizer.getTotalSize()}px` }}
      className="relative w-full"
    >
      {virtualRows.map((vRow) => {
        const start = vRow.index * columns;
        const slice = rows.slice(start, start + columns);
        return (
          <div
            key={vRow.key}
            data-index={vRow.index}
            ref={virtualizer.measureElement}
            style={{
              transform: `translateY(${vRow.start}px)`,
              gridTemplateColumns:
                columns > 1 ? `repeat(${columns}, minmax(0, 1fr))` : undefined,
              gap: columns > 1 ? `${gap}px` : undefined,
            }}
            className="absolute top-0 left-0 grid w-full"
          >
            {slice.map((row, offset) => renderItem(row, start + offset))}
          </div>
        );
      })}
    </ul>
  );
}

function PanelMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
