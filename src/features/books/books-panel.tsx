import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { bookDragId, type DragData } from "@/app/dnd-ids";
import { Spinner } from "@/components/spinner";
import { NavLink, useMatch, useNavigate } from "react-router";
import { LayoutGroup } from "motion/react";
import { DURATION, EASE_CALM_CSS } from "@/lib/motion";
import { ActiveIndicator as SharedIndicator } from "@/components/active-indicator";
import { cancelBooksFlip, useBooksFlip, withBooksLayout } from "./book-layout";
import { useRouteIds } from "@/app/use-route-ids";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Images,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
} from "lucide-react";
import { reportWriteError } from "@/lib/firestore-error";
import { bookPath } from "@/lib/routes";
import { AppContextMenu } from "@/components/app-context-menu";
import { contextKit, dropdownKit, type MenuKit } from "@/components/menu-kit";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { allowAction, TOGGLE_GAP_MS } from "@/lib/action-gate";
import { cn } from "@/lib/utils";
import { PanelRail } from "@/components/panel-rail";
import { APP_VERSION, APP_VERSION_TITLE } from "@/lib/app-version";
import { shortcut } from "@/lib/shortcuts";
import { useAuth, useUid } from "@/features/auth/auth-context";
import { DataMenu } from "@/features/data/data-menu";
import { openImages } from "@/features/images/images-request";
import { useAllNotes } from "@/features/notes/api";
import { RecentPagesMenu } from "@/features/notes/recent-pages-menu";
import { WorkspaceAppearancePopover } from "@/features/settings/workspace-appearance-popover";
import { useUiStore } from "@/stores/ui-store";
import {
  createBook,
  deleteBook,
  swapBookOrder,
  updateBook,
  useBooks,
} from "./api";
import { BookDialog } from "./book-dialog";
import { BookGlyph } from "./book-glyph";
import type { Book } from "./types";

const isDesktop = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(min-width: 768px)").matches;

/**
 * On desktop/tablet, clicking the already-active Book, Starred, or Trash row
 * toggles the second panel without navigating away from the open note;
 * clicking an inactive row switches to it and ensures the second panel opens.
 */
function handleLibraryNavClick(event: MouseEvent, isActive: boolean) {
  if (!isDesktop()) return;
  if (isActive) {
    event.preventDefault();
    useUiStore.getState().toggleNotesPanel();
  } else {
    useUiStore.getState().setNotesPanelOpen(true);
  }
}

