import { useSyncExternalStore, type CSSProperties } from "react";

import {
  DEFAULT_BACKGROUND,
  httpsUrl,
  toNoteBackground,
  type NoteBackground,
} from "@/features/notes/note-background";

export { httpsUrl };

/**
 * Background of the area around the page: this device's default for every
 * note, kept in localStorage per account (D43). A note's own background,
 * synced in Firestore, replaces it (D65).
 */
export type PageBackground = NoteBackground;

export const DEFAULT_PAGE_BACKGROUND: PageBackground = DEFAULT_BACKGROUND;

const storageKey = (uid: string) => `minotely:page-background:${uid}`;
const listeners = new Set<() => void>();
/** `useSyncExternalStore` needs the same object for the same stored text. */
let cached: { key: string; raw: string | null; value: PageBackground } | null =
  null;

function parse(raw: string | null): PageBackground {
  if (!raw) return DEFAULT_PAGE_BACKGROUND;
  try {
    return toNoteBackground(JSON.parse(raw)) ?? DEFAULT_PAGE_BACKGROUND;
  } catch {
    return DEFAULT_PAGE_BACKGROUND;
  }
}

function read(uid: string): PageBackground {
  const key = storageKey(uid);
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    // Storage blocked: behave as if nothing is saved.
  }
  if (cached?.key !== key || cached.raw !== raw) {
    cached = { key, raw, value: parse(raw) };
  }
  return cached.value;
}

/** Saves the setting; false when the browser refuses to store it. */
export function savePageBackground(
  uid: string,
  background: PageBackground,
): boolean {
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(background));
  } catch {
    return false;
  }
  listeners.forEach((notify) => notify());
  return true;
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  // Another tab changed it.
  window.addEventListener("storage", notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

export function usePageBackground(uid: string): PageBackground {
  return useSyncExternalStore(subscribe, () => read(uid));
}

/** Style of the layer behind the page, or null when the theme color is used. */
export function pageBackgroundStyle(
  background: PageBackground,
): CSSProperties | null {
  const image = httpsUrl(background.imageUrl);
  if (!background.color && !image) return null;
  const layers: string[] = [];
  if (background.brightness !== 0) {
    const tone = background.brightness > 0 ? "255 255 255" : "0 0 0";
    const shade = `rgb(${tone} / ${Math.abs(background.brightness) / 100})`;
    layers.push(`linear-gradient(${shade}, ${shade})`);
  }
  // `URL.href` is percent-encoded, so it cannot close the quoted string.
  if (image) layers.push(`url(${JSON.stringify(image)})`);
  return {
    backgroundColor: background.color ?? undefined,
    backgroundImage: layers.length ? layers.join(", ") : undefined,
    backgroundSize: "cover",
    backgroundPosition: "center",
    opacity: background.opacity / 100,
  };
}
