import { useSyncExternalStore } from "react";

/** Images by URL (D55): only `https` links. */
export const isImageUrl = (url: string) => /^https:\/\/\S+$/.test(url);

/** The dialog's answer: a URL, "upload" (pick files from the device, D76), or null. */
export type ImageChoice = string | "upload" | null;

export type ImageUrlRequest = {
  title: string;
  initial: string;
  /** Offer "Upload from device" (D76). */
  allowUpload: boolean;
  resolve: (choice: ImageChoice) => void;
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
  return open(title, initial, false).then((choice) =>
    choice === "upload" ? null : choice,
  );
}

/** Insert image: a URL, or "upload" to pick files from the device (D76). */
export function requestImage(
  title: string,
  allowUpload: boolean,
): Promise<ImageChoice> {
  return open(title, "", allowUpload);
}

function open(
  title: string,
  initial: string,
  allowUpload: boolean,
): Promise<ImageChoice> {
  current?.resolve(null);
  return new Promise((resolve) => {
    current = { title, initial, allowUpload, resolve };
    notify();
  });
}

/** Closes the dialog with the answer; null when cancelled. */
export function finishImageUrl(choice: ImageChoice) {
  const request = current;
  current = null;
  notify();
  request?.resolve(choice);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The open request, for the dialog. */
export const useImageUrlRequest = () =>
  useSyncExternalStore(subscribe, () => current);
