import { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Layers,
  Palette,
  Pipette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Type,
  X,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useUid } from "@/features/auth/auth-context";
import { setNoteFont, setNotePaperStyle } from "@/features/notes/api";
import type { Note, PaperStyle } from "@/features/notes/types";
import {
  updateSettings,
  useSettings,
  type FontFamily,
  type FontSize,
} from "@/features/settings/api";
import {
  FONT_GROUPS,
  fontLabel,
  fontStack,
  loadWebFont,
} from "@/features/settings/fonts";
import {
  BOOK_TRANSITION_LABELS,
  MOTION_PRESET_LABELS,
  MOTION_SPEED_LABELS,
  PAGE_TRANSITION_LABELS,
  useMotionSettings,
} from "@/features/settings/motion-settings";
import { useThemeColorSettings } from "@/features/settings/theme-color-settings";
import { reportWriteError } from "@/lib/firestore-error";
import {
  BOOK_TRANSITIONS,
  MOTION_PRESETS,
  MOTION_SPEEDS,
  PAGE_TRANSITIONS,
  withViewTransition,
  type BookTransition,
  type MotionPreset,
  type MotionSpeed,
  type PageTransition,
} from "@/lib/motion";
import {
  DEFAULT_ACCENT,
  SURFACE_TINTS,
  SURFACE_TINT_LABELS,
  THEME_INTENSITIES,
  THEME_INTENSITY_LABELS,
  THEME_MODES,
  THEME_MODE_LABELS,
  THEME_PRESETS,
  accentSeed,
  seedCss,
  type SurfaceTint,
  type ThemeIntensity,
  type ThemeMode,
} from "@/lib/theme-color";
import {
  toAppearanceTab,
  useUiStore,
  type AppearanceTab,
} from "@/stores/ui-store";
import { CODE_THEMES, toCodeTheme, type CodeTheme } from "./code-theme";
import {
  DEFAULT_LINK_COLOR,
  LINK_COLORS,
  toLinkColor,
  type LinkColor,
} from "./links";
import { PAGE_WIDTHS, type PageWidth } from "./page-width";

type AppearanceStudioProps = {
  note: Note;
  /** "Background…" was chosen; the dialog opens once the popover has closed (D43). */
  onBackground: () => void;
  /** "Add cover…" or "Change cover…" was chosen (D83); asked once the popover has closed. */
  onCover: () => void;
  /** Runs when the popover has closed, before focus returns to the trigger button. */
  onCloseAutoFocus: (event: Event) => void;
};

const TABS: {
  id: AppearanceTab;
  label: string;
  icon: typeof FileText;
}[] = [
  { id: "paper", label: "Paper", icon: FileText },
  { id: "typography", label: "Typography", icon: Type },
  { id: "visuals", label: "Visuals", icon: Palette },
  { id: "motion", label: "Motion", icon: Sparkles },
];

const PAPER_STYLES: { id: PaperStyle; label: string }[] = [
  { id: "plain", label: "Plain" },
  { id: "margin", label: "Margin" },
  { id: "lined", label: "Lined" },
  { id: "grid", label: "Grid" },
  { id: "dotted", label: "Dotted" },
];

const PAGE_WIDTH_PREVIEW: Record<PageWidth, number> = {
  default: 52,
  a5: 38,
  a4: 58,
  letter: 60,
  a3: 74,
  full: 90,
};

const FONT_SIZES: { id: FontSize; label: string; sampleClass: string }[] = [
  { id: "sm", label: "Small", sampleClass: "text-xs" },
  { id: "md", label: "Medium", sampleClass: "text-sm" },
  { id: "lg", label: "Large", sampleClass: "text-base" },
];

const isCustomHex = (accent: string) => accent.startsWith("#");

function logError(action: string) {
  return (error: unknown) => reportWriteError(action, error);
}

