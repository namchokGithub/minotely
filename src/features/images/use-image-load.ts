import { useCallback, useEffect, useState, type RefObject } from "react";

/** How long an image may load (while in view) before Reload is offered. */
export const SLOW_MS = 8000;

export type ImageLoadStatus = "loading" | "loaded" | "failed";

/**
 * Sources that loaded in this tab. A page that mounts again with the same
 * background or cover (another page, a sub-page tab) shows it at once instead
 * of hiding it until the browser reports a load it already has, which read as
 * a flicker; a new image still fades in (D130).
 */
const loadedSrcs = new Set<string>();

/** Adds a cache-busting query so Reload fetches a fresh copy (Cloudinary ignores it). */
function withReload(url: string, attempt: number): string {
  if (!attempt) return url;
  return `${url}${url.includes("?") ? "&" : "?"}reload=${attempt}`;
}

/**
 * Load state of one image, shared by Images thumbnails, the cover and later
 * the background and content images: loading / loaded / failed, `slow` once it
 * has been loading in view for SLOW_MS, and `reload()`. The stored URL never
 * changes; only the shown `src` carries the reload query.
 *
 * - For an `<img>`, pass its `onLoad` / `onError` (and `key={src}`).
 * - For a CSS background, set `probe` so the hook loads the image itself.
 * - `box` starts the slow timer only once that element is in view (lazy images).
 */
export function useImageLoad(
  url: string,
  {
    box,
    probe = false,
  }: { box?: RefObject<Element | null>; probe?: boolean } = {},
) {
  const [attempt, setAttempt] = useState(0);
  const src = withReload(url, attempt);
  // Results are keyed by src, so a new URL or a reload starts as "loading".
  const [result, setResult] = useState<{
    src: string;
    status: ImageLoadStatus;
  } | null>(() => (loadedSrcs.has(src) ? { src, status: "loaded" } : null));
  const [slowSrc, setSlowSrc] = useState<string | null>(null);
  const status: ImageLoadStatus =
    result?.src === src ? result.status : "loading";
  const slow = status === "loading" && slowSrc === src;

  useEffect(() => {
    if (status === "loaded" && src) loadedSrcs.add(src);
  }, [status, src]);

  useEffect(() => {
    if (!probe || !src || status === "loaded") return;
    let live = true;
    const image = new Image();
    image.referrerPolicy = "no-referrer";
    image.onload = () => live && setResult({ src, status: "loaded" });
    image.onerror = () => live && setResult({ src, status: "failed" });
    image.src = src;
    return () => {
      live = false;
      image.onload = null;
      image.onerror = null;
    };
  }, [probe, src, status]);

  useEffect(() => {
    if (status !== "loading" || !src) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      if (timer === undefined) {
        timer = setTimeout(() => setSlowSrc(src), SLOW_MS);
      }
    };
    const element = box?.current;
    if (!element) {
      start();
      return () => clearTimeout(timer);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) start();
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [status, src, box]);

  const onLoad = useCallback(
    () =>
      setResult((prev) =>
        prev?.src === src && prev.status === "loaded"
          ? prev
          : { src, status: "loaded" },
      ),
    [src],
  );
  const onError = useCallback(
    () =>
      setResult((prev) =>
        prev?.src === src && prev.status === "failed"
          ? prev
          : { src, status: "failed" },
      ),
    [src],
  );
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    src,
    status,
    slow,
    showReload: status === "failed" || slow,
    reload,
    onLoad,
    onError,
  };
}
