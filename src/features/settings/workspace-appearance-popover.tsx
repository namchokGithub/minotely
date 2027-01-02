import { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Monitor,
  Moon,
  Palette,
  Pipette,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
  useUiStore,
  type Density,
  type ThemePreference,
} from "@/stores/ui-store";
import {
  BOOK_TRANSITION_LABELS,
  MOTION_PRESET_LABELS,
  MOTION_SPEED_LABELS,
  PAGE_TRANSITION_LABELS,
  useMotionSettings,
} from "./motion-settings";
import { useThemeColorSettings } from "./theme-color-settings";

const THEME_OPTIONS: {
  id: ThemePreference;
  label: string;
  icon: typeof Monitor;
}[] = [
  { id: "system", label: "System", icon: Monitor },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
];

const THEME_ICON: Record<ThemePreference, typeof Monitor> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
};

const THEME_LABELS: Record<ThemePreference, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

const DENSITY_OPTIONS: { id: Density; label: string }[] = [
  { id: "compact", label: "Compact" },
  { id: "comfortable", label: "Comfortable" },
  { id: "spacious", label: "Spacious" },
];

const DENSITY_LABELS: Record<Density, string> = {
  compact: "Compact",
  comfortable: "Comfortable",
  spacious: "Spacious",
};

const MOTION_PRESET_HINTS: Record<MotionPreset, string> = {
  disabled: "No animations",
  minimal: "Subtle fades",
  balanced: "Soft & calm",
  expressive: "Lively springs",
};

const isCustomHex = (accent: string) => accent.startsWith("#");

/**
 * Workspace Appearance Control Center (Library dock): visual selectors for
 * theme mode, UI density, Adaptive Theme / color swatches, and motion style.
 * Every control is device-scoped and applies immediately.
 */
