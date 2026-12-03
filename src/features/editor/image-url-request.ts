import { useSyncExternalStore } from "react";

/** Images by URL (D55): only `https` links. */
export const isImageUrl = (url: string) => /^https:\/\/\S+$/.test(url);

export type ImageUrlRequest = {
  title: string;
  initial: string;
  resolve: (url: string | null) => void;
};

let current: ImageUrlRequest | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/**
 * Asks for an image URL in the app's own dialog (not the browser's prompt).
 * Resolves with the trimmed https URL, or null when cancelled.
 */
export function requestImageUrl(
  title: string,
  initial = "",
): Promise<string | null> {
  current?.resolve(null);
  return new Promise((resolve) => {
    current = { title, initial, resolve };
    notify();
  });
}

/** Closes the dialog with the URL, or null when cancelled. */
export function finishImageUrl(url: string | null) {
  const request = current;
  current = null;
  notify();
  request?.resolve(url);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The open request, for the dialog. */
export const useImageUrlRequest = () =>
  useSyncExternalStore(subscribe, () => current);
