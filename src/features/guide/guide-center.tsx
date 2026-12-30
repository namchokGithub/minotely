import { Fragment, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Clock,
  Command,
  Compass,
  FileText,
  Image as ImageIcon,
  Keyboard,
  Maximize2,
  Minimize2,
  Palette,
  PanelRight,
  Pilcrow,
  Search,
  Shield,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  openExportBackup,
  openRestoreBackup,
} from "@/features/data/backup-request";
import { openImages } from "@/features/images/images-request";
import { openSharedNotes } from "@/features/share/shared-notes-request";
import { shortcut } from "@/lib/shortcuts";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { useUiStore, type GuideDisplayMode } from "@/stores/ui-store";
import {
  GUIDE_CATEGORIES,
  QUICK_ACCESS,
  WHATS_NEW,
  getArticleById,
  getArticlesForCategory,
  getCategoryById,
  getContextualArticle,
  searchGuide,
  type GuideArticle,
  type GuideCategoryId,
  type GuideToolActionId,
} from "./guide-data";
import { GuideExample, GuideInteractiveDemo } from "./guide-demos";

const CATEGORY_ICONS: Record<GuideCategoryId, LucideIcon> = {
  "getting-started": Compass,
  editor: Pilcrow,
  notes: FileText,
  images: ImageIcon,
  appearance: Palette,
  data: Shield,
  shortcuts: Keyboard,
};

type ViewScreen =
  | { kind: "home" }
  | { kind: "category"; categoryId: GuideCategoryId }
  | { kind: "article"; articleId: string }
  | { kind: "whats-new" };

/**
 * Interactive Help Center body shared by Floating Guide, Docked Side Panel,
 * and Full Help Center modes. Keeps header and search sticky, remembers last
 * category/article/mode, and never modifies the active note.
 */