export function WorkspaceAppearancePopover({
  side = "top",
  align = "end",
}: {
  side?: "top" | "right";
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [transitionsOpen, setTransitionsOpen] = useState(false);
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const density = useUiStore((state) => state.density);
  const setDensity = useUiStore((state) => state.setDensity);
  const themeColor = useThemeColorSettings();
  const motion = useMotionSettings();
  const colorPickerRef = useRef<HTMLInputElement>(null);

  const ThemeIcon = THEME_ICON[theme];
  const motionOff = motion.preset === "disabled";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Appearance: ${THEME_LABELS[theme]}, ${DENSITY_LABELS[density]}`}
          title="Appearance"
          className={cn(
            "text-muted-foreground hover:text-sidebar-foreground",
            open && "bg-brand-soft text-brand hover:bg-brand-soft",
          )}
        >
          <ThemeIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        side={side}
        sideOffset={side === "right" ? 10 : 8}
        collisionPadding={12}
        className="w-[21rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl p-0 shadow-lg ring-1 ring-border/80"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <Palette className="size-3.5" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold leading-tight text-foreground">
                Appearance
              </div>
              <div className="truncate text-[11px] text-muted-foreground">
                Theme, density &amp; motion
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Close appearance panel"
            onClick={() => setOpen(false)}
          >
            <X />
          </Button>
        </div>

        {/* Scrollable body */}
        <div className="max-h-[min(72vh,34rem)] space-y-4 overflow-y-auto p-3.5">
          {/* Theme Mode */}
          <section aria-labelledby="ws-appearance-theme">
            <SectionHeader
              id="ws-appearance-theme"
              title="Mode"
              scope="This device"
            />
            <div className="grid grid-cols-3 gap-2">
              {THEME_OPTIONS.map(({ id, label, icon: Icon }) => {
                const selected = theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setTheme(id)}
                    className={cn(
                      "group flex flex-col items-center gap-1.5 rounded-xl border p-1.5 text-center transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "border-brand/60 bg-brand-soft/75 ring-1 ring-brand/20"
                        : "border-border/75 bg-card/60 hover:border-border hover:bg-muted/45",
                    )}
                  >
                    <ThemePreview mode={id} />
                    <span
                      className={cn(
                        "flex items-center gap-1 text-[11px] leading-none",
                        selected
                          ? "font-semibold text-foreground"
                          : "font-medium text-muted-foreground group-hover:text-foreground",
                      )}
                    >
                      <Icon className="size-3" aria-hidden />
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Density */}
          <section aria-labelledby="ws-appearance-density">
            <SectionHeader
              id="ws-appearance-density"
              title="Density"
              scope="This device"
            />
            <div className="grid grid-cols-3 gap-2">
              {DENSITY_OPTIONS.map(({ id, label }) => {
                const selected = density === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDensity(id)}
                    className={cn(
                      "group flex flex-col items-center gap-1.5 rounded-xl border p-1.5 text-center transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "border-brand/60 bg-brand-soft/75 ring-1 ring-brand/20"
                        : "border-border/75 bg-card/60 hover:border-border hover:bg-muted/45",
                    )}
                  >
                    <DensityPreview density={id} selected={selected} />
                    <span
                      className={cn(
                        "text-[11px] leading-none",
                        selected
                          ? "font-semibold text-foreground"
                          : "font-medium text-muted-foreground group-hover:text-foreground",
                      )}
                    >
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="border-t border-border/60" />

          {/* Theme Color & Adaptive Theme */}
          <section
            aria-labelledby="ws-appearance-color"
            className="space-y-2.5"
          >
            <SectionHeader
              id="ws-appearance-color"
              title="Theme color"
              scope={THEME_MODE_LABELS[themeColor.mode]}
            />

            {/* Adaptive vs Custom mode */}
            <div className="grid grid-cols-2 gap-1.5">
              {THEME_MODES.map((mode) => {
                const selected = themeColor.mode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => themeColor.setMode(mode as ThemeMode)}
                    className={cn(
                      "rounded-xl border px-2.5 py-1.5 text-xs transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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

            {/* Accent color swatches + custom picker */}
            <div className="flex flex-wrap items-center gap-1.5">
              {THEME_PRESETS.map((preset) => {
                const selected =
                  themeColor.mode === "custom" &&
                  themeColor.accent === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-label={preset.label}
                    aria-pressed={selected}
                    title={preset.label}
                    onClick={() => themeColor.setAccent(preset.id)}
                    className={cn(
                      "flex size-7 items-center justify-center rounded-full border transition-transform duration-(--motion-fast) hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "border-foreground ring-2 ring-brand/35"
                        : "border-foreground/15",
                    )}
                    style={{ background: seedCss(preset.seed) }}
                  >
                    {selected && (
                      <Check
                        className="size-3.5 text-white drop-shadow-xs"
                        aria-hidden
                      />
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                aria-label="Custom accent color"
                title="Custom accent color"
                onClick={() => colorPickerRef.current?.click()}
                className={cn(
                  "flex size-7 items-center justify-center rounded-full border transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  themeColor.mode === "custom" && isCustomHex(themeColor.accent)
                    ? "border-foreground ring-2 ring-brand/35"
                    : "border-border/80 bg-muted/60 text-muted-foreground hover:border-border hover:text-foreground",
                )}
                style={
                  themeColor.mode === "custom" && isCustomHex(themeColor.accent)
                    ? { background: seedCss(accentSeed(themeColor.accent)) }
                    : undefined
                }
              >
                <Pipette
                  className={cn(
                    "size-3.5",
                    themeColor.mode === "custom" &&
                      isCustomHex(themeColor.accent) &&
                      "text-white drop-shadow-xs",
                  )}
                  aria-hidden
                />
              </button>
              <input
                ref={colorPickerRef}
                type="color"
                tabIndex={-1}
                aria-hidden
                className="sr-only"
                value={
                  isCustomHex(themeColor.accent) ? themeColor.accent : "#64856d"
                }
                onChange={(event) => themeColor.setAccent(event.target.value)}
              />
            </div>

            {/* Intensity & Surface tint */}
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <div>
                <div className="mb-1 text-[10px] font-medium text-muted-foreground">
                  Intensity
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {THEME_INTENSITIES.map((option) => {
                    const selected = themeColor.intensity === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          themeColor.setIntensity(option as ThemeIntensity)
                        }
                        className={cn(
                          "rounded-lg border py-1 text-[10px] transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          selected
                            ? "border-brand/60 bg-brand-soft/75 font-semibold text-brand"
                            : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                        )}
                      >
                        {THEME_INTENSITY_LABELS[option]}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-medium text-muted-foreground">
                  Surface tint
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {SURFACE_TINTS.map((option) => {
                    const selected = themeColor.tint === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          themeColor.setTint(option as SurfaceTint)
                        }
                        className={cn(
                          "rounded-lg border py-1 text-[10px] transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          selected
                            ? "border-brand/60 bg-brand-soft/75 font-semibold text-brand"
                            : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                        )}
                      >
                        {SURFACE_TINT_LABELS[option]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <div className="border-t border-border/60" />

          {/* Motion Style */}
          <section
            aria-labelledby="ws-appearance-motion"
            className="space-y-2.5"
          >
            <SectionHeader
              id="ws-appearance-motion"
              title="Motion"
              scope={
                motionOff
                  ? "Off"
                  : `${MOTION_PRESET_LABELS[motion.preset]} · ${MOTION_SPEED_LABELS[motion.speed]}`
              }
            />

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
                      "flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-left transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "border-brand/60 bg-brand-soft/75 text-foreground ring-1 ring-brand/20"
                        : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-foreground">
                        {MOTION_PRESET_LABELS[preset]}
                      </div>
                      <div className="truncate text-[10px] text-muted-foreground">
                        {MOTION_PRESET_HINTS[preset]}
                      </div>
                    </div>
                    {selected && (
                      <Check
                        className="size-3.5 shrink-0 text-brand"
                        aria-hidden
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Speed */}
            <div
              className={cn(
                "grid grid-cols-3 gap-1.5",
                motionOff && "opacity-50",
              )}
            >
              {MOTION_SPEEDS.map((speed) => {
                const selected = motion.speed === speed;
                return (
                  <button
                    key={speed}
                    type="button"
                    disabled={motionOff}
                    aria-pressed={selected}
                    onClick={() => motion.setSpeed(speed as MotionSpeed)}
                    className={cn(
                      "rounded-xl border py-1.5 text-xs transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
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

            {/* Expandable transition style sub-controls */}
            <div
              className={cn(
                "rounded-xl border border-border/60 bg-muted/25",
                motionOff && "opacity-50",
              )}
            >
              <button
                type="button"
                disabled={motionOff}
                aria-expanded={transitionsOpen && !motionOff}
                onClick={() => setTransitionsOpen((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] font-medium text-muted-foreground transition-colors duration-(--motion-fast) hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="size-3 text-brand" aria-hidden />
                  Page &amp; book transitions
                </span>
                <ChevronDown
                  className={cn(
                    "size-3.5 transition-transform duration-(--motion-fast)",
                    transitionsOpen && !motionOff && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>
              {transitionsOpen && !motionOff && (
                <div className="motion-fade space-y-2.5 border-t border-border/50 px-2.5 py-2.5">
                  <div>
                    <div className="mb-1 text-[10px] font-medium text-muted-foreground">
                      Page transition
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {PAGE_TRANSITIONS.map((option) => {
                        const selected = motion.page === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              motion.setPage(option as PageTransition)
                            }
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              selected
                                ? "border-brand/60 bg-brand-soft/75 font-semibold text-brand"
                                : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                            )}
                          >
                            {PAGE_TRANSITION_LABELS[option]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[10px] font-medium text-muted-foreground">
                      Book transition
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {BOOK_TRANSITIONS.map((option) => {
                        const selected = motion.book === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              motion.setBook(option as BookTransition)
                            }
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] transition-colors duration-(--motion-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              selected
                                ? "border-brand/60 bg-brand-soft/75 font-semibold text-brand"
                                : "border-border/75 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                            )}
                          >
                            {BOOK_TRANSITION_LABELS[option]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-1.5 border-t border-border/60 bg-muted/25 px-3.5 py-2 text-[11px] text-muted-foreground">
          <CheckCircle2 className="size-3.5 shrink-0 text-brand" aria-hidden />
          <span>Changes apply immediately</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function SectionHeader({
  id,
  title,
  scope,
}: {
  id: string;
  title: string;
  scope: string;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 id={id} className="text-xs font-semibold text-foreground">
        {title}
      </h3>
      <span className="text-[10px] text-muted-foreground">{scope}</span>
    </div>
  );
}

/** Miniature workspace preview for System, Light, and Dark modes. */
function ThemePreview({ mode }: { mode: ThemePreference }) {
  if (mode === "system") {
    return (
      <div
        aria-hidden
        className="relative flex h-11 w-full overflow-hidden rounded-lg border border-border/70"
      >
        <div className="flex w-1/2 flex-col gap-1 bg-neutral-50 p-1.5">
          <div className="h-1.5 w-6 rounded-full bg-neutral-300" />
          <div className="h-1.5 w-8 rounded-full bg-brand/55" />
          <div className="h-1 w-5 rounded-full bg-neutral-200" />
        </div>
        <div className="flex w-1/2 flex-col gap-1 border-l border-border/50 bg-neutral-900 p-1.5">
          <div className="h-1.5 w-6 rounded-full bg-neutral-600" />
          <div className="h-1.5 w-8 rounded-full bg-brand/70" />
          <div className="h-1 w-5 rounded-full bg-neutral-700" />
        </div>
      </div>
    );
  }
  const dark = mode === "dark";
  return (
    <div
      aria-hidden
      className={cn(
        "flex h-11 w-full overflow-hidden rounded-lg border border-border/70 p-1",
        dark ? "bg-neutral-950" : "bg-neutral-100",
      )}
    >
      <div
        className={cn(
          "mr-1 flex w-4 shrink-0 flex-col gap-1 rounded-sm p-1",
          dark ? "bg-neutral-900" : "bg-neutral-200/80",
        )}
      >
        <span className="h-1 w-full rounded-full bg-brand/70" />
        <span
          className={cn(
            "h-1 w-full rounded-full",
            dark ? "bg-neutral-700" : "bg-neutral-300",
          )}
        />
        <span
          className={cn(
            "h-1 w-full rounded-full",
            dark ? "bg-neutral-700" : "bg-neutral-300",
          )}
        />
      </div>
      <div
        className={cn(
          "flex flex-1 flex-col gap-1 rounded-sm p-1.5 shadow-2xs",
          dark ? "bg-neutral-900" : "bg-white",
        )}
      >
        <span
          className={cn(
            "h-1.5 w-7 rounded-full",
            dark ? "bg-neutral-400" : "bg-neutral-700",
          )}
        />
        <span
          className={cn(
            "h-1 w-full rounded-full",
            dark ? "bg-neutral-700" : "bg-neutral-200",
          )}
        />
        <span
          className={cn(
            "h-1 w-4/5 rounded-full",
            dark ? "bg-neutral-700" : "bg-neutral-200",
          )}
        />
      </div>
    </div>
  );
}

/** Miniature list-row spacing preview for Compact, Comfortable, and Spacious. */
function DensityPreview({
  density,
  selected,
}: {
  density: Density;
  selected: boolean;
}) {
  const gap =
    density === "compact"
      ? "gap-0.5"
      : density === "comfortable"
        ? "gap-1"
        : "gap-1.5";
  const barHeight =
    density === "compact"
      ? "h-1.5"
      : density === "comfortable"
        ? "h-2"
        : "h-2.5";
  const count = density === "spacious" ? 3 : 4;
  return (
    <div
      aria-hidden
      className={cn(
        "flex h-11 w-full flex-col justify-center rounded-lg border border-border/70 bg-background/80 px-2 py-1.5",
        gap,
      )}
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className={cn(
            "w-full rounded-sm",
            barHeight,
            index === 0
              ? selected
                ? "bg-brand/45"
                : "bg-brand/30"
              : "bg-muted-foreground/20",
          )}
        />
      ))}
    </div>
  );
}
