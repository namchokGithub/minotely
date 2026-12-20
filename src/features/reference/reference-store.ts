import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ReferenceMode = "floating" | "split-right" | "split-bottom";

export type FloatingRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type LiveNoteMirror = {
  noteId: string;
  title: string;
  content: string;
};

const DEFAULT_FLOATING_RECT: FloatingRect = {
  x: 420,
  y: 120,
  width: 440,
  height: 480,
};

export const FLOATING_MIN_W = 280;
export const FLOATING_MIN_H = 220;
export const SPLIT_RIGHT_MIN = 260;
export const SPLIT_RIGHT_MAX = 720;
export const SPLIT_BOTTOM_MIN = 180;
export const SPLIT_BOTTOM_MAX = 560;

type ReferenceState = {
  /** Currently open reference note id (null = closed). Not persisted across reloads for privacy. */
  noteId: string | null;
  /** Optional block `data-id` to scroll into view after opening. */
  targetBlockId: string | null;
  /** Pin stays open across note navigation; enabled by default. */
  pinned: boolean;
  minimized: boolean;
  maximized: boolean;
  /** Persisted layout preferences (this device). */
  mode: ReferenceMode;
  floatingRect: FloatingRect;
  splitRightWidth: number;
  splitBottomHeight: number;
  /** In-memory live mirror of the currently edited note (never persisted). */
  liveMirror: LiveNoteMirror | null;

  openReference: (
    noteId: string,
    options?: { blockId?: string | null },
  ) => void;
  closeReference: () => void;
  setMode: (mode: ReferenceMode) => void;
  togglePinned: () => void;
  setMinimized: (minimized: boolean) => void;
  setMaximized: (maximized: boolean) => void;
  setFloatingRect: (rect: FloatingRect) => void;
  setSplitRightWidth: (width: number) => void;
  setSplitBottomHeight: (height: number) => void;
  clearTargetBlock: () => void;
  setLiveMirror: (mirror: LiveNoteMirror | null) => void;
};

const clampNum = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

export function clampFloatingRect(rect: FloatingRect): FloatingRect {
  if (typeof window === "undefined") return rect;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = clampNum(
    rect.width,
    FLOATING_MIN_W,
    Math.max(FLOATING_MIN_W, vw - 24),
  );
  const height = clampNum(
    rect.height,
    FLOATING_MIN_H,
    Math.max(FLOATING_MIN_H, vh - 24),
  );
  const x = clampNum(rect.x, 8, Math.max(8, vw - width - 8));
  const y = clampNum(rect.y, 8, Math.max(8, vh - height - 8));
  return { x, y, width, height };
}

export const useReferenceStore = create<ReferenceState>()(
  persist(
    (set) => ({
      noteId: null,
      targetBlockId: null,
      pinned: true,
      minimized: false,
      maximized: false,
      mode: "floating",
      floatingRect: DEFAULT_FLOATING_RECT,
      splitRightWidth: 420,
      splitBottomHeight: 300,
      liveMirror: null,

      openReference: (noteId, options) =>
        set((state) => ({
          noteId,
          targetBlockId: options?.blockId ?? null,
          minimized: false,
          floatingRect: clampFloatingRect(state.floatingRect),
        })),

      closeReference: () =>
        set({
          noteId: null,
          targetBlockId: null,
          minimized: false,
          maximized: false,
        }),

      setMode: (mode) =>
        set((state) => ({
          mode,
          minimized: false,
          maximized: false,
          floatingRect:
            mode === "floating"
              ? clampFloatingRect(state.floatingRect)
              : state.floatingRect,
        })),

      togglePinned: () => set((state) => ({ pinned: !state.pinned })),
      setMinimized: (minimized) =>
        set((state) => ({
          minimized,
          maximized: minimized ? false : state.maximized,
        })),
      setMaximized: (maximized) =>
        set((state) => ({
          maximized,
          minimized: maximized ? false : state.minimized,
        })),
      setFloatingRect: (rect) => set({ floatingRect: clampFloatingRect(rect) }),
      setSplitRightWidth: (width) =>
        set({
          splitRightWidth: clampNum(width, SPLIT_RIGHT_MIN, SPLIT_RIGHT_MAX),
        }),
      setSplitBottomHeight: (height) =>
        set({
          splitBottomHeight: clampNum(
            height,
            SPLIT_BOTTOM_MIN,
            SPLIT_BOTTOM_MAX,
          ),
        }),
      clearTargetBlock: () => set({ targetBlockId: null }),
      setLiveMirror: (liveMirror) => set({ liveMirror }),
    }),
    {
      name: "minotely:reference-view",
      partialize: (state) => ({
        mode: state.mode,
        floatingRect: state.floatingRect,
        splitRightWidth: state.splitRightWidth,
        splitBottomHeight: state.splitBottomHeight,
      }),
    },
  ),
);
