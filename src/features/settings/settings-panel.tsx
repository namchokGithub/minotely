import type { ReactNode } from "react";
import { Link } from "react-router";
import {
  ChevronRight,
  BookText,
  Download,
  EyeOff,
  Pipette,
  Globe,
  Images,
  Monitor,
  Moon,
  Shield,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import { useUiStore, type ThemePreference } from "@/stores/ui-store";
import { LINK_COLORS, toLinkColor } from "@/features/editor/links";
import {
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
import { useThemeColorSettings } from "./theme-color-settings";
import {
  updateSettings,
  useSettings,
  type FontFamily,
  type FontSize,
} from "./api";
import { APP_VERSION, APP_VERSION_TITLE } from "@/lib/app-version";
import { FONT_GROUPS } from "./fonts";
import { openVault } from "@/features/vault/vault-request";
import { openImages } from "@/features/images/images-request";
import { openSharedNotes } from "@/features/share/shared-notes-request";
import {
  openExportBackup,
  openRestoreBackup,
} from "@/features/data/backup-request";
import { openSuggestionData } from "@/features/editor/suggestion-data-request";
import {
  BOOK_TRANSITIONS,
  MOTION_PRESETS,
  MOTION_SPEEDS,
  PAGE_TRANSITIONS,
  type BookTransition,
  type MotionPreset,
  type MotionSpeed,
  type PageTransition,
} from "@/lib/motion";
import {
  BOOK_TRANSITION_LABELS,
  MOTION_PRESET_LABELS,
  MOTION_SPEED_LABELS,
  PAGE_TRANSITION_LABELS,
  useMotionSettings,
} from "./motion-settings";

const THEMES = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const;
const SIZES: { value: FontSize; label: string }[] = [
  { value: "sm", label: "Small" },
  { value: "md", label: "Medium" },
  { value: "lg", label: "Large" },
];

/** Mobile Settings screen (D30): theme, editor font and size, Secret pages, Trash. */
export function SettingsPanel() {
  const uid = useUid();
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const linkColor = toLinkColor(useUiStore((state) => state.linkColor));
  const setLinkColor = useUiStore((state) => state.setLinkColor);
  // Preview off for all notes, this device (D74).
  const previewHidden = useUiStore((state) => state.previewHidden);
  const setPreviewHidden = useUiStore((state) => state.setPreviewHidden);
  const motion = useMotionSettings();
  const themeColor = useThemeColorSettings();
  const settings = useSettings();
  const save = (next: Parameters<typeof updateSettings>[1]) =>
    updateSettings(uid, next).catch((error) =>
      console.error("Saving settings failed", error),
    );

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center px-4">
        <h2 className="font-semibold">Settings</h2>
      </header>
      <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-6">
        <Segmented
          legend="Theme"
          name="theme"
          value={theme}
          options={THEMES.map((t) => ({
            value: t.value,
            label: (
              <>
                <t.icon className="size-4" aria-hidden /> {t.label}
              </>
            ),
          }))}
          onChange={(value) => setTheme(value as ThemePreference)}
        />
        {/* Many fonts (D68): a grouped list instead of a segmented control. */}
        <label className="block">
          <span className="mb-2 block text-sm font-medium">Editor font</span>
          <select
            value={settings.fontFamily}
            onChange={(event) =>
              void save({ fontFamily: event.target.value as FontFamily })
            }
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {FONT_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.fonts.map((font) => (
                  <option key={font.value} value={font.value}>
                    {font.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <Segmented
          legend="Text size"
          name="size"
          value={settings.fontSize}
          options={SIZES}
          onChange={(value) => void save({ fontSize: value as FontSize })}
        />
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Link color</legend>
          <div className="flex flex-wrap gap-2">
            {LINK_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={c.label}
                aria-pressed={linkColor === c.id}
                onClick={() => setLinkColor(c.id)}
                className={cn(
                  "flex size-8 items-center justify-center rounded-full border transition-transform duration-(--motion-fast)",
                  linkColor === c.id
                    ? "scale-110 ring-2 ring-ring ring-offset-2 ring-offset-background"
                    : "border-foreground/15",
                )}
                style={{ background: c.value }}
              />
            ))}
          </div>
        </fieldset>
        {/* Theme color (D133), this device. */}
        <SelectField
          label="Theme color"
          value={themeColor.mode}
          options={[...THEME_MODES]}
          labels={THEME_MODE_LABELS}
          onChange={(value) => themeColor.setMode(value as ThemeMode)}
        />
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Accent</legend>
          <div className="flex flex-wrap gap-2">
            {THEME_PRESETS.map((preset) => {
              const selected =
                themeColor.mode === "custom" && themeColor.accent === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-label={preset.label}
                  aria-pressed={selected}
                  onClick={() => themeColor.setAccent(preset.id)}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full border transition-transform duration-(--motion-fast)",
                    selected
                      ? "scale-110 ring-2 ring-ring ring-offset-2 ring-offset-background"
                      : "border-foreground/15",
                  )}
                  style={{ background: seedCss(preset.seed) }}
                />
              );
            })}
            <label
              className={cn(
                "relative flex size-8 cursor-pointer items-center justify-center rounded-full border border-dashed border-foreground/30 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
                themeColor.mode === "custom" &&
                  themeColor.accent.startsWith("#") &&
                  "scale-110 border-solid ring-2 ring-ring ring-offset-2 ring-offset-background",
              )}
              style={
                themeColor.accent.startsWith("#")
                  ? { background: seedCss(accentSeed(themeColor.accent)) }
                  : undefined
              }
            >
              <Pipette className="size-4" aria-hidden />
              <span className="sr-only">Custom color</span>
              <input
                type="color"
                className="sr-only"
                value={
                  themeColor.accent.startsWith("#")
                    ? themeColor.accent
                    : "#64856d"
                }
                onChange={(event) => themeColor.setAccent(event.target.value)}
              />
            </label>
          </div>
        </fieldset>
        <Segmented
          legend="Color intensity"
          name="theme-intensity"
          value={themeColor.intensity}
          options={THEME_INTENSITIES.map((value) => ({
            value,
            label: THEME_INTENSITY_LABELS[value],
          }))}
          onChange={(value) => themeColor.setIntensity(value as ThemeIntensity)}
        />
        <Segmented
          legend="Surface tint"
          name="surface-tint"
          value={themeColor.tint}
          options={SURFACE_TINTS.map((value) => ({
            value,
            label: SURFACE_TINT_LABELS[value],
          }))}
          onChange={(value) => themeColor.setTint(value as SurfaceTint)}
        />
        <label className="flex h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50">
          <EyeOff className="size-4" aria-hidden />
          <span className="flex-1">Hide preview of all notes</span>
          <input
            type="checkbox"
            className="size-4"
            checked={previewHidden}
            onChange={(event) => setPreviewHidden(event.target.checked)}
          />
        </label>
        {/* Motion (D130), this device. */}
        <Segmented
          legend="Animations"
          name="motion"
          value={motion.preset}
          options={MOTION_PRESETS.map((value) => ({
            value,
            label: MOTION_PRESET_LABELS[value],
          }))}
          onChange={(value) => motion.setPreset(value as MotionPreset)}
        />
        {motion.preset !== "disabled" && (
          <>
            <Segmented
              legend="Animation speed"
              name="motion-speed"
              value={motion.speed}
              options={MOTION_SPEEDS.map((value) => ({
                value,
                label: MOTION_SPEED_LABELS[value],
              }))}
              onChange={(value) => motion.setSpeed(value as MotionSpeed)}
            />
            <SelectField
              label="Page transition"
              value={motion.page}
              options={PAGE_TRANSITIONS}
              labels={PAGE_TRANSITION_LABELS}
              onChange={(value) => motion.setPage(value as PageTransition)}
            />
            <SelectField
              label="Book transition"
              value={motion.book}
              options={BOOK_TRANSITIONS}
              labels={BOOK_TRANSITION_LABELS}
              onChange={(value) => motion.setBook(value as BookTransition)}
            />
          </>
        )}
        <section aria-label="Data" className="grid gap-2">
          <button
            type="button"
            onClick={openExportBackup}
            className="flex h-12 items-center gap-3 rounded-lg border px-3 text-left text-sm transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Download className="size-4" aria-hidden />
            <span className="flex-1">Export backup</span>
            <ChevronRight
              className="size-4 text-muted-foreground"
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={openRestoreBackup}
            className="flex h-12 items-center gap-3 rounded-lg border px-3 text-left text-sm transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Upload className="size-4" aria-hidden />
            <span className="flex-1">Restore backup</span>
            <ChevronRight
              className="size-4 text-muted-foreground"
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={() => void openVault()}
            className="flex h-12 items-center gap-3 rounded-lg border px-3 text-left text-sm transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Shield className="size-4" aria-hidden />
            <span className="flex-1">Secret pages</span>
            <ChevronRight
              className="size-4 text-muted-foreground"
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={openSharedNotes}
            className="flex h-12 items-center gap-3 rounded-lg border px-3 text-left text-sm transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Globe className="size-4" aria-hidden />
            <span className="flex-1">Shared notes</span>
            <ChevronRight
              className="size-4 text-muted-foreground"
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={openSuggestionData}
            className="flex h-12 items-center gap-3 rounded-lg border px-3 text-left text-sm transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <BookText className="size-4" aria-hidden />
            <span className="flex-1">Suggestion data</span>
            <ChevronRight
              className="size-4 text-muted-foreground"
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={openImages}
            className="flex h-12 items-center gap-3 rounded-lg border px-3 text-left text-sm transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Images className="size-4" aria-hidden />
            <span className="flex-1">Images</span>
            <ChevronRight
              className="size-4 text-muted-foreground"
              aria-hidden
            />
          </button>
          <Link
            to="/trash"
            className="flex h-12 items-center gap-3 rounded-lg border px-3 text-sm transition-colors duration-(--motion-fast) outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Trash2 className="size-4" aria-hidden />
            <span className="flex-1">Trash</span>
            <ChevronRight
              className="size-4 text-muted-foreground"
              aria-hidden
            />
          </Link>
        </section>
        {/* Which deploy is running (D54). */}
        <p
          className="pt-2 text-center text-xs text-muted-foreground"
          title={APP_VERSION_TITLE}
        >
          Minotely {APP_VERSION}
        </p>
      </div>
    </div>
  );
}

/** A labelled native select, like Editor font. */
function SelectField<T extends string>({
  label,
  value,
  options,
  labels,
  onChange,
}: {
  label: string;
  value: T;
  options: T[];
  labels: Record<T, string>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A labelled group of radio buttons styled as a segmented control. */
function Segmented({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: string;
  options: { value: string; label: ReactNode }[];
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-muted p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-md text-sm transition-colors duration-(--motion-fast) has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
              value === option.value
                ? "bg-background font-medium shadow-sm"
                : "text-muted-foreground",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