export function GuideHelpCenter({
  mode,
  onClose,
}: {
  mode: GuideDisplayMode;
  onClose: () => void;
}) {
  const isPhone = useMediaQuery("(max-width: 767.98px)");
  const canDock = useMediaQuery("(min-width: 1024px)");
  const location = useLocation();
  const noteView = useUiStore((state) => state.noteView);
  const guideCorner = useUiStore((state) => state.guideCorner);
  const setGuideCorner = useUiStore((state) => state.setGuideCorner);
  const setGuideMode = useUiStore((state) => state.setGuideMode);
  const lastCategory = useUiStore((state) => state.guideLastCategory);
  const lastArticle = useUiStore((state) => state.guideLastArticle);
  const recentIds = useUiStore((state) => state.guideRecentArticles);
  const setGuideLocation = useUiStore((state) => state.setGuideLocation);
  const recordGuideArticle = useUiStore((state) => state.recordGuideArticle);
  const setSearchOpen = useUiStore((state) => state.setSearchOpen);

  const [query, setQuery] = useState("");
  const [activeHit, setActiveHit] = useState(0);
  const [screen, setScreen] = useState<ViewScreen>(() => {
    const rememberedArticle = getArticleById(lastArticle);
    if (rememberedArticle && !(isPhone && rememberedArticle.desktop)) {
      return { kind: "article", articleId: rememberedArticle.id };
    }
    const rememberedCategory = getCategoryById(lastCategory);
    if (rememberedCategory && !(isPhone && rememberedCategory.desktop)) {
      return { kind: "category", categoryId: rememberedCategory.id };
    }
    return { kind: "home" };
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const scrollTop = () => {
    scrollRef.current?.scrollTo({ top: 0 });
  };

  const openHome = () => {
    setQuery("");
    setScreen({ kind: "home" });
    setGuideLocation(null, null);
    scrollTop();
  };

  const openCategory = (categoryId: GuideCategoryId) => {
    setQuery("");
    const articles = getArticlesForCategory(categoryId, isPhone);
    // Single-article categories open the article directly for fewer clicks.
    if (articles.length === 1) {
      openArticle(articles[0].id);
      return;
    }
    setScreen({ kind: "category", categoryId });
    setGuideLocation(categoryId, null);
    scrollTop();
  };

  const openArticle = (articleId: string) => {
    const article = getArticleById(articleId);
    if (!article) return;
    setQuery("");
    setScreen({ kind: "article", articleId });
    setGuideLocation(article.categoryId, article.id);
    recordGuideArticle(article.id);
    scrollTop();
  };

  const openWhatsNew = () => {
    setQuery("");
    setScreen({ kind: "whats-new" });
    scrollTop();
  };

  const runToolAction = (actionId: GuideToolActionId) => {
    if (mode !== "docked") onClose();
    switch (actionId) {
      case "search":
        setSearchOpen(true);
        break;
      case "images":
        openImages();
        break;
      case "export-backup":
        openExportBackup();
        break;
      case "restore-backup":
        openRestoreBackup();
        break;
      case "shared-notes":
        openSharedNotes();
        break;
    }
  };

  const categories = useMemo(
    () => GUIDE_CATEGORIES.filter((cat) => !(isPhone && cat.desktop)),
    [isPhone],
  );
  const quickAccess = useMemo(
    () => QUICK_ACCESS.filter((item) => !(isPhone && item.desktop)),
    [isPhone],
  );
  const recentArticles = useMemo(
    () =>
      recentIds
        .map((id) => getArticleById(id))
        .filter(
          (article): article is GuideArticle =>
            article !== undefined && !(isPhone && article.desktop),
        ),
    [recentIds, isPhone],
  );
  const searchHits = useMemo(
    () => searchGuide(query, isPhone),
    [query, isPhone],
  );
  const contextual = useMemo(
    () => getContextualArticle(location.pathname, noteView),
    [location.pathname, noteView],
  );

  const isSearching = query.trim().length > 0;
  const clampedHit =
    searchHits.length > 0 ? Math.min(activeHit, searchHits.length - 1) : 0;

  const activeCategoryId: GuideCategoryId | null =
    screen.kind === "category"
      ? screen.categoryId
      : screen.kind === "article"
        ? (getArticleById(screen.articleId)?.categoryId ?? null)
        : null;

  const isFull = mode === "full" && !isPhone;

  const renderMainContent = () => {
    if (isSearching) {
      if (searchHits.length === 0) {
        return (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-foreground">
              No results for “{query.trim()}”
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try searching for headings, alerts, masonry, backup, or shortcuts.
            </p>
          </div>
        );
      }
      return (
        <div className="space-y-2">
          <div className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
            {searchHits.length} result{searchHits.length === 1 ? "" : "s"}
          </div>
          <ul className="space-y-1.5">
            {searchHits.map((hit, idx) => (
              <li key={`${hit.article.id}:${hit.item.title}`}>
                <button
                  type="button"
                  onClick={() => openArticle(hit.article.id)}
                  onMouseEnter={() => setActiveHit(idx)}
                  className={cn(
                    "w-full rounded-xl border border-transparent bg-background p-3 text-left shadow-xs transition-colors duration-(--motion-fast) outline-none hover:border-border/80 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50",
                    idx === clampedHit && "border-brand/40 bg-brand-soft/45",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-3xs font-medium text-muted-foreground">
                        {hit.category.title} · {hit.article.title}
                      </div>
                      <div className="mt-0.5 text-sm font-medium text-foreground">
                        {hit.item.title}
                      </div>
                    </div>
                    {!isPhone && hit.item.keys && (
                      <ShortcutKeys keys={hit.item.keys} />
                    )}
                    {hit.item.type && (
                      <code className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-2xs">
                        {hit.item.type}
                      </code>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {hit.item.detail}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      );
    }

    if (screen.kind === "whats-new") {
      return (
        <div className="motion-fade space-y-4">
          {!isFull && <BackButton label="Back to Home" onClick={openHome} />}
          <div>
            <h3 className="text-base font-semibold tracking-tight">
              What’s new in Minotely
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Recent workspace, editor, and performance upgrades.
            </p>
          </div>
          <ul className="space-y-2.5">
            {WHATS_NEW.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border border-border/70 bg-background p-3.5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">
                    {entry.title}
                  </span>
                  <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-3xs font-semibold text-foreground">
                    {entry.badge}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {entry.summary}
                </p>
                {entry.articleId && (
                  <button
                    type="button"
                    onClick={() => openArticle(entry.articleId!)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand underline-offset-2 hover:underline"
                  >
                    Read guide <ChevronRight className="size-3" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      );
    }

    if (screen.kind === "category") {
      const category = getCategoryById(screen.categoryId);
      const articles = getArticlesForCategory(screen.categoryId, isPhone);
      if (!category) return null;
      return (
        <div className="motion-fade space-y-4">
          {!isFull && <BackButton label="Back to Home" onClick={openHome} />}
          <div>
            <h3 className="text-base font-semibold tracking-tight">
              {category.title}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {category.subtitle}
            </p>
          </div>
          <ul className="space-y-2">
            {articles.map((article) => (
              <li key={article.id}>
                <button
                  type="button"
                  onClick={() => openArticle(article.id)}
                  className="group flex w-full items-center gap-3 rounded-xl border border-border/70 bg-background p-3.5 text-left shadow-xs transition-colors duration-(--motion-fast) outline-none hover:border-brand/40 hover:bg-muted/35 focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-foreground">
                      {article.title}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {article.summary}
                    </p>
                    <div className="mt-1.5 text-3xs text-muted-foreground/80">
                      {
                        article.items.filter(
                          (item) => !(isPhone && item.desktop),
                        ).length
                      }{" "}
                      topics
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast) group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      );
    }

    if (screen.kind === "article") {
      const article = getArticleById(screen.articleId);
      const category = article
        ? getCategoryById(article.categoryId)
        : undefined;
      if (!article || !category) return null;
      const siblings = getArticlesForCategory(category.id, isPhone);
      const visibleItems = article.items.filter(
        (item) => !(isPhone && item.desktop),
      );
      return (
        <div className="motion-fade space-y-4">
          <div className="flex items-center justify-between gap-2">
            {siblings.length > 1 ? (
              <BackButton
                label={category.title}
                onClick={() => {
                  setScreen({ kind: "category", categoryId: category.id });
                  setGuideLocation(category.id, null);
                }}
              />
            ) : (
              !isFull && <BackButton label="Home" onClick={openHome} />
            )}
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-3xs font-medium text-muted-foreground">
              {category.title}
            </span>
          </div>

          <div>
            <h3 className="text-base font-semibold tracking-tight text-foreground">
              {article.title}
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {article.summary}
            </p>
          </div>

          {article.demo && <GuideInteractiveDemo id={article.demo} />}

          {article.toolActions && article.toolActions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {article.toolActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  title={action.description}
                  onClick={() => runToolAction(action.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2.5 py-1.5 text-xs font-medium text-foreground shadow-xs transition-colors duration-(--motion-fast) outline-none hover:border-brand/50 hover:bg-brand-soft/40 focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {action.label}
                  <ArrowUpRight className="size-3 text-muted-foreground" />
                </button>
              ))}
            </div>
          )}

          <ul className="space-y-2">
            {visibleItems.map((item) => (
              <li
                key={item.title}
                className="rounded-xl border border-border/60 bg-background px-3.5 py-3 shadow-xs"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {item.title}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {item.type && (
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-foreground">
                        {item.type}
                      </code>
                    )}
                    {!isPhone && item.keys && <ShortcutKeys keys={item.keys} />}
                  </span>
                </div>
                {item.detail && (
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {item.detail}
                  </p>
                )}
                {item.preview && <GuideExample kind={item.preview} />}
              </li>
            ))}
          </ul>
        </div>
      );
    }

    // Guide Home
    return (
      <div className="motion-fade space-y-5">
        {/* Welcome banner */}
        <div className="rounded-xl bg-brand-soft/60 px-4 py-3.5">
          <div className="text-sm font-semibold text-foreground">
            Make yourself at home.
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Discover everything your notebook can do.
          </p>
          <button
            type="button"
            onClick={() => openArticle(contextual.articleId)}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-background/85 px-2.5 py-1 text-2xs font-medium text-foreground shadow-xs transition-colors duration-(--motion-fast) hover:bg-background"
          >
            <Sparkles className="size-3 text-brand" aria-hidden />
            Suggested here · {contextual.label}
            <ChevronRight className="size-3 text-muted-foreground" />
          </button>
        </div>

        {/* Quick access */}
        <div>
          <SectionHeading>Quick access</SectionHeading>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {quickAccess.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => openArticle(entry.articleId)}
                className="flex flex-col items-start gap-2 rounded-xl border border-border/70 bg-background p-3 text-left shadow-xs transition-colors duration-(--motion-fast) outline-none hover:border-brand/40 hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {entry.id === "shortcuts" ? (
                  <Keyboard className="size-4 text-muted-foreground" />
                ) : (
                  <Command className="size-4 text-muted-foreground" />
                )}
                <span className="text-xs font-semibold text-foreground">
                  {entry.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Recently viewed */}
        {recentArticles.length > 0 && (
          <div>
            <SectionHeading>Recently viewed</SectionHeading>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {recentArticles.map((article) => (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => openArticle(article.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 text-xs text-foreground shadow-xs transition-colors duration-(--motion-fast) outline-none hover:border-brand/40 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <Clock className="size-3 text-muted-foreground" aria-hidden />
                  {article.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Explore features */}
        <div>
          <SectionHeading>Explore features</SectionHeading>
          <ul className="mt-2 space-y-1">
            {categories.map((category) => {
              const Icon = CATEGORY_ICONS[category.id];
              return (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => openCategory(category.id)}
                    className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-(--motion-fast) outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft/65 text-foreground/80">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-foreground">
                        {category.title}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {category.subtitle}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/70 transition-transform duration-(--motion-fast) group-hover:translate-x-0.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface text-foreground">
      {/* Sticky Header + Search */}
      <div className="shrink-0 space-y-3 border-b border-border/70 bg-surface/95 px-4 pt-4 pb-3 backdrop-blur-xs">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openHome}
            title="Guide Home"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft/80 text-foreground transition-colors duration-(--motion-fast) outline-none hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <BookOpen className="size-4.5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold tracking-tight text-foreground">
              Minotely Guide
            </h2>
            <p className="truncate text-2xs text-muted-foreground">
              Your little workspace companion.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {canDock && (
              <Button
                variant={mode === "docked" ? "secondary" : "ghost"}
                size="icon-xs"
                aria-label={
                  mode === "docked" ? "Undock to floating" : "Dock side panel"
                }
                title={
                  mode === "docked" ? "Undock to floating" : "Dock side panel"
                }
                onClick={() =>
                  setGuideMode(mode === "docked" ? "floating" : "docked")
                }
              >
                <PanelRight className="size-3.5" />
              </Button>
            )}
            {!isPhone && (
              <Button
                variant={mode === "full" ? "secondary" : "ghost"}
                size="icon-xs"
                aria-label={
                  mode === "full"
                    ? "Switch to floating guide"
                    : "Expand full Help Center"
                }
                title={
                  mode === "full"
                    ? "Switch to floating guide"
                    : "Expand full Help Center"
                }
                onClick={() =>
                  setGuideMode(mode === "full" ? "floating" : "full")
                }
              >
                {mode === "full" ? (
                  <Minimize2 className="size-3.5" />
                ) : (
                  <Maximize2 className="size-3.5" />
                )}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Close guide"
              title="Close guide"
              onClick={onClose}
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            ref={searchInputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveHit(0);
            }}
            onKeyDown={(event) => {
              if (!isSearching) return;
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveHit((i) =>
                  searchHits.length ? (i + 1) % searchHits.length : 0,
                );
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveHit((i) =>
                  searchHits.length
                    ? (i - 1 + searchHits.length) % searchHits.length
                    : 0,
                );
              } else if (event.key === "Enter" && searchHits[clampedHit]) {
                event.preventDefault();
                openArticle(searchHits[clampedHit].article.id);
              } else if (event.key === "Escape") {
                event.stopPropagation();
                setQuery("");
              }
            }}
            placeholder={
              isPhone
                ? "Search features and tools…"
                : "Search features, tools, shortcuts…"
            }
            aria-label="Search guide"
            className="h-9 rounded-full bg-background pl-8.5 pr-8 text-xs"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                searchInputRef.current?.focus();
              }}
              className="absolute top-1/2 right-2.5 flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          )}
        </div>
      </div>

      {/* Body: 2-column in Full Help Center, 1-column in Floating & Docked */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {isFull && (
          <nav
            aria-label="Help categories"
            className="w-60 shrink-0 overflow-y-auto border-r border-border/70 p-3"
          >
            <button
              type="button"
              onClick={openHome}
              className={cn(
                "mb-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors duration-(--motion-fast) outline-none hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring/50",
                screen.kind === "home" && !isSearching
                  ? "bg-brand-soft font-semibold text-foreground"
                  : "text-muted-foreground",
              )}
            >
              <BookOpen className="size-3.5" />
              Guide Home
            </button>
            <SectionHeading className="px-2.5 pt-1 pb-1">
              Categories
            </SectionHeading>
            <ul className="space-y-0.5">
              {categories.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.id];
                const isActive = activeCategoryId === cat.id && !isSearching;
                return (
                  <li key={cat.id}>
                    <button
                      type="button"
                      onClick={() => openCategory(cat.id)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors duration-(--motion-fast) outline-none hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring/50",
                        isActive
                          ? "bg-brand-soft font-semibold text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      <Icon className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{cat.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 border-t border-border/60 pt-2">
              <button
                type="button"
                onClick={openWhatsNew}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors duration-(--motion-fast) outline-none hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring/50",
                  screen.kind === "whats-new" && !isSearching
                    ? "bg-brand-soft font-semibold text-foreground"
                    : "text-muted-foreground",
                )}
              >
                <Sparkles className="size-3.5 shrink-0" aria-hidden />
                What’s new
              </button>
            </div>
          </nav>
        )}

        <div ref={scrollRef} className="min-w-0 flex-1 overflow-y-auto p-4">
          {renderMainContent()}
        </div>
      </div>

      {/* Footer */}
      <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border/70 px-4 py-2.5 text-2xs text-muted-foreground">
        <span>Minotely Help Center</span>
        <div className="flex items-center gap-3">
          {guideCorner !== "bottom-right" && (
            <button
              type="button"
              onClick={() => setGuideCorner("bottom-right")}
              className="underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Reset mascot
            </button>
          )}
          <button
            type="button"
            onClick={openWhatsNew}
            className="inline-flex items-center gap-0.5 font-medium text-foreground/80 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            What’s new
            <ArrowUpRight className="size-3" aria-hidden />
          </button>
        </div>
      </footer>
    </div>
  );
}

function SectionHeading({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "text-3xs font-semibold tracking-wider text-muted-foreground uppercase",
        className,
      )}
    >
      {children}
    </div>
  );
}

function BackButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors duration-(--motion-fast) outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      {label}
    </button>
  );
}

function ShortcutKeys({ keys }: { keys: string[] }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {keys.map((key, index) => (
        <Fragment key={key}>
          {index > 0 && (
            <span className="text-2xs text-muted-foreground">/</span>
          )}
          <kbd className="rounded border bg-muted px-1.5 py-0.5 font-sans text-2xs">
            {shortcut(key).label}
          </kbd>
        </Fragment>
      ))}
    </span>
  );
}
