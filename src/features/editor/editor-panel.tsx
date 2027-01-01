import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Spinner } from "@/components/spinner";
import { Link } from "react-router";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronLeft,
  CloudOff,
  FilePlus,
  HardDrive,
  History,
  Loader2,
  Lock,
  LockOpen,
  RefreshCw,
  ShieldCheck,
  Star,
  Image as ImageIcon,
  AtSign,
  Hash,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDraft, type NoteDraft } from "@/lib/db";
import { downloadFile, toFileName } from "@/features/data/download";
import { reportWriteError } from "@/lib/firestore-error";
import { allowAction, CREATE_GAP_MS, TOGGLE_GAP_MS } from "@/lib/action-gate";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import { useSettings } from "@/features/settings/api";
import {
  useWebFont,
  useWebFonts,
  webFontStack as fontStackOf,
} from "@/features/settings/fonts";
import { textFontsOf } from "./text-font";
import { blockThemesOf, toCodeTheme, useCodeTheme } from "./code-theme";
import {
  isSecretClosed,
  setNoteBackground,
  setNoteCover,
  setNoteLocked,
  setNotePinned,
  setNoteStarred,
  useAllNotes,
  useNotes,
} from "@/features/notes/api";
import type { Note, NoteContentFields } from "@/features/notes/types";
import { pulseNotesLayout } from "@/features/notes/layout-motion";
import { prefersReducedMotion } from "@/lib/motion";
import { AppearanceItems, AppearanceMenu } from "./appearance-menu";
import { PageMoreMenu } from "./page-more-menu";
import { toZoom } from "./page-zoom";
import { BackgroundDialog } from "./background-dialog";
import { ImageUrlDialog } from "./image-url-dialog";
import { MarkdownSourceDialog } from "./markdown-source-dialog";
import { MathDialog } from "./math-dialog";
import {
  dropPosition,
  hasFiles,
  IMAGE_APPEND_EVENT,
  insertImageFiles,
  type ImageAppendRequest,
  uploadStorage,
  withoutUploads,
} from "./image-upload";
import { SecretLocked, SecretOpening } from "@/features/vault/secret-locked";
import { copySelectionAsMarkdown } from "./copy-markdown";
import { parsePastedMarkdown } from "./paste-markdown";
import { usePageBackground, type PageBackground } from "./page-background";
import { BackgroundLayer } from "./framed-image";
import { useImageLoad } from "@/features/images/use-image-load";
import { httpsUrl } from "@/features/notes/note-background";
import { CoverSlot } from "./cover-banner";
import { askCoverUrl } from "./cover-request";
import { setImageCachePaused } from "@/lib/image-cache-sw";
import type { NoteCover } from "@/features/notes/note-cover";
import { PAGE_WIDTHS } from "./page-width";
import { useNoteSort, usePreviewHidden, useUiStore } from "@/stores/ui-store";
import { usePageEnterMotion } from "./page-motion";
import { cheerMascot } from "@/features/guide/mascot-cheer";
import { AppContextMenu } from "@/components/app-context-menu";
import { contextKit } from "@/components/menu-kit";
import {
  findShortcut,
  isMac,
  isMarkdownCopyShortcut,
  isSaveShortcut,
  shortcut,
  shortcutKey,
} from "@/lib/shortcuts";
import { EditorContextItems } from "./editor-context-menu";
import { EditorToolbar } from "./editor-toolbar";
import {
  NoteSpellcheck,
  getSpellcheckEnabled,
  saveSpellcheckEnabled,
  startNoteSpellcheck,
  type NoteSpellcheckController,
  type SpellingTarget,
} from "./spellcheck";
import { LinkBubble } from "./link-bubble";
import { PageStatsBar } from "./page-stats-bar";
import { Backlinks } from "./backlinks";
import { useScrollMemory } from "./scroll-memory";
import { MarkReveal } from "./mark-reveal";
import { BlockFocus } from "./block-focus";
import { FootnoteDialog } from "./footnote-dialog";
import { LinkPasteMenu } from "./link-paste-menu";
import { NoteEmbedDialog } from "./note-embed-dialog";
import { EmbedChainProvider } from "./note-embed-view";
import { SourceView } from "./source-view";
import { useViewMode } from "./view-mode";
import { tagCounts } from "@/features/search/search";
import { normalizeTag } from "@/features/notes/tags";
import { NoteIconPicker } from "./note-icon-picker";
import { PageBreadcrumb } from "./page-trail";
import { PageTabs } from "./page-tabs";
import { DateChipPopover } from "./date-chip-popover";
import { TimelineView } from "./timeline-view";
import { focusPageLinkOnMount } from "./page-link-focus";
import {
  PAGE_LINK_EVENT,
  type PageLinkRequest,
} from "@/features/notes/page-link-request";
import { useCreateSubPage } from "./use-create-sub-page";
import {
  BOOK_PAGE_LIMIT_MESSAGE,
  MAX_PAGES_PER_BOOK,
  canAddChild,
  effectiveCover,
  pageFamily,
} from "@/features/notes/tree";
import { DocumentOutline } from "./document-outline";
import { BlockControls } from "./block-controls";
import { TableControls } from "./table-controls";
import { BlockDragDrop } from "./block-drag";
import {
  BlockSelection,
  getSelectedBlockPositions,
  moveSelectionToPoint,
} from "./block-selection";
import { GhostSuggest, setGhostSuggestEnabled } from "./ghost-suggest";
import {
  loadWordStats,
  excludeFromWords,
  rememberNoteText,
  seedWordStats,
  setSuggestionBook,
} from "./word-stats";
import {
  getSuggestionsEnabled,
  saveSuggestionsEnabled,
} from "./suggestions-setting";
import { FloatingToolbar } from "./floating-toolbar";
import { ImageToolbar } from "./image-toolbar";
import { setDividerDefault } from "./divider";
import { DividerToolbar } from "./divider-toolbar";
import { SuggestionBar } from "./suggestion-bar";
import { SlashCommand, SlashMenuStore, type SlashItem } from "./slash-command";
import {
  NoteMentionSuggestion,
  SECRET_MENTION_LABEL,
  mentionContent,
} from "./note-mention";
import { SlashMenu } from "./slash-menu";
import { NoteProperties } from "./note-properties";
import {
  contentFitsSchema,
  editorExtensions,
  parseContent,
} from "./extensions";
import {
  appendAfterFoldedEnd,
  foldStorageKey,
  ListFold,
  revealBlock,
} from "./list-fold";
import { hideMenusOnBlur } from "./bubble-focus";
import {
  useAutoSave,
  waitForNoteFlush,
  type SaveStatus,
} from "./use-auto-save";
import { VersionHistory } from "@/features/versions/version-history";
import { ShareMenu } from "@/features/share/share-menu";
import { syncLiveShare, useNoteShare } from "@/features/share/api";
import { useReferenceStore } from "@/features/reference/reference-store";
import { ConflictDialog } from "./conflict-dialog";
import { FindBar } from "./find-bar";
import { FindReplace, INITIAL_FIND, type FindState } from "./find-replace";
import { noteToMarkdown } from "@/features/data/markdown";
import { useBooks } from "@/features/books/api";
import { bookPath } from "@/lib/routes";
import { NoteFavicon } from "@/features/notes/note-favicon";
import { NoteIconView } from "@/features/notes/note-icon-view";
import { recordRecentNote } from "@/features/notes/recent-notes";

type EditorPanelProps = {
  bookId: string | undefined;
  noteId: string | undefined;
};

const spellingExtensions = [...editorExtensions, NoteSpellcheck];

