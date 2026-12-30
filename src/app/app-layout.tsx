import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Navigate } from "react-router";
import { MotionConfig } from "motion/react";
import { BASE_DURATION, EASE_CALM, SPEED_FACTOR } from "@/lib/motion";
import { PANEL_RAIL_WIDTH } from "@/components/panel-rail";
import { Spinner } from "@/components/spinner";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { useMediaQuery, useViewportWidth } from "@/lib/use-media-query";
import {
  FOCUS_MODE_KEYS,
  isSaveShortcut,
  shortcut,
  shortcutKey,
} from "@/lib/shortcuts";
import { Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BooksPanel } from "@/features/books/books-panel";
import { NotesPanel } from "@/features/notes/notes-panel";
import { SearchDialog } from "@/features/search/search-dialog";
import { useUiStore } from "@/stores/ui-store";
import { TAG_SEARCH_EVENT } from "@/features/notes/tags";
import { VaultDialogHost } from "@/features/vault/vault-dialog";
import { ImagesDialogHost } from "@/features/images/images-host";
import { SharedNotesDialogHost } from "@/features/share/shared-notes-host";
import { BackupDialogHost } from "@/features/data/backup-host";
import {
  useReferenceStore,
  type ReferenceMode,
} from "@/features/reference/reference-store";
import { SuggestionDataHost } from "@/features/editor/suggestion-data-host";
import { BottomNav } from "./bottom-nav";
import { LibraryDnd } from "./library-dnd";
import { fitWidths, LIBRARY_WIDTH, NOTES_WIDTH } from "./panel-sizes";
import { ResizeHandle } from "./resize-handle";
import { useBookPanelFold } from "./book-panel-fold";
import { AdaptiveTheme } from "./adaptive-theme";
import { useFluidWorkspace } from "./fluid-workspace";
import { useRouteIds } from "./use-route-ids";
import { useLastOpened } from "./use-last-opened";
import { useCanonicalUrl } from "./use-canonical-url";
import { useUid } from "@/features/auth/auth-context";

// Heavy / secondary views load on demand so slow networks paint the main workspace first.
const EditorPanel = lazy(() =>
  import("@/features/editor/editor-panel").then((m) => ({
    default: m.EditorPanel,
  })),
);
const ReferenceView = lazy(() =>
  import("@/features/reference/reference-view").then((m) => ({
    default: m.ReferenceView,
  })),
);
const TrashPanel = lazy(() =>
  import("@/features/trash/trash-panel").then((m) => ({
    default: m.TrashPanel,
  })),
);
const StarredPanel = lazy(() =>
  import("@/features/notes/starred-panel").then((m) => ({
    default: m.StarredPanel,
  })),
);
const SettingsPanel = lazy(() =>
  import("@/features/settings/settings-panel").then((m) => ({
    default: m.SettingsPanel,
  })),
);
const GuideButton = lazy(() =>
  import("@/features/guide/guide-button").then((m) => ({
    default: m.GuideButton,
  })),
);
const GuideDockedPanel = lazy(() =>
  import("@/features/guide/guide-button").then((m) => ({
    default: m.GuideDockedPanel,
  })),
);

/** How deep each phone screen is; Settings sits beside them and fades (D84). */
const SCREEN_DEPTH = {
  books: 0,
  notes: 1,
  editor: 2,
  settings: null,
} as const;

/**
 * Desktop (lg+): Books / Notes / Editor columns.
 * Tablet (md): the same; Books folds to a rail while a note is open.
 * Both side columns collapse to a narrow rail from their header title (D44).
 * Mobile: one screen at a time, chosen by the route.
 */
