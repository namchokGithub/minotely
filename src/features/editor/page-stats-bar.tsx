import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  BarChart3,
  Check,
  CheckSquare,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Link2,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useUid } from "@/features/auth/auth-context";
import { useImages } from "@/features/images/api";
import type { UploadedImage } from "@/features/images/types";
import { isSecretClosed } from "@/features/notes/api";
import { descendantsOf } from "@/features/notes/tree";
import type { Note } from "@/features/notes/types";
import { thumbnail } from "@/lib/cloudinary";
import { formatSize } from "@/lib/format-size";
import { cn } from "@/lib/utils";
import { googleFaviconUrl, openLink, parseWebUrl } from "./links";
import type { ViewMode } from "./view-mode";
import { ViewModeSwitch } from "./view-mode-switch";
import { exitFocus, focusMode, runFocus } from "./block-focus";
import { FootnotesButton } from "./footnotes-button";
import {
  aggregatePageStats,
  buildImageMetaMap,
  computeSelectionStats,
  computeStatsFromJson,
  formatCompactReadingTime,
  formatReadingTime,
  type ImageInspectorItem,
  type LinkInspectorItem,
  type PageStats,
  type TextMetrics,
} from "./page-stats";

const STATS_DEBOUNCE_MS = 300;
const SELECTION_DEBOUNCE_MS = 80;

type StatsScope = "current" | "subpages";
type InspectorTab = "overview" | "links" | "images";

type PageStatsBarProps = {
  editor: Editor;
  note: Note;
  bookNotes: Note[];
  title: string;
  hidden?: boolean;
  /** Reading / Editor / Source switch (D116); none when not given. */
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
};

/**
 * Subscribes to `users/{uid}/images` only when the statistics popover is open
 * on a page that actually contains images, avoiding extra Firestore reads
 * during normal editing.
 */
function ImagesMetadataSync({
  onImages,
}: {
  onImages: (images: UploadedImage[]) => void;
}) {
  const { data } = useImages();
  useEffect(() => {
    if (data) onImages(data);
  }, [data, onImages]);
  return null;
}