export function EditorPanel({ bookId, noteId }: EditorPanelProps) {
  const uid = useUid();
  const { data: books = [] } = useBooks();
  const currentBook = books.find((b) => b.id === bookId);
  const notes = useNotes(bookId);
  const note = notes.data?.find((n) => n.id === noteId);
  const isSecretLocked = Boolean(note?.secret && note.secret.status !== "open");
  // Secret page just unlocked here: its cover swings open over the page (D84).
  const [opening, setOpening] = useState<string | null>(null);
  const endOpening = useCallback(() => setOpening(null), []);
  // Leaving the note mid-animation clears it so returning later never replays it.
  if (opening !== null && opening !== noteId) setOpening(null);

  useEffect(() => {
    if (note) recordRecentNote(uid, note.bookId, note.id);
  }, [uid, note]);

  useEffect(() => {
    if (!note) {
      document.title = "Minotely";
    } else if (isSecretLocked) {
      document.title = "Minotely | Secret page";
    } else {
      document.title = `Minotely | ${note.title.trim() || "Untitled"}`;
    }
    return () => {
      document.title = "Minotely";
    };
  }, [note, isSecretLocked]);

  // Secret Reveal (D130): a page locked again while open here closes its cover.
  // Its text is unmounted at once; only the locked card animates.
  const lockKey = note
    ? `${note.id}:${isSecretLocked ? "locked" : "open"}`
    : null;
  const [lockSeen, setLockSeen] = useState<{
    key: string | null;
    closing: string | null;
  }>({ key: lockKey, closing: null });
  if (lockSeen.key !== lockKey) {
    setLockSeen({
      key: lockKey,
      closing:
        note && isSecretLocked && lockSeen.key === `${note.id}:open`
          ? note.id
          : null,
    });
  }

  // Draft of the page to open (D12), read after any save of it still running.
  // Until it is read, the page shown before stays on screen; switching then
  // swaps both in one render, with no blank frame (D130).
  const allNotes = useAllNotes();
  const editorTarget = note && !isSecretClosed(note) ? note.id : null;
  const [shown, setShown] = useState<{
    id: string;
    draft: NoteDraft | null;
  } | null>(null);
  if (shown !== null && editorTarget === null) setShown(null);
  const shownNote = shown
    ? allNotes.data?.find((n) => n.id === shown.id)
    : undefined;
  useEffect(() => {
    if (!editorTarget) return;
    let active = true;
    const show = (draft: NoteDraft | null) => {
      if (!active) return;
      // A page already on screen keeps the draft it opened with.
      setShown((current) =>
        current?.id === editorTarget ? current : { id: editorTarget, draft },
      );
    };
    waitForNoteFlush(editorTarget)
      .then(() => getDraft(editorTarget))
      .then((found) => show(found && found.uid === uid ? found : null))
      .catch(() => show(null));
    return () => {
      active = false;
    };
  }, [editorTarget, uid]);

  let body: ReactNode;
  if (!noteId) body = <PanelMessage>Select a note.</PanelMessage>;
  else if (notes.isPending) body = <LoadingMessage />;
  else if (!note) body = <PanelMessage>Note not found.</PanelMessage>;
  // Secret page (D72): the editor mounts only with the decrypted text.
  else if (note.secret && note.secret.status !== "open") {
    body = (
      <SecretLocked
        key={note.id}
        noteId={note.id}
        failed={note.secret.status === "failed"}
        closing={lockSeen.closing === note.id}
        onUnlocked={() => {
          if (!prefersReducedMotion()) setOpening(note.id);
          cheerMascot();
        }}
      />
    );
  } else {
    // The page whose draft is read: the one asked for, or until then the page
    // shown before, so tabs and paper never blank between pages (D130).
    const editorNote =
      shown?.id === note.id
        ? note
        : shownNote && !isSecretClosed(shownNote)
          ? shownNote
          : null;
    body =
      editorNote && shown ? (
        <EditorGate key={editorNote.id} note={editorNote} draft={shown.draft} />
      ) : (
        <LoadingMessage />
      );
  }

  return (
    <div
      className={cn(
        "flex h-full flex-col",
        // Only while the cover shows, so nothing else is positioned against this.
        opening !== null && opening === noteId && "relative",
      )}
    >
      <NoteFavicon
        icon={note && !isSecretLocked ? note.icon : ""}
        pending={Boolean(noteId && notes.isPending)}
      />
      {bookId && (
        <div className="flex h-14 shrink-0 items-center gap-1 px-2 md:hidden">
          <Button variant="ghost" size="icon-sm" asChild>
            <Link
              to={bookPath(currentBook ?? bookId)}
              aria-label="Back to notes"
            >
              <ChevronLeft />
            </Link>
          </Button>
          {note && (
            <h2 className="min-w-0 flex-1 truncate px-1 font-semibold">
              <NoteIconView icon={note.icon} className="mr-[0.3em]" />
              {note.title.trim() || "Untitled"}
            </h2>
          )}
        </div>
      )}
      {body}
      {/* After `body`, so the editor keeps its place while the cover is shown. */}
      {opening !== null && opening === noteId && (
        <SecretOpening
          onDone={endOpening}
          className={cn(
            "inset-x-0 bottom-0",
            // Below the phone header, so the cover sits where the locked card was.
            bookId ? "top-14 md:top-0" : "top-0",
          )}
        />
      )}
    </div>
  );
}

/** Opens the editor, unless this build would show (and then save) the note as an empty page. */
function EditorGate({ note, draft }: { note: Note; draft: NoteDraft | null }) {
  if (!contentFitsSchema((draft ?? note).content)) return <OutdatedNote />;
  return <NoteEditor note={note} draft={draft} />;
}

/**
 * A note saved by a newer Minotely (a block type this build does not know).
 * Opening it would show an empty page that the first edit saves over the
 * note, so it stays closed until the app reloads to the new version.
 */
function OutdatedNote() {
  return (
    <PanelMessage>
      <div className="flex max-w-sm flex-col items-center gap-3">
        <p>
          This note uses something this version of Minotely can&rsquo;t show
          yet. Reload to update the app; the note is unchanged.
        </p>
        <Button size="sm" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    </PanelMessage>
  );
}

/** Pause after the last background change before it is written (D65). */
const BACKGROUND_WRITE_DELAY_MS = 600;

