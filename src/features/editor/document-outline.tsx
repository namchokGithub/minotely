import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { motion } from "motion/react";
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  List,
  PanelRight,
  PanelRightClose,
  PictureInPicture2,
  Pin,
  PinOff,
  Search,
  X,
} from "lucide-react";
import { SPRING_PLAYFUL } from "@/lib/motion";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import {
  OUTLINE_WIDTH,
  clampOutlineWidth,
  useOutlineStore,
  type OutlineMode,
} from "./outline-store";

type OutlineHeading = {
  key: string;
  level: number;
  text: string;
  pos: number;
};

type OutlineEntry = OutlineHeading & {
  index: number;
  /** Visual nesting depth (0..5), derived from heading hierarchy. */
  depth: number;
  hasChildren: boolean;
  /** Keys of all ancestor headings (root to direct parent). */
  ancestorKeys: string[];
  /** Direct parent heading text, shown as context in search results. */
  parentTitle: string | null;
};

const BAR_WIDTH: Record<number, string> = {
  1: "w-4",
  2: "w-3.5",
  3: "w-3",
  4: "w-2.5",
  5: "w-2",
  6: "w-1.5",
};

const INDENT_PX = [0, 12, 24, 34, 44, 54] as const;

function sameHeadings(a: OutlineHeading[], b: OutlineHeading[] | null) {
  return (
    b !== null &&
    a.length === b.length &&
    a.every(
      (h, i) =>
        h.key === b[i].key &&
        h.level === b[i].level &&
        h.text === b[i].text &&
        h.pos === b[i].pos,
    )
  );
}

/** Builds H1–H6 parent-child hierarchy without mutating the document. */
function buildOutlineEntries(headings: OutlineHeading[]): OutlineEntry[] {
  const entries: OutlineEntry[] = [];
  const stack: OutlineEntry[] = [];

  for (let i = 0; i < headings.length; i += 1) {
    const h = headings[i];
    while (stack.length > 0 && stack[stack.length - 1].level >= h.level) {
      stack.pop();
    }
    const parent = stack[stack.length - 1];
    if (parent) parent.hasChildren = true;

    const entry: OutlineEntry = {
      ...h,
      index: i,
      depth: Math.min(5, Math.max(0, h.level - 1)),
      hasChildren: false,
      ancestorKeys: stack.map((item) => item.key),
      parentTitle: parent ? parent.text : null,
    };
    entries.push(entry);
    stack.push(entry);
  }
  return entries;
}

/**
 * Document Outline (D47, D101): Compact minimap, Floating panel (pinnable &
 * resizable), or Docked right sidebar with H1–H6 hierarchy, multi-line titles,
 * expand/collapse groups, heading search, scroll spy, and reading progress.
 */
