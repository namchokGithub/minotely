import { GUIDE, type GuideItem, type GuideSection } from "./guide-content";

export type GuideCategoryId =
  | "getting-started"
  | "editor"
  | "notes"
  | "images"
  | "appearance"
  | "data"
  | "shortcuts";

export type GuideDemoId =
  "markdown-sandbox" | "alerts-switcher" | "paper-styles" | "gallery-modes";

export type GuideToolActionId =
  "search" | "images" | "export-backup" | "restore-backup" | "shared-notes";

export type GuideToolAction = {
  id: GuideToolActionId;
  label: string;
  description: string;
};

export type GuideArticle = {
  id: string;
  categoryId: GuideCategoryId;
  title: string;
  summary: string;
  keywords: string[];
  desktop?: boolean;
  demo?: GuideDemoId;
  toolActions?: GuideToolAction[];
  items: GuideItem[];
};

export type GuideCategory = {
  id: GuideCategoryId;
  title: string;
  subtitle: string;
  desktop?: boolean;
  articleIds: string[];
};

export type WhatsNewItem = {
  id: string;
  title: string;
  badge: string;
  summary: string;
  articleId?: string;
};

const sectionById = (id: string): GuideSection =>
  GUIDE.find((section) => section.id === id) ?? { id, title: id, items: [] };

const GETTING_STARTED_ITEMS: GuideItem[] = [
  {
    title: "Library → Books → Notes",
    detail:
      "Organize notes into Books with custom icons and colors. Collapse the Library to an icon rail or hide the Notes column by clicking the book title.",
  },
  {
    title: "Write with live shortcuts",
    detail:
      "Type # for headings, - for lists, [ ] for checklists, / for the block menu, or [!NOTE] for muted editorial alerts.",
    type: "/ # - [ ] [!NOTE]",
  },
  {
    title: "Auto Save & offline work",
    detail:
      "Every edit is saved immediately on this device in IndexedDB and synced automatically to your private cloud account.",
  },
  {
    title: "Switch views & layouts",
    detail:
      "Browse any book in Soft Editorial List, Soft Tile Grid, or Smart Masonry Gallery. Preferences are remembered per book.",
  },
  {
    title: "Quick Reference & Document Outline",
    detail:
      "Open any note side by side in Reference View or navigate long pages with the H1–H6 Document Outline.",
  },
];

