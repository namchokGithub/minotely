import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { NoteSort, NoteView } from "@/features/notes/types";
import {
  toCardSize,
  toGalleryMode,
  type CardSize,
  type GalleryMode,
} from "@/features/notes/gallery-layout";
import { clamp, LIBRARY_WIDTH, NOTES_WIDTH } from "@/app/panel-sizes";
import { isPageWidth, type PageWidth } from "@/features/editor/page-width";
import { toCodeTheme, type CodeTheme } from "@/features/editor/code-theme";
import {
  DEFAULT_ACCENT,
  toAccentColor,
  toSurfaceTint,
  toThemeIntensity,
  toThemeMode,
  type SurfaceTint,
  type ThemeIntensity,
  type ThemeMode,
} from "@/lib/theme-color";
import {
  DEFAULT_LINK_COLOR,
  toLinkColor,
  type LinkColor,
} from "@/features/editor/links";
import { toZoom } from "@/features/editor/page-zoom";
import {
  toBookTransition,
  toMotionPreset,
  toMotionSpeed,
  toPageTransition,
  type BookTransition,
  type MotionPreset,
  type MotionSpeed,
  type PageTransition,
} from "@/lib/motion";

export type ThemePreference = "system" | "light" | "dark";

/** The window corner the Guide button sits in (D71). */
export type GuideCorner =
  "bottom-right" | "bottom-left" | "top-right" | "top-left";

/** Display mode of the Interactive Help Center, remembered on this device. */
export type GuideDisplayMode = "floating" | "docked" | "full";

export const toGuideDisplayMode = (value: unknown): GuideDisplayMode =>
  value === "docked" || value === "full" ? value : "floating";

/** Active tab inside the Appearance Studio popover, remembered on this device. */
export type AppearanceTab = "paper" | "typography" | "visuals" | "motion";

export const toAppearanceTab = (value: unknown): AppearanceTab =>
  value === "typography" || value === "visuals" || value === "motion"
    ? value
    : "paper";

const GUIDE_CORNERS: GuideCorner[] = [
  "bottom-right",
  "bottom-left",
  "top-right",
  "top-left",
];

/** Anything else (an old or hand-edited value) reads as the bottom right. */
export const toGuideCorner = (value: unknown): GuideCorner =>
  GUIDE_CORNERS.find((corner) => corner === value) ?? "bottom-right";

/** How roomy rows and gaps are, this device (D129). */
export type Density = "compact" | "comfortable" | "spacious";

const DENSITIES: Density[] = ["compact", "comfortable", "spacious"];

/** View, sort, and gallery layout remembered for one book, this device (D129). */
export type BookLayout = {
  view?: NoteView;
  sort?: NoteSort;
  galleryMode?: GalleryMode;
};

const toNoteView = (value: unknown): NoteView =>
  value === "gallery" || value === "grid" ? value : "list";

export type LastOpened = {
  uid: string;
  bookId: string;
  noteId: string | null;
};

