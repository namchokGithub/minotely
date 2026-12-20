import { create } from "zustand";
import { persist } from "zustand/middleware";

export type OutlineMode = "compact" | "floating" | "docked";

export const OUTLINE_WIDTH = {
  min: 200,
  max: 380,
  default: 248,
} as const;

export function clampOutlineWidth(width: number): number {
  if (!Number.isFinite(width)) return OUTLINE_WIDTH.default;
  return Math.min(
    OUTLINE_WIDTH.max,
    Math.max(OUTLINE_WIDTH.min, Math.round(width)),
  );
}

const VALID_MODES: readonly OutlineMode[] = ["compact", "floating", "docked"];

export function toOutlineMode(value: unknown): OutlineMode {
  return VALID_MODES.find((m) => m === value) ?? "compact";
}

const MAX_STORED_NOTE_GROUPS = 40;

type OutlineState = {
  /** Compact minimap, Floating panel, or Docked right sidebar. */
  mode: OutlineMode;
  /** Panel width in px for Floating and Docked modes. */
  width: number;
  /** Keeps Floating mode open when clicking outside or typing. */
  pinned: boolean;
  /** Collapses the Docked/Floating panel into a compact toggle rail/pill. */
  collapsed: boolean;
  /**
   * Collapsed heading group keys per noteId (keyed by stable block id or
   * heading index). Stored as arrays for JSON serialization.
   */
  collapsedGroups: Record<string, string[]>;
  setMode: (mode: OutlineMode) => void;
  setWidth: (width: number) => void;
  setPinned: (pinned: boolean) => void;
  togglePinned: () => void;
  setCollapsed: (collapsed: boolean) => void;
  toggleCollapsed: () => void;
  toggleGroup: (noteId: string, key: string) => void;
  setGroupsCollapsed: (noteId: string, keys: string[]) => void;
};

export const useOutlineStore = create<OutlineState>()(
  persist(
    (set) => ({
      mode: "compact",
      width: OUTLINE_WIDTH.default,
      pinned: true,
      collapsed: false,
      collapsedGroups: {},
      setMode: (mode) =>
        set({
          mode: toOutlineMode(mode),
          // Switching into Floating/Docked opens the panel immediately.
          collapsed: false,
        }),
      setWidth: (width) => set({ width: clampOutlineWidth(width) }),
      setPinned: (pinned) => set({ pinned }),
      togglePinned: () => set((s) => ({ pinned: !s.pinned })),
      setCollapsed: (collapsed) => set({ collapsed }),
      toggleCollapsed: () => set((s) => ({ collapsed: !s.collapsed })),
      toggleGroup: (noteId, key) =>
        set((s) => {
          const current = s.collapsedGroups[noteId] ?? [];
          const has = current.includes(key);
          const nextList = has
            ? current.filter((k) => k !== key)
            : [...current, key];
          const nextMap = { ...s.collapsedGroups };
          if (nextList.length === 0) {
            delete nextMap[noteId];
          } else {
            nextMap[noteId] = nextList;
          }
          // Cap stored notes to keep localStorage small.
          const keys = Object.keys(nextMap);
          if (keys.length > MAX_STORED_NOTE_GROUPS) {
            delete nextMap[keys[0]];
          }
          return { collapsedGroups: nextMap };
        }),
      setGroupsCollapsed: (noteId, keys) =>
        set((s) => {
          const nextMap = { ...s.collapsedGroups };
          if (keys.length === 0) {
            delete nextMap[noteId];
          } else {
            nextMap[noteId] = keys;
          }
          return { collapsedGroups: nextMap };
        }),
    }),
    {
      name: "minotely:document-outline",
      partialize: (state) => ({
        mode: state.mode,
        width: state.width,
        pinned: state.pinned,
        collapsed: state.collapsed,
        collapsedGroups: state.collapsedGroups,
      }),
      merge: (persisted, current) => {
        const raw = (persisted ?? {}) as Partial<OutlineState>;
        return {
          ...current,
          mode: toOutlineMode(raw.mode),
          width: clampOutlineWidth(raw.width ?? OUTLINE_WIDTH.default),
          pinned: typeof raw.pinned === "boolean" ? raw.pinned : true,
          collapsed: typeof raw.collapsed === "boolean" ? raw.collapsed : false,
          collapsedGroups:
            raw.collapsedGroups && typeof raw.collapsedGroups === "object"
              ? raw.collapsedGroups
              : {},
        };
      },
    },
  ),
);
