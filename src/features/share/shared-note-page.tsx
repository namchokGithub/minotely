import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import { useParams } from "react-router";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import {
  Clock,
  Eye,
  FileX2,
  Globe,
  Minus,
  Moon,
  Plus,
  Search,
  Sun,
  Type,
  X,
} from "lucide-react";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { editorExtensions } from "@/features/editor/extensions";
import { FindBar } from "@/features/editor/find-bar";
import {
  FindReplace,
  INITIAL_FIND,
  type FindState,
} from "@/features/editor/find-replace";
import { ListFold } from "@/features/editor/list-fold";
import { PublicPageStatsBar } from "@/features/editor/page-stats-bar";
import { PAGE_WIDTHS, type PageWidth } from "@/features/editor/page-width";
import {
  DEFAULT_ZOOM,
  nextZoom,
  ZOOM_LEVELS,
} from "@/features/editor/page-zoom";
import { textFontsOf } from "@/features/editor/text-font";
import { NoteIconView } from "@/features/notes/note-icon-view";
import type { FontSize } from "@/features/settings/api";
import { fontStack, useWebFont, useWebFonts } from "@/features/settings/fonts";
import { findShortcut, shortcut } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { fetchSharedNote } from "./api";
import { useSharedReaderPrefs } from "./reader-prefs";
import {
  EMPTY_SHARED_DOC,
  formatTimeRemaining,
  isValidShareToken,
  type SharedNoteDocument,
} from "./types";

const FONT_SIZES: Record<FontSize, string> = {
  sm: "Small",
  md: "Medium",
  lg: "Large",
};

const FOLDABLE_ID_TYPES = new Set(["paragraph", "codeBlock"]);

/**
 * Assigns deterministic local-only block IDs to paragraphs and code blocks
 * after `sanitizeContentForShare` strips private UniqueIDs, so `ListFold` can
 * collapse/expand nested lists and long code blocks on shared pages without
 * leaking internal block IDs in Firestore.
 */
function assignLocalFoldIds(root: JSONContent): JSONContent {
  let seq = 0;
  const walk = (node: JSONContent): JSONContent => {
    const needsId =
      typeof node.type === "string" &&
      FOLDABLE_ID_TYPES.has(node.type) &&
      !node.attrs?.id;
    const attrs = needsId ? { ...node.attrs, id: `s-${++seq}` } : node.attrs;
    const content = node.content ? node.content.map(walk) : undefined;
    if (!needsId && !content) return node;
    return {
      ...node,
      ...(attrs !== undefined ? { attrs } : {}),
      ...(content !== undefined ? { content } : {}),
    };
  };
  return walk(root);
}

function parseSharedDoc(raw: string): JSONContent {
  try {
    return assignLocalFoldIds(
      JSON.parse(raw || EMPTY_SHARED_DOC) as JSONContent,
    );
  } catch {
    return JSON.parse(EMPTY_SHARED_DOC) as JSONContent;
  }
}