type UiState = {
  theme: ThemePreference;
  /** Library column expanded; collapsed it is a narrow rail (768px and up, D44). */
  booksSidebarOpen: boolean;
  /** Notes column expanded; collapsed it is hidden on 768px and up until a book is selected. */
  notesPanelOpen: boolean;
  noteSort: NoteSort;
  /** List, Gallery or Grid in the Notes column, this device (D75). */
  noteView: NoteView;
  /** Default Gallery layout mode across books, this device. */
  galleryMode: GalleryMode;
  /** Per-note manual card size overrides in Gallery view, this device. */
  cardSizes: Record<string, CardSize>;
  /** Page column width preset for all notes, this device only (D45). */
  pageWidth: PageWidth;
  /** Page zoom in percent for all notes, this device only (D81). */
  pageZoom: number;
  /** Page column opacity 0–100 for all notes, this device only; the background around it shows through. */
  pageOpacity: number;
  /** Last selected tab in the Appearance Studio popover, this device. */
  appearanceTab: AppearanceTab;
  /** Preview off for all notes (this device, Settings, D74): title and gray lines instead of the text. */
  previewHidden: boolean;
  /** Notes with their preview off on this device (eye button, D74). */
  hiddenPreviews: string[];
  /** The corner the Guide button was dragged to, this device (D71). */
  guideCorner: GuideCorner;
  /** Whether the Interactive Help Center is open; not persisted. */
  guideOpen: boolean;
  /** Floating Guide, Docked Side Panel, or Full Help Center, this device. */
  guideMode: GuideDisplayMode;
  /** Last opened Help Center category and article, remembered on this device. */
  guideLastCategory: string | null;
  guideLastArticle: string | null;
  /** Up to 5 recently viewed Help Center article IDs, this device. */
  guideRecentArticles: string[];
  /** Properties under the note title expanded, this device (D89); folded by default. */
  propertiesExpanded: boolean;
  /** Code block theme for all notes, this device only (D70). */
  codeTheme: CodeTheme;
  /** Default link highlight/underline color, this device only (D87). */
  linkColor: LinkColor;
  /** Theme color (D133), this device: Default or a chosen accent, and how strong. */
  themeMode: ThemeMode;
  /** Preset id or custom `#rrggbb`; used by Custom color mode. */
  accentColor: string;
  themeIntensity: ThemeIntensity;
  surfaceTint: SurfaceTint;
  /** Per-book view and sort; a book without one uses noteView / noteSort (D129). */
  bookLayouts: Record<string, BookLayout>;
  density: Density;
  /** Blur of the background image behind the page in px, this device (D129). */
  backgroundBlur: number;
  /** Focus mode (D129): side columns and page chrome hidden; not persisted. */
  focusMode: boolean;
  /** Animation preset, speed and custom transitions, this device (D130). */
  motionPreset: MotionPreset;
  motionSpeed: MotionSpeed;
  pageTransition: PageTransition;
  bookTransition: BookTransition;
  /** Notes whose sub-pages are hidden in the Notes column, this device (D49). */
  collapsedNotes: string[];
  searchOpen: boolean;
  /** Text the search opens with (a clicked #tag, D121); not persisted. */
  searchQuery: string;
  /** Saved column widths in px, per device (M5.4). */
  libraryWidth: number;
  notesWidth: number;
  /** Book opened last; the mobile Notes tab returns to it (D30). */
  lastBookId: string | null;
  /** Book and page opened last, per account; reopened when a new tab starts at "/" (D56). */
  lastOpened: LastOpened | null;
  setTheme: (theme: ThemePreference) => void;
  toggleBooksSidebar: () => void;
  setBooksSidebarOpen: (booksSidebarOpen: boolean) => void;
  toggleNotesPanel: () => void;
  setNotesPanelOpen: (notesPanelOpen: boolean) => void;
  setNoteSort: (noteSort: NoteSort) => void;
  setNoteView: (noteView: NoteView) => void;
  setGalleryMode: (galleryMode: GalleryMode) => void;
  setCardSize: (noteId: string, size: CardSize | null) => void;
  setBookLayout: (bookId: string, layout: BookLayout) => void;
  setDensity: (density: Density) => void;
  setBackgroundBlur: (blur: number) => void;
  setFocusMode: (focusMode: boolean) => void;
  setMotionPreset: (motionPreset: MotionPreset) => void;
  setMotionSpeed: (motionSpeed: MotionSpeed) => void;
  setPageTransition: (pageTransition: PageTransition) => void;
  setBookTransition: (bookTransition: BookTransition) => void;
  setPageWidth: (pageWidth: PageWidth) => void;
  setPageOpacity: (pageOpacity: number) => void;
  setPageZoom: (pageZoom: number) => void;
  setAppearanceTab: (appearanceTab: AppearanceTab) => void;
  setPreviewHidden: (previewHidden: boolean) => void;
  toggleNotePreview: (noteId: string) => void;
  setGuideCorner: (guideCorner: GuideCorner) => void;
  setGuideOpen: (guideOpen: boolean) => void;
  setGuideMode: (guideMode: GuideDisplayMode) => void;
  setGuideLocation: (
    categoryId: string | null,
    articleId: string | null,
  ) => void;
  recordGuideArticle: (articleId: string) => void;
  toggleProperties: () => void;
  setCodeTheme: (codeTheme: CodeTheme) => void;
  setLinkColor: (linkColor: LinkColor) => void;
  setThemeMode: (themeMode: ThemeMode) => void;
  setAccentColor: (accentColor: string) => void;
  setThemeIntensity: (themeIntensity: ThemeIntensity) => void;
  setSurfaceTint: (surfaceTint: SurfaceTint) => void;
  toggleNoteCollapsed: (noteId: string) => void;
  setSearchOpen: (searchOpen: boolean) => void;
  /** Opens search with `query` typed in (D121). */
  openSearch: (query: string) => void;
  setLibraryWidth: (width: number) => void;
  setNotesWidth: (width: number) => void;
  setLastBookId: (bookId: string | null) => void;
  setLastOpened: (lastOpened: LastOpened | null) => void;
  /** Clears account-scoped IDs on sign-out while keeping device preferences. */
  clearAccountUi: () => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: "system",
      booksSidebarOpen: true,
      notesPanelOpen: true,
      noteSort: "updated",
      noteView: "list",
      galleryMode: "smart",
      cardSizes: {},
      pageWidth: "default",
      pageOpacity: 100,
      pageZoom: 100,
      appearanceTab: "paper",
      previewHidden: false,
      hiddenPreviews: [],
      guideCorner: "bottom-right",
      guideOpen: false,
      guideMode: "floating",
      guideLastCategory: null,
      guideLastArticle: null,
      guideRecentArticles: [],
      propertiesExpanded: false,
      codeTheme: "auto",
      linkColor: DEFAULT_LINK_COLOR,
      themeMode: "default",
      accentColor: DEFAULT_ACCENT,
      themeIntensity: "balanced",
      surfaceTint: "soft",
      collapsedNotes: [],
      bookLayouts: {},
      density: "comfortable",
      backgroundBlur: 0,
      focusMode: false,
      motionPreset: "balanced",
      motionSpeed: "normal",
      pageTransition: "auto",
      bookTransition: "auto",
      searchOpen: false,
      searchQuery: "",
      libraryWidth: LIBRARY_WIDTH.default,
      notesWidth: NOTES_WIDTH.default,
      lastBookId: null,
      lastOpened: null,
      setTheme: (theme) => set({ theme }),
      toggleBooksSidebar: () =>
        set((state) => ({ booksSidebarOpen: !state.booksSidebarOpen })),
      toggleNotesPanel: () =>
        set((state) => ({ notesPanelOpen: !state.notesPanelOpen })),
      setNotesPanelOpen: (notesPanelOpen) => set({ notesPanelOpen }),
      setNoteSort: (noteSort) => set({ noteSort }),
      setNoteView: (noteView) => set({ noteView: toNoteView(noteView) }),
      setGalleryMode: (galleryMode) =>
        set({ galleryMode: toGalleryMode(galleryMode) }),
      setCardSize: (noteId, size) =>
        set((state) => {
          const valid = size ? toCardSize(size) : undefined;
          const next = { ...state.cardSizes };
          if (valid) next[noteId] = valid;
          else delete next[noteId];
          return { cardSizes: next };
        }),
      // The last choice also becomes the default for books without their own.
      setBookLayout: (bookId, layout) =>
        set((state) => {
          const view = layout.view && toNoteView(layout.view);
          const galleryMode =
            layout.galleryMode && toGalleryMode(layout.galleryMode);
          return {
            bookLayouts: {
              ...state.bookLayouts,
              [bookId]: {
                ...state.bookLayouts[bookId],
                ...(view && { view }),
                ...(layout.sort && { sort: layout.sort }),
                ...(galleryMode && { galleryMode }),
              },
            },
            ...(view && { noteView: view }),
            ...(layout.sort && { noteSort: layout.sort }),
            ...(galleryMode && { galleryMode }),
          };
        }),
      setDensity: (density) =>
        set({ density: DENSITIES.includes(density) ? density : "comfortable" }),
      setBackgroundBlur: (blur) =>
        set({
          backgroundBlur: Number.isFinite(blur)
            ? clamp(Math.round(blur), 0, 24)
            : 0,
        }),
      setFocusMode: (focusMode) => set({ focusMode }),
      setMotionPreset: (motionPreset) =>
        set({ motionPreset: toMotionPreset(motionPreset) }),
      setMotionSpeed: (motionSpeed) =>
        set({ motionSpeed: toMotionSpeed(motionSpeed) }),
      setPageTransition: (pageTransition) =>
        set({ pageTransition: toPageTransition(pageTransition) }),
      setBookTransition: (bookTransition) =>
        set({ bookTransition: toBookTransition(bookTransition) }),
      setPageWidth: (pageWidth) =>
        set({ pageWidth: isPageWidth(pageWidth) ? pageWidth : "default" }),
      setPreviewHidden: (previewHidden) =>
        set({ previewHidden: previewHidden === true }),
      toggleNotePreview: (noteId) =>
        set((state) => ({
          hiddenPreviews: state.hiddenPreviews.includes(noteId)
            ? state.hiddenPreviews.filter((id) => id !== noteId)
            : [...state.hiddenPreviews, noteId],
        })),
      setPageZoom: (pageZoom) => set({ pageZoom: toZoom(pageZoom) }),
      setAppearanceTab: (appearanceTab) =>
        set({ appearanceTab: toAppearanceTab(appearanceTab) }),
      setPageOpacity: (pageOpacity) =>
        set({
          pageOpacity: Number.isFinite(pageOpacity)
            ? clamp(Math.round(pageOpacity), 0, 100)
            : 100,
        }),
      setGuideCorner: (guideCorner) =>
        set({ guideCorner: toGuideCorner(guideCorner) }),
      setGuideOpen: (guideOpen) => set({ guideOpen }),
      setGuideMode: (guideMode) =>
        set({ guideMode: toGuideDisplayMode(guideMode) }),
      setGuideLocation: (guideLastCategory, guideLastArticle) =>
        set({ guideLastCategory, guideLastArticle }),
      recordGuideArticle: (articleId) =>
        set((state) => ({
          guideRecentArticles: [
            articleId,
            ...state.guideRecentArticles.filter((id) => id !== articleId),
          ].slice(0, 5),
        })),
      toggleProperties: () =>
        set((state) => ({ propertiesExpanded: !state.propertiesExpanded })),
      toggleNoteCollapsed: (noteId) =>
        set((state) => ({
          collapsedNotes: state.collapsedNotes.includes(noteId)
            ? state.collapsedNotes.filter((id) => id !== noteId)
            : [...state.collapsedNotes, noteId],
        })),
      setCodeTheme: (codeTheme) => set({ codeTheme: toCodeTheme(codeTheme) }),
      setLinkColor: (linkColor) => set({ linkColor: toLinkColor(linkColor) }),
      setThemeMode: (themeMode) => set({ themeMode: toThemeMode(themeMode) }),
      setAccentColor: (accentColor) =>
        set({ accentColor: toAccentColor(accentColor) }),
      setThemeIntensity: (themeIntensity) =>
        set({ themeIntensity: toThemeIntensity(themeIntensity) }),
      setSurfaceTint: (surfaceTint) =>
        set({ surfaceTint: toSurfaceTint(surfaceTint) }),
      setBooksSidebarOpen: (booksSidebarOpen) => set({ booksSidebarOpen }),
      setSearchOpen: (searchOpen) =>
        set(searchOpen ? { searchOpen } : { searchOpen, searchQuery: "" }),
      openSearch: (searchQuery) => set({ searchOpen: true, searchQuery }),
      setLastBookId: (lastBookId) => set({ lastBookId }),
      setLastOpened: (lastOpened) => set({ lastOpened }),
      setLibraryWidth: (width) =>
        set({
          libraryWidth: clamp(width, LIBRARY_WIDTH.min, LIBRARY_WIDTH.max),
        }),
      setNotesWidth: (width) =>
        set({ notesWidth: clamp(width, NOTES_WIDTH.min, NOTES_WIDTH.max) }),
      clearAccountUi: () =>
        set({
          lastBookId: null,
          lastOpened: null,
          hiddenPreviews: [],
          collapsedNotes: [],
          cardSizes: {},
          searchOpen: false,
        }),
    }),
    {
      // Read by the inline script in index.html to avoid a theme flash.
      name: "minotely-ui",
      partialize: (state) => ({
        theme: state.theme,
        booksSidebarOpen: state.booksSidebarOpen,
        notesPanelOpen: state.notesPanelOpen,
        noteSort: state.noteSort,
        noteView: state.noteView,
        galleryMode: state.galleryMode,
        cardSizes: state.cardSizes,
        pageWidth: state.pageWidth,
        pageOpacity: state.pageOpacity,
        pageZoom: state.pageZoom,
        appearanceTab: state.appearanceTab,
        previewHidden: state.previewHidden,
        hiddenPreviews: state.hiddenPreviews,
        guideCorner: state.guideCorner,
        guideMode: state.guideMode,
        guideLastCategory: state.guideLastCategory,
        guideLastArticle: state.guideLastArticle,
        guideRecentArticles: state.guideRecentArticles,
        propertiesExpanded: state.propertiesExpanded,
        codeTheme: state.codeTheme,
        linkColor: state.linkColor,
        themeMode: state.themeMode,
        accentColor: state.accentColor,
        themeIntensity: state.themeIntensity,
        surfaceTint: state.surfaceTint,
        collapsedNotes: state.collapsedNotes,
        bookLayouts: state.bookLayouts,
        density: state.density,
        backgroundBlur: state.backgroundBlur,
        motionPreset: state.motionPreset,
        motionSpeed: state.motionSpeed,
        pageTransition: state.pageTransition,
        bookTransition: state.bookTransition,
        libraryWidth: state.libraryWidth,
        notesWidth: state.notesWidth,
        lastBookId: state.lastBookId,
        lastOpened: state.lastOpened,
      }),
    },
  ),
);

/** Whether this note shows only its title (D74): its own eye button, or Settings for all notes. */
export const usePreviewHidden = (noteId: string) =>
  useUiStore(
    (state) =>
      state.previewHidden ||
      (Array.isArray(state.hiddenPreviews) &&
        state.hiddenPreviews.includes(noteId)),
  );

/** The Notes column sort for a book: its own, else the device default (D129). */
export const useNoteSort = (bookId: string | undefined) =>
  useUiStore(
    (state) => (bookId && state.bookLayouts?.[bookId]?.sort) || state.noteSort,
  );

/** The Notes column view for a book: its own, else the device default (D129). */
export const useNoteView = (bookId: string | undefined) =>
  useUiStore(
    (state) => (bookId && state.bookLayouts?.[bookId]?.view) || state.noteView,
  );

/** The Gallery layout mode for a book: its own, else the device default. */
export const useGalleryMode = (bookId: string | undefined): GalleryMode =>
  useUiStore((state) =>
    toGalleryMode(
      (bookId && state.bookLayouts?.[bookId]?.galleryMode) || state.galleryMode,
    ),
  );