export const GUIDE_ARTICLES: GuideArticle[] = [
  {
    id: "welcome-basics",
    categoryId: "getting-started",
    title: "Workspace basics",
    summary: "How Library, Books, Notes, and Auto Save fit together.",
    keywords: ["start", "intro", "overview", "library", "autosave", "offline"],
    demo: "gallery-modes",
    toolActions: [
      {
        id: "search",
        label: "Open Search",
        description: "Find any note or #tag across all books",
      },
    ],
    items: GETTING_STARTED_ITEMS,
  },
  {
    id: "markdown",
    categoryId: "editor",
    title: "Type to format",
    summary:
      "Live Markdown shortcuts, callouts, GitHub alerts, and inline tags.",
    keywords: [
      "markdown",
      "heading",
      "list",
      "checklist",
      "callout",
      "alert",
      "note",
      "tip",
      "warning",
      "caution",
      "bold",
      "italic",
    ],
    demo: "alerts-switcher",
    items: sectionById("markdown").items,
  },
  {
    id: "blocks",
    categoryId: "editor",
    title: "Blocks & layout",
    summary: "Slash menu, drag handles, columns, tables, dividers, and embeds.",
    keywords: [
      "slash",
      "block",
      "table",
      "columns",
      "divider",
      "toggle",
      "equation",
      "mermaid",
      "embed",
      "drag",
    ],
    demo: "markdown-sandbox",
    items: sectionById("blocks").items,
  },
  {
    id: "formatting",
    categoryId: "editor",
    title: "Formatting & selection",
    summary:
      "Floating toolbar, text colors, fonts, footnotes, and multi-block select.",
    keywords: [
      "toolbar",
      "color",
      "font",
      "highlight",
      "footnote",
      "link",
      "selection",
      "marquee",
    ],
    items: sectionById("formatting").items,
  },
  {
    id: "code",
    categoryId: "editor",
    title: "Code blocks & Mermaid",
    summary:
      "Syntax highlighting, code themes, folding long snippets, and diagrams.",
    keywords: [
      "code",
      "syntax",
      "highlight",
      "theme",
      "mermaid",
      "diagram",
      "fold",
    ],
    items: sectionById("code").items,
  },
  {
    id: "suggestions",
    categoryId: "editor",
    title: "Writing suggestions & spelling",
    summary:
      "Inline word suggestions, personal vocabulary, and English/Thai spell check.",
    keywords: ["suggest", "autocomplete", "tab", "spell", "thai", "dictionary"],
    items: sectionById("suggestions").items,
  },
  {
    id: "pages",
    categoryId: "notes",
    title: "Books, sub-pages & views",
    summary:
      "Sub-page trees, tabs, properties, Smart Masonry Gallery, and Reference View.",
    keywords: [
      "book",
      "subpage",
      "tabs",
      "status",
      "priority",
      "tag",
      "star",
      "pin",
      "masonry",
      "gallery",
      "grid",
      "list",
      "reference",
      "trash",
    ],
    demo: "gallery-modes",
    items: sectionById("pages").items,
  },
  {
    id: "find",
    categoryId: "notes",
    title: "Search, Find & Outline",
    summary:
      "Global search, in-page find & replace, Document Outline, and Page Statistics.",
    keywords: [
      "search",
      "find",
      "replace",
      "outline",
      "toc",
      "stats",
      "word count",
    ],
    toolActions: [
      {
        id: "search",
        label: "Open Search",
        description: "Search titles, text, and #tags across books",
      },
    ],
    items: sectionById("find").items,
  },
  {
    id: "images",
    categoryId: "images",
    title: "Images, covers & caching",
    summary:
      "Uploads, inline images, cover repositioning, Image Manager, and offline cache.",
    keywords: [
      "image",
      "photo",
      "upload",
      "cloudinary",
      "inline",
      "cover",
      "resize",
      "cache",
    ],
    toolActions: [
      {
        id: "images",
        label: "Open Image Manager",
        description: "Inspect uploaded images and clean up unused files",
      },
    ],
    items: sectionById("images").items,
  },
  {
    id: "appearance",
    categoryId: "appearance",
    title: "Paper, themes & motion",
    summary:
      "Paper styles, backgrounds, fonts, density, zoom, and Living Notebook motion.",
    keywords: [
      "paper",
      "lined",
      "grid",
      "dotted",
      "margin",
      "theme",
      "dark",
      "font",
      "opacity",
      "blur",
      "density",
      "motion",
    ],
    demo: "paper-styles",
    items: sectionById("appearance").items,
  },
  {
    id: "data",
    categoryId: "data",
    title: "Backup, sharing & privacy",
    summary:
      "Manual JSON backup, selective restore, temporary public links, and Secret pages.",
    keywords: [
      "backup",
      "restore",
      "export",
      "import",
      "share",
      "public",
      "secret",
      "encrypt",
      "vault",
      "privacy",
    ],
    toolActions: [
      {
        id: "export-backup",
        label: "Export Backup",
        description: "Download a full JSON backup to your device",
      },
      {
        id: "restore-backup",
        label: "Restore Backup",
        description: "Preview and selectively restore from a JSON file",
      },
      {
        id: "shared-notes",
        label: "Shared Notes",
        description: "Manage active temporary public links",
      },
    ],
    items: sectionById("data").items,
  },
  {
    id: "keys",
    categoryId: "shortcuts",
    title: "Keyboard shortcuts",
    summary:
      "Every navigation, formatting, block, and table shortcut in one place.",
    keywords: ["shortcut", "keyboard", "hotkey", "cmd", "ctrl", "mod"],
    desktop: true,
    items: sectionById("keys").items,
  },
];

export const GUIDE_CATEGORIES: GuideCategory[] = [
  {
    id: "getting-started",
    title: "Getting started",
    subtitle: "Learn the basics",
    articleIds: ["welcome-basics"],
  },
  {
    id: "editor",
    title: "Editor & Formatting",
    subtitle: "Text, blocks and formatting",
    articleIds: ["markdown", "blocks", "formatting", "code", "suggestions"],
  },
  {
    id: "notes",
    title: "Notes & Organization",
    subtitle: "Books, pages and tags",
    articleIds: ["pages", "find"],
  },
  {
    id: "images",
    title: "Images & Media",
    subtitle: "Upload and manage images",
    articleIds: ["images"],
  },
  {
    id: "appearance",
    title: "Appearance",
    subtitle: "Paper, themes and layout",
    articleIds: ["appearance"],
  },
  {
    id: "data",
    title: "Data & Privacy",
    subtitle: "Backup and secret pages",
    articleIds: ["data"],
  },
  {
    id: "shortcuts",
    title: "Keyboard Shortcuts",
    subtitle: "Work more efficiently",
    desktop: true,
    articleIds: ["keys"],
  },
];

