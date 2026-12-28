import { useUiStore } from "@/stores/ui-store";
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

/** Motion settings (D130), this device: labels shared by the menu and phone Settings. */
export const MOTION_PRESET_LABELS: Record<MotionPreset, string> = {
  disabled: "Disabled",
  minimal: "Minimal",
  balanced: "Balanced",
  expressive: "Expressive",
};
export const MOTION_SPEED_LABELS: Record<MotionSpeed, string> = {
  slow: "Slow",
  normal: "Normal",
  fast: "Fast",
};
export const PAGE_TRANSITION_LABELS: Record<PageTransition, string> = {
  auto: "Auto (preset)",
  none: "None",
  fade: "Fade",
  slide: "Paper slide",
  flip: "Page flip",
  rise: "Paper rise",
};
export const BOOK_TRANSITION_LABELS: Record<BookTransition, string> = {
  auto: "Auto (preset)",
  none: "None",
  fade: "Fade",
  cascade: "Gallery cascade",
  morph: "Book morph",
};

/** One hook for the four motion settings, so the menu and Settings stay in step. */
export function useMotionSettings() {
  return {
    preset: toMotionPreset(useUiStore((state) => state.motionPreset)),
    speed: toMotionSpeed(useUiStore((state) => state.motionSpeed)),
    page: toPageTransition(useUiStore((state) => state.pageTransition)),
    book: toBookTransition(useUiStore((state) => state.bookTransition)),
    setPreset: useUiStore((state) => state.setMotionPreset),
    setSpeed: useUiStore((state) => state.setMotionSpeed),
    setPage: useUiStore((state) => state.setPageTransition),
    setBook: useUiStore((state) => state.setBookTransition),
  };
}