export function AppLayout() {
  const uid = useUid();
  // Drafts of notes closed while offline sync on reconnect and at start (D12).
  useEffect(() => {
    const syncDrafts = () =>
      void import("@/features/editor/draft-sync")
        .then((m) => m.syncClosedDrafts(uid))
        .catch((error: unknown) => console.error("Draft sync failed", error));
    syncDrafts();
    window.addEventListener("online", syncDrafts);
    return () => window.removeEventListener("online", syncDrafts);
  }, [uid]);
  const { bookId, noteId, isTrash, isStarred, isNotesHome, isSettings } =
    useRouteIds();
  const mobileScreen: keyof typeof SCREEN_DEPTH = isSettings
    ? "settings"
    : noteId
      ? "editor"
      : bookId || isTrash || isStarred || isNotesHome
        ? "notes"
        : "books";
  // Bottom menu on phones, except while writing (D30).
  const showBottomNav = mobileScreen !== "editor";
  const isMobile = useMediaQuery("(max-width: 767.98px)");

  // Quick Reference View (D99): Split Right falls back to Split Bottom on narrow screens;
  // unpinned reference closes automatically when switching notes.
  const refNoteId = useReferenceStore((s) => s.noteId);
  const refMode = useReferenceStore((s) => s.mode);
  const refPinned = useReferenceStore((s) => s.pinned);
  const closeReference = useReferenceStore((s) => s.closeReference);
  const effectiveRefMode: ReferenceMode =
    isMobile && refMode === "split-right" ? "split-bottom" : refMode;
  const prevRouteNoteId = useRef(noteId);
  useEffect(() => {
    if (prevRouteNoteId.current !== noteId) {
      prevRouteNoteId.current = noteId;
      if (!refPinned && refNoteId) closeReference();
    }
  }, [noteId, refPinned, refNoteId, closeReference]);
  // Phones (D84): a deeper screen slides in from the end, going back from the
  // start, Settings fades. Not on first paint. Only the screen being shown
  // animates; the others stay mounted and hidden, so the editor keeps its state.
  const [screenMotion, setScreenMotion] = useState<{
    screen: keyof typeof SCREEN_DEPTH;
    className: string;
  }>({
    screen: mobileScreen,
    className: "",
  });
  if (screenMotion.screen !== mobileScreen) {
    if (isMobile) {
      const from = SCREEN_DEPTH[screenMotion.screen];
      const to = SCREEN_DEPTH[mobileScreen];
      setScreenMotion({
        screen: mobileScreen,
        className:
          from === null || to === null || from === to
            ? "motion-fade"
            : to > from
              ? "motion-slide-forward"
              : "motion-slide-back",
      });
    } else {
      setScreenMotion({ screen: mobileScreen, className: "" });
    }
  } else if (!isMobile && screenMotion.className !== "") {
    setScreenMotion({ screen: mobileScreen, className: "" });
  }
  const screenClass = (screen: typeof mobileScreen) =>
    isMobile && screen === mobileScreen ? screenMotion.className : "";
  const setLastBookId = useUiStore((state) => state.setLastBookId);
  useEffect(() => {
    if (bookId) setLastBookId(bookId);
  }, [bookId, setLastBookId]);
  useLastOpened(bookId, noteId);
  useCanonicalUrl();

  // A file dropped where nothing accepts it must not open in the browser and
  // leave the app; the editor takes image files itself (D76).
  useEffect(() => {
    const refuse = (event: DragEvent) => {
      if (
        event.defaultPrevented ||
        !event.dataTransfer?.types.includes("Files")
      )
        return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", refuse);
    window.addEventListener("drop", refuse);
    return () => {
      window.removeEventListener("dragover", refuse);
      window.removeEventListener("drop", refuse);
    };
  }, []);

  const booksSidebarOpen = useUiStore((state) => state.booksSidebarOpen);
  const guideDocked = useUiStore(
    (state) => state.guideOpen && state.guideMode === "docked",
  );
  // Focus mode (D129): only the page, from 768px; phones already show one screen.
  const focusModeOn = useUiStore((state) => state.focusMode);
  const setFocusMode = useUiStore((state) => state.setFocusMode);
  const focusMode = focusModeOn && !isMobile && Boolean(noteId);
  // Fluid Workspace (D130): panels to the right glide when columns change.
  const libraryRef = useRef<HTMLElement>(null);
  const notesRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  useFluidWorkspace([notesRef, mainRef], !isMobile);
  // UI density (D129): one CSS multiplier on <html>.
  const density = useUiStore((state) => state.density);
  useEffect(() => {
    document.documentElement.dataset.density = density;
  }, [density]);
  // Motion settings (D130): data attributes on <html> that motion.css and
  // src/lib/motion.ts read; index.html sets them before first paint.
  const motionPresetSetting = useUiStore((state) => state.motionPreset);
  const motionSpeed = useUiStore((state) => state.motionSpeed);
  const pageTransitionSetting = useUiStore((state) => state.pageTransition);
  const bookTransitionSetting = useUiStore((state) => state.bookTransition);
  useEffect(() => {
    const data = document.documentElement.dataset;
    data.motion = motionPresetSetting;
    data.motionSpeed = motionSpeed;
    data.pageTransition = pageTransitionSetting;
    data.bookTransition = bookTransitionSetting;
  }, [
    motionPresetSetting,
    motionSpeed,
    pageTransitionSetting,
    bookTransitionSetting,
  ]);
  const setSearchOpen = useUiStore((state) => state.setSearchOpen);
  const openSearch = useUiStore((state) => state.openSearch);
  // A clicked `#tag` in a page opens search for it (D121).
  useEffect(() => {
    const onTag = (event: Event) => {
      const tag = (event as CustomEvent<unknown>).detail;
      if (typeof tag === "string" && tag) openSearch(`#${tag} `);
    };
    window.addEventListener(TAG_SEARCH_EVENT, onTag);
    return () => window.removeEventListener(TAG_SEARCH_EVENT, onTag);
  }, [openSearch]);
  const isTablet = useMediaQuery(
    "(min-width: 768px) and (max-width: 1023.98px)",
  );
  // Collapsed columns: Library folds to a rail; Notes hides completely on 768px and up.
  const libraryCollapsed = !booksSidebarOpen;
  const notesCollapsed = !useUiStore((state) => state.notesPanelOpen);
  const setBooksSidebarOpen = useUiStore((state) => state.setBooksSidebarOpen);
  const { closing: notesClosing, closingStyle: notesClosingStyle } =
    useBookPanelFold({
      panelRef: notesRef,
      libraryRef,
      open: !notesCollapsed,
      enabled: !isMobile && !focusMode,
    });

  // Resizable columns (M5.4, D25): saved widths, fitted so the editor keeps its minimum.
  const libraryWidth = useUiStore((state) => state.libraryWidth);
  const notesWidth = useUiStore((state) => state.notesWidth);
  const setLibraryWidth = useUiStore((state) => state.setLibraryWidth);
  const setNotesWidth = useUiStore((state) => state.setNotesWidth);
  const viewport = useViewportWidth();
  const widths = fitWidths(
    libraryWidth,
    notesWidth,
    // Canvas padding and gaps between the floating panels (D129).
    viewport >= 768 ? viewport - 32 : viewport,
    !libraryCollapsed,
    !notesCollapsed,
    PANEL_RAIL_WIDTH,
  );
  const [resizing, setResizing] = useState(false);

  // Tablet: fold Books to its rail while a note is open, expand it again when no note is open; the header
  // title and the rail still toggle it in between.
  useEffect(() => {
    if (isTablet) setBooksSidebarOpen(!noteId);
  }, [isTablet, noteId, setBooksSidebarOpen]);

  // Cmd/Ctrl+K opens search (inside the editor it is the link shortcut, D27). Cmd/Ctrl+S never opens the browser's "Save page" (the open note saves itself).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSaveShortcut(event)) event.preventDefault();
      if (
        (event.metaKey || event.ctrlKey) &&
        shortcutKey(event) === "k" &&
        !event.defaultPrevented
      ) {
        event.preventDefault();
        setSearchOpen(true);
      }
      // Focus mode on and off (D129).
      if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        !event.altKey &&
        shortcutKey(event) === "f"
      ) {
        event.preventDefault();
        const ui = useUiStore.getState();
        ui.setFocusMode(!ui.focusMode);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setSearchOpen]);

  // Settings is a phone screen; larger screens keep it in the sidebar and menus (D30).
  if (isSettings && !isMobile) return <Navigate to="/" replace />;

  return (
    // Motion system (D84): one calm default for every Motion animation; reduced
    // motion turns movement off and keeps fades.
    <MotionConfig
      // The Disabled preset (D130) turns movement off like reduced motion.
      reducedMotion={motionPresetSetting === "disabled" ? "always" : "user"}
      transition={{
        duration: BASE_DURATION.base * SPEED_FACTOR[motionSpeed],
        ease: EASE_CALM,
      }}
    >
      <div
        className={cn(
          // Soft modular workspace (D129): panels float as rounded surfaces on the canvas from 768px.
          "relative flex h-dvh overflow-hidden md:gap-2 md:bg-canvas md:p-2",
          showBottomNav && "pb-14 md:pb-0",
          resizing && "cursor-col-resize select-none",
        )}
        style={
          {
            "--library-w": `${widths.library}px`,
            "--notes-w": `${widths.notes}px`,
          } as CSSProperties
        }
      >
        <h1 className="sr-only">Minotely</h1>
        <AdaptiveTheme />
        <a
          href="#editor"
          className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm shadow focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to editor
        </a>
        <LibraryDnd>
          <aside
            ref={libraryRef}
            id="books-sidebar"
            aria-label="Library"
            className={cn(
              "w-full flex-col overflow-hidden md:relative md:z-20 md:flex md:shrink-0 md:rounded-panel md:bg-surface md:shadow-panel",
              mobileScreen === "books" ? "flex" : "hidden",
              screenClass("books"),
              libraryCollapsed ? "md:w-12" : "md:w-(--library-w)",
              focusMode && "md:hidden",
            )}
          >
            <div
              className={cn(
                "h-full w-full",
                libraryCollapsed ? "md:w-12" : "md:w-(--library-w)",
              )}
            >
              <BooksPanel />
            </div>
          </aside>
          {!libraryCollapsed && !focusMode && (
            <ResizeHandle
              label="Resize Library"
              controls="books-sidebar"
              value={widths.library}
              min={LIBRARY_WIDTH.min}
              max={LIBRARY_WIDTH.max}
              defaultValue={LIBRARY_WIDTH.default}
              onChange={setLibraryWidth}
              onResizingChange={setResizing}
            />
          )}

          <section
            ref={notesRef}
            id="notes-column"
            aria-label={isTrash ? "Trash" : isStarred ? "Starred" : "Notes"}
            aria-hidden={notesClosing || undefined}
            style={notesClosingStyle}
            className={cn(
              "w-full flex-col overflow-hidden md:flex md:shrink-0 md:rounded-panel md:bg-surface md:shadow-panel",
              mobileScreen === "notes" ? "flex" : "hidden",
              screenClass("notes"),
              !notesClosing && "md:w-(--notes-w)",
              notesClosing &&
                "md:pointer-events-none md:absolute md:top-2 md:bottom-2 md:z-0",
              ((notesCollapsed && !notesClosing) || focusMode) && "md:hidden",
            )}
          >
            <div
              className={cn(
                "h-full w-full",
                !notesClosing && "md:w-(--notes-w)",
              )}
            >
              {isTrash ? (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-muted-foreground">
                      <Spinner />
                    </div>
                  }
                >
                  <TrashPanel />
                </Suspense>
              ) : isStarred ? (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-muted-foreground">
                      <Spinner />
                    </div>
                  }
                >
                  <StarredPanel />
                </Suspense>
              ) : (
                <NotesPanel bookId={bookId} />
              )}
            </div>
          </section>
          {!notesCollapsed && !focusMode && (
            <ResizeHandle
              label="Resize Notes"
              controls="notes-column"
              value={widths.notes}
              min={NOTES_WIDTH.min}
              max={NOTES_WIDTH.max}
              defaultValue={NOTES_WIDTH.default}
              onChange={setNotesWidth}
              onResizingChange={setResizing}
            />
          )}
        </LibraryDnd>

        <main
          ref={mainRef}
          id="editor"
          tabIndex={-1}
          className={cn(
            "min-w-0 flex-1 overflow-hidden md:relative md:z-10 md:flex md:rounded-panel md:bg-surface md:shadow-panel",
            effectiveRefMode === "split-right" ? "flex-row" : "flex-col",
            mobileScreen === "editor" ? "flex" : "hidden",
            screenClass("editor"),
          )}
        >
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <Suspense
              fallback={
                <div className="flex flex-1 items-center justify-center text-muted-foreground">
                  <Spinner />
                </div>
              }
            >
              <EditorPanel bookId={bookId} noteId={noteId} />
            </Suspense>
          </div>
          {refNoteId && effectiveRefMode !== "floating" && (
            <Suspense fallback={null}>
              <ReferenceView effectiveMode={effectiveRefMode} />
            </Suspense>
          )}
        </main>
        {guideDocked && !focusMode && (
          <Suspense fallback={null}>
            <GuideDockedPanel />
          </Suspense>
        )}
        {refNoteId && effectiveRefMode === "floating" && (
          <Suspense fallback={null}>
            <ReferenceView effectiveMode="floating" />
          </Suspense>
        )}

        {isSettings && (
          <section
            aria-label="Settings"
            className={cn(
              "flex w-full flex-col md:hidden",
              screenClass("settings"),
            )}
          >
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-muted-foreground">
                  <Spinner />
                </div>
              }
            >
              <SettingsPanel />
            </Suspense>
          </section>
        )}
        {showBottomNav && (
          <BottomNav
            active={
              mobileScreen === "settings"
                ? "settings"
                : mobileScreen === "notes" && !isTrash && !isStarred
                  ? "notes"
                  : mobileScreen === "books"
                    ? "books"
                    : null
            }
          />
        )}

        {focusMode && (
          <Button
            variant="secondary"
            size="sm"
            className="motion-fade fixed top-4 right-4 z-40 shadow-pop"
            aria-keyshortcuts={shortcut(FOCUS_MODE_KEYS).aria}
            title={`Exit focus mode (${shortcut(FOCUS_MODE_KEYS).label})`}
            onClick={() => setFocusMode(false)}
          >
            <Minimize2 /> Exit focus
          </Button>
        )}
        <SearchDialog />
        {/* Guide (D71): what the app can do, bottom right on every screen. */}
        <Suspense fallback={null}>
          <GuideButton aboveBottomNav={showBottomNav} />
        </Suspense>
        <VaultDialogHost />
        <ImagesDialogHost />
        <SharedNotesDialogHost />
        <BackupDialogHost />
        <SuggestionDataHost />
        {/* Here, not in the app root, so sonner loads after sign-in (D18). */}
        {/* Top right, under the header row (D28). */}
        <Toaster
          position="top-right"
          closeButton
          offset={{ top: 64, right: 16 }}
          mobileOffset={{ top: 64, right: 16, left: 16 }}
        />
      </div>
    </MotionConfig>
  );
}