export const QUICK_ACCESS: {
  id: string;
  label: string;
  articleId: string;
  desktop?: boolean;
}[] = [
  { id: "editor-basics", label: "Editor basics", articleId: "markdown" },
  { id: "shortcuts", label: "Shortcuts", articleId: "keys", desktop: true },
];

export const WHATS_NEW: WhatsNewItem[] = [
  {
    id: "interactive-help-center",
    title: "Interactive Help Center",
    badge: "New",
    summary:
      "Browse by category, search features and shortcuts, try live interactive previews, and dock the guide beside your editor.",
    articleId: "welcome-basics",
  },
  {
    id: "smart-masonry-views",
    title: "Smart Masonry Gallery, Editorial List & Soft Tile Grid",
    badge: "New",
    summary:
      "Balanced shortest-column masonry with usage-based Compact, Standard, and Featured cards, plus redesigned List tree guides and Soft Tile Grid.",
    articleId: "pages",
  },
  {
    id: "editorial-callouts",
    title: "Muted Editorial Callouts & Alerts",
    badge: "Improved",
    summary:
      "Soft Dusty Blue, Sage Green, Soft Lavender, Muted Amber, and Dusty Rose alerts with matching Lucide icons in Light and Dark mode.",
    articleId: "markdown",
  },
  {
    id: "image-perf-offline",
    title: "Responsive Images & Offline Image Cache",
    badge: "Performance",
    summary:
      "Fixed Cloudinary width buckets, native lazy loading, large-book virtualization, Secret Page image privacy, and an offline image Service Worker.",
    articleId: "images",
  },
  {
    id: "book-fold-motion",
    title: "Book Fold & Magnetic Sidebar",
    badge: "Motion",
    summary:
      "Collapsing the Notes column folds cleanly toward the Library spine with zero empty rail, and clicking the active book toggles it back open.",
    articleId: "appearance",
  },
  {
    id: "public-share-reader",
    title: "Public Sharing Reader Controls",
    badge: "Improved",
    summary:
      "Shared pages and Visitor Preview now include in-page search, zoom, text size, page width, Light/Dark toggle, collapsible lists/code, and Page Statistics.",
    articleId: "data",
  },
];

export function getArticleById(
  id: string | null | undefined,
): GuideArticle | undefined {
  if (!id) return undefined;
  return GUIDE_ARTICLES.find((article) => article.id === id);
}

export function getCategoryById(
  id: string | null | undefined,
): GuideCategory | undefined {
  if (!id) return undefined;
  return GUIDE_CATEGORIES.find((category) => category.id === id);
}

export function getArticlesForCategory(
  categoryId: GuideCategoryId,
  isPhone: boolean,
): GuideArticle[] {
  return GUIDE_ARTICLES.filter(
    (article) =>
      article.categoryId === categoryId && !(isPhone && article.desktop),
  );
}

export type GuideSearchHit = {
  article: GuideArticle;
  category: GuideCategory;
  item: GuideItem;
};

/** Searches across article titles, keywords, item titles, details, prefixes, and shortcuts. */
export function searchGuide(query: string, isPhone: boolean): GuideSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const hits: GuideSearchHit[] = [];

  for (const article of GUIDE_ARTICLES) {
    if (isPhone && article.desktop) continue;
    const category = getCategoryById(article.categoryId);
    if (!category || (isPhone && category.desktop)) continue;
    const articleHaystack = [
      category.title,
      article.title,
      article.summary,
      ...article.keywords,
    ]
      .join(" ")
      .toLowerCase();

    for (const item of article.items) {
      if (isPhone && item.desktop) continue;
      const itemHaystack = [
        articleHaystack,
        item.title,
        item.detail,
        item.type ?? "",
        ...(item.keys ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (terms.every((term) => itemHaystack.includes(term))) {
        hits.push({ article, category, item });
      }
    }
  }
  return hits;
}

/** Suggests a contextual article based on the user's current route and Notes view. */
export function getContextualArticle(
  pathname: string,
  noteView: "list" | "gallery" | "grid",
): { label: string; articleId: string } {
  if (pathname.startsWith("/trash")) {
    return { label: "Delete protection & Restore", articleId: "pages" };
  }
  if (pathname.includes("/notes/")) {
    return { label: "Formatting & live shortcuts", articleId: "markdown" };
  }
  if (noteView === "gallery") {
    return { label: "Smart Masonry & card sizes", articleId: "pages" };
  }
  return { label: "Workspace basics", articleId: "welcome-basics" };
}