export function SharedNoteView({
  shared,
  previewBanner,
  onClosePreview,
}: {
  shared: SharedNoteDocument;
  previewBanner?: boolean;
  onClosePreview?: () => void;
}) {
  const fontFamily = shared.fontFamily ?? "sans";
  useWebFont(fontFamily);

  const {
    prefs,
    isDark,
    setFontSize,
    setPageWidth,
    setPageZoom,
    toggleTheme,
    resetReader,
  } = useSharedReaderPrefs(Boolean(previewBanner));

  const [find, setFind] = useState<FindState>(INITIAL_FIND);
  const updateFind = useCallback(
    (patch: Partial<FindState>) => setFind((f) => ({ ...f, ...patch })),
    [],
  );

  const initialContent = useMemo(
    () => parseSharedDoc(shared.content),
    [shared.content],
  );

  const extensions = useMemo(
    () => [
      ...editorExtensions,
      FindReplace,
      ListFold.configure({
        storageKey: previewBanner
          ? null
          : `minotely:shared-folds:${shared.token}`,
      }),
    ],
    [previewBanner, shared.token],
  );

  const editor = useEditor(
    {
      extensions,
      content: initialContent,
      editable: false,
      editorProps: {
        attributes: {
          class: "minotely-editor outline-none",
        },
      },
    },
    [initialContent, extensions],
  );

  const inlineFonts = editor ? textFontsOf(editor.state.doc) : "";
  useWebFonts(inlineFonts);

  const openFind = useCallback(() => {
    if (!editor) return;
    const { from, to, empty, $from, $to } = editor.state.selection;
    const picked =
      !empty && $from.sameParent($to)
        ? editor.state.doc.textBetween(from, to)
        : "";
    setFind((f) => ({
      ...f,
      open: true,
      showReplace: false,
      search: picked && picked.length <= 200 ? picked : f.search,
      anchor: from,
      focusKey: f.focusKey + 1,
    }));
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const kind = findShortcut(event);
      if (kind !== "find") return;
      if (
        !previewBanner &&
        event.target instanceof Element &&
        event.target.closest('[role="dialog"], [role="alertdialog"]')
      ) {
        return;
      }
      event.preventDefault();
      openFind();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editor, openFind, previewBanner]);

  useEffect(() => {
    if (!previewBanner || !find.open) return;
    const onEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.isComposing
      ) {
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest(
          '[role="menu"], [role="listbox"], [data-radix-popper-content-wrapper]',
        )
      ) {
        return;
      }
      event.preventDefault();
      updateFind({ open: false });
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [previewBanner, find.open, updateFind]);

  useEffect(() => {
    if (previewBanner) return;
    const prev = document.title;
    const name = shared.title.trim();
    document.title = name ? `Minotely | ${name}` : "Minotely";
    return () => {
      document.title = prev;
    };
  }, [shared.title, previewBanner]);

  const bg = shared.background;
  const hasBgImage = Boolean(bg?.imageUrl);
  const bgOpacity = bg ? bg.opacity / 100 : 1;
  const bgBrightness = bg ? 1 + bg.brightness / 100 : 1;
  const isDefaultReader =
    prefs.fontSize === "md" &&
    prefs.pageWidth === "default" &&
    prefs.pageZoom === DEFAULT_ZOOM;

  return (
    <div
      className={cn(
        "relative flex flex-col bg-background text-foreground",
        previewBanner ? "h-full" : "h-dvh",
      )}
    >
      {/* Minimal public header: reader controls only — no Library, Books, Notes, or editing tools. */}
      <header className="sticky top-0 z-20 flex h-11 shrink-0 items-center justify-between gap-2 border-b bg-background/90 px-3 text-xs backdrop-blur sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <img
            src="/logo.png"
            alt=""
            className="size-4 shrink-0 rounded-xs"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
          <span className="font-semibold tracking-tight">Minotely</span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border bg-muted/60 px-2 py-0.5 text-[11px] text-muted-foreground">
            {previewBanner ? (
              <>
                <Eye className="size-3" aria-hidden />
                <span className="hidden xs:inline sm:inline">
                  Visitor preview
                </span>
                <span className="sm:hidden">Preview</span>
              </>
            ) : (
              <>
                <Globe className="size-3" aria-hidden />
                <span>{shared.mode === "live" ? "Live" : "Snapshot"}</span>
                <span className="hidden sm:inline">· Read-only</span>
              </>
            )}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <span className="mr-1 hidden items-center gap-1 text-[11px] text-muted-foreground sm:inline-flex">
            <Clock className="size-3" aria-hidden />
            {formatTimeRemaining(shared.expiresAt)}
          </span>

          {/* Search in page */}
          <Button
            variant={find.open ? "secondary" : "ghost"}
            size="icon-sm"
            className="shrink-0"
            aria-label="Find in page"
            title={`Find in page (${shortcut("F")})`}
            onClick={() => {
              if (find.open) updateFind({ open: false });
              else openFind();
            }}
          >
            <Search />
          </Button>

          {/* Zoom control (desktop / tablet) */}
          <div className="hidden shrink-0 items-center md:flex">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Zoom out"
              title="Zoom out"
              disabled={prefs.pageZoom === ZOOM_LEVELS[0]}
              onClick={() => setPageZoom(nextZoom(prefs.pageZoom, -1))}
            >
              <Minus />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="xs"
                  className="w-12 justify-center tabular-nums"
                  aria-label={`Zoom ${prefs.pageZoom}%`}
                  title="Zoom"
                >
                  {prefs.pageZoom}%
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-32">
                <DropdownMenuRadioGroup
                  value={String(prefs.pageZoom)}
                  onValueChange={(value) => setPageZoom(Number(value))}
                >
                  {ZOOM_LEVELS.map((level) => (
                    <DropdownMenuRadioItem key={level} value={String(level)}>
                      {level}%
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={prefs.pageZoom === DEFAULT_ZOOM}
                  onSelect={() => setPageZoom(DEFAULT_ZOOM)}
                >
                  Reset to 100%
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Zoom in"
              title="Zoom in"
              disabled={prefs.pageZoom === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
              onClick={() => setPageZoom(nextZoom(prefs.pageZoom, 1))}
            >
              <Plus />
            </Button>
          </div>

          {/* Light / Dark mode toggle */}
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            onClick={toggleTheme}
          >
            {isDark ? <Sun /> : <Moon />}
          </Button>

          {/* Reader appearance menu (T): text size + page width */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="shrink-0"
                aria-label="Reading appearance"
                title="Text size & page width"
              >
                <Type />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuLabel>Text size</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={prefs.fontSize}
                onValueChange={(value) => setFontSize(value as FontSize)}
              >
                {(Object.keys(FONT_SIZES) as FontSize[]).map((key) => (
                  <DropdownMenuRadioItem key={key} value={key}>
                    {FONT_SIZES[key]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Page width</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={prefs.pageWidth}
                onValueChange={(value) => setPageWidth(value as PageWidth)}
              >
                {(Object.keys(PAGE_WIDTHS) as PageWidth[]).map((key) => (
                  <DropdownMenuRadioItem key={key} value={key}>
                    {PAGE_WIDTHS[key].label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={isDefaultReader}
                onSelect={resetReader}
              >
                Reset to default
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {previewBanner && onClosePreview && (
            <>
              <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
              <Button
                variant="ghost"
                size="icon-sm"
                className="shrink-0"
                aria-label="Close preview"
                title="Close preview"
                onClick={onClosePreview}
              >
                <X />
              </Button>
            </>
          )}
        </div>
      </header>

      {/* Page canvas */}
      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
        style={
          bg?.color && !hasBgImage ? { backgroundColor: bg.color } : undefined
        }
      >
        {hasBgImage && bg && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-0 bg-cover bg-no-repeat"
            style={{
              backgroundImage: `url("${bg.imageUrl}")`,
              backgroundPosition: `${bg.x ?? 50}% ${bg.y ?? 50}%`,
              backgroundSize:
                bg.zoom && bg.zoom !== 100 ? `${bg.zoom}%` : "cover",
              opacity: bgOpacity,
              filter:
                bgBrightness !== 1 ? `brightness(${bgBrightness})` : undefined,
            }}
          />
        )}

        <div className="relative z-10 flex-1 overflow-y-auto">
          <article
            style={
              {
                fontFamily: fontStack(fontFamily),
                maxWidth: PAGE_WIDTHS[prefs.pageWidth].maxWidth,
                "--page-zoom": prefs.pageZoom / 100,
              } as CSSProperties
            }
            className={cn(
              `paper-${shared.paperStyle}`,
              `editor-size-${prefs.fontSize}`,
              prefs.pageZoom !== DEFAULT_ZOOM && "md:[zoom:var(--page-zoom)]",
              "relative mx-auto flex min-h-full w-full flex-col bg-background px-4 pt-6 pb-16 sm:px-8 sm:pt-8",
              (shared.paperStyle === "lined" ||
                shared.paperStyle === "margin") &&
                "pl-14 before:absolute before:inset-y-0 before:left-9 before:w-0.5 before:bg-red-500/75 sm:pl-20 sm:before:left-12 dark:before:bg-red-400/60",
            )}
          >
            {shared.cover && (
              <div className="relative -mx-4 -mt-6 mb-4 h-44 overflow-hidden sm:-mx-8 sm:-mt-8 sm:h-56">
                <div
                  className="size-full bg-cover bg-no-repeat"
                  style={{
                    backgroundImage: `url("${shared.cover.imageUrl}")`,
                    backgroundPosition: `${shared.cover.x}% ${shared.cover.y}%`,
                    backgroundSize:
                      shared.cover.zoom !== 100
                        ? `${shared.cover.zoom}%`
                        : "cover",
                  }}
                />
              </div>
            )}

            {shared.cover && shared.icon && (
              <div className="note-cover-icon">
                <span className="flex size-16 items-center justify-center rounded-xl border bg-background text-4xl shadow-xs">
                  <NoteIconView icon={shared.icon} className="size-10" />
                </span>
              </div>
            )}

            <div className="note-title-row mb-4 flex items-center gap-2.5">
              {!shared.cover && shared.icon && (
                <span className="flex size-9 shrink-0 items-center justify-center text-2xl">
                  <NoteIconView icon={shared.icon} className="size-7" />
                </span>
              )}
              <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                {shared.title.trim() || "Untitled"}
              </h1>
            </div>

            <div className="note-content flex-1">
              {editor && <EditorContent editor={editor} />}
            </div>
          </article>
        </div>

        {editor && find.open && (
          <FindBar
            editor={editor}
            state={find}
            onChange={updateFind}
            readOnly
          />
        )}
      </div>

      {editor && (
        <PublicPageStatsBar
          editor={editor}
          title={shared.title}
          coverUrl={shared.cover?.imageUrl ?? null}
        />
      )}
    </div>
  );
}

export default function SharedNotePage() {
  const { shareToken } = useParams();
  const validToken = isValidShareToken(shareToken) ? shareToken : null;
  const [result, setResult] = useState<{
    token: string;
    doc: SharedNoteDocument | null;
  } | null>(null);

  useEffect(() => {
    if (!validToken) return;
    let cancelled = false;
    fetchSharedNote(validToken).then((doc) => {
      if (!cancelled) setResult({ token: validToken, doc });
    });
    return () => {
      cancelled = true;
    };
  }, [validToken]);

  const loading = Boolean(validToken && result?.token !== validToken);
  const doc = validToken && result?.token === validToken ? result.doc : null;

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background text-muted-foreground">
        <Spinner className="size-5" />
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-center text-foreground">
        <div className="flex size-12 items-center justify-center rounded-full border bg-muted/40 text-muted-foreground">
          <FileX2 className="size-5" aria-hidden />
        </div>
        <h1 className="text-base font-semibold">
          This shared note is no longer available
        </h1>
        <p className="max-w-sm text-xs text-muted-foreground">
          The link may have expired, been regenerated, or been turned off by its
          owner.
        </p>
      </div>
    );
  }

  return <SharedNoteView shared={doc} />;
}