export function PageStatsBar({
  editor,
  note,
  bookNotes,
  title,
  hidden = false,
  viewMode,
  onViewModeChange,
}: PageStatsBarProps) {
  const uid = useUid();
  const queryClient = useQueryClient();
  const lockedSecret = isSecretClosed(note);
  const suppressed = hidden || lockedSecret;

  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<StatsScope>("current");
  const [tab, setTab] = useState<InspectorTab>("overview");
  const [docTick, setDocTick] = useState(0);
  const [selection, setSelection] = useState<TextMetrics | null>(null);
  const [liveImages, setLiveImages] = useState<UploadedImage[] | undefined>(
    () => queryClient.getQueryData<UploadedImage[]>(["images", uid]),
  );

  // Reset scope when switching to a note with no sub-pages.
  const subNotes = useMemo(
    () => (suppressed ? [] : descendantsOf(note.id, bookNotes)),
    [suppressed, note.id, bookNotes],
  );
  const effectiveScope: StatsScope =
    scope === "subpages" && subNotes.length > 0 ? "subpages" : "current";

  // Debounce content updates from the WYSIWYG editor.
  useEffect(() => {
    if (suppressed || editor.isDestroyed) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onUpdate = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setDocTick((n) => n + 1), STATS_DEBOUNCE_MS);
    };
    editor.on("update", onUpdate);
    return () => {
      clearTimeout(timer);
      editor.off("update", onUpdate);
    };
  }, [editor, suppressed]);

  // Debounce selection updates separately so selection stats feel responsive.
  useEffect(() => {
    if (suppressed || editor.isDestroyed) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSelection = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setSelection(computeSelectionStats(editor));
      }, SELECTION_DEBOUNCE_MS);
    };
    editor.on("selectionUpdate", onSelection);
    return () => {
      clearTimeout(timer);
      editor.off("selectionUpdate", onSelection);
    };
  }, [editor, suppressed]);

  // Debounce title changes.
  const [debouncedMeta, setDebouncedMeta] = useState({ title });
  useEffect(() => {
    if (suppressed) return;
    const timer = setTimeout(() => {
      setDebouncedMeta({ title });
    }, STATS_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [title, suppressed]);

  const cachedImages =
    liveImages ?? queryClient.getQueryData<UploadedImage[]>(["images", uid]);
  const imageMeta = useMemo(
    () => buildImageMetaMap(cachedImages),
    [cachedImages],
  );

  const currentStats = useMemo<PageStats | null>(() => {
    if (suppressed) return null;
    // Reference docTick so recomputation runs after debounced editor updates.
    void docTick;
    const coverUrl = note.cover?.imageUrl ?? null;
    const pageTitle = debouncedMeta.title.trim() || "Untitled";
    if (editor.isDestroyed) return null;
    return computeStatsFromJson({
      title: debouncedMeta.title,
      doc: editor.getJSON(),
      coverUrl,
      imageMeta,
      pageTitle,
    });
  }, [
    suppressed,
    docTick,
    editor,
    debouncedMeta.title,
    note.cover?.imageUrl,
    imageMeta,
  ]);

  const stats = useMemo<PageStats | null>(() => {
    if (!currentStats) return null;
    if (effectiveScope === "current") return currentStats;
    return aggregatePageStats(currentStats, subNotes, imageMeta);
  }, [currentStats, effectiveScope, subNotes, imageMeta]);

  if (suppressed || !stats) return null;

  const activeSelection = selection;
  const shouldSyncImages = open && stats.images.length > 0;
  const numberFmt = new Intl.NumberFormat();

  return (
    <div
      data-testid="page-stats-bar"
      className="flex h-7 shrink-0 items-center justify-start border-t bg-background/90 px-2.5 text-[11px] text-muted-foreground select-none"
    >
      {shouldSyncImages && <ImagesMetadataSync onImages={setLiveImages} />}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Page statistics"
            className="inline-flex h-5 max-w-full min-w-0 items-center gap-2 rounded px-1.5 text-[11px] text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <BarChart3 className="size-3 shrink-0" aria-hidden />
            {activeSelection ? (
              <span className="truncate font-medium text-foreground">
                Selected: {numberFmt.format(activeSelection.words)}{" "}
                {activeSelection.words === 1 ? "word" : "words"}
                <span className="text-muted-foreground">
                  {" "}
                  · {numberFmt.format(activeSelection.charsWithSpaces)} chars
                </span>
              </span>
            ) : (
              <span className="truncate">
                {numberFmt.format(stats.text.words)}{" "}
                {stats.text.words === 1 ? "word" : "words"}
                <span className="hidden sm:inline">
                  {" "}
                  · {numberFmt.format(stats.text.charsWithSpaces)} chars
                </span>
              </span>
            )}

            <span className="inline-flex shrink-0 items-center gap-1">
              <Clock className="size-3" aria-hidden />
              <span className="sm:hidden">
                {formatCompactReadingTime(stats.text.readingTimeSeconds)}
              </span>
              <span className="hidden sm:inline">
                {formatReadingTime(stats.text.readingTimeSeconds)}
              </span>
            </span>

            {stats.structure.tasks.total > 0 && (
              <span className="hidden shrink-0 items-center gap-1 sm:inline-flex">
                <CheckSquare className="size-3" aria-hidden />
                {stats.structure.tasks.completed}/{stats.structure.tasks.total}{" "}
                ({stats.structure.tasks.percent}%)
              </span>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          side="top"
          sideOffset={8}
          className="w-[min(23rem,calc(100vw-1rem))] p-0"
        >
          <StatsPopoverBody
            stats={stats}
            selection={activeSelection}
            hasSubPages={subNotes.length > 0}
            scope={effectiveScope}
            onScopeChange={setScope}
            tab={tab}
            onTabChange={setTab}
          />
        </PopoverContent>
      </Popover>
      <FootnotesButton editor={editor} />
      <FocusBadge editor={editor} />
      {viewMode && onViewModeChange && (
        <ViewModeSwitch value={viewMode} onChange={onViewModeChange} />
      )}
    </div>
  );
}

/** Shown while Focus or Zoom in is on (D122); a tap shows the whole page (no Esc on phones). */
function FocusBadge({ editor }: { editor: Editor }) {
  const mode = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e && !e.isDestroyed ? focusMode(e.state) : null,
  });
  if (!mode) return null;
  return (
    <button
      type="button"
      className="motion-fade ml-auto inline-flex h-5 shrink-0 items-center gap-1 rounded bg-primary/10 px-1.5 text-[11px] text-primary transition-colors duration-150 hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      onClick={() => runFocus(editor, exitFocus)}
    >
      {mode === "zoom" ? "Zoomed in" : "Focus"}
      <span className="text-primary/70">· Esc</span>
    </button>
  );
}

export function PublicPageStatsBar({
  editor,
  title,
  coverUrl = null,
}: {
  editor: Editor;
  title: string;
  coverUrl?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<InspectorTab>("overview");
  const [selection, setSelection] = useState<TextMetrics | null>(null);

  useEffect(() => {
    if (editor.isDestroyed) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSelection = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!editor.isDestroyed) {
          setSelection(computeSelectionStats(editor));
        }
      }, SELECTION_DEBOUNCE_MS);
    };
    editor.on("selectionUpdate", onSelection);
    return () => {
      clearTimeout(timer);
      editor.off("selectionUpdate", onSelection);
    };
  }, [editor]);

  const stats = useMemo<PageStats | null>(() => {
    if (editor.isDestroyed) return null;
    return computeStatsFromJson({
      title,
      doc: editor.getJSON(),
      coverUrl,
      imageMeta: new Map(),
      pageTitle: title.trim() || "Untitled",
    });
  }, [editor, title, coverUrl]);

  if (!stats) return null;

  const numberFmt = new Intl.NumberFormat();

  return (
    <div
      data-testid="page-stats-bar"
      className="flex h-7 shrink-0 items-center justify-start border-t bg-background/90 px-2.5 text-[11px] text-muted-foreground select-none"
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Page statistics"
            className="inline-flex h-5 max-w-full min-w-0 items-center gap-2 rounded px-1.5 text-[11px] text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <BarChart3 className="size-3 shrink-0" aria-hidden />
            {selection ? (
              <span className="truncate font-medium text-foreground">
                Selected: {numberFmt.format(selection.words)}{" "}
                {selection.words === 1 ? "word" : "words"}
                <span className="text-muted-foreground">
                  {" "}
                  · {numberFmt.format(selection.charsWithSpaces)} chars
                </span>
              </span>
            ) : (
              <span className="truncate">
                {numberFmt.format(stats.text.words)}{" "}
                {stats.text.words === 1 ? "word" : "words"}
                <span className="hidden sm:inline">
                  {" "}
                  · {numberFmt.format(stats.text.charsWithSpaces)} chars
                </span>
              </span>
            )}

            <span className="inline-flex shrink-0 items-center gap-1">
              <Clock className="size-3" aria-hidden />
              <span className="sm:hidden">
                {formatCompactReadingTime(stats.text.readingTimeSeconds)}
              </span>
              <span className="hidden sm:inline">
                {formatReadingTime(stats.text.readingTimeSeconds)}
              </span>
            </span>

            {stats.structure.tasks.total > 0 && (
              <span className="hidden shrink-0 items-center gap-1 sm:inline-flex">
                <CheckSquare className="size-3" aria-hidden />
                {stats.structure.tasks.completed}/{stats.structure.tasks.total}{" "}
                ({stats.structure.tasks.percent}%)
              </span>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          side="top"
          sideOffset={8}
          className="w-[min(23rem,calc(100vw-1rem))] p-0"
        >
          <StatsPopoverBody
            stats={stats}
            selection={selection}
            hasSubPages={false}
            scope="current"
            onScopeChange={() => {}}
            tab={tab}
            onTabChange={setTab}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

function StatsPopoverBody({
  stats,
  selection,
  hasSubPages,
  scope,
  onScopeChange,
  tab,
  onTabChange,
}: {
  stats: PageStats;
  selection: TextMetrics | null;
  hasSubPages: boolean;
  scope: StatsScope;
  onScopeChange: (scope: StatsScope) => void;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
}) {
  const fmt = new Intl.NumberFormat();

  return (
    <div className="flex flex-col">
      {/* Header + Scope toggle */}
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <BarChart3 className="size-3.5 text-muted-foreground" aria-hidden />
          Page Statistics
          {scope === "subpages" && stats.pageCount > 1 && (
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
              {stats.pageCount} pages
            </span>
          )}
        </div>
        {hasSubPages && (
          <div
            role="group"
            aria-label="Statistics scope"
            className="flex rounded-md bg-muted p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => onScopeChange("current")}
              className={cn(
                "rounded px-2 py-0.5 transition-colors",
                scope === "current"
                  ? "bg-background font-medium text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Current
            </button>
            <button
              type="button"
              onClick={() => onScopeChange("subpages")}
              className={cn(
                "rounded px-2 py-0.5 transition-colors",
                scope === "subpages"
                  ? "bg-background font-medium text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              + Sub-pages
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Statistics sections"
        className="flex border-b px-2 pt-1 text-xs"
      >
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "links", label: `Links (${stats.links.length})` },
            { id: "images", label: `Images (${stats.images.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => onTabChange(item.id)}
            className={cn(
              "border-b-2 px-2.5 py-1.5 font-medium transition-colors",
              tab === item.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {stats.excludedLockedSubPages > 0 && (
        <div className="flex items-center gap-1.5 border-b bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
          <Lock className="size-3 shrink-0" aria-hidden />
          {stats.excludedLockedSubPages} locked secret{" "}
          {stats.excludedLockedSubPages === 1 ? "sub-page" : "sub-pages"}{" "}
          excluded
        </div>
      )}

      {tab === "overview" && (
        <OverviewTab stats={stats} selection={selection} fmt={fmt} />
      )}
      {tab === "links" && (
        <LinkInspectorTab
          links={stats.links}
          showPageTitle={scope === "subpages"}
        />
      )}
      {tab === "images" && (
        <ImageInspectorTab
          images={stats.images}
          showPageTitle={scope === "subpages"}
        />
      )}
    </div>
  );
}

function OverviewTab({
  stats,
  selection,
  fmt,
}: {
  stats: PageStats;
  selection: TextMetrics | null;
  fmt: Intl.NumberFormat;
}) {
  const { text, structure, documentBytes, imageSize } = stats;
  const headingDetail =
    structure.headings.total > 0
      ? `H1:${structure.headings.h1} H2:${structure.headings.h2} H3:${structure.headings.h3}`
      : undefined;

  const imageSizeLabel =
    imageSize.knownCount === 0 && imageSize.unknownCount === 0
      ? "0 B"
      : imageSize.knownCount > 0 && imageSize.unknownCount > 0
        ? `${formatSize(imageSize.knownBytes)} (+${imageSize.unknownCount} ext)`
        : imageSize.knownCount > 0
          ? formatSize(imageSize.knownBytes)
          : `${imageSize.unknownCount} external`;

  return (
    <div className="space-y-3 p-3 text-xs">
      {selection && (
        <div className="rounded-md border bg-muted/50 px-2.5 py-2">
          <div className="mb-1 text-[11px] font-medium text-muted-foreground">
            Selection
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-foreground">
            <span>
              <strong>{fmt.format(selection.words)}</strong>{" "}
              {selection.words === 1 ? "word" : "words"}
            </span>
            <span>
              <strong>{fmt.format(selection.charsWithSpaces)}</strong> chars
            </span>
            <span className="text-muted-foreground">
              {formatReadingTime(selection.readingTimeSeconds)}
            </span>
          </div>
        </div>
      )}

      {/* Primary metrics */}
      <div className="grid grid-cols-3 gap-2">
        <MetricTile label="Words" value={fmt.format(text.words)} />
        <MetricTile
          label="Characters"
          value={fmt.format(text.charsWithSpaces)}
          sub={`${fmt.format(text.charsWithoutSpaces)} no spaces`}
        />
        <MetricTile
          label="Reading time"
          value={formatCompactReadingTime(text.readingTimeSeconds)}
          sub={formatReadingTime(text.readingTimeSeconds)}
        />
      </div>

      {/* Task progress */}
      {structure.tasks.total > 0 && (
        <div className="space-y-1 rounded-md border px-2.5 py-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium">Task progress</span>
            <span className="text-muted-foreground">
              {structure.tasks.completed}/{structure.tasks.total} (
              {structure.tasks.percent}%)
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={structure.tasks.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Task completion progress"
            className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-(--motion-base) ease-(--ease-calm)"
              style={{ width: `${structure.tasks.percent}%` }}
            />
          </div>
        </div>
      )}

      {/* Structure breakdown */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t pt-2.5">
        <CountRow label="Paragraphs" value={fmt.format(structure.paragraphs)} />
        <CountRow
          label="Headings"
          value={fmt.format(structure.headings.total)}
          title={headingDetail}
        />
        <CountRow label="Links" value={fmt.format(structure.links)} />
        <CountRow label="Images" value={fmt.format(structure.images)} />
        <CountRow label="Tables" value={fmt.format(structure.tables)} />
        <CountRow
          label="Code blocks"
          value={fmt.format(structure.codeBlocks)}
        />
        <CountRow label="List items" value={fmt.format(structure.listItems)} />
        <CountRow
          label="Tasks"
          value={
            structure.tasks.total > 0
              ? `${structure.tasks.completed}/${structure.tasks.total}`
              : "0"
          }
        />
        <CountRow label="Dividers" value={fmt.format(structure.dividers)} />
        <CountRow label="Callouts" value={fmt.format(structure.callouts)} />
      </div>

      {/* Sizes */}
      <div className="flex items-center justify-between gap-2 border-t pt-2.5 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <FileText className="size-3" aria-hidden />
          Doc:{" "}
          <strong className="text-foreground">
            {formatSize(documentBytes)}
          </strong>
        </span>
        <span className="inline-flex items-center gap-1">
          <HardDrive className="size-3" aria-hidden />
          Images: <strong className="text-foreground">{imageSizeLabel}</strong>
        </span>
      </div>
    </div>
  );
}

function MetricTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-md border bg-muted/30 px-2 py-1.5">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
      {sub && (
        <div className="truncate text-[10px] text-muted-foreground" title={sub}>
          {sub}
        </div>
      )}
    </div>
  );
}

function CountRow({
  label,
  value,
  title,
}: {
  label: string;
  value: string;
  title?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2" title={title}>
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

function LinkInspectorTab({
  links,
  showPageTitle,
}: {
  links: LinkInspectorItem[];
  showPageTitle: boolean;
}) {
  const [copiedHref, setCopiedHref] = useState<string | null>(null);

  if (links.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-xs text-muted-foreground">
        <Link2 className="size-4 opacity-60" aria-hidden />
        No links in this scope
      </div>
    );
  }

  const copy = (href: string) => {
    void navigator.clipboard.writeText(href).then(() => {
      setCopiedHref(href);
      setTimeout(
        () => setCopiedHref((cur) => (cur === href ? null : cur)),
        1400,
      );
    });
  };

  return (
    <div className="max-h-72 overflow-y-auto divide-y">
      {links.map((item, idx) => (
        <div
          key={`${item.pageTitle ?? ""}:${item.href}:${idx}`}
          className="flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted/40"
        >
          <InspectorFavicon href={item.href} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-medium">{item.text}</span>
              {item.count > 1 && (
                <span className="shrink-0 rounded bg-muted px-1 text-[10px] text-muted-foreground">
                  ×{item.count}
                </span>
              )}
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              {item.href}
            </div>
            {showPageTitle && item.pageTitle && (
              <div className="truncate text-[10px] text-muted-foreground/80">
                in {item.pageTitle}
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Copy link URL"
              onClick={() => copy(item.href)}
            >
              {copiedHref === item.href ? <Check /> : <Copy />}
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Open link in new tab"
              onClick={() => openLink(item.href)}
            >
              <ExternalLink />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function InspectorFavicon({ href }: { href: string }) {
  const url = parseWebUrl(href);
  const [failed, setFailed] = useState(false);

  if (!url || failed) {
    return (
      <Globe className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
    );
  }

  return (
    <img
      src={googleFaviconUrl(url.hostname)}
      alt=""
      width={14}
      height={14}
      referrerPolicy="no-referrer"
      className="size-3.5 shrink-0 rounded-xs object-contain"
      onError={() => setFailed(true)}
    />
  );
}

function ImageInspectorTab({
  images,
  showPageTitle,
}: {
  images: ImageInspectorItem[];
  showPageTitle: boolean;
}) {
  const [copiedSrc, setCopiedSrc] = useState<string | null>(null);

  if (images.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-xs text-muted-foreground">
        <ImageIcon className="size-4 opacity-60" aria-hidden />
        No images in this scope
      </div>
    );
  }

  const copy = (src: string) => {
    void navigator.clipboard.writeText(src).then(() => {
      setCopiedSrc(src);
      setTimeout(() => setCopiedSrc((cur) => (cur === src ? null : cur)), 1400);
    });
  };

  return (
    <div className="max-h-72 overflow-y-auto divide-y">
      {images.map((item, idx) => {
        const label = item.alt.trim() || imageLabelFromSrc(item.src);
        const metaParts: string[] = [];
        if (item.bytes !== null) metaParts.push(formatSize(item.bytes));
        else metaParts.push("External");
        if (item.width && item.height) {
          metaParts.push(`${item.width}×${item.height}`);
        }

        return (
          <div
            key={`${item.pageTitle ?? ""}:${item.src}:${idx}`}
            className="flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted/40"
          >
            <ImagePreview src={item.src} source={item.source} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-medium">{label}</span>
                {item.isCover && (
                  <span className="shrink-0 rounded bg-muted px-1 text-[10px] text-muted-foreground">
                    Cover
                  </span>
                )}
              </div>
              <div className="truncate text-[11px] text-muted-foreground">
                {metaParts.join(" · ")}
              </div>
              {showPageTitle && item.pageTitle && (
                <div className="truncate text-[10px] text-muted-foreground/80">
                  in {item.pageTitle}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Copy image URL"
                onClick={() => copy(item.src)}
              >
                {copiedSrc === item.src ? <Check /> : <Copy />}
              </Button>
              {item.source !== "data" && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Open image in new tab"
                  onClick={() => openLink(item.src)}
                >
                  <ExternalLink />
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * A small preview: the shared Cloudinary thumbnail for uploads (never the full
 * image), the image itself for embedded or outside images (already loaded by
 * the page). Loaded only when the Images tab shows it; an icon if it fails.
 */
function ImagePreview({
  src,
  source,
}: {
  src: string;
  source: ImageInspectorItem["source"];
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted/50 text-muted-foreground">
      {failed ? (
        <ImageIcon className="size-3.5" aria-hidden />
      ) : (
        <img
          src={source === "uploaded" ? thumbnail(src) : src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

function imageLabelFromSrc(src: string): string {
  if (src.startsWith("data:")) return "Embedded image";
  try {
    const url = new URL(src);
    const segment = url.pathname.split("/").filter(Boolean).pop();
    return segment ? decodeURIComponent(segment) : url.hostname;
  } catch {
    return "Image";
  }
}
