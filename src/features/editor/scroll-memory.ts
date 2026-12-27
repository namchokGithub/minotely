import { useEffect } from "react";
import type { Editor } from "@tiptap/react";

const KEY = "minotely:scroll-positions";
const MAX = 200;
/** Late layout (images, diagrams, node views) keeps the place this long after opening. */
const SETTLE_MS = 3000;

/** Where a note was read: the top block on screen, how far into it, and the raw offset as a fallback. */
type Place = { id?: string; into: number; top: number; at: number };
type Places = Record<string, Place>;

function readPlaces(): Places {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Places)
      : {};
  } catch {
    return {};
  }
}

function writePlace(noteId: string, place: Place) {
  const places = readPlaces();
  places[noteId] = place;
  const kept = Object.entries(places)
    .filter(([, p]) => typeof p?.at === "number")
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Storage full or blocked: the place is not remembered.
  }
}

/** The first block (with a block id, D48) still on screen in `area`. */
function topBlock(editor: Editor, area: HTMLElement) {
  const areaTop = area.getBoundingClientRect().top;
  for (const child of Array.from(editor.view.dom.children)) {
    const rect = child.getBoundingClientRect();
    if (rect.bottom <= areaTop) continue;
    const el =
      child instanceof HTMLElement && child.dataset.id
        ? child
        : child.querySelector<HTMLElement>("[data-id]");
    if (!el?.dataset.id) return null;
    return {
      id: el.dataset.id,
      into: areaTop - el.getBoundingClientRect().top,
    };
  }
  return null;
}

/**
 * Reading place per note on this device only (D115): the note opens where it
 * was left, after a link, Back, or reopening the tab. Kept as the top block on
 * screen, so text added above does not move it. Never saved to the note.
 */
export function useScrollMemory(
  editor: Editor,
  area: HTMLElement | null,
  noteId: string,
  ready: boolean,
) {
  useEffect(() => {
    if (!area || !ready || editor.isDestroyed) return;
    let restoring = false;
    let pending: Place | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const flush = () => {
      clearTimeout(timer);
      if (pending) writePlace(noteId, pending);
      pending = null;
    };
    const onScroll = () => {
      if (restoring || editor.isDestroyed) return;
      // Hidden (preview off) clamps the offset to 0: not a real place.
      if (editor.view.dom.closest("[hidden]")) return;
      // Zoom in (D122) hides most of the page: not the page's place.
      if (editor.view.dom.dataset.focusMode === "zoom") return;
      pending = {
        ...(topBlock(editor, area) ?? { into: 0 }),
        top: area.scrollTop,
        at: Date.now(),
      };
      clearTimeout(timer);
      timer = setTimeout(flush, 300);
    };

    // A link to a block (`#block-…`, D48) decides the place itself.
    const saved = window.location.hash.startsWith("#block-")
      ? undefined
      : readPlaces()[noteId];
    const place = () => {
      if (!saved || editor.isDestroyed) return;
      restoring = true;
      const el = saved.id
        ? editor.view.dom.querySelector<HTMLElement>(
            `[data-id="${CSS.escape(saved.id)}"]`,
          )
        : null;
      area.scrollTop = el
        ? area.scrollTop +
          el.getBoundingClientRect().top -
          area.getBoundingClientRect().top +
          saved.into
        : saved.top;
      requestAnimationFrame(() => {
        restoring = false;
      });
    };

    // Re-place while the page settles, until the reader moves.
    const resize = new ResizeObserver(place);
    const stop = () => {
      resize.disconnect();
      clearTimeout(settle);
    };
    const settle = setTimeout(stop, SETTLE_MS);
    const frame = requestAnimationFrame(() => {
      place();
      if (saved) resize.observe(editor.view.dom);
    });
    const userMoves = ["wheel", "touchstart", "keydown", "pointerdown"];
    for (const type of userMoves) {
      area.addEventListener(type, stop, { passive: true });
    }
    area.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", flush);

    return () => {
      cancelAnimationFrame(frame);
      stop();
      for (const type of userMoves) area.removeEventListener(type, stop);
      area.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [editor, area, noteId, ready]);
}
