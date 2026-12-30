import {
  toAccentColor,
  toSurfaceTint,
  toThemeIntensity,
  toThemeMode,
} from "@/lib/theme-color";
import { useUiStore } from "@/stores/ui-store";

/** Theme color settings (D133), this device; shared by the menu and the mobile Settings screen. */
export function useThemeColorSettings() {
  const mode = toThemeMode(useUiStore((state) => state.themeMode));
  const accent = toAccentColor(useUiStore((state) => state.accentColor));
  const intensity = toThemeIntensity(
    useUiStore((state) => state.themeIntensity),
  );
  const tint = toSurfaceTint(useUiStore((state) => state.surfaceTint));
  const setMode = useUiStore((state) => state.setThemeMode);
  const setAccentColor = useUiStore((state) => state.setAccentColor);
  return {
    mode,
    accent,
    intensity,
    tint,
    setMode,
    /** Picking a color is choosing Custom color. */
    setAccent: (value: string) => {
      setAccentColor(value);
      setMode("custom");
    },
    setIntensity: useUiStore((state) => state.setThemeIntensity),
    setTint: useUiStore((state) => state.setSurfaceTint),
  };
}