/**
 * Appearance Studio popover: replaces the long T dropdown with a compact,
 * four-tab studio (Paper, Typography, Visuals, Motion) with visual previews,
 * clear per-note / all-notes / per-device scopes, and per-tab reset.
 */
export function AppearanceStudio({
  note,
  onBackground,
  onCover,
  onCloseAutoFocus,
}: AppearanceStudioProps) {
  const [open, setOpen] = useState(false);
  const [fontScope, setFontScope] = useState<"note" | "all">("note");
  const uid = useUid();
  const settings = useSettings();
  const activeTab = toAppearanceTab(useUiStore((state) => state.appearanceTab));
  const setActiveTab = useUiStore((state) => state.setAppearanceTab);
  const pageWidth = useUiStore((state) => state.pageWidth);
  const setPageWidth = useUiStore((state) => state.setPageWidth);
  const codeTheme = toCodeTheme(useUiStore((state) => state.codeTheme));
  const setCodeTheme = useUiStore((state) => state.setCodeTheme);
  const linkColor = toLinkColor(useUiStore((state) => state.linkColor));
  const setLinkColor = useUiStore((state) => state.setLinkColor);
  const theme = useThemeColorSettings();
  const motion = useMotionSettings();
  const tabRefs = useRef<Record<AppearanceTab, HTMLButtonElement | null>>({
    paper: null,
    typography: null,
    visuals: null,
    motion: null,
  });

  const setPaper = (style: PaperStyle) => {
    if (style === note.paperStyle) return;
    withViewTransition(
      () =>
        void setNotePaperStyle(uid, note.id, style).catch(
          logError("Paper style"),
        ),
      {
        kind: "paper",
        settled: () => document.querySelector(`.paper-${style}`) !== null,
      },
    );
  };

  const canReset =
    (activeTab === "paper" &&
      (note.paperStyle !== "plain" || pageWidth !== "default")) ||
    (activeTab === "typography" &&
      (note.fontFamily !== null ||
        settings.fontFamily !== "sans" ||
        settings.fontSize !== "md")) ||
    (activeTab === "visuals" &&
      (theme.mode !== "default" ||
        theme.accent !== DEFAULT_ACCENT ||
        theme.intensity !== "balanced" ||
        theme.tint !== "soft" ||
        codeTheme !== "auto" ||
        linkColor !== DEFAULT_LINK_COLOR)) ||
    (activeTab === "motion" &&
      (motion.preset !== "balanced" ||
        motion.speed !== "normal" ||
        motion.page !== "auto" ||
        motion.book !== "auto"));

  const handleReset = () => {
    if (activeTab === "paper") {
      setPaper("plain");
      setPageWidth("default");
      return;
    }
    if (activeTab === "typography") {
      if (note.fontFamily !== null) {
        setNoteFont(uid, note.id, null).catch(logError("Note font"));
      }
      if (settings.fontFamily !== "sans" || settings.fontSize !== "md") {
        updateSettings(uid, { fontFamily: "sans", fontSize: "md" }).catch(
          logError("Typography"),
        );
      }
      return;
    }
    if (activeTab === "visuals") {
      theme.setMode("default");
      theme.setIntensity("balanced");
      theme.setTint("soft");
      setCodeTheme("auto");
      setLinkColor(DEFAULT_LINK_COLOR);
      return;
    }
    motion.setPreset("balanced");
    motion.setSpeed("normal");
    motion.setPage("auto");
    motion.setBook("auto");
  };

  const handleTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    let next: number;
    if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft")
      next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TABS.length - 1;
    else return;
    event.preventDefault();
    const target = TABS[next].id;
    setActiveTab(target);
    tabRefs.current[target]?.focus();
  };

  const activeTabLabel =
    TABS.find((tab) => tab.id === activeTab)?.label ?? "Appearance";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Appearance Studio"
          title="Appearance Studio"
          className={cn("shrink-0", open && "bg-brand-soft text-brand")}
        >
          <SlidersHorizontal />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        onCloseAutoFocus={onCloseAutoFocus}
        className="w-[min(420px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-border/80 bg-popover p-0 shadow-pop ring-0"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <SlidersHorizontal className="size-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold leading-tight text-foreground">
                Appearance Studio
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Make this space yours.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={!canReset}
              onClick={handleReset}
              aria-label={`Reset ${activeTabLabel} settings`}
              title={
                canReset
                  ? `Reset ${activeTabLabel} settings to defaults`
                  : `${activeTabLabel} settings are at defaults`
              }
              className="text-muted-foreground hover:text-foreground disabled:opacity-35"
            >
              <RotateCcw className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setOpen(false)}
              aria-label="Close Appearance Studio"
              title="Close"
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </div>

        {/* Segmented 4-tab bar */}
        <div
          role="tablist"
          aria-label="Appearance sections"
          className="grid grid-cols-4 gap-1.5 px-4 pb-3"
        >
          {TABS.map((tab, index) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                id={`appearance-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`appearance-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "bg-brand-soft font-semibold text-brand ring-1 ring-brand/20"
                    : "bg-muted/55 font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="border-t border-border/60" />

        {/* Scrollable tab body */}
        <div
          key={activeTab}
          role="tabpanel"
          id={`appearance-panel-${activeTab}`}
          aria-labelledby={`appearance-tab-${activeTab}`}
          className="max-h-[min(58vh,460px)] overflow-y-auto px-4 py-3.5 motion-fade"
        >
          {activeTab === "paper" && (
            <PaperTab
              paperStyle={note.paperStyle}
              onPaperStyle={setPaper}
              pageWidth={pageWidth}
              onPageWidth={setPageWidth}
            />
          )}
          {activeTab === "typography" && (
            <TypographyTab
              scope={fontScope}
              onScopeChange={setFontScope}
              noteFont={note.fontFamily}
              globalFont={settings.fontFamily}
              fontSize={settings.fontSize}
              onNoteFont={(font) =>
                void setNoteFont(uid, note.id, font).catch(
                  logError("Note font"),
                )
              }
              onGlobalFont={(font) =>
                void updateSettings(uid, { fontFamily: font }).catch(
                  logError("Font"),
                )
              }
              onFontSize={(fontSize) =>
                void updateSettings(uid, { fontSize }).catch(
                  logError("Font size"),
                )
              }
            />
          )}
          {activeTab === "visuals" && (
            <VisualsTab
              note={note}
              codeTheme={codeTheme}
              onCodeTheme={setCodeTheme}
              linkColor={linkColor}
              onLinkColor={setLinkColor}
              onBackground={() => {
                onBackground();
                setOpen(false);
              }}
              onCover={() => {
                onCover();
                setOpen(false);
              }}
            />
          )}
          {activeTab === "motion" && <MotionTab />}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-1.5 border-t border-border/60 bg-muted/25 px-4 py-2.5 text-[11px] text-muted-foreground">
          <CheckCircle2 className="size-3.5 shrink-0 text-brand/80" />
          <span>Changes apply automatically</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function SectionHeader({
  title,
  scope,
  right,
}: {
  title: string;
  scope?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-foreground">{title}</span>
      {right ??
        (scope && (
          <span className="text-[11px] text-muted-foreground">{scope}</span>
        ))}
    </div>
  );
}

/* ── Paper Tab ─────────────────────────────────────────────────────────────── */

function PaperTab({
  paperStyle,
  onPaperStyle,
  pageWidth,
  onPageWidth,
}: {
  paperStyle: PaperStyle;
  onPaperStyle: (style: PaperStyle) => void;
  pageWidth: PageWidth;
  onPageWidth: (width: PageWidth) => void;
}) {
  return (
    <div className="space-y-4">
      <section>
        <SectionHeader title="Paper style" scope="This note" />
        <div className="grid grid-cols-5 gap-2">
          {PAPER_STYLES.map((item) => {
            const selected = paperStyle === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onPaperStyle(item.id)}
                className="group flex flex-col items-center gap-1.5 text-center focus-visible:outline-none"
              >
                <div
                  className={cn(
                    "w-full rounded-xl border p-1.5 transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring",
                    selected
                      ? "border-brand/60 bg-brand-soft/75 ring-1 ring-brand/25"
                      : "border-border/75 bg-muted/35 group-hover:border-border group-hover:bg-muted/60",
                  )}
                >
                  <PaperPreview style={item.id} />
                </div>
                <span
                  className={cn(
                    "text-[11px] leading-tight",
                    selected
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="border-t border-border/60" />

      <section>
        <SectionHeader title="Page width" scope="This device" />
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(PAGE_WIDTHS) as PageWidth[]).map((key) => {
            const selected = pageWidth === key;
            const widthPct = PAGE_WIDTH_PREVIEW[key];
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                onClick={() => onPageWidth(key)}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl border p-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-brand/60 bg-brand-soft/70 ring-1 ring-brand/20"
                    : "border-border/75 bg-card/60 hover:border-border hover:bg-muted/45",
                )}
              >
                <div className="flex h-11 w-full items-center justify-center rounded-md bg-muted/70 px-1.5 py-1.5 dark:bg-muted/50">
                  <div
                    style={{ width: `${widthPct}%` }}
                    className={cn(
                      "h-full rounded-[4px] border bg-background shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-colors",
                      selected
                        ? "border-brand/65"
                        : "border-foreground/15 dark:border-foreground/20",
                    )}
                  />
                </div>
                <span
                  className={cn(
                    "text-[11px] leading-tight",
                    selected
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {PAGE_WIDTHS[key].label}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function PaperPreview({ style }: { style: PaperStyle }) {
  return (
    <div
      aria-hidden
      className="relative aspect-[4/5] w-full overflow-hidden rounded-md border border-foreground/12 bg-background shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      {style === "lined" && (
        <div
          className="absolute inset-0 opacity-75"
          style={{
            backgroundImage:
              "repeating-linear-gradient(to bottom, transparent 0 8px, color-mix(in oklch, var(--foreground) 15%, transparent) 8px 9px)",
            backgroundPosition: "0 4px",
          }}
        />
      )}
      {style === "margin" && (
        <>
          <div
            className="absolute inset-0 opacity-75"
            style={{
              backgroundImage:
                "repeating-linear-gradient(to bottom, transparent 0 8px, color-mix(in oklch, var(--foreground) 15%, transparent) 8px 9px)",
              backgroundPosition: "0 4px",
            }}
          />
          <div className="absolute inset-y-0 left-[22%] w-px bg-rose-400/70 dark:bg-rose-400/55" />
        </>
      )}
      {style === "grid" && (
        <div
          className="absolute inset-0 opacity-75"
          style={{
            backgroundImage:
              "linear-gradient(to right, color-mix(in oklch, var(--foreground) 13%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklch, var(--foreground) 13%, transparent) 1px, transparent 1px)",
            backgroundSize: "9px 9px",
          }}
        />
      )}
      {style === "dotted" && (
        <div
          className="absolute inset-0 opacity-80"
          style={{
            backgroundImage:
              "radial-gradient(color-mix(in oklch, var(--foreground) 26%, transparent) 1px, transparent 1px)",
            backgroundSize: "8px 8px",
            backgroundPosition: "3px 3px",
          }}
        />
      )}
    </div>
  );
}

/* ── Typography Tab ────────────────────────────────────────────────────────── */

function TypographyTab({
  scope,
  onScopeChange,
  noteFont,
  globalFont,
  fontSize,
  onNoteFont,
  onGlobalFont,
  onFontSize,
}: {
  scope: "note" | "all";
  onScopeChange: (scope: "note" | "all") => void;
  noteFont: FontFamily | null;
  globalFont: FontFamily;
  fontSize: FontSize;
  onNoteFont: (font: FontFamily | null) => void;
  onGlobalFont: (font: FontFamily) => void;
  onFontSize: (size: FontSize) => void;
}) {
  const activeFont = scope === "note" ? noteFont : globalFont;

  return (
    <div className="space-y-4">
      <section>
        <SectionHeader title="Text size" scope="All notes" />
        <div className="grid grid-cols-3 gap-2">
          {FONT_SIZES.map((item) => {
            const selected = fontSize === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onFontSize(item.id)}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-brand/60 bg-brand-soft/75 text-brand ring-1 ring-brand/20"
                    : "border-border/75 bg-card/60 text-foreground hover:border-border hover:bg-muted/45",
                )}
              >
                <span
                  className={cn("font-semibold leading-none", item.sampleClass)}
                >
                  Aa
                </span>
                <span
                  className={cn(
                    "text-[11px]",
                    selected ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="border-t border-border/60" />

      <section>
        <SectionHeader
          title="Font family"
          right={
            <div className="inline-flex rounded-lg bg-muted/65 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onScopeChange("note")}
                className={cn(
                  "rounded-md px-2 py-0.5 transition-colors",
                  scope === "note"
                    ? "bg-background font-medium text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                This note
              </button>
              <button
                type="button"
                onClick={() => onScopeChange("all")}
                className={cn(
                  "rounded-md px-2 py-0.5 transition-colors",
                  scope === "all"
                    ? "bg-background font-medium text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                All notes
              </button>
            </div>
          }
        />

        <div className="space-y-3">
          {scope === "note" && (
            <button
              type="button"
              aria-pressed={noteFont === null}
              onClick={() => onNoteFont(null)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                noteFont === null
                  ? "border-brand/60 bg-brand-soft/70 font-medium text-foreground ring-1 ring-brand/20"
                  : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:bg-muted/45 hover:text-foreground",
              )}
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-foreground">
                  Default
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  Follows all notes ({fontLabel(globalFont)})
                </div>
              </div>
              {noteFont === null && (
                <Check className="size-3.5 shrink-0 text-brand" />
              )}
            </button>
          )}

          {FONT_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                {group.label}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {group.fonts.map((font) => {
                  const selected = activeFont === font.value;
                  return (
                    <button
                      key={font.value}
                      type="button"
                      aria-pressed={selected}
                      onMouseEnter={() => loadWebFont(font.value)}
                      onFocus={() => loadWebFont(font.value)}
                      onClick={() =>
                        scope === "note"
                          ? onNoteFont(font.value)
                          : onGlobalFont(font.value)
                      }
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected
                          ? "border-brand/60 bg-brand-soft/70 text-foreground ring-1 ring-brand/20"
                          : "border-border/70 bg-card/60 text-foreground hover:border-border hover:bg-muted/45",
                      )}
                    >
                      <div className="min-w-0">
                        <div
                          style={{ fontFamily: fontStack(font.value) }}
                          className="truncate text-xs font-medium"
                        >
                          {font.label}
                        </div>
                        <div
                          style={{ fontFamily: fontStack(font.value) }}
                          className="text-[10px] text-muted-foreground"
                        >
                          Aa กข 123
                        </div>
                      </div>
                      {selected && (
                        <Check className="size-3.5 shrink-0 text-brand" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ── Visuals Tab ───────────────────────────────────────────────────────────── */

function VisualsTab({
  note,
  codeTheme,
  onCodeTheme,
  linkColor,
  onLinkColor,
  onBackground,
  onCover,
}: {
  note: Note;
  codeTheme: CodeTheme;
  onCodeTheme: (theme: CodeTheme) => void;
  linkColor: LinkColor;
  onLinkColor: (color: LinkColor) => void;
  onBackground: () => void;
  onCover: () => void;
}) {
  const theme = useThemeColorSettings();
  const picker = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-4">
      <section>
        <SectionHeader title="Theme color" scope="This device" />
        {/* Mode toggle */}
        <div className="mb-2.5 grid grid-cols-2 gap-1.5">
          {THEME_MODES.map((mode) => {
            const selected = theme.mode === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={selected}
                onClick={() => theme.setMode(mode as ThemeMode)}
                className={cn(
                  "rounded-xl border px-2.5 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-brand/60 bg-brand-soft/75 font-semibold text-brand ring-1 ring-brand/20"
                    : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                {THEME_MODE_LABELS[mode]}
              </button>
            );
          })}
        </div>

        {/* Accent presets + custom hex */}
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          {THEME_PRESETS.map((preset) => {
            const selected =
              theme.mode === "custom" && theme.accent === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-label={preset.label}
                aria-pressed={selected}
                title={preset.label}
                onClick={() => theme.setAccent(preset.id)}
                className={cn(
                  "flex size-7 items-center justify-center rounded-full border transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-foreground ring-2 ring-brand/35"
                    : "border-foreground/15",
                )}
                style={{ background: seedCss(preset.seed) }}
              >
                {selected && (
                  <Check className="size-3.5 text-white drop-shadow-xs" />
                )}
              </button>
            );
          })}
          <button
            type="button"
            aria-label="Custom accent color"
            title="Custom accent color"
            onClick={() => picker.current?.click()}
            className={cn(
              "relative flex size-7 items-center justify-center rounded-full border transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              theme.mode === "custom" && isCustomHex(theme.accent)
                ? "border-foreground ring-2 ring-brand/35"
                : "border-dashed border-border bg-muted/60 text-muted-foreground hover:text-foreground",
            )}
            style={
              theme.mode === "custom" && isCustomHex(theme.accent)
                ? { background: seedCss(accentSeed(theme.accent)) }
                : undefined
            }
          >
            <Pipette
              className={cn(
                "size-3.5",
                theme.mode === "custom" && isCustomHex(theme.accent)
                  ? "text-white drop-shadow-xs"
                  : "",
              )}
            />
            <input
              ref={picker}
              type="color"
              tabIndex={-1}
              aria-hidden
              className="sr-only"
              value={isCustomHex(theme.accent) ? theme.accent : "#64856d"}
              onChange={(event) => theme.setAccent(event.target.value)}
            />
          </button>
        </div>

        {/* Intensity & Surface tint */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="mb-1 text-[10px] font-medium text-muted-foreground">
              Intensity
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted/55 p-0.5">
              {THEME_INTENSITIES.map((item) => {
                const selected = theme.intensity === item;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => theme.setIntensity(item as ThemeIntensity)}
                    className={cn(
                      "rounded-md py-1 text-[10px] transition-colors",
                      selected
                        ? "bg-background font-semibold text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {THEME_INTENSITY_LABELS[item]}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <div className="mb-1 text-[10px] font-medium text-muted-foreground">
              Surface tint
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted/55 p-0.5">
              {SURFACE_TINTS.map((item) => {
                const selected = theme.tint === item;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => theme.setTint(item as SurfaceTint)}
                    className={cn(
                      "rounded-md py-1 text-[10px] transition-colors",
                      selected
                        ? "bg-background font-semibold text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {SURFACE_TINT_LABELS[item]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="border-t border-border/60" />

      <section>
        <SectionHeader title="Link color" scope="This device" />
        <div className="flex flex-wrap items-center gap-1.5">
          {LINK_COLORS.map((item) => {
            const selected = linkColor === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onLinkColor(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-brand/60 bg-brand-soft/75 font-semibold text-foreground ring-1 ring-brand/20"
                    : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                <span
                  className="size-2.5 rounded-full border border-foreground/15"
                  style={{ background: item.value }}
                  aria-hidden
                />
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      <div className="border-t border-border/60" />

      <section>
        <SectionHeader title="Code theme" scope="This device" />
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(CODE_THEMES) as CodeTheme[]).map((key) => {
            const selected = codeTheme === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                onClick={() => onCodeTheme(key)}
                className={cn(
                  "flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-brand/60 bg-brand-soft/75 font-semibold text-foreground ring-1 ring-brand/20"
                    : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                <span className="truncate">{CODE_THEMES[key]}</span>
                {selected && <Check className="size-3 shrink-0 text-brand" />}
              </button>
            );
          })}
        </div>
      </section>

      <div className="border-t border-border/60" />

      <section>
        <SectionHeader title="Background & cover" scope="Page & device" />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onBackground}
            className="flex items-center gap-2 rounded-xl border border-border/75 bg-card/60 px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-border hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Layers className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">Background…</span>
          </button>
          {!note.isLocked && (
            <button
              type="button"
              onClick={onCover}
              className="flex items-center gap-2 rounded-xl border border-border/75 bg-card/60 px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-border hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ImageIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {note.cover ? "Change cover…" : "Add cover…"}
              </span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

/* ── Motion Tab ────────────────────────────────────────────────────────────── */

function MotionTab() {
  const motion = useMotionSettings();
  const off = motion.preset === "disabled";

  return (
    <div className="space-y-4">
      <section>
        <SectionHeader title="Animations" scope="This device" />
        <div className="grid grid-cols-2 gap-1.5">
          {MOTION_PRESETS.map((preset) => {
            const selected = motion.preset === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={selected}
                onClick={() => motion.setPreset(preset as MotionPreset)}
                className={cn(
                  "flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-brand/60 bg-brand-soft/75 font-semibold text-foreground ring-1 ring-brand/20"
                    : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                <span>{MOTION_PRESET_LABELS[preset]}</span>
                {selected && <Check className="size-3.5 text-brand" />}
              </button>
            );
          })}
        </div>
      </section>

      <section className={cn(off && "opacity-50")}>
        <SectionHeader
          title={off ? "Speed (animations off)" : "Speed"}
          scope="This device"
        />
        <div className="grid grid-cols-3 gap-1.5">
          {MOTION_SPEEDS.map((speed) => {
            const selected = motion.speed === speed;
            return (
              <button
                key={speed}
                type="button"
                disabled={off}
                aria-pressed={selected}
                onClick={() => motion.setSpeed(speed as MotionSpeed)}
                className={cn(
                  "rounded-xl border py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                  selected
                    ? "border-brand/60 bg-brand-soft/75 font-semibold text-brand ring-1 ring-brand/20"
                    : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                {MOTION_SPEED_LABELS[speed]}
              </button>
            );
          })}
        </div>
      </section>

      <div className="border-t border-border/60" />

      <section className={cn(off && "opacity-50")}>
        <SectionHeader title="Page transition" scope="This device" />
        <div className="flex flex-wrap gap-1.5">
          {PAGE_TRANSITIONS.map((option) => {
            const selected = motion.page === option;
            return (
              <button
                key={option}
                type="button"
                disabled={off}
                aria-pressed={selected}
                onClick={() => motion.setPage(option as PageTransition)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                  selected
                    ? "border-brand/60 bg-brand-soft/75 font-semibold text-brand ring-1 ring-brand/20"
                    : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                {PAGE_TRANSITION_LABELS[option]}
              </button>
            );
          })}
        </div>
      </section>

      <section className={cn(off && "opacity-50")}>
        <SectionHeader title="Book transition" scope="This device" />
        <div className="flex flex-wrap gap-1.5">
          {BOOK_TRANSITIONS.map((option) => {
            const selected = motion.book === option;
            return (
              <button
                key={option}
                type="button"
                disabled={off}
                aria-pressed={selected}
                onClick={() => motion.setBook(option as BookTransition)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                  selected
                    ? "border-brand/60 bg-brand-soft/75 font-semibold text-brand ring-1 ring-brand/20"
                    : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                {BOOK_TRANSITION_LABELS[option]}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