export function BooksPanel() {
  const uid = useUid();
  const navigate = useNavigate();
  const isTrash = Boolean(useMatch("/trash"));
  const { data: books, isPending, isError } = useBooks();
  const bookListRef = useRef<HTMLUListElement>(null);
  useBooksFlip(bookListRef, books?.map((book) => book.id).join(",") ?? "");
  const [createOpen, setCreateOpen] = useState(false);
  const setSearchOpen = useUiStore((state) => state.setSearchOpen);
  const collapsed = !useUiStore((state) => state.booksSidebarOpen);
  const toggleCollapsed = useUiStore((state) => state.toggleBooksSidebar);
  const openNotesPanel = () => useUiStore.getState().setNotesPanelOpen(true);
  // Note count per book (D29): counted from the live list of notes outside Trash.
  const { data: allNotes } = useAllNotes();
  const noteCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of allNotes ?? []) {
      counts.set(note.bookId, (counts.get(note.bookId) ?? 0) + 1);
    }
    return counts;
  }, [allNotes]);
  // Starred (D88): notes outside Trash with a star, from every book.
  const starredCount = allNotes?.filter((note) => note.isStarred).length;

  const handleCreate = (input: Parameters<typeof createBook>[1]) => {
    const order = Math.max(0, ...(books ?? []).map((b) => b.order)) + 1;
    const taken = new Set(
      (books ?? [])
        .map((b) => b.publicId)
        .filter((id): id is string => Boolean(id)),
    );
    openNotesPanel();
    navigate(`/books/${createBook(uid, input, order, taken)}`);
  };

  const logo = (
    <img
      src="/Kawaii Gold Slime with Embossed N-64x64.png"
      alt=""
      width={64}
      height={64}
      className="size-5"
      unselectable="on"
    />
  );

  return (
    <>
      {collapsed && (
        <PanelRail
          label="Expand Library"
          hint={`Expand Library · ${APP_VERSION}`}
          controls="books-sidebar"
          onExpand={toggleCollapsed}
          className="bg-sidebar text-sidebar-foreground md:bg-transparent"
          after={
            <BookRailLinks
              books={books ?? []}
              noteCounts={noteCounts}
              starredCount={starredCount ?? 0}
            />
          }
        >
          {logo}
        </PanelRail>
      )}
      <div
        className={cn(
          // Fades in again when the column expands (D84).
          "motion-fade flex h-full flex-col bg-sidebar text-sidebar-foreground md:bg-transparent",
          // Collapsed (D44): the rail above replaces the panel on 768px and up; phones keep the panel.
          collapsed && "md:hidden",
        )}
      >
        <header className="flex h-14 items-center gap-2 px-3">
          <h2 className="min-w-0 flex-1 font-semibold">
            {/* The title collapses the column on 768px and up; on phones it is plain text. */}
            <button
              type="button"
              title="Collapse Library"
              aria-expanded={true}
              aria-controls="books-sidebar"
              className="pointer-events-none flex max-w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors duration-(--motion-fast) outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-events-auto"
              onClick={toggleCollapsed}
            >
              {logo}
              <span className="truncate">Minotely</span>
            </button>
          </h2>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="New book"
            title="New book"
            onClick={() => setCreateOpen(true)}
          >
            <Plus />
          </Button>
        </header>

        {/* Search bar (D129): opens the same search as Mod+K. */}
        <div className="px-3 pb-3">
          <button
            type="button"
            aria-keyshortcuts={shortcut("Mod+K").aria}
            onClick={() => setSearchOpen(true)}
            className="flex h-8 w-full items-center gap-2 rounded-item bg-sidebar-accent/70 px-2.5 text-sm text-muted-foreground transition-colors duration-(--motion-fast) outline-none hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Search className="size-3.5 shrink-0" aria-hidden />
            <span className="flex-1 text-left">Search</span>
            <kbd className="rounded-sm bg-background/80 px-1.5 font-sans text-2xs text-muted-foreground shadow-xs">
              {shortcut("Mod+K").label}
            </kbd>
          </button>
        </div>

        <LayoutGroup id="library-list">
          <nav className="flex-1 overflow-y-auto px-3 pb-2" aria-label="Books">
            <SectionLabel>Library</SectionLabel>
            <StarredLink count={starredCount} />
            {isPending ? (
              <PanelMessage>
                <Spinner />
              </PanelMessage>
            ) : isError ? (
              <PanelMessage>Could not load books.</PanelMessage>
            ) : books.length === 0 ? (
              <PanelMessage>No books yet.</PanelMessage>
            ) : (
              <ul ref={bookListRef} className="grid gap-0.5">
                {books.map((book, index) => (
                  <BookItem
                    key={book.id}
                    book={book}
                    previous={books[index - 1]}
                    next={books[index + 1]}
                    noteCount={
                      allNotes ? (noteCounts.get(book.id) ?? 0) : undefined
                    }
                  />
                ))}
              </ul>
            )}
          </nav>

          <div
            className="space-y-0.5 px-3 pb-2"
            role="group"
            aria-label="Utilities"
          >
            <RecentPagesMenu />
            <button
              type="button"
              onClick={openImages}
              className="flex h-(--row-h) w-full items-center gap-2 rounded-item px-2 text-left text-sm text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-sidebar-accent hover:text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <Images className="size-4 shrink-0" aria-hidden />
              <span className="truncate">Images</span>
            </button>
            <NavLink
              to="/trash"
              onClick={(event) => handleLibraryNavClick(event, isTrash)}
              className={({ isActive }) =>
                cn(
                  "relative isolate flex h-(--row-h) items-center gap-2 rounded-item px-2 text-sm text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-sidebar-accent hover:text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  isActive && "font-medium text-sidebar-foreground",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <ActiveIndicator id="book-active" />}
                  <span
                    data-active-book-glyph={isActive ? "true" : undefined}
                    className="inline-flex shrink-0"
                  >
                    <Trash2 className="size-4" />
                  </span>
                  Trash
                </>
              )}
            </NavLink>
            {/* Which deploy is running (D54). */}
            <div
              className="truncate px-2 pt-1 text-2xs text-muted-foreground/70 select-none"
              title={APP_VERSION_TITLE}
            >
              {APP_VERSION}
            </div>
          </div>
        </LayoutGroup>

        <PanelFooter />

        <BookDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          onSubmit={handleCreate}
        />
      </div>
    </>
  );
}

const railLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "relative isolate flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) outline-none hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
    isActive && "text-sidebar-foreground",
  );

