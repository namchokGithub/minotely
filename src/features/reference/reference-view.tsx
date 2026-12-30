import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useNavigate } from "react-router";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  ChevronDown,
  ExternalLink,
  GripVertical,
  Maximize2,
  Minimize2,
  Minus,
  PanelBottom,
  PanelRight,
  PictureInPicture2,
  Pin,
  PinOff,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useBooks } from "@/features/books/api";
import { editorExtensions } from "@/features/editor/extensions";
import { FramedImage } from "@/features/editor/framed-image";
import { textFontsOf } from "@/features/editor/text-font";
import { isSecretClosed, useAllNotes } from "@/features/notes/api";
import { NoteIconView } from "@/features/notes/note-icon-view";
import type { Note } from "@/features/notes/types";
import { useSettings } from "@/features/settings/api";
import { fontStack, useWebFont, useWebFonts } from "@/features/settings/fonts";
import { notePath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  clampFloatingRect,
  useReferenceStore,
  type ReferenceMode,
} from "./reference-store";
import { prefersReducedMotion } from "@/lib/motion";

const EMPTY_DOC_JSON = { type: "doc", content: [] };

function parseDoc(raw: string) {
  if (!raw) return EMPTY_DOC_JSON;
  try {
    return JSON.parse(raw);
  } catch {
    return EMPTY_DOC_JSON;
  }
}

/**
 * Floating / Split Right / Split Bottom read-only Quick Reference View (D99).
 * Renders live-updated note content with full formatting, independent scrolling,
 * drag/resize, pin/minimize/maximize, and immediate close if a Secret note locks.
 */
