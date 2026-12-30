/**
 * Production-only registration and message bridge for `public/sw.js`, which
 * caches Cloudinary images offline with LRU eviction and Secret page guards.
 */

type SwMessage =
  | { type: "PAUSE_CACHE"; paused: boolean }
  | { type: "EVICT_PUBLIC_IDS"; publicIds: string[] }
  | { type: "CLEAR_CACHE" };

function postToSw(message: SwMessage) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }
  const controller = navigator.serviceWorker.controller;
  if (controller) {
    controller.postMessage(message);
    return;
  }
  void navigator.serviceWorker.ready
    .then((reg) => reg.active?.postMessage(message))
    .catch(() => {});
}

/**
 * Registers `/sw.js` in production builds after `window.load` so it never
 * competes with initial boot or Vite HMR during `pnpm dev`.
 */
export function registerImageCacheSw() {
  if (
    !import.meta.env.PROD ||
    typeof window === "undefined" ||
    !("serviceWorker" in navigator)
  ) {
    return;
  }
  const register = () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => {});
  };
  if (document.readyState === "complete") {
    register();
  } else {
    window.addEventListener("load", register, { once: true });
  }
}

/** Pause SW image caching while an unlocked Secret page is open. */
export function setImageCachePaused(paused: boolean) {
  postToSw({ type: "PAUSE_CACHE", paused });
}

/** Evict every cached width bucket for the given Cloudinary public IDs. */
export function evictCachedImages(publicIds: string[]) {
  if (publicIds.length === 0) return;
  postToSw({ type: "EVICT_PUBLIC_IDS", publicIds });
}

/** Clear all cached images (called on vault lock and account sign-out). */
export function clearImageCache() {
  postToSw({ type: "CLEAR_CACHE" });
}