/** The selected book's highlight; `id` keeps the full list and the rail apart. */
function ActiveIndicator({ id }: { id: string }) {
  return (
    <SharedIndicator
      layoutId={id}
      className="absolute inset-0 -z-10 rounded-item bg-brand-soft"
    />
  );
}

/**
 * Collapsed Library (D44): one icon per book, in Library order, then Trash
 * and the Data and security menu (the footer's gear).
 * A click opens the book without expanding the column; hovering shows its name.
 */
function BookRailLinks({
  books,
  noteCounts,
  starredCount,
}: {
  books: Book[];
  noteCounts: Map<string, number>;
  starredCount: number;
}) {
  const { bookId: activeBookId } = useRouteIds();
  const isStarred = Boolean(useMatch("/starred"));
  const isTrash = Boolean(useMatch("/trash"));
  return (
    <LayoutGroup id="library-rail">
      <nav
        aria-label="Books"
        className="flex min-h-0 w-full flex-1 flex-col items-center gap-0.5 overflow-y-auto pb-2"
      >
        <NavLink
          to="/starred"
          title="Starred"
          aria-label={`Starred, ${starredCount} ${starredCount === 1 ? "note" : "notes"}`}
          onClick={(event) => handleLibraryNavClick(event, isStarred)}
          className={railLinkClass}
        >
          {({ isActive }) => (
            <>
              {isActive && <ActiveIndicator id="book-rail-active" />}
              <span
                data-active-book-glyph={isActive ? "true" : undefined}
                className="inline-flex shrink-0"
              >
                <StarGlyph />
              </span>
            </>
          )}
        </NavLink>
        {books.map((book) => {
          const name = book.name.trim() || "Untitled";
          const count = noteCounts.get(book.id) ?? 0;
          return (
            <NavLink
              key={book.id}
              to={bookPath(book)}
              title={name}
              aria-label={`${name}, ${count} ${count === 1 ? "note" : "notes"}`}
              onClick={(event) =>
                handleLibraryNavClick(event, activeBookId === book.id)
              }
              className={railLinkClass}
            >
              {({ isActive }) => (
                <>
                  {isActive && <ActiveIndicator id="book-rail-active" />}
                  <span
                    data-active-book-glyph={isActive ? "true" : undefined}
                    className="inline-flex shrink-0"
                  >
                    <BookGlyph icon={book.icon} color={book.color} />
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
      <div className="shrink-0 space-y-0.5 pb-2">
        <RecentPagesMenu compact side="right" />
        <button
          type="button"
          title="Images"
          aria-label="Images"
          onClick={openImages}
          className={railLinkClass({ isActive: false })}
        >
          <Images className="size-4" aria-hidden />
        </button>
        <NavLink
          to="/trash"
          title="Trash"
          aria-label="Trash"
          onClick={(event) => handleLibraryNavClick(event, isTrash)}
          className={railLinkClass}
        >
          {({ isActive }) => (
            <>
              {isActive && <ActiveIndicator id="book-rail-active" />}
              <span
                data-active-book-glyph={isActive ? "true" : undefined}
                className="inline-flex shrink-0"
              >
                <Trash2 className="size-4" />
              </span>
            </>
          )}
        </NavLink>
        <div className="mt-1.5 flex flex-col items-center gap-0.5 border-t border-sidebar-border/60 pt-1.5">
          <WorkspaceAppearancePopover side="right" align="end" />
          <DataMenu side="right" align="end" />
          <ProfileMenu compact side="right" align="end" />
        </div>
      </div>
    </LayoutGroup>
  );
}

/** The Starred star (D88): yellow and filled, like the star before a note's title. */
function StarGlyph() {
  return (
    <Star
      className="size-4 shrink-0 fill-amber-400 text-amber-400"
      aria-hidden
    />
  );
}

/**
 * Starred (D88): a shortcut above the books to every starred note, not a book;
 * it cannot be edited, moved or dropped on.
 */
function StarredLink({ count }: { count: number | undefined }) {
  const isStarred = Boolean(useMatch("/starred"));
  return (
    <NavLink
      to="/starred"
      onClick={(event) => handleLibraryNavClick(event, isStarred)}
      className={({ isActive }) =>
        cn(
          "relative isolate mb-0.5 flex h-(--row-h) items-center gap-2 rounded-item px-2 pr-9 text-sm transition-colors duration-(--motion-fast) outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/50",
          isActive && "font-medium",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <ActiveIndicator id="book-active" />}
          <span
            data-active-book-glyph={isActive ? "true" : undefined}
            className="inline-flex shrink-0"
          >
            <StarGlyph />
          </span>
          <span className="truncate">Starred</span>
          {count !== undefined && (
            <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
              <span aria-hidden>{count}</span>
              <span className="sr-only">
                , {count} {count === 1 ? "note" : "notes"}
              </span>
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

type BookItemProps = {
  book: Book;
  previous: Book | undefined;
  next: Book | undefined;
  /** Undefined while notes are loading. */
  noteCount: number | undefined;
};

function BookItem({ book, previous, next, noteCount }: BookItemProps) {
  const uid = useUid();
  const navigate = useNavigate();
  const { bookId: activeBookId } = useRouteIds();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const {
    setNodeRef,
    listeners,
    transform,
    transition,
    isDragging,
    isOver,
    active,
  } = useSortable({
    id: bookDragId(book.id),
    data: { type: "book", book } satisfies DragData,
    // Other books make room with the motion system's calm curve (D84).
    transition: { duration: DURATION.slow * 1000, easing: EASE_CALM_CSS },
  });
  useEffect(() => {
    if (isDragging) cancelBooksFlip();
  }, [isDragging]);
  const noteOver =
    isOver && (active?.data.current as DragData | undefined)?.type === "note";

  const handleDelete = () => {
    if (activeBookId === book.id) navigate("/");
    deleteBook(uid, book.id).catch((error: unknown) =>
      reportWriteError("Delete book", error),
    );
  };

  // Same items in the ⋯ menu and the right-click menu (M5.9).
  const menuItems = (k: MenuKit) => (
    <>
      <k.Item onSelect={() => setEditOpen(true)}>
        <Pencil /> Edit
      </k.Item>
      <k.Item
        disabled={!previous}
        onSelect={() =>
          previous &&
          allowAction("reorder", TOGGLE_GAP_MS) &&
          withBooksLayout(
            () =>
              void swapBookOrder(uid, book, previous).catch((error: unknown) =>
                reportWriteError("Reorder book", error),
              ),
          )
        }
      >
        <ArrowUp /> Move up
      </k.Item>
      <k.Item
        disabled={!next}
        onSelect={() =>
          next &&
          allowAction("reorder", TOGGLE_GAP_MS) &&
          withBooksLayout(
            () =>
              void swapBookOrder(uid, book, next, "down").catch(
                (error: unknown) => reportWriteError("Reorder book", error),
              ),
          )
        }
      >
        <ArrowDown /> Move down
      </k.Item>
      <k.Separator />
      <k.Item variant="destructive" onSelect={() => setDeleteOpen(true)}>
        <Trash2 /> Delete
      </k.Item>
    </>
  );

  return (
    <AppContextMenu
      label={`Actions for ${book.name}`}
      menu={menuItems(contextKit)}
    >
      <li
        ref={setNodeRef}
        // Glides to its new place after Move up / Move down (D84).
        data-book-row={book.id}
        style={{
          transform: CSS.Translate.toString(transform),
          transition,
        }}
        className={cn(
          "group relative rounded-item",
          isDragging && "opacity-40",
          noteOver && "ring-2 ring-primary/60",
        )}
      >
        <NavLink
          to={bookPath(book)}
          onClick={(event) =>
            handleLibraryNavClick(event, activeBookId === book.id)
          }
          // Drag from the row; keyboard and screen-reader users reorder from the ⋯ menu.
          {...listeners}
          className={({ isActive }) =>
            cn(
              "relative isolate flex h-(--row-h) touch-manipulation items-center select-none [-webkit-touch-callout:none] gap-2 rounded-item px-2 pr-9 text-sm transition-colors duration-(--motion-fast) hover:bg-sidebar-accent outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              isActive && "font-medium",
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && <ActiveIndicator id="book-active" />}
              <span
                data-active-book-glyph={isActive ? "true" : undefined}
                className="inline-flex shrink-0"
              >
                <BookGlyph icon={book.icon} color={book.color} />
              </span>
              <span className="truncate">{book.name}</span>
              {noteCount !== undefined && (
                <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
                  <span aria-hidden>{noteCount}</span>
                  <span className="sr-only">
                    , {noteCount} {noteCount === 1 ? "note" : "notes"}
                  </span>
                </span>
              )}
            </>
          )}
        </NavLink>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Actions for ${book.name}`}
              className="absolute top-1/2 right-1.5 -translate-y-1/2 opacity-100 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:hover)]:opacity-0"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-44">
            {menuItems(dropdownKit)}
          </DropdownMenuContent>
        </DropdownMenu>

        <BookDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          book={book}
          onSubmit={(input) =>
            updateBook(uid, book.id, input).catch((error: unknown) =>
              reportWriteError("Update book", error),
            )
          }
        />

        <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete “{book.name}”?</AlertDialogTitle>
              <AlertDialogDescription>
                The book is removed and its notes move to Trash.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={handleDelete}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </li>
    </AppContextMenu>
  );
}

function PanelFooter() {
  return (
    <footer className="border-t border-sidebar-border/60 px-2.5 py-2">
      <div className="flex items-center gap-1 rounded-xl bg-sidebar-accent/45 p-1">
        <ProfileMenu side="top" align="start" />
        <div className="flex shrink-0 items-center gap-0.5">
          <WorkspaceAppearancePopover side="top" align="end" />
          <DataMenu side="top" align="end" />
        </div>
      </div>
    </footer>
  );
}

/** Account profile menu: user details, app version (D54), and Sign out. */
function ProfileMenu({
  compact = false,
  side = "top",
  align = "start",
}: {
  compact?: boolean;
  side?: "top" | "right";
  align?: "start" | "end";
}) {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const displayName = user?.displayName?.trim() || null;
  const primaryLabel = displayName ?? user?.email ?? "Account";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {compact ? (
          <button
            type="button"
            aria-label={`Account: ${primaryLabel}`}
            title={primaryLabel}
            className={cn(
              "mt-0.5 flex size-8 items-center justify-center rounded-full transition-colors duration-(--motion-fast) outline-none hover:ring-2 hover:ring-brand/35 focus-visible:ring-2 focus-visible:ring-ring",
              open && "ring-2 ring-brand/50",
            )}
          >
            <Avatar photoURL={user?.photoURL} name={primaryLabel} />
          </button>
        ) : (
          <button
            type="button"
            aria-label={`Account: ${primaryLabel}`}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors duration-(--motion-fast) outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/50",
              open && "bg-sidebar-accent",
            )}
          >
            <Avatar photoURL={user?.photoURL} name={primaryLabel} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-sidebar-foreground">
                {primaryLabel}
              </span>
              {displayName && user?.email && (
                <span className="block truncate text-[10px] text-muted-foreground">
                  {user.email}
                </span>
              )}
            </span>
            <ChevronsUpDown
              className="size-3.5 shrink-0 text-muted-foreground/70"
              aria-hidden
            />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align={align}
        side={side}
        sideOffset={side === "right" ? 10 : 8}
        collisionPadding={12}
        className="w-64 max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl p-0 shadow-lg ring-1 ring-border/80"
      >
        <div className="flex items-center gap-2.5 border-b border-border/60 px-3.5 py-3">
          <Avatar photoURL={user?.photoURL} name={primaryLabel} size="md" />
          <div className="min-w-0 flex-1">
            {displayName && (
              <div className="truncate text-xs font-semibold text-foreground">
                {displayName}
              </div>
            )}
            <div className="truncate text-[11px] text-muted-foreground">
              {user?.email}
            </div>
          </div>
        </div>

        <div className="p-1.5">
          {/* Which deploy is running (D54). */}
          <div
            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] text-muted-foreground"
            title={APP_VERSION_TITLE}
          >
            <span className="flex items-center gap-2">
              <Tag className="size-3.5" aria-hidden />
              Version
            </span>
            <span className="font-mono text-[10px] text-muted-foreground/90">
              {APP_VERSION}
            </span>
          </div>

          <div className="my-1 border-t border-border/60" />

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              void signOut();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-destructive transition-colors duration-(--motion-fast) hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut className="size-3.5" aria-hidden />
            Sign out
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Profile picture from the Google account, or its first letter (D129). */
function Avatar({
  photoURL,
  name,
  size = "sm",
}: {
  photoURL: string | null | undefined;
  name: string | null | undefined;
  size?: "sm" | "md";
}) {
  const [failed, setFailed] = useState(false);
  const dim = size === "md" ? "size-9" : "size-7";
  if (photoURL && !failed) {
    return (
      <img
        src={photoURL}
        alt=""
        referrerPolicy="no-referrer"
        className={cn(dim, "shrink-0 rounded-full")}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        dim,
        "flex shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-medium text-foreground uppercase",
      )}
    >
      {name?.trim().charAt(0) ?? "?"}
    </span>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <h3 className="px-2 pt-1 pb-1.5 text-3xs font-medium tracking-wider text-muted-foreground uppercase">
      {children}
    </h3>
  );
}

function PanelMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