export function ReferenceView({
  effectiveMode,
}: {
  effectiveMode: ReferenceMode;
}) {
  const navigate = useNavigate();
  const noteId = useReferenceStore((s) => s.noteId);
  const targetBlockId = useReferenceStore((s) => s.targetBlockId);
  const pinned = useReferenceStore((s) => s.pinned);
  const minimized = useReferenceStore((s) => s.minimized);
  const maximized = useReferenceStore((s) => s.maximized);
  const floatingRect = useReferenceStore((s) => s.floatingRect);
  const splitRightWidth = useReferenceStore((s) => s.splitRightWidth);
  const splitBottomHeight = useReferenceStore((s) => s.splitBottomHeight);
  const liveMirror = useReferenceStore((s) => s.liveMirror);

  const openReference = useReferenceStore((s) => s.openReference);
  const closeReference = useReferenceStore((s) => s.closeReference);
  const setMode = useReferenceStore((s) => s.setMode);
  const togglePinned = useReferenceStore((s) => s.togglePinned);
  const setMinimized = useReferenceStore((s) => s.setMinimized);
  const setMaximized = useReferenceStore((s) => s.setMaximized);
  const setFloatingRect = useReferenceStore((s) => s.setFloatingRect);
  const setSplitRightWidth = useReferenceStore((s) => s.setSplitRightWidth);
  const setSplitBottomHeight = useReferenceStore((s) => s.setSplitBottomHeight);
  const clearTargetBlock = useReferenceStore((s) => s.clearTargetBlock);

  const { data: allNotes = [] } = useAllNotes();
  const { data: books = [] } = useBooks();
  const settings = useSettings();

  const note = useMemo(
    () => (noteId ? (allNotes.find((n) => n.id === noteId) ?? null) : null),
    [noteId, allNotes],
  );
  const secretLocked = note ? isSecretClosed(note) : false;

  // Immediately close if the referenced note is deleted, trashed, or locked as Secret.
  useEffect(() => {
    if (!noteId) return;
    if (allNotes.length > 0 && (!note || secretLocked)) {
      closeReference();
    }
  }, [noteId, allNotes.length, note, secretLocked, closeReference]);

  // Re-clamp floating window if the browser viewport resizes.
  useEffect(() => {
    if (!noteId || effectiveMode !== "floating") return;
    const onResize = () => {
      const cur = useReferenceStore.getState().floatingRect;
      const clamped = clampFloatingRect(cur);
      if (
        clamped.x !== cur.x ||
        clamped.y !== cur.y ||
        clamped.width !== cur.width ||
        clamped.height !== cur.height
      ) {
        setFloatingRect(clamped);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [noteId, effectiveMode, setFloatingRect]);

  if (!noteId || !note || secretLocked) return null;

  const isLiveCurrent = liveMirror?.noteId === note.id;
  const displayTitle = (isLiveCurrent ? liveMirror.title : note.title).trim();
  const displayContent = isLiveCurrent ? liveMirror.content : note.content;

  // Minimized pill (floating or split).
  if (minimized) {
    return (
      <div
        data-reference-view=""
        className={cn(
          "flex items-center gap-1.5 border bg-popover/95 px-2.5 py-1.5 text-xs text-popover-foreground shadow-lg backdrop-blur",
          effectiveMode === "floating"
            ? "fixed bottom-4 left-4 z-40 max-w-[calc(100vw-2rem)] rounded-full"
            : "h-9 shrink-0 justify-between border-t",
        )}
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="flex min-w-0 items-center gap-1.5 text-left font-medium hover:underline"
        >
          {note.icon && (
            <NoteIconView icon={note.icon} className="size-3.5 shrink-0" />
          )}
          <span className="truncate">{displayTitle || "Untitled"}</span>
          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-3xs font-normal text-muted-foreground">
            Reference
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Restore reference view"
            title="Restore"
            onClick={() => setMinimized(false)}
          >
            <Maximize2 />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Close reference view"
            title="Close"
            onClick={closeReference}
          >
            <X />
          </Button>
        </div>
      </div>
    );
  }

  const startFloatingDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (effectiveMode !== "floating" || maximized) return;
    if (
      event.target instanceof Element &&
      event.target.closest("button, input, [role='combobox']")
    ) {
      return;
    }
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { ...floatingRect };
    const onMove = (e: PointerEvent) => {
      setFloatingRect({
        ...origin,
        x: origin.x + (e.clientX - startX),
        y: origin.y + (e.clientY - startY),
      });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startFloatingResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (effectiveMode !== "floating" || maximized) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { ...floatingRect };
    const onMove = (e: PointerEvent) => {
      setFloatingRect({
        ...origin,
        width: origin.width + (e.clientX - startX),
        height: origin.height + (e.clientY - startY),
      });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startSplitResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const origW = splitRightWidth;
    const origH = splitBottomHeight;
    const onMove = (e: PointerEvent) => {
      if (effectiveMode === "split-right") {
        setSplitRightWidth(origW - (e.clientX - startX));
      } else if (effectiveMode === "split-bottom") {
        setSplitBottomHeight(origH - (e.clientY - startY));
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const openFullNote = () => {
    const book = books.find((b) => b.id === note.bookId);
    navigate(notePath(book, note));
  };

  const isFloating = effectiveMode === "floating" || maximized;
  const containerStyle: CSSProperties | undefined = maximized
    ? { inset: "12px" }
    : effectiveMode === "floating"
      ? {
          left: floatingRect.x,
          top: floatingRect.y,
          width: floatingRect.width,
          height: floatingRect.height,
        }
      : effectiveMode === "split-right"
        ? { width: splitRightWidth }
        : { height: splitBottomHeight };

  return (
    <aside
      data-reference-view=""
      aria-label="Quick Reference View"
      style={containerStyle}
      className={cn(
        "flex flex-col overflow-hidden bg-background text-foreground",
        // Enters as a pop (floating) or from its side (split), D130.
        isFloating
          ? "motion-pop fixed z-40 rounded-xl border shadow-2xl"
          : effectiveMode === "split-right"
            ? "motion-slide-in-end relative shrink-0 border-l"
            : "motion-slide-in-bottom relative shrink-0 border-t",
      )}
    >
      {/* Split resize handle */}
      {!isFloating && (
        <div
          role="separator"
          aria-orientation={
            effectiveMode === "split-right" ? "vertical" : "horizontal"
          }
          aria-label="Resize reference pane"
          onPointerDown={startSplitResize}
          className={cn(
            "z-20 shrink-0 transition-colors hover:bg-primary/30",
            effectiveMode === "split-right"
              ? "absolute inset-y-0 left-0 w-1.5 cursor-col-resize"
              : "absolute inset-x-0 top-0 h-1.5 cursor-row-resize",
          )}
        />
      )}

      {/* Header bar */}
      <div
        onPointerDown={startFloatingDrag}
        className={cn(
          "flex h-10 shrink-0 items-center justify-between gap-1.5 border-b bg-muted/40 px-2 text-xs select-none",
          effectiveMode === "floating" &&
            !maximized &&
            "cursor-grab active:cursor-grabbing",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {effectiveMode === "floating" && !maximized && (
            <GripVertical
              className="size-3.5 shrink-0 text-muted-foreground/70"
              aria-hidden
            />
          )}
          <ReferenceNoteSwitcher
            currentNote={note}
            displayTitle={displayTitle}
            allNotes={allNotes}
            onSelect={(id) => openReference(id)}
          />
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {/* Layout mode buttons */}
          <Button
            variant={effectiveMode === "floating" ? "secondary" : "ghost"}
            size="icon-xs"
            aria-label="Floating view"
            title="Floating view"
            onClick={() => setMode("floating")}
          >
            <PictureInPicture2 />
          </Button>
          <Button
            variant={effectiveMode === "split-right" ? "secondary" : "ghost"}
            size="icon-xs"
            className="hidden md:inline-flex"
            aria-label="Split right"
            title="Split right"
            onClick={() => setMode("split-right")}
          >
            <PanelRight />
          </Button>
          <Button
            variant={effectiveMode === "split-bottom" ? "secondary" : "ghost"}
            size="icon-xs"
            aria-label="Split bottom"
            title="Split bottom"
            onClick={() => setMode("split-bottom")}
          >
            <PanelBottom />
          </Button>

          <span className="mx-0.5 h-3.5 w-px bg-border" aria-hidden />

          <Button
            variant={pinned ? "secondary" : "ghost"}
            size="icon-xs"
            aria-pressed={pinned}
            aria-label={pinned ? "Unpin reference view" : "Pin reference view"}
            title={
              pinned
                ? "Pinned (stays open when switching notes)"
                : "Unpinned (closes when switching notes)"
            }
            onClick={togglePinned}
          >
            {pinned ? <Pin /> : <PinOff />}
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Open full note"
            title="Open full note"
            onClick={openFullNote}
          >
            <ExternalLink />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Minimize reference view"
            title="Minimize"
            onClick={() => setMinimized(true)}
          >
            <Minus />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={maximized ? "Restore size" : "Maximize reference view"}
            title={maximized ? "Restore size" : "Maximize"}
            onClick={() => setMaximized(!maximized)}
          >
            {maximized ? <Minimize2 /> : <Maximize2 />}
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Close reference view"
            title="Close"
            onClick={closeReference}
          >
            <X />
          </Button>
        </div>
      </div>

      {/* Independent scrolling read-only body */}
      <ReferenceBody
        note={note}
        title={displayTitle}
        content={displayContent}
        defaultFont={settings.fontFamily}
        targetBlockId={targetBlockId}
        onScrolledToTarget={clearTargetBlock}
      />

      {/* Bottom-right resize handle in floating mode */}
      {effectiveMode === "floating" && !maximized && (
        <div
          aria-label="Resize floating reference window"
          onPointerDown={startFloatingResize}
          className="absolute right-0 bottom-0 z-20 size-4 cursor-nwse-resize"
        >
          <svg
            viewBox="0 0 12 12"
            className="size-3 translate-x-0.5 translate-y-0.5 text-muted-foreground/50"
            aria-hidden
          >
            <path
              d="M10 2L2 10M10 6L6 10"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}
    </aside>
  );
}

function ReferenceBody({
  note,
  title,
  content,
  defaultFont,
  targetBlockId,
  onScrolledToTarget,
}: {
  note: Note;
  title: string;
  content: string;
  defaultFont: ReturnType<typeof useSettings>["fontFamily"];
  targetBlockId: string | null;
  onScrolledToTarget: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastContentRef = useRef<string>(content);
  const fontFamily = note.fontFamily ?? defaultFont;
  useWebFont(fontFamily);

  const editor = useEditor(
    {
      extensions: editorExtensions,
      content: parseDoc(content),
      editable: false,
      editorProps: {
        attributes: {
          class: "minotely-editor outline-none select-text",
        },
      },
    },
    [note.id],
  );

  // Sync live content updates without losing independent scroll position;
  // debounced so rapid typing does not remount image NodeViews every 200ms.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (lastContentRef.current === content) return;
    const timer = setTimeout(() => {
      if (editor.isDestroyed || lastContentRef.current === content) return;
      lastContentRef.current = content;
      const el = scrollRef.current;
      const prevScrollTop = el?.scrollTop ?? 0;
      editor.commands.setContent(parseDoc(content), { emitUpdate: false });
      if (el) {
        requestAnimationFrame(() => {
          el.scrollTop = prevScrollTop;
        });
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [editor, content]);

  // Reset tracked content when note changes.
  useEffect(() => {
    lastContentRef.current = content;
  }, [note.id, content]);

  // Scroll to target block when opened from Block Menu or Selection Menu.
  useEffect(() => {
    if (!targetBlockId || !scrollRef.current) return;
    const frame = requestAnimationFrame(() => {
      const target = scrollRef.current?.querySelector<HTMLElement>(
        `[data-id="${CSS.escape(targetBlockId)}"]`,
      );
      if (target) {
        target.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "center",
        });
      }
      onScrolledToTarget();
    });
    return () => cancelAnimationFrame(frame);
  }, [targetBlockId, editor, onScrolledToTarget]);

  const inlineFonts = editor ? textFontsOf(editor.state.doc) : "";
  useWebFonts(inlineFonts);

  return (
    <div
      ref={scrollRef}
      className={cn(
        `paper-${note.paperStyle}`,
        "relative flex-1 overflow-y-auto bg-background select-text",
      )}
    >
      <div
        style={{ fontFamily: fontStack(fontFamily) } as CSSProperties}
        className={cn(
          "relative min-h-full px-4 pt-4 pb-10 sm:px-5",
          (note.paperStyle === "lined" || note.paperStyle === "margin") &&
            "pl-12 before:absolute before:inset-y-0 before:left-8 before:w-0.5 before:bg-red-500/75 dark:before:bg-red-400/60",
        )}
      >
        {note.cover && (
          <div className="relative -mx-4 -mt-4 mb-3 h-28 overflow-hidden sm:-mx-5">
            <FramedImage url={note.cover.imageUrl} frame={note.cover} />
          </div>
        )}

        <div className="mb-1 text-3xs font-medium tracking-wider text-muted-foreground uppercase">
          Read-only reference
        </div>

        <div className="mb-3 flex items-center gap-2">
          {note.icon && (
            <NoteIconView icon={note.icon} className="size-5 shrink-0" />
          )}
          <h2 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight">
            {title || "Untitled"}
          </h2>
        </div>

        <div className="note-content">
          {editor && <EditorContent editor={editor} />}
        </div>
      </div>
    </div>
  );
}

function ReferenceNoteSwitcher({
  currentNote,
  displayTitle,
  allNotes,
  onSelect,
}: {
  currentNote: Note;
  displayTitle: string;
  allNotes: Note[];
  onSelect: (noteId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allNotes
      .filter((n) => !isSecretClosed(n))
      .filter((n) => !q || (n.title || "Untitled").toLowerCase().includes(q))
      .slice(0, 40);
  }, [allNotes, query]);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-6 max-w-full min-w-0 items-center gap-1 rounded px-1.5 font-medium text-foreground transition-colors hover:bg-muted"
          title="Switch reference note"
        >
          {currentNote.icon && (
            <NoteIconView
              icon={currentNote.icon}
              className="size-3.5 shrink-0"
            />
          )}
          <span className="truncate">{displayTitle || "Untitled"}</span>
          <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-64 p-1.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Switch note…"
          autoFocus
          className="mb-1.5 h-7 w-full rounded-md border bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        />
        <div className="max-h-60 overflow-y-auto">
          {available.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">
              No matching notes
            </div>
          ) : (
            available.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  onSelect(n.id);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted",
                  n.id === currentNote.id && "bg-muted font-medium",
                )}
              >
                {n.icon && (
                  <NoteIconView icon={n.icon} className="size-3.5 shrink-0" />
                )}
                <span className="truncate">{n.title.trim() || "Untitled"}</span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