function NoteEditor({ note, draft }: { note: Note; draft: NoteDraft | null }) {
  const uid = useUid();
  // Sub-pages (D49): breadcrumb and list come from the book's live notes.
  const { data: bookNotes = [] } = useNotes(note.bookId);
  const { status, conflict, change, saveNow, syncNow, keepMine, takeTheirs } =
    useAutoSave(uid, note.id, {
      title: draft?.baseTitle ?? note.title,
      content: draft?.baseContent ?? note.content,
    });
  const initial = draft ?? note;
  const latest = useRef<NoteContentFields>({
    title: initial.title,
    content: initial.content,
    plainText: initial.plainText,
  });
  const [title, setTitle] = useState(initial.title);
  useEffect(() => {
    document.title = `Minotely | ${title.trim() || "Untitled"}`;
  }, [title]);
  const [spellcheck, setSpellcheck] = useState<NoteSpellcheckController | null>(
    null,
  );
  const [spellcheckEnabled, setSpellcheckEnabled] = useState(() =>
    getSpellcheckEnabled(uid),
  );
  const [spellingTarget, setSpellingTarget] = useState<SpellingTarget | null>(
    null,
  );
  const pagePointerDown = useRef<{ x: number; y: number } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [markdownSourceOpen, setMarkdownSourceOpen] = useState(false);
  const noteShare = useNoteShare(note.id);
  const refNoteId = useReferenceStore((s) => s.noteId);
  const openReference = useReferenceStore((s) => s.openReference);
  const closeReference = useReferenceStore((s) => s.closeReference);
  const setLiveMirror = useReferenceStore((s) => s.setLiveMirror);
  const isRefThisNote = refNoteId === note.id;

  // Live Share sync (D96): mirror the saved note whenever its synced content or
  // appearance changes; no-op when offline, secret, trashed, or not live-shared.
  const syncedRevision = [
    note.updatedAt.getTime(),
    note.title,
    note.icon,
    note.paperStyle,
    note.fontFamily ?? "",
    note.cover?.imageUrl ?? "",
    note.cover?.x ?? "",
    note.cover?.y ?? "",
    note.cover?.zoom ?? "",
    note.background?.color ?? "",
    note.background?.imageUrl ?? "",
    note.background?.opacity ?? "",
    note.background?.brightness ?? "",
  ].join("|");
  const lastLiveSync = useRef<string | null>(null);
  useEffect(() => {
    if (!noteShare || noteShare.mode !== "live") {
      lastLiveSync.current = null;
      return;
    }
    if (lastLiveSync.current === null) {
      lastLiveSync.current = syncedRevision;
      return;
    }
    if (lastLiveSync.current === syncedRevision) return;
    lastLiveSync.current = syncedRevision;
    void syncLiveShare(uid, noteShare, note).catch((error: unknown) => {
      console.error("Sync live share failed", error);
    });
  }, [uid, noteShare, note, syncedRevision]);
  const [starPopped, setStarPopped] = useState(false);
  const [find, setFind] = useState<FindState>(INITIAL_FIND);
  const updateFind = useCallback(
    (patch: Partial<FindState>) => setFind((f) => ({ ...f, ...patch })),
    [],
  );
  /** Set by the right-click menu's Find; the bar opens once the menu has closed. */
  const findAfterMenu = useRef(false);
  const settings = useSettings();
  // The note's own font wins over the setting for all notes (D69).
  const noteFont = note.fontFamily ?? settings.fontFamily;
  useWebFont(noteFont);
  const webFontStack = fontStackOf(noteFont);
  const deviceBackground = usePageBackground(uid);
  // The note's own background (D65). While the dialog changes it, the newest
  // value shows at once and is written after a pause, so dragging a slider is
  // one Firestore write, not dozens. The draft is ignored once the note's
  // stored value has changed (our write, or another device's).
  const storedBackgroundKey = JSON.stringify(note.background);
  const [backgroundDraft, setBackgroundDraft] = useState<{
    basedOn: string;
    value: PageBackground | null;
  } | null>(null);
  const noteBackground =
    backgroundDraft?.basedOn === storedBackgroundKey
      ? backgroundDraft.value
      : note.background;
  const shownBackground = noteBackground ?? deviceBackground;
  const backgroundImage = httpsUrl(shownBackground.imageUrl);
  const backgroundLoad = useImageLoad(backgroundImage ?? "");
  const pendingBackground = useRef<{
    timer: ReturnType<typeof setTimeout>;
    value: PageBackground | null;
  } | null>(null);
  const writeBackground = useCallback(() => {
    const pending = pendingBackground.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingBackground.current = null;
    setNoteBackground(uid, note.id, pending.value).catch((error: unknown) =>
      reportWriteError("Save background", error),
    );
  }, [uid, note.id]);
  const changeNoteBackground = (value: PageBackground | null) => {
    setBackgroundDraft({ basedOn: storedBackgroundKey, value });
    if (pendingBackground.current) {
      clearTimeout(pendingBackground.current.timer);
    }
    pendingBackground.current = {
      value,
      timer: setTimeout(writeBackground, BACKGROUND_WRITE_DELAY_MS),
    };
  };
  // Leaving the note writes a change still waiting.
  useEffect(() => writeBackground, [writeBackground]);
  const pageMaxWidth =
    PAGE_WIDTHS[useUiStore((state) => state.pageWidth)].maxWidth;
  // Page zoom (D81), 768px and up.
  const pageZoom = toZoom(useUiStore((state) => state.pageZoom));
  // Saved themes from before D70 read as Auto.
  const codeTheme = toCodeTheme(useUiStore((state) => state.codeTheme));
  // Preview off (this device, D74): title only, gray lines for the text.
  const previewHidden = usePreviewHidden(note.id);
  // Reading / Editor / Source (D116), per note on this device. Lock (M5.6) stays synced.
  const [viewMode, setViewMode] = useViewMode(note.id);
  const readOnly = note.isLocked || viewMode !== "editor";
  const sourceShown = viewMode === "source" && !previewHidden;
  const timelineShown = viewMode === "timeline" && !previewHidden;
  // Source and Timeline (D128) take the content's place; the editor stays mounted.
  const paneShown = sourceShown || timelineShown;
  // A Timeline row opens its line in the Editor view (D128).
  const openFromTimeline = (pos: number) => {
    setViewMode("editor");
    requestAnimationFrame(() => {
      if (editor.isDestroyed) return;
      const inside = Math.min(pos + 2, editor.state.doc.content.size);
      editor.chain().focus().setTextSelection(inside).scrollIntoView().run();
    });
  };
  const allPreviewsHidden = useUiStore((state) => state.previewHidden);
  const toggleNotePreview = useUiStore((state) => state.toggleNotePreview);
  const pageOpacity = useUiStore((state) => state.pageOpacity);
  const backgroundBlur = useUiStore((state) => state.backgroundBlur);
  const focusMode = useUiStore((state) => state.focusMode);
  const [backgroundOpen, setBackgroundOpen] = useState(false);
  // "Background…" in either appearance menu: the dialog opens only after that
  // menu has closed and released focus, so the menu cannot close it again (D43).
  const backgroundRequested = useRef(false);
  const requestBackground = () => {
    backgroundRequested.current = true;
  };
  // "Add cover…" / "Change cover…" (D83): the URL dialog opens the same way.
  const coverRequested = useRef(false);
  const [repositionCoverUrl, setRepositionCoverUrl] = useState<string | null>(
    null,
  );
  const [coverNonce, setCoverNonce] = useState(0);
  const requestCover = () => {
    coverRequested.current = true;
  };
  const saveCover = (cover: NoteCover | null) => {
    // CoverSlot animates height, margins and crossfade directly.
    void setNoteCover(uid, note.id, cover).catch((error: unknown) =>
      reportWriteError("Save cover", error),
    );
  };
  const askCover = () => {
    void askCoverUrl(note.cover).then((cover) => {
      if (!cover) return;
      setRepositionCoverUrl(cover.imageUrl);
      if (cover.imageUrl === note.cover?.imageUrl) {
        setCoverNonce((n) => n + 1);
      }
      saveCover(cover);
    });
  };
  const clearRepositionCover = useCallback(
    () => setRepositionCoverUrl(null),
    [],
  );
  const openRequestedBackground = (event: Event) => {
    if (coverRequested.current) {
      coverRequested.current = false;
      event.preventDefault();
      askCover();
      return;
    }
    if (!backgroundRequested.current) return;
    backgroundRequested.current = false;
    event.preventDefault();
    setBackgroundOpen(true);
  };

  // One `/` menu store per editor (D48); the extension list is read once, on creation.
  const [slashStore] = useState(() => new SlashMenuStore());
  // `/` → Sub-page (D49): offered while this note can still have sub-pages.
  const createSubPage = useCreateSubPage();
  const canAddSubPage =
    !note.isLocked &&
    canAddChild(note.id, bookNotes) &&
    bookNotes.length < MAX_PAGES_PER_BOOK;
  useEffect(() => {
    slashStore.setExtras((): SlashItem[] =>
      canAddSubPage
        ? [
            {
              id: "subpage",
              label: "Sub-page",
              keywords: ["page", "subpage", "child", "nested"],
              icon: FilePlus,
              // A Page line at the cursor; the cursor goes to its name (D50).
              run: (e, range) => {
                if (bookNotes.length >= MAX_PAGES_PER_BOOK) {
                  toast.error(BOOK_PAGE_LIMIT_MESSAGE);
                  return;
                }
                if (!allowAction("create", CREATE_GAP_MS)) return;
                const id = createSubPage(note);
                focusPageLinkOnMount(id);
                e.chain()
                  .focus()
                  .insertContentAt(range, {
                    type: "pageLink",
                    attrs: { pageId: id, bookId: note.bookId, title: "" },
                  })
                  .run();
              },
            },
          ]
        : [],
    );
  });
  const [pageColumn, setPageColumn] = useState<HTMLDivElement | null>(null);
  // Living Notebook page enter (D130): the sheet and title row, once per note.
  const paperRef = useRef<HTMLDivElement | null>(null);
  const titleRowRef = useRef<HTMLDivElement | null>(null);
  const flowRef = useRef<HTMLDivElement | null>(null);
  const pageColumnRef = useCallback((element: HTMLDivElement | null) => {
    paperRef.current = element;
    setPageColumn(element);
  }, []);
  const { cover: shownCover, inherited: coverInherited } = useMemo(
    () => effectiveCover(note, bookNotes),
    [note, bookNotes],
  );
  const noteSort = useNoteSort(note.bookId);
  const tabPeerIds = useMemo(() => {
    const ids = new Set<string>([note.id]);
    if (note.parentId) ids.add(note.parentId);
    const family = pageFamily(note.id, bookNotes, noteSort);
    if (family) {
      ids.add(family.parent.id);
      for (const child of family.children) ids.add(child.id);
    }
    return ids;
  }, [note.id, note.parentId, bookNotes, noteSort]);
  usePageEnterMotion(paperRef, titleRowRef, note, bookNotes, noteSort);
  const [scrollArea, setScrollArea] = useState<HTMLDivElement | null>(null);
  const [showGoToTop, setShowGoToTop] = useState(false);
  useEffect(() => {
    if (!scrollArea) return;
    const update = () => setShowGoToTop(scrollArea.scrollTop > 240);
    update();
    scrollArea.addEventListener("scroll", update, { passive: true });
    return () => scrollArea.removeEventListener("scroll", update);
  }, [scrollArea]);
  const scrollToTop = () => {
    scrollArea?.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };
  const editor = useEditor({
    // Copied plain text: one line break between blocks, like Copy as text was (D52).
    coreExtensionOptions: { clipboardTextSerializer: { blockSeparator: "\n" } },
    extensions: [
      ...spellingExtensions,
      SlashCommand.configure({ store: slashStore }),
      NoteMentionSuggestion.configure({ store: slashStore }),
      MarkReveal,
      // Focus / Zoom in on one block (D122); a view state only.
      BlockFocus,
      BlockSelection,
      BlockDragDrop,
      GhostSuggest,
      FindReplace,
      // Folded list items, this note on this device (D97); never saved.
      ListFold.configure({ storageKey: foldStorageKey(uid, note.id) }),
    ],
    content: parseContent(initial.content),
    editable: !note.isLocked,
    editorProps: {
      attributes: {
        // `note-editor-text`: the open page's own text, not an embed or Reference View.
        class: "minotely-editor note-editor-text",
        "aria-label": "Note content",
        spellcheck: "false",
        lang: "en-US",
      },
      // Ctrl/⌘+C and Cut use the editor's own copy (D52): plain text for plain
      // fields, formatting (HTML) for rich editors, Minotely included.
      clipboardTextParser: parsePastedMarkdown,
      handleKeyDown: (view, event) => {
        if (
          !isMarkdownCopyShortcut(event) ||
          (view.state.selection.empty &&
            getSelectedBlockPositions(view.state).length === 0)
        ) {
          return false;
        }
        event.preventDefault();
        void copySelectionAsMarkdown(view);
        return true;
      },
    },
    onUpdate: ({ editor: e, transaction }) => {
      latest.current = {
        ...latest.current,
        // Images still uploading are not saved (D76).
        content: JSON.stringify(withoutUploads(e.getJSON())),
        plainText: e.getText({ blockSeparator: "\n" }),
      };
      // Block ids added when a note opens (D48) are not an edit: they are saved
      // with the next real change, or at once by "Copy link to block".
      if (transaction.getMeta("addToHistory") === false) return;
      change(latest.current);
    },
  });
  // Code themes (D70): the device's, and those set on code blocks in this note.
  useCodeTheme(
    codeTheme,
    useEditorState({
      editor,
      selector: ({ editor: e }) => (e ? blockThemesOf(e.state.doc) : ""),
    }),
  );
  // Fonts used in the text (D69): load each web font once it appears.
  useWebFonts(
    useEditorState({
      editor,
      selector: ({ editor: e }) => (e ? textFontsOf(e.state.doc) : ""),
    }),
  );
  // New dividers (`---`, the / menu) get the account's default style (D95).
  const dividerDefault = settings.dividerDefault;
  useEffect(() => {
    if (editor) setDividerDefault(editor, dividerDefault);
  }, [editor, dividerDefault]);

  // Live mirror (D99): keep Reference View in sync with unsaved edits on the
  // open note (~200ms debounce) without triggering Autosave or Firestore writes.
  useEffect(() => {
    if (!isRefThisNote || isSecretClosed(note) || !editor) {
      const cur = useReferenceStore.getState().liveMirror;
      if (cur?.noteId === note.id) setLiveMirror(null);
      return;
    }
    const push = () => {
      setLiveMirror({
        noteId: note.id,
        title: latest.current.title,
        content: latest.current.content,
      });
    };
    push();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onUpdate = () => {
      clearTimeout(timer);
      timer = setTimeout(push, 200);
    };
    editor.on("update", onUpdate);
    return () => {
      clearTimeout(timer);
      editor.off("update", onUpdate);
    };
  }, [isRefThisNote, note, title, editor, setLiveMirror]);

  useEffect(
    () => () => {
      const cur = useReferenceStore.getState().liveMirror;
      if (cur?.noteId === note.id) setLiveMirror(null);
    },
    [note.id, setLiveMirror],
  );

  // If the user scrolled away from the caret and starts typing, bring the caret
  // back into view inside `scrollArea`. Far-off carets center cleanly; carets
  // near the edge nudge just enough to stay comfortable.
  useEffect(() => {
    if (!editor || !scrollArea) return;
    const MARGIN = 48;
    const ensureCaretVisible = () => {
      if (editor.isDestroyed || !editor.view.hasFocus()) return;
      let coords: { top: number; bottom: number };
      try {
        coords = editor.view.coordsAtPos(editor.state.selection.head);
      } catch {
        return;
      }
      const box = scrollArea.getBoundingClientRect();
      if (
        coords.top >= box.top + MARGIN &&
        coords.bottom <= box.bottom - MARGIN
      ) {
        return;
      }
      if (coords.bottom < box.top || coords.top > box.bottom) {
        const caretMid = (coords.top + coords.bottom) / 2;
        const viewMid = (box.top + box.bottom) / 2;
        scrollArea.scrollTop += caretMid - viewMid;
      } else if (coords.top < box.top + MARGIN) {
        scrollArea.scrollTop -= box.top + MARGIN - coords.top;
      } else if (coords.bottom > box.bottom - MARGIN) {
        scrollArea.scrollTop += coords.bottom - (box.bottom - MARGIN);
      }
    };
    const onUpdate = ({
      transaction,
    }: {
      transaction: { getMeta: (key: string) => unknown };
    }) => {
      if (transaction.getMeta("addToHistory") === false) return;
      ensureCaretVisible();
    };
    const dom = editor.view.dom;
    editor.on("update", onUpdate);
    dom.addEventListener("compositionstart", ensureCaretVisible);
    return () => {
      editor.off("update", onUpdate);
      dom.removeEventListener("compositionstart", ensureCaretVisible);
    };
  }, [editor, scrollArea]);

  useEffect(() => {
    let active = true;
    let controller: NoteSpellcheckController | null = null;
    startNoteSpellcheck(editor, uid)
      .then((loaded) => {
        if (!active) loaded?.destroy();
        else {
          controller = loaded;
          setSpellcheck(loaded);
        }
      })
      .catch((error: unknown) => {
        console.error("Spellcheck failed to load", error);
        if (active) toast.error("Spellcheck could not load");
      });
    return () => {
      active = false;
      controller?.destroy();
    };
  }, [editor, uid]);

  useEffect(() => {
    spellcheck?.setEnabled(spellcheckEnabled);
  }, [spellcheck, spellcheckEnabled]);

  // Inline Autocomplete (D53): mouse and keyboard devices only (Tab accepts),
  // editable notes, and the device setting.
  const [suggestionsEnabled, setSuggestionsEnabled] = useState(() =>
    getSuggestionsEnabled(uid),
  );
  const editable = !readOnly;
  useEffect(() => {
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    setGhostSuggestEnabled(
      editor.view,
      suggestionsEnabled && editable && finePointer,
    );
  }, [editor, suggestionsEnabled, editable]);

  // Never write Secret page images into the offline Service Worker cache.
  const isSecretNote = note.secret !== null;
  useEffect(() => {
    if (!isSecretNote) return;
    setImageCachePaused(true);
    return () => setImageCachePaused(false);
  }, [isSecretNote]);

  // Suggestions from every note on this device (D62): this note's book ranks
  // higher; the first time, every loaded note is counted while the browser is idle.
  const allNotes = useAllNotes();
  // `@` and `[[` menus (D108, D114): the newest matching pages of every book.
  useEffect(() => {
    const notes = allNotes.data ?? [];
    // A typed `[[Title]]` (D114): the one page with that exact title, never a Secret page.
    const exact = (typed: string) => {
      const wanted = typed.trim().toLowerCase();
      const hits = notes.filter(
        (other) =>
          other.id !== note.id &&
          other.secret === null &&
          (other.title.trim() || "Untitled").toLowerCase() === wanted,
      );
      return hits.length === 1
        ? { id: hits[0].id, label: hits[0].title.trim() || "Untitled" }
        : null;
    };
    slashStore.setMentions((query): SlashItem[] => {
      const q = query.trim().toLowerCase();
      return notes
        .filter((other) => other.id !== note.id)
        .map((other) => ({
          other,
          label:
            other.secret !== null
              ? SECRET_MENTION_LABEL
              : other.title.trim() || "Untitled",
        }))
        .filter(({ label }) => !q || label.toLowerCase().includes(q))
        .sort(
          (a, b) => b.other.updatedAt.getTime() - a.other.updatedAt.getTime(),
        )
        .slice(0, 8)
        .map(({ other, label }) => ({
          id: other.id,
          label,
          keywords: [],
          icon: AtSign,
          run: (e, range) =>
            e
              .chain()
              .focus()
              .insertContentAt(range, mentionContent(other.id, label))
              .run(),
        }));
    }, exact);
  }, [slashStore, allNotes.data, note.id]);
  const embedChain = useMemo(() => [note.id], [note.id]);
  // `#` menu (D121): existing tags of every note, most used first.
  useEffect(() => {
    const tags = tagCounts(allNotes.data ?? []);
    slashStore.setTags((query): SlashItem[] => {
      const typed = normalizeTag(query);
      if (!typed) return [];
      const starts = tags.filter(({ tag }) => tag.startsWith(typed));
      const within = tags.filter(
        ({ tag }) => !tag.startsWith(typed) && tag.includes(typed),
      );
      return [...starts, ...within].slice(0, 8).map(({ tag, count }) => ({
        id: `tag-${tag}`,
        label: `#${tag}`,
        keywords: [],
        icon: Hash,
        hint: String(count),
        run: (e, range) =>
          e.chain().focus().insertContentAt(range, `#${tag} `).run(),
      }));
    });
  }, [slashStore, allNotes.data]);
  // Secret pages (D72): their words are never counted.
  const isSecret = note.secret !== null;
  useEffect(() => {
    excludeFromWords(note.id, isSecret);
  }, [note.id, isSecret]);
  useEffect(() => {
    setSuggestionBook(note.bookId);
    rememberNoteText(note.id, note.plainText);
    // Only the opening text is the starting point for counting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id]);
  useEffect(() => {
    if (!suggestionsEnabled || !window.matchMedia("(pointer: fine)").matches) {
      return;
    }
    void loadWordStats(uid);
    if (allNotes.data) {
      seedWordStats(uid, allNotes.data).catch((error: unknown) =>
        console.error("Counting words failed", error),
      );
    }
  }, [uid, suggestionsEnabled, allNotes.data]);

  const toggleSuggestions = () => {
    const next = !suggestionsEnabled;
    if (!saveSuggestionsEnabled(uid, next)) {
      toast.error("Could not save the suggestions setting");
      return;
    }
    setSuggestionsEnabled(next);
  };

  const toggleSpellcheck = () => {
    const next = !spellcheckEnabled;
    if (!saveSpellcheckEnabled(uid, next)) {
      toast.error("Could not save spell check setting");
      return;
    }
    setSpellcheckEnabled(next);
    spellcheck?.setEnabled(next);
    if (!next) setSpellingTarget(null);
  };

  // Image upload (D76): into this account's folder; never into a Secret page.
  useEffect(() => {
    const storage = uploadStorage(editor);
    storage.uid = uid;
    storage.noteId = note.id;
    storage.blocked = note.secret !== null;
  }, [editor, uid, note.id, note.secret]);

  // Lock is read-only editing (M5.6). `false`: toggling it is not a content change to save.
  useEffect(() => {
    editor.setEditable(!readOnly && !previewHidden, false);
  }, [editor, readOnly, previewHidden]);

  const logError = (action: string) => (error: unknown) =>
    reportWriteError(action, error);

  // Ctrl/⌘+S saves this note now instead of the browser's "Save page" (M5.9).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSaveShortcut(event)) return;
      event.preventDefault();
      saveNow();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saveNow]);

  // Mod+Shift+P pins/unpins and Mod+Shift+L locks/unlocks the currently open note.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = isMac ? event.metaKey : event.ctrlKey;
      if (!mod || !event.shiftKey || event.altKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest('[role="dialog"], [role="alertdialog"]')
      ) {
        return;
      }
      const key = shortcutKey(event);
      if (key === "p") {
        event.preventDefault();
        if (!allowAction(`pin:${note.id}`, TOGGLE_GAP_MS)) return;
        pulseNotesLayout();
        setNotePinned(uid, note.id, !note.isPinned).catch((error) =>
          console.error("Pin failed", error),
        );
      } else if (key === "l") {
        event.preventDefault();
        if (!allowAction(`lock:${note.id}`, TOGGLE_GAP_MS)) return;
        setNoteLocked(uid, note.id, !note.isLocked).catch((error) =>
          console.error("Lock failed", error),
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [uid, note.id, note.isPinned, note.isLocked]);

  /**
   * Find in note (D59): opens the bar; a selection within one line becomes the
   * search.
   */
  const openFind = useCallback(
    (withReplace: boolean) => {
      const { from, to, empty, $from, $to } = editor.state.selection;
      const picked =
        !empty && $from.sameParent($to)
          ? editor.state.doc.textBetween(from, to)
          : "";
      setFind((f) => ({
        ...f,
        open: true,
        search: picked && picked.length <= 200 ? picked : f.search,
        showReplace: f.showReplace || withReplace,
        anchor: from,
        focusKey: f.focusKey + 1,
      }));
    },
    [editor],
  );

  useEffect(() => {
    if (previewHidden) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const kind = findShortcut(event);
      if (!kind) return;
      // In another dialog (Version history…), leave the key to the browser.
      if (
        event.target instanceof Element &&
        event.target.closest('[role="dialog"], [role="alertdialog"]')
      ) {
        return;
      }
      event.preventDefault();
      openFind(kind === "replace");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openFind, previewHidden]);

  // A draft that survived a failed save or a closed tab: sync it now (checks for a newer version, D32).
  useEffect(() => {
    if (!draft) return;
    change(latest.current);
    saveNow();
  }, [draft, change, saveNow]);

  // A sub-page added, moved in or moved out from the Notes column while this
  // note is open (D50): its Page line changes here, through Auto Save, not as a
  // separate write. A page has at most one line, wherever it was moved.
  useEffect(() => {
    const onRequest = (event: Event) => {
      const request = (event as CustomEvent<PageLinkRequest>).detail;
      if (request.parentId !== note.id || !editor.isEditable) return;
      request.handled = true;
      const lines: number[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "pageLink") {
          if (node.attrs.pageId === request.childId) lines.push(pos);
          return false;
        }
      });
      if (request.action === "remove") {
        if (lines.length === 0) return;
        const { tr } = editor.state;
        for (const pos of lines.reverse()) {
          const node = tr.doc.nodeAt(pos);
          if (node) tr.delete(pos, pos + node.nodeSize);
        }
        editor.view.dispatch(tr);
        return;
      }
      if (lines.length > 0) return;
      const end = editor.state.doc.content.size;
      editor
        .chain()
        .insertContentAt(end, {
          type: "pageLink",
          attrs: { pageId: request.childId, bookId: note.bookId, title: "" },
        })
        .run();
    };
    window.addEventListener(PAGE_LINK_EVENT, onRequest);
    return () => window.removeEventListener(PAGE_LINK_EVENT, onRequest);
  }, [editor, note.id, note.bookId]);

  // An upload that finished after this note was closed and opened again (D76):
  // the image goes at the end, through Auto Save.
  useEffect(() => {
    const onRequest = (event: Event) => {
      const request = (event as CustomEvent<ImageAppendRequest>).detail;
      if (request.noteId !== note.id || !editor.isEditable) return;
      request.handled = true;
      // Replace image: the image that still has the old link, if any.
      let at = -1;
      if (request.replaces) {
        editor.state.doc.descendants((node, pos) => {
          if (at >= 0) return false;
          if (
            (node.type.name === "image" || node.type.name === "inlineImage") &&
            node.attrs.src === request.replaces
          ) {
            at = pos;
          }
          return true;
        });
      }
      if (at >= 0) {
        const node = editor.state.doc.nodeAt(at)!;
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(at, undefined, {
            ...node.attrs,
            src: request.src,
            height: null,
          }),
        );
        return;
      }
      editor
        .chain()
        .insertContentAt(editor.state.doc.content.size, {
          type: "image",
          attrs: { src: request.src },
        })
        .run();
    };
    window.addEventListener(IMAGE_APPEND_EVENT, onRequest);
    return () => window.removeEventListener(IMAGE_APPEND_EVENT, onRequest);
  }, [editor, note.id]);

  // "Copy link to block" (D48): save now so the block ids reach Firestore.
  /**
   * Export Markdown (T menu and right-click): this page only, as it is on screen
   * now (unsynced edits included); sub-pages stay links (Page lines, D50).
   */
  const exportMarkdown = () => {
    try {
      downloadFile(
        toFileName(latest.current.title.trim() || "Untitled", "md"),
        noteToMarkdown(latest.current),
        "text/markdown",
      );
    } catch (error) {
      logError("Export Markdown")(error);
      toast.error("Could not export this page");
    }
  };

  /** Export HTML (D104): this page as it is on screen now, images embedded. */
  const exportHtml = () => {
    void import("@/features/data/html-export")
      .then(({ downloadNoteHtml }) =>
        downloadNoteHtml({ ...latest.current, fontFamily: note.fontFamily }),
      )
      .catch((error: unknown) => {
        logError("Export HTML")(error);
        toast.error("Could not export this page");
      });
  };

  /**
   * Export plain text: the title, a blank line, then the text without any
   * formatting (the same text search uses; hidden comments left out, D64).
   */
  const exportText = () => {
    const title = latest.current.title.trim();
    const body = latest.current.plainText;
    downloadFile(
      toFileName(title || "Untitled", "txt"),
      `${title ? `${title}\n\n` : ""}${body}\n`,
      "text/plain",
    );
  };

  const persistNow = () => {
    change(latest.current);
    saveNow();
  };

  // A link to a block (`#block-<id>`, D48): scroll to it and flash it once.
  // Floating menus never stay up once focus leaves the editor.
  useEffect(() => hideMenusOnBlur(editor), [editor]);
  useEffect(() => {
    const id = window.location.hash.match(/^#block-([\w-]+)$/)?.[1];
    if (!id) return;
    // A block inside a folded list item is shown first (D97).
    const reveal = revealBlock(editor.state, id);
    if (reveal) editor.view.dispatch(reveal);
    const target = editor.view.dom.querySelector(
      `[data-id="${CSS.escape(id)}"]`,
    );
    if (!(target instanceof HTMLElement)) return;
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "center",
    });
    target.classList.add("block-flash");
    const timer = setTimeout(
      () => target.classList.remove("block-flash"),
      1600,
    );
    return () => clearTimeout(timer);
  }, [editor]);

  // Opens where this note was left on this device (D115).
  useScrollMemory(editor, scrollArea, note.id, !previewHidden);

  // This device's unsynced version, for the conflict compare (D58).
  const getMine = useCallback(() => latest.current, []);

  // The other version from a newer build: kept, but not put in this editor.
  const [outdated, setOutdated] = useState(false);
  const applyOtherVersion = (remote: NoteContentFields) => {
    takeTheirs(remote);
    latest.current = remote;
    setTitle(remote.title);
    if (!contentFitsSchema(remote.content)) {
      setOutdated(true);
      return;
    }
    editor.commands.setContent(parseContent(remote.content), {
      emitUpdate: false,
    });
  };

  if (outdated) return <OutdatedNote />;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Page actions (D129): formatting moves to the bar under the page from 768px. */}
      <div
        className={cn(
          "flex shrink-0 items-center gap-1 px-2 py-1.5 sm:px-3",
          focusMode && "md:hidden",
        )}
      >
        <div className="min-w-0 flex-1 overflow-x-auto md:hidden">
          {!previewHidden && (
            <EditorToolbar editor={editor} disabled={readOnly} />
          )}
        </div>
        <PageTrailTitle bookId={note.bookId} title={title} />
        <SaveIndicator status={status} />
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-pressed={note.isStarred}
          aria-label={note.isStarred ? "Remove from Starred" : "Add to Starred"}
          title={note.isStarred ? "Remove from Starred" : "Add to Starred"}
          onClick={() => {
            if (!allowAction(`star:${note.id}`, TOGGLE_GAP_MS)) return;
            setStarPopped(true);
            // In Starred the row arrives or folds away (D84, D88).
            pulseNotesLayout();
            setNoteStarred(uid, note.id, !note.isStarred).catch(
              logError("Star"),
            );
          }}
        >
          {/* Pops when starred or unstarred from here (D84), not when a note opens. */}
          <span
            key={String(note.isStarred)}
            className={cn("flex", starPopped && "motion-icon-pop")}
          >
            <Star
              className={cn(note.isStarred && "fill-amber-400 text-amber-400")}
            />
          </span>
        </Button>
        {note.secret && (
          // Status only (D72): Make secret / Remove secret are in the note's menus.
          <span
            role="img"
            aria-label="Secret page: encrypted on this device before saving"
            title="Secret page: encrypted on this device before saving"
            className="flex size-7 shrink-0 items-center justify-center text-emerald-600 dark:text-emerald-400"
          >
            <ShieldCheck className="size-4" />
          </span>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(
            "shrink-0",
            note.isLocked && "bg-muted text-foreground",
          )}
          aria-pressed={note.isLocked}
          aria-label={note.isLocked ? "Unlock note" : "Lock note"}
          title={`${note.isLocked ? "Unlock note" : "Lock note (read-only)"} (${shortcut("Mod+Shift+L").label})`}
          onClick={() =>
            setNoteLocked(uid, note.id, !note.isLocked).catch(logError("Lock"))
          }
        >
          {note.isLocked ? <Lock /> : <LockOpen />}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-label="Version history"
          title="Version history"
          onClick={() => setHistoryOpen(true)}
        >
          <History />
        </Button>
        <ShareMenu
          note={note}
          liveTitle={title}
          getLiveContent={() => latest.current.content}
        />
        <PageMoreMenu
          isPinned={note.isPinned}
          onTogglePin={() => {
            if (!allowAction(`pin:${note.id}`, TOGGLE_GAP_MS)) return;
            // Its row in the Notes column slides to its new place (D84).
            pulseNotesLayout();
            setNotePinned(uid, note.id, !note.isPinned).catch(logError("Pin"));
          }}
          onFind={() => openFind(false)}
          findDisabled={previewHidden}
          previewHidden={previewHidden}
          previewLocked={allPreviewsHidden}
          onTogglePreview={() => toggleNotePreview(note.id)}
          referenceOpen={isRefThisNote}
          referenceDisabled={isSecretClosed(note)}
          onToggleReference={() =>
            isRefThisNote ? closeReference() : openReference(note.id)
          }
          onViewMarkdown={() => setMarkdownSourceOpen(true)}
          onExportMarkdown={exportMarkdown}
          onExportHtml={exportHtml}
          onExportText={exportText}
        />
        <AppearanceMenu
          note={note}
          onBackground={requestBackground}
          onCover={requestCover}
          onCloseAutoFocus={openRequestedBackground}
        />
      </div>

      {/* Background around the page (D43): a fixed layer behind the scrolling page. */}
      <div className="relative flex min-h-0 flex-1 flex-row">
        {/* Formatting bar (D129): floats under the page from 768px; phones keep it in the header. */}
        {!previewHidden && !readOnly && !focusMode && (
          <div
            data-formatting-bar
            className="pointer-events-none absolute inset-x-0 bottom-3 z-20 hidden justify-center px-4 md:flex"
          >
            <div className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl bg-popover/95 p-1 shadow-pop backdrop-blur-sm [scrollbar-width:none]">
              <EditorToolbar editor={editor} disabled={readOnly} />
              {showGoToTop && (
                <>
                  <span
                    aria-hidden="true"
                    className="mx-1 h-4 w-px shrink-0 bg-border"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Go to top"
                    title="Go to top"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={scrollToTop}
                    className="motion-fade shrink-0 text-muted-foreground hover:text-foreground"
                  >
                    <ArrowUp />
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
        <BackgroundLayer
          background={shownBackground}
          blur={backgroundBlur}
          loading="eager"
          load={{
            src: backgroundLoad.src,
            loaded: backgroundLoad.status === "loaded",
            onLoad: backgroundLoad.onLoad,
            onError: backgroundLoad.onError,
          }}
        />
        {/* Right-click on the background around the page: the appearance menu (D26, D43). */}
        <AppContextMenu
          label="Page appearance"
          menu={
            <AppearanceItems
              kit={contextKit}
              note={note}
              onBackground={requestBackground}
              onCover={requestCover}
              onViewMarkdown={() => setMarkdownSourceOpen(true)}
              onExportMarkdown={exportMarkdown}
              onExportHtml={exportHtml}
              onExportText={exportText}
            />
          }
          onCloseAutoFocus={openRequestedBackground}
        >
          <div
            ref={setScrollArea}
            // Image files dropped beside the text (title, margins, empty space
            // below): added at the nearest place instead of opening in the browser (D76).
            onDragOver={(event) => {
              if (!hasFiles(event.dataTransfer)) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = editor.isEditable
                ? "copy"
                : "none";
            }}
            onDrop={(event) => {
              // Dropped on the text itself: the editor already handled it.
              if (
                !hasFiles(event.dataTransfer) ||
                event.nativeEvent.defaultPrevented
              ) {
                return;
              }
              event.preventDefault();
              if (!editor.isEditable) return;
              insertImageFiles(
                editor.view,
                uploadStorage(editor),
                Array.from(event.dataTransfer.files),
                dropPosition(editor, event.clientX, event.clientY),
              );
            }}
            className={cn(
              // Floating paper (D129): room around the page from 768px.
              "relative min-h-0 min-w-0 flex-1 overflow-y-auto md:px-6",
              `paper-${note.paperStyle}`,
              `editor-font-${noteFont}`,
              webFontStack && "editor-font-web",
              `editor-size-${settings.fontSize}`,
              // Highlight.js theme for code blocks (D70), scoped to `.code-hl`.
              "code-hl",
            )}
            // Web font (D68): its stack, used by `.editor-font-web`.
            style={
              webFontStack
                ? ({ "--editor-font": webFontStack } as CSSProperties)
                : undefined
            }
          >
            <div
              ref={pageColumnRef}
              // Right-clicks and long-presses on the page itself keep the editor menu or
              // the browser's own behavior; only the background opens the appearance menu.
              onContextMenu={(event) => event.stopPropagation()}
              onPointerDown={(event) => {
                if (event.pointerType !== "mouse") event.stopPropagation();
                pagePointerDown.current =
                  event.button === 0
                    ? { x: event.clientX, y: event.clientY }
                    : null;
              }}
              onClick={(event) => {
                const down = pagePointerDown.current;
                pagePointerDown.current = null;
                if (
                  !event.nativeEvent.isTrusted ||
                  event.defaultPrevented ||
                  previewHidden ||
                  readOnly ||
                  event.shiftKey ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.altKey
                ) {
                  return;
                }
                if (
                  down &&
                  Math.hypot(event.clientX - down.x, event.clientY - down.y) >=
                    4
                ) {
                  return;
                }
                if (
                  event.target instanceof Element &&
                  event.target.closest(
                    'button, input, textarea, select, a, [role="menu"], [role="dialog"], [data-block-controls], [data-backlinks], [data-block-selection-bar], [data-table-controls], [data-floating-toolbar], [data-radix-popper-content-wrapper]',
                  )
                ) {
                  return;
                }
                const selection = window.getSelection();
                if (selection && !selection.isCollapsed) return;

                if (!editor.isEditable) return;
                const view = editor.view;
                // Walk back past collapsed section blocks (display: none → rect.bottom === 0)
                // so clicking on or above a folded last heading never jumps into it and expands it.
                let lastVisible: Element | null = view.dom.lastElementChild;
                while (
                  lastVisible &&
                  (lastVisible.classList.contains("section-folded") ||
                    lastVisible.getBoundingClientRect().height === 0)
                ) {
                  lastVisible = lastVisible.previousElementSibling;
                }
                const lastBottom = lastVisible
                  ? lastVisible.getBoundingClientRect().bottom
                  : view.dom.getBoundingClientRect().top;
                if (event.clientY <= lastBottom + 4) return;
                const { state } = view;
                if (lastVisible !== view.dom.lastElementChild) {
                  // End of document is inside a collapsed heading: insert a new
                  // trailing paragraph outside the folded section without
                  // expanding it.
                  const appended = appendAfterFoldedEnd(state);
                  if (appended) {
                    view.dispatch(appended);
                    view.focus();
                  } else if (lastVisible) {
                    try {
                      const pos = view.posAtDOM(
                        lastVisible,
                        lastVisible.childNodes.length,
                      );
                      const tr = state.tr
                        .setSelection(
                          TextSelection.near(state.doc.resolve(pos), -1),
                        )
                        .scrollIntoView();
                      view.dispatch(tr);
                      view.focus();
                    } catch {
                      view.focus();
                    }
                  }
                  return;
                }

                const endPos = state.doc.content.size;
                if (state.doc.lastChild?.type.name === "paragraph") {
                  const tr = state.tr
                    .setSelection(
                      TextSelection.near(state.doc.resolve(endPos), -1),
                    )
                    .scrollIntoView();
                  view.dispatch(tr);
                } else {
                  const tr = state.tr.insert(
                    endPos,
                    state.schema.nodes.paragraph.create(),
                  );
                  tr.setSelection(TextSelection.create(tr.doc, endPos + 1));
                  view.dispatch(tr.scrollIntoView());
                }
                view.focus();
              }}
              // Page width preset (D45); the page still shrinks to fit a narrower editor.
              style={
                {
                  "--page-max-w": pageMaxWidth,
                  "--page-zoom": pageZoom / 100,
                  // Page opacity (this device): the background around the page shows through.
                  ...(pageOpacity < 100 && {
                    backgroundColor: `color-mix(in oklch, var(--background) ${pageOpacity}%, transparent)`,
                  }),
                } as CSSProperties
              }
              className={cn(
                // The page keeps the theme color over any background around it (D43).
                // Floating paper from 768px (D129): rounded, soft shadow, room above and below.
                "page-paper relative mx-auto flex min-h-full w-full max-w-(--page-max-w) flex-col bg-background px-(--paper-px) pt-(--paper-pt) md:my-6 md:min-h-[calc(100%-3rem)] md:rounded-2xl md:shadow-paper",
                // Page zoom (D81): the whole page, phones excepted (they pinch).
                pageZoom !== 100 && "md:[zoom:var(--page-zoom)]",
                // Lined and Margin paper: red margin line left of the text, full height (D13).
                (note.paperStyle === "lined" || note.paperStyle === "margin") &&
                  "relative min-h-full pl-14 before:absolute before:inset-y-0 before:left-9 before:w-0.5 before:bg-red-500/75 sm:pl-20 sm:before:left-12 dark:before:bg-red-400/60",
              )}
            >
              <CoverSlot
                noteId={note.id}
                tabPeerIds={tabPeerIds}
                paperRef={paperRef}
                flowRef={flowRef}
                cover={shownCover}
                inherited={coverInherited}
                coverNonce={coverNonce}
                readOnly={readOnly}
                autoReposition={repositionCoverUrl === shownCover?.imageUrl}
                onAutoRepositionHandled={clearRepositionCover}
                onChange={saveCover}
              />
              <div
                ref={flowRef}
                className="page-content-flow flex flex-1 flex-col"
              >
                {shownCover && note.icon && (
                  <div className="note-cover-icon motion-fade">
                    <NoteIconPicker
                      uid={uid}
                      noteId={note.id}
                      icon={note.icon}
                      title={title}
                      readOnly={readOnly}
                      variant="cover"
                    />
                  </div>
                )}
                <PageBreadcrumb note={note} notes={bookNotes} />
                {/* Sub-pages as tabs (D127), same pages and order as the Notes column. */}
                <PageTabs note={note} bookNotes={bookNotes} />
                {/* Icon and title (D46). Lined paper sizes this row in CSS (D40). */}
                <div
                  ref={titleRowRef}
                  className="note-title-row group/title relative mb-2 flex items-center gap-2"
                >
                  {!shownCover && !readOnly && (
                    // Cover (D83): on hover above the title; also in the T menu.
                    <Button
                      variant="ghost"
                      size="xs"
                      className="absolute -top-6 right-0 text-muted-foreground opacity-0 transition-opacity duration-(--motion-fast) group-hover/title:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:hidden"
                      onClick={askCover}
                    >
                      <ImageIcon /> Add cover
                    </Button>
                  )}
                  {!(shownCover && note.icon) && (
                    <NoteIconPicker
                      uid={uid}
                      noteId={note.id}
                      icon={note.icon}
                      title={title}
                      readOnly={readOnly}
                    />
                  )}
                  <input
                    value={title}
                    placeholder="Untitled"
                    aria-label="Note title"
                    maxLength={200}
                    readOnly={readOnly}
                    className="min-w-0 flex-1 bg-transparent text-2xl font-semibold sm:text-3xl tracking-tight outline-none placeholder:text-muted-foreground/60"
                    onChange={(event) => {
                      setTitle(event.target.value);
                      latest.current = {
                        ...latest.current,
                        title: event.target.value,
                      };
                      change(latest.current);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        editor.commands.focus("start");
                      }
                    }}
                  />
                </div>
                {previewHidden && <PreviewSkeleton />}
                {/* Fades back in when shown again (D84): `hidden` restarts the animation. */}
                {/* Kept mounted while hidden, so the editor and its unsaved state stay. */}
                <div
                  className={cn(
                    "note-body motion-fade",
                    !previewHidden && "flex flex-1 flex-col",
                  )}
                  hidden={previewHidden}
                >
                  <NoteProperties note={note} readOnly={readOnly} />
                  {sourceShown && <SourceView editor={editor} />}
                  {timelineShown && (
                    <TimelineView
                      editor={editor}
                      canEdit={!note.isLocked}
                      onOpen={openFromTimeline}
                    />
                  )}
                  <div
                    className="note-content flex-1 pb-[50dvh]"
                    hidden={paneShown}
                  >
                    <>
                      <AppContextMenu
                        label="Editor actions"
                        onCloseAutoFocus={(event) => {
                          if (!findAfterMenu.current) return;
                          findAfterMenu.current = false;
                          event.preventDefault();
                          openFind(false);
                        }}
                        menu={
                          <EditorContextItems
                            editor={editor}
                            spellingTarget={spellingTarget}
                            spellcheck={spellcheck}
                            spellcheckEnabled={spellcheckEnabled}
                            onToggleSpellcheck={toggleSpellcheck}
                            suggestionsEnabled={suggestionsEnabled}
                            onToggleSuggestions={toggleSuggestions}
                            onSpellingAction={() => setSpellingTarget(null)}
                            onSave={saveNow}
                            onViewMarkdown={() => setMarkdownSourceOpen(true)}
                            onExportMarkdown={exportMarkdown}
                            onExportHtml={exportHtml}
                            onExportText={exportText}
                            canSave={status === "local" || status === "error"}
                            onFind={() => {
                              findAfterMenu.current = true;
                            }}
                          />
                        }
                      >
                        <div
                          onContextMenuCapture={(event) => {
                            if (event.clientX !== 0 || event.clientY !== 0) {
                              moveSelectionToPoint(
                                editor.view,
                                event.clientX,
                                event.clientY,
                              );
                            }
                            if (!spellcheck || !spellcheckEnabled) {
                              setSpellingTarget(null);
                              return;
                            }
                            const position =
                              event.clientX === 0 && event.clientY === 0
                                ? editor.state.selection.from
                                : editor.view.posAtCoords({
                                    left: event.clientX,
                                    top: event.clientY,
                                  })?.pos;
                            setSpellingTarget(
                              position == null ? null : spellcheck.at(position),
                            );
                          }}
                        >
                          {/* Embedded pages (D125) know this page, so it is
                            never embedded inside itself. */}
                          <EmbedChainProvider value={embedChain}>
                            <EditorContent
                              editor={editor}
                              className="motion-fade"
                            />
                          </EmbedChainProvider>
                        </div>
                      </AppContextMenu>
                      <LinkBubble editor={editor} />
                      <FloatingToolbar editor={editor} noteId={note.id} />
                      <ImageToolbar editor={editor} />
                      <DividerToolbar editor={editor} />
                      <SuggestionBar editor={editor} />
                      <SlashMenu store={slashStore} />
                      <TableControls editor={editor} container={pageColumn} />
                      {note.bookId && (
                        <BlockControls
                          editor={editor}
                          container={pageColumn}
                          scrollContainer={scrollArea}
                          uid={uid}
                          noteId={note.id}
                          bookId={note.bookId}
                          persist={persistNow}
                        />
                      )}
                    </>
                    <Backlinks noteId={note.id} title={title} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </AppContextMenu>
        {/* A slow or broken background image (D90): a small chip, clear of the page text. */}
        {backgroundImage && backgroundLoad.showReload && (
          <div className="motion-fade absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-lg bg-popover/95 py-1 pr-1 pl-2.5 text-xs text-popover-foreground shadow-md">
            {backgroundLoad.status === "failed"
              ? "Could not load background"
              : "Background is slow"}
            <Button variant="outline" size="xs" onClick={backgroundLoad.reload}>
              <RefreshCw /> Reload
            </Button>
          </div>
        )}
        {/* Document Outline (D47, D101): Compact minimap, Floating panel, or Docked right sidebar. */}
        {!previewHidden && !paneShown && (
          <DocumentOutline
            key={note.id}
            editor={editor}
            noteId={note.id}
            scrollContainer={scrollArea}
          />
        )}
        {!previewHidden && !paneShown && find.open && (
          <FindBar
            editor={editor}
            state={find}
            onChange={updateFind}
            readOnly={readOnly}
          />
        )}
      </div>

      {/* Focus mode (D129) hides the page chrome from 768px. */}
      <div className={focusMode ? "contents md:hidden" : "contents"}>
        <PageStatsBar
          key={note.id}
          editor={editor}
          note={note}
          bookNotes={bookNotes}
          title={title}
          hidden={previewHidden}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
      </div>

      <ImageUrlDialog />
      <MathDialog />
      <FootnoteDialog editor={editor} noteId={note.id} />
      <DateChipPopover editor={editor} />
      <LinkPasteMenu editor={editor} />
      <NoteEmbedDialog editor={editor} noteId={note.id} />

      <MarkdownSourceDialog
        open={markdownSourceOpen}
        onOpenChange={setMarkdownSourceOpen}
        note={getMine}
      />

      <BackgroundDialog
        uid={uid}
        open={backgroundOpen}
        onOpenChange={(open) => {
          setBackgroundOpen(open);
          if (!open) writeBackground();
        }}
        noteBackground={noteBackground}
        onNoteBackgroundChange={changeNoteBackground}
      />

      <VersionHistory
        uid={uid}
        noteId={note.id}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        syncNow={syncNow}
      />

      <ConflictDialog
        remote={conflict}
        getMine={getMine}
        onUseOther={applyOtherVersion}
        onKeepMine={keepMine}
      />
    </div>
  );
}

const STATUS_VIEW: Record<
  SaveStatus,
  { icon: ReactNode; label: string } | null
> = {
  idle: null,
  local: {
    icon: <HardDrive className="size-3.5" />,
    label: "Saved on this device",
  },
  syncing: {
    icon: <Loader2 className="size-3.5 animate-spin" />,
    label: "Syncing…",
  },
  synced: { icon: <Check className="size-3.5" />, label: "Synced" },
  offline: {
    icon: <CloudOff className="size-3.5" />,
    label: "Offline — saved on this device",
  },
  error: {
    icon: <AlertCircle className="size-3.5 text-destructive" />,
    label: "Not synced — retrying",
  },
  conflict: {
    icon: <AlertCircle className="size-3.5 text-destructive" />,
    label: "Changed elsewhere",
  },
};

/** Book and page title at the left of the page actions (D129), 768px and up. */
function PageTrailTitle({ bookId, title }: { bookId: string; title: string }) {
  const { data: books } = useBooks();
  const book = books?.find((b) => b.id === bookId);
  return (
    <p className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground md:block">
      {book && (
        <>
          <span>{book.name.trim() || "Untitled"}</span>
          <span aria-hidden className="px-1.5 text-muted-foreground/50">
            /
          </span>
        </>
      )}
      <span className="text-foreground">{title.trim() || "Untitled"}</span>
    </p>
  );
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  const view = STATUS_VIEW[status];
  return (
    <span
      role="status"
      aria-live="polite"
      className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
    >
      {/* Each new status fades in; Synced pops its check (D84). */}
      {view && (
        <span
          key={status}
          className={cn(
            "flex",
            status === "synced" ? "motion-icon-pop" : "motion-fade",
          )}
        >
          {view.icon}
        </span>
      )}
      {view && <span className="hidden sm:inline">{view.label}</span>}
    </span>
  );
}

/** Preview off: gray lines in place of the text; they do not follow its length. */
const SKELETON_WIDTHS = [
  "92%",
  "100%",
  "84%",
  "97%",
  "66%",
  "100%",
  "78%",
  "88%",
];

function PreviewSkeleton() {
  return (
    <div
      role="img"
      aria-label="Preview hidden"
      className="motion-fade grid gap-3 pt-4"
    >
      {SKELETON_WIDTHS.map((width, index) => (
        <span
          key={index}
          // Tinted from the text color: visible on light and dark themes and over a see-through page.
          className="h-3 rounded-full bg-foreground/20 dark:bg-foreground/15"
          style={{ width }}
        />
      ))}
    </div>
  );
}

function LoadingMessage() {
  return (
    <PanelMessage>
      <Spinner />
    </PanelMessage>
  );
}

function PanelMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