export function DocumentOutline({
  editor,
  noteId,
  scrollContainer,
}: {
  editor: Editor;
  noteId: string;
  scrollContainer: HTMLDivElement | null;
}) {
  const mode = useOutlineStore((s) => s.mode);
  const width = useOutlineStore((s) => s.width);
  const pinned = useOutlineStore((s) => s.pinned);
  const collapsed = useOutlineStore((s) => s.collapsed);
  const collapsedGroupsMap = useOutlineStore((s) => s.collapsedGroups);
  const setMode = useOutlineStore((s) => s.setMode);
  const setWidth = useOutlineStore((s) => s.setWidth);
  const togglePinned = useOutlineStore((s) => s.togglePinned);
  const setCollapsed = useOutlineStore((s) => s.setCollapsed);
  const toggleGroup = useOutlineStore((s) => s.toggleGroup);
  const setGroupsCollapsed = useOutlineStore((s) => s.setGroupsCollapsed);

  const isDesktop = useMediaQuery("(min-width: 768px)");
  const canDock = useMediaQuery("(min-width: 1024px)");

  // Responsive fallback: Docked falls back to Floating below 1024px, without
  // overwriting the saved desktop preference.
  const effectiveMode: OutlineMode = !isDesktop
    ? "floating"
    : mode === "docked" && !canDock
      ? "floating"
      : mode;

  // Compact hover/click popover open state (not persisted).
  const [compactOpen, setCompactOpen] = useState(false);
  // Mobile floating sheet open state (starts closed on phones).
  const [mobileOpen, setMobileOpen] = useState(false);
  // Search query (per open session, cleared on note change via key or effect).
  const [query, setQuery] = useState("");
  const [resizing, setResizing] = useState(false);

  const panelRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Extract H1–H6 headings directly from the live Tiptap document.
  const headings = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const found: OutlineHeading[] = [];
      let index = 0;
      e.state.doc.descendants((node, pos) => {
        // A toggle heading (D119) is listed at its summary line; its content is walked too.
        const toggleLevel =
          node.type.name === "details" ? Number(node.attrs.heading) || 0 : 0;
        if (toggleLevel && node.firstChild) {
          const text = node.firstChild.textContent.trim();
          if (text) {
            found.push({
              key:
                typeof node.attrs.id === "string" && node.attrs.id
                  ? node.attrs.id
                  : `h-${index}`,
              level: toggleLevel,
              text,
              pos: pos + 1,
            });
            index += 1;
          }
          return true;
        }
        if (node.type.name !== "heading") return true;
        const text = node.textContent.trim();
        if (text) {
          const blockId =
            typeof node.attrs.id === "string" && node.attrs.id
              ? node.attrs.id
              : `h-${index}`;
          found.push({
            key: blockId,
            level: Number(node.attrs.level) || 1,
            text,
            pos,
          });
          index += 1;
        }
        return false;
      });
      return found;
    },
    equalityFn: sameHeadings,
  });

  const entries = useMemo(() => buildOutlineEntries(headings), [headings]);

  const collapsedSet = useMemo(
    () => new Set(collapsedGroupsMap[noteId] ?? []),
    [collapsedGroupsMap, noteId],
  );

  const collapsibleKeys = useMemo(
    () => entries.filter((e) => e.hasChildren).map((e) => e.key),
    [entries],
  );
  const allGroupsCollapsed =
    collapsibleKeys.length > 0 &&
    collapsibleKeys.every((k) => collapsedSet.has(k));

  const { activeIndex, progress } = useScrollSpy(
    editor,
    headings,
    scrollContainer,
  );

  // Close unpinned Floating or Compact popover on outside click / Escape.
  const shouldDismissOutside =
    (effectiveMode === "compact" && compactOpen) ||
    (effectiveMode === "floating" && isDesktop && !collapsed && !pinned) ||
    (!isDesktop && mobileOpen);

  useEffect(() => {
    if (!shouldDismissOutside) return;
    const onPointerDown = (event: PointerEvent) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      if (!isDesktop) setMobileOpen(false);
      else if (effectiveMode === "compact") setCompactOpen(false);
      else setCollapsed(true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (query) {
        setQuery("");
        return;
      }
      if (!isDesktop) setMobileOpen(false);
      else if (effectiveMode === "compact") setCompactOpen(false);
      else setCollapsed(true);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [shouldDismissOutside, isDesktop, effectiveMode, query, setCollapsed]);

  // Keep the active heading visible inside the Outline's own scroll area.
  useEffect(() => {
    if (activeIndex < 0 || query.trim()) return;
    const list = listRef.current;
    if (!list) return;
    const activeEl = list.querySelector<HTMLElement>(
      `[data-outline-index="${activeIndex}"]`,
    );
    if (!activeEl) return;
    const listRect = list.getBoundingClientRect();
    const itemRect = activeEl.getBoundingClientRect();
    if (
      itemRect.top < listRect.top + 8 ||
      itemRect.bottom > listRect.bottom - 8
    ) {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, query]);

  const goTo = useCallback(
    (pos: number) => {
      const target = editor.view.nodeDOM(pos);
      if (target instanceof HTMLElement) {
        const reduce = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        target.scrollIntoView({
          behavior: reduce ? "auto" : "smooth",
          block: "start",
        });
      }
      editor
        .chain()
        .setTextSelection(pos + 1)
        .focus(undefined, { scrollIntoView: false })
        .run();

      if (!isDesktop) setMobileOpen(false);
      else if (effectiveMode === "compact") setCompactOpen(false);
      else if (effectiveMode === "floating" && !pinned) setCollapsed(true);
    },
    [editor, isDesktop, effectiveMode, pinned, setCollapsed],
  );

  // Left-edge drag resize for Floating & Docked panels.
  const startResize = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = width;
      setResizing(true);

      const onMove = (e: PointerEvent) => {
        const delta = startX - e.clientX;
        setWidth(clampOutlineWidth(startWidth + delta));
      };
      const onUp = () => {
        setResizing(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [width, setWidth],
  );

  if (headings.length === 0) return null;

  const trimmedQuery = query.trim().toLowerCase();
  const visibleEntries = trimmedQuery
    ? entries.filter((e) => e.text.toLowerCase().includes(trimmedQuery))
    : entries.filter(
        (e) => !e.ancestorKeys.some((anc) => collapsedSet.has(anc)),
      );

  const renderPanelContent = (panelMode: OutlineMode) => (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header: title, reading progress %, mode switcher, pin/collapse */}
      <div className="flex shrink-0 items-center gap-1 border-b px-2.5 py-2">
        <span className="truncate text-xs font-semibold text-foreground">
          Outline
        </span>
        <span
          className="rounded bg-muted px-1.5 py-0.5 text-3xs font-medium tabular-nums text-muted-foreground"
          title="Reading progress"
        >
          {progress}%
        </span>

        <div className="ml-auto flex items-center gap-0.5">
          {collapsibleKeys.length > 0 && !trimmedQuery && (
            <button
              type="button"
              onClick={() =>
                setGroupsCollapsed(
                  noteId,
                  allGroupsCollapsed ? [] : collapsibleKeys,
                )
              }
              title={
                allGroupsCollapsed ? "Expand all groups" : "Collapse all groups"
              }
              aria-label={
                allGroupsCollapsed ? "Expand all groups" : "Collapse all groups"
              }
              className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {allGroupsCollapsed ? (
                <ChevronsUpDown className="size-3.5" aria-hidden />
              ) : (
                <ChevronsDownUp className="size-3.5" aria-hidden />
              )}
            </button>
          )}

          {isDesktop && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode("compact");
                  setCompactOpen(false);
                }}
                title="Compact minimap mode"
                aria-label="Compact minimap mode"
                aria-pressed={panelMode === "compact"}
                className={cn(
                  "flex size-6 items-center justify-center rounded transition-colors hover:bg-muted hover:text-foreground",
                  panelMode === "compact"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground",
                )}
              >
                <List className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setMode("floating")}
                title="Floating panel mode"
                aria-label="Floating panel mode"
                aria-pressed={panelMode === "floating"}
                className={cn(
                  "flex size-6 items-center justify-center rounded transition-colors hover:bg-muted hover:text-foreground",
                  panelMode === "floating"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground",
                )}
              >
                <PictureInPicture2 className="size-3.5" aria-hidden />
              </button>
              {canDock && (
                <button
                  type="button"
                  onClick={() => setMode("docked")}
                  title="Docked sidebar mode"
                  aria-label="Docked sidebar mode"
                  aria-pressed={panelMode === "docked"}
                  className={cn(
                    "flex size-6 items-center justify-center rounded transition-colors hover:bg-muted hover:text-foreground",
                    panelMode === "docked"
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  <PanelRight className="size-3.5" aria-hidden />
                </button>
              )}
            </>
          )}

          {panelMode === "floating" && isDesktop && (
            <button
              type="button"
              onClick={togglePinned}
              title={pinned ? "Unpin outline" : "Pin outline"}
              aria-label={pinned ? "Unpin outline" : "Pin outline"}
              aria-pressed={pinned}
              className={cn(
                "flex size-6 items-center justify-center rounded transition-colors hover:bg-muted hover:text-foreground",
                pinned ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {pinned ? (
                <Pin className="size-3.5" aria-hidden />
              ) : (
                <PinOff className="size-3.5" aria-hidden />
              )}
            </button>
          )}

          {panelMode !== "compact" && (
            <button
              type="button"
              onClick={() => {
                if (!isDesktop) setMobileOpen(false);
                else setCollapsed(true);
              }}
              title="Collapse outline"
              aria-label="Collapse outline"
              className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {panelMode === "docked" ? (
                <PanelRightClose className="size-3.5" aria-hidden />
              ) : (
                <X className="size-3.5" aria-hidden />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Reading progress bar */}
      <div
        className="h-0.5 w-full shrink-0 bg-muted"
        role="progressbar"
        aria-label="Reading progress"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full bg-foreground/50 transition-[width] duration-(--motion-fast) ease-(--ease-calm)"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Search headings */}
      {headings.length >= 4 && (
        <div className="shrink-0 border-b px-2 py-1.5">
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground"
              aria-hidden
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && query) {
                  e.stopPropagation();
                  setQuery("");
                }
              }}
              placeholder="Search headings…"
              aria-label="Search headings"
              className="h-7 w-full rounded-md bg-muted/60 pr-6 pl-7 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear heading search"
                className="absolute right-1.5 flex size-4 items-center justify-center rounded text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" aria-hidden />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Heading list (independent scroll) */}
      <ol
        ref={listRef}
        id="document-outline-list"
        className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-1.5 text-[13px]"
      >
        {visibleEntries.length === 0 ? (
          <li className="px-2 py-4 text-center text-xs text-muted-foreground">
            No matching headings
          </li>
        ) : (
          visibleEntries.map((entry) => {
            const isActive = entry.index === activeIndex;
            const isGroupCollapsed = collapsedSet.has(entry.key);
            const indent = trimmedQuery ? 0 : (INDENT_PX[entry.depth] ?? 54);

            return (
              <li
                key={entry.key}
                data-outline-index={entry.index}
                className="relative flex items-start"
                style={{ paddingLeft: `${indent}px` }}
              >
                {isActive && (
                  <motion.span
                    layoutId={`toc-active-${panelMode}`}
                    aria-hidden="true"
                    className="absolute inset-y-1 left-0.5 w-0.5 rounded-full bg-brand"
                    transition={SPRING_PLAYFUL}
                  />
                )}

                {entry.hasChildren && !trimmedQuery ? (
                  <button
                    type="button"
                    aria-expanded={!isGroupCollapsed}
                    aria-label={
                      isGroupCollapsed
                        ? `Expand ${entry.text}`
                        : `Collapse ${entry.text}`
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleGroup(noteId, entry.key);
                    }}
                    className="mt-1 flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <ChevronRight
                      className={cn(
                        "size-3 transition-transform duration-(--motion-fast)",
                        !isGroupCollapsed && "rotate-90",
                      )}
                      aria-hidden
                    />
                  </button>
                ) : (
                  <span className="w-4 shrink-0" aria-hidden />
                )}

                <button
                  type="button"
                  aria-current={isActive ? "location" : undefined}
                  title={entry.text}
                  onClick={() => goTo(entry.pos)}
                  className={cn(
                    "min-w-0 flex-1 rounded-md px-1.5 py-1 text-left leading-snug transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:bg-muted",
                    isActive
                      ? "bg-muted/70 font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                    entry.level === 1 && "font-medium",
                    entry.level >= 4 && "text-xs",
                  )}
                >
                  <span className="line-clamp-2 break-words">{entry.text}</span>
                  {trimmedQuery && entry.parentTitle && (
                    <span className="mt-0.5 block truncate text-3xs font-normal text-muted-foreground/80">
                      in {entry.parentTitle}
                    </span>
                  )}
                </button>
              </li>
            );
          })
        )}
      </ol>
    </div>
  );

  // Mobile (< 768px): compact button top-right that opens a Floating overlay.
  if (!isDesktop) {
    return (
      <nav
        ref={panelRef}
        aria-label="Document Outline"
        className="absolute top-3 right-3 z-20"
      >
        {!mobileOpen ? (
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={false}
            aria-label="Open Document Outline"
            title="Document Outline"
            className="flex h-8 items-center gap-1.5 rounded-full border bg-popover/95 px-2.5 text-xs font-medium text-popover-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-muted"
          >
            <List className="size-3.5" aria-hidden />
            <span className="tabular-nums text-muted-foreground">
              {progress}%
            </span>
          </button>
        ) : (
          <div className="motion-pop flex max-h-[70vh] w-[min(calc(100vw-1.5rem),320px)] flex-col overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg">
            {renderPanelContent("floating")}
          </div>
        )}
      </nav>
    );
  }

  // Desktop Docked Sidebar mode: flex sibling right of scrollArea.
  if (effectiveMode === "docked") {
    if (collapsed) {
      return (
        <aside
          ref={panelRef}
          aria-label="Document Outline"
          className="relative z-10 flex h-full shrink-0 flex-col items-center border-l bg-background/75 px-1 py-3 backdrop-blur-md dark:bg-popover/75"
        >
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title="Expand Document Outline"
            aria-label="Expand Document Outline"
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <List className="size-4" aria-hidden />
          </button>
          <span
            className="mt-2 text-3xs font-medium tabular-nums text-muted-foreground"
            title="Reading progress"
          >
            {progress}%
          </span>
        </aside>
      );
    }

    return (
      <aside
        ref={panelRef}
        aria-label="Document Outline"
        style={{ width }}
        className={cn(
          // Docked: slides in from the end when opened (D130).
          "motion-slide-in-end relative z-10 flex h-full shrink-0 flex-col border-l bg-background/80 backdrop-blur-md dark:bg-popover/80",
          resizing && "select-none",
        )}
      >
        {/* Left resize handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Document Outline"
          aria-valuenow={width}
          aria-valuemin={OUTLINE_WIDTH.min}
          aria-valuemax={OUTLINE_WIDTH.max}
          title="Drag to resize, double-click to reset"
          onPointerDown={startResize}
          onDoubleClick={() => setWidth(OUTLINE_WIDTH.default)}
          className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize hover:bg-primary/20"
        />
        {renderPanelContent("docked")}
      </aside>
    );
  }

  // Desktop Floating panel mode: pinned or dismissible floating card, resizable.
  if (effectiveMode === "floating") {
    if (collapsed) {
      return (
        <nav
          ref={panelRef}
          aria-label="Document Outline"
          className="absolute top-1/2 right-4 z-20 -translate-y-1/2"
        >
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-expanded={false}
            title="Open Document Outline"
            aria-label="Open Document Outline"
            className="flex h-8 items-center gap-1.5 rounded-full border border-border/60 bg-background/80 px-2.5 text-xs font-medium text-popover-foreground shadow-sm backdrop-blur-md transition-colors hover:bg-muted dark:bg-popover/80"
          >
            <List className="size-3.5" aria-hidden />
            <span>Outline</span>
            <span className="tabular-nums text-muted-foreground">
              {progress}%
            </span>
          </button>
        </nav>
      );
    }

    return (
      <nav
        ref={panelRef}
        aria-label="Document Outline"
        style={{ width }}
        className={cn(
          "motion-pop absolute top-1/2 right-4 z-20 flex max-h-[min(76vh,calc(100%-3rem))] -translate-y-1/2 flex-col overflow-hidden rounded-lg border border-border/60 bg-background/85 text-popover-foreground shadow-md backdrop-blur-md dark:bg-popover/85",
          resizing && "select-none",
        )}
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Document Outline"
          aria-valuenow={width}
          aria-valuemin={OUTLINE_WIDTH.min}
          aria-valuemax={OUTLINE_WIDTH.max}
          title="Drag to resize, double-click to reset"
          onPointerDown={startResize}
          onDoubleClick={() => setWidth(OUTLINE_WIDTH.default)}
          className="absolute inset-y-0 left-0 z-20 w-1.5 cursor-col-resize hover:bg-primary/20"
        />
        {renderPanelContent("floating")}
      </nav>
    );
  }

  // Desktop Compact mode: centered minimap bars with soft translucent background + hover/click popover.
  return (
    <nav
      ref={panelRef}
      aria-label="Document Outline"
      className="group absolute top-1/2 right-4 z-20 -translate-y-1/2"
    >
      <button
        type="button"
        aria-expanded={compactOpen}
        aria-controls="document-outline-list"
        title={`Document Outline (${progress}%)`}
        className="flex flex-col items-end gap-1.5 rounded-lg border border-border/50 bg-background/75 px-2 py-2.5 shadow-xs backdrop-blur-sm outline-none transition-colors hover:bg-background/90 focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-popover/75 dark:hover:bg-popover/90"
        onClick={() => setCompactOpen((open) => !open)}
      >
        <span className="sr-only">Document Outline</span>
        {headings.slice(0, 40).map((heading, index) => (
          <span
            key={heading.key}
            aria-hidden="true"
            className={cn(
              "h-0.5 rounded-full transition-colors duration-(--motion-base) ease-(--ease-calm)",
              index === activeIndex ? "bg-brand" : "bg-muted-foreground/45",
              BAR_WIDTH[heading.level] ?? "w-1.5",
            )}
          />
        ))}
      </button>

      <div
        style={{ width }}
        className={cn(
          "absolute top-1/2 right-0 flex max-h-[min(72vh,calc(100vh-10rem))] -translate-y-1/2 flex-col overflow-hidden rounded-lg border border-border/60 bg-background/85 text-popover-foreground shadow-md backdrop-blur-md transition-opacity duration-(--motion-base) ease-(--ease-calm) dark:bg-popover/85",
          compactOpen
            ? "visible opacity-100"
            : "invisible opacity-0 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100",
        )}
      >
        {renderPanelContent("compact")}
      </div>
    </nav>
  );
}

/**
 * Tracks both the active heading index (Scroll Spy) and overall reading
 * progress (0–100%) on the editor's scroll container inside one rAF pass.
 */
function useScrollSpy(
  editor: Editor,
  headings: OutlineHeading[],
  scrollContainer: HTMLDivElement | null,
) {
  const [state, setState] = useState({ activeIndex: -1, progress: 0 });

  useEffect(() => {
    const scroller =
      scrollContainer ??
      editor.view.dom.closest<HTMLElement>(".overflow-y-auto");
    if (!scroller || headings.length === 0) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      const rect = scroller.getBoundingClientRect();
      const line = rect.top + 96;
      let found = -1;
      for (let i = 0; i < headings.length; i += 1) {
        const element = editor.view.nodeDOM(headings[i].pos);
        if (
          element instanceof HTMLElement &&
          element.getBoundingClientRect().top <= line
        ) {
          found = i;
        }
      }
      const maxScroll = scroller.scrollHeight - scroller.clientHeight;
      const pct =
        maxScroll <= 1
          ? 100
          : Math.min(
              100,
              Math.max(0, Math.round((scroller.scrollTop / maxScroll) * 100)),
            );
      setState((prev) =>
        prev.activeIndex === found && prev.progress === pct
          ? prev
          : { activeIndex: found, progress: pct },
      );
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [editor, headings, scrollContainer]);

  return state;
}
