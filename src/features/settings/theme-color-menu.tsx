import { Check, Palette, Pipette } from "lucide-react";
import { useRef } from "react";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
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

const isCustomHex = (accent: string) => accent.startsWith("#");

/** "Theme color ▸" submenu next to Motion (Library footer and the page menu). */
export function ThemeColorMenuSub() {
  const theme = useThemeColorSettings();
  const picker = useRef<HTMLInputElement>(null);
  const keepOpen = (event: Event) => event.preventDefault();
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Palette /> Theme color
        <span className="ml-auto pl-3 text-xs text-muted-foreground">
          {THEME_MODE_LABELS[theme.mode]}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-52">
        <DropdownMenuRadioGroup
          value={theme.mode}
          onValueChange={(value) => theme.setMode(value as ThemeMode)}
        >
          {THEME_MODES.map((mode) => (
            <DropdownMenuRadioItem key={mode} value={mode} onSelect={keepOpen}>
              {THEME_MODE_LABELS[mode]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Accent
        </DropdownMenuLabel>
        {THEME_PRESETS.map((preset) => {
          const selected =
            theme.mode === "custom" && theme.accent === preset.id;
          return (
            <DropdownMenuItem
              key={preset.id}
              onSelect={(event) => {
                keepOpen(event);
                theme.setAccent(preset.id);
              }}
            >
              <span
                className="size-3.5 rounded-full"
                style={{ background: seedCss(preset.seed) }}
                aria-hidden
              />
              {preset.label}
              {selected && <Check className="ml-auto" aria-label="Selected" />}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuItem
          onSelect={(event) => {
            keepOpen(event);
            picker.current?.click();
          }}
        >
          <Pipette /> Custom…
          {theme.mode === "custom" && isCustomHex(theme.accent) && (
            <span
              className="ml-auto size-3.5 rounded-full"
              style={{ background: seedCss(accentSeed(theme.accent)) }}
              aria-hidden
            />
          )}
          <input
            ref={picker}
            type="color"
            tabIndex={-1}
            aria-hidden
            className="sr-only"
            onClick={(event) => event.stopPropagation()}
            value={isCustomHex(theme.accent) ? theme.accent : "#64856d"}
            onChange={(event) => theme.setAccent(event.target.value)}
          />
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <Group
          label="Intensity"
          value={theme.intensity}
          options={THEME_INTENSITIES}
          labels={THEME_INTENSITY_LABELS}
          onChange={(value) => theme.setIntensity(value as ThemeIntensity)}
        />
        <DropdownMenuSeparator />
        <Group
          label="Surface tint"
          value={theme.tint}
          options={SURFACE_TINTS}
          labels={SURFACE_TINT_LABELS}
          onChange={(value) => theme.setTint(value as SurfaceTint)}
        />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

function Group<T extends string>({
  label,
  value,
  options,
  labels,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (value: string) => void;
}) {
  return (
    <>
      <DropdownMenuLabel className="text-xs text-muted-foreground">
        {label}
      </DropdownMenuLabel>
      <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
        {options.map((option) => (
          <DropdownMenuRadioItem
            key={option}
            value={option}
            onSelect={(event) => event.preventDefault()}
          >
            {labels[option]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}
