/**
 * Lightweight Service Worker for offline Cloudinary image caching.
 *
 * Scope: GET requests to https://res.cloudinary.com/.../image/upload/... only.
 * Never intercepts HTML, app bundles, Firebase Auth, or Firestore traffic.
 * Strategy: Cache-First with LRU eviction (max 150 entries).
 * Privacy: Pauses caching while a Secret page is open, skips `?reload=`,
 * supports publicId eviction on image delete, and clears on vault lock/sign-out.
 */

const CACHE_PREFIX = "minotely-cloudinary-images-";
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const MAX_ENTRIES = 150;

let cachePaused = false;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "PAUSE_CACHE") {
    cachePaused = Boolean(data.paused);
    return;
  }

  if (data.type === "CLEAR_CACHE") {
    event.waitUntil(caches.delete(CACHE_NAME));
    return;
  }

  if (data.type === "EVICT_PUBLIC_IDS" && Array.isArray(data.publicIds)) {
    const ids = data.publicIds.filter(
      (id) => typeof id === "string" && id.length > 0,
    );
    if (ids.length === 0) return;
    event.waitUntil(evictByPublicIds(ids));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (
    url.origin !== "https://res.cloudinary.com" ||
    !url.pathname.includes("/image/upload/")
  ) {
    return;
  }

  // Respect explicit Reload button (?reload=N) by bypassing the cache.
  if (url.searchParams.has("reload")) return;

  // Never serve or store cached images while an unlocked Secret page is active.
  if (cachePaused) return;

  event.respondWith(cacheFirstImage(request, event));
});

async function cacheFirstImage(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    // Refresh LRU order asynchronously without delaying the response.
    event.waitUntil(touchLru(cache, request, cached));
    return cached;
  }

  const response = await fetch(request);
  if (!cachePaused && (response.ok || response.type === "opaque")) {
    const copy = response.clone();
    event.waitUntil(
      cache
        .put(request, copy)
        .then(() => trimCache(cache))
        .catch(() => {}),
    );
  }
  return response;
}

async function touchLru(cache, request, response) {
  try {
    const keys = await cache.keys();
    // Only rewrite when approaching capacity to avoid unnecessary disk churn.
    if (keys.length < Math.floor(MAX_ENTRIES * 0.7)) return;
    const copy = response.clone();
    await cache.delete(request);
    await cache.put(request, copy);
  } catch {
    // Ignore storage quota or clone errors.
  }
}

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_ENTRIES) return;
  const excess = keys.length - MAX_ENTRIES;
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
}

async function evictByPublicIds(publicIds) {
  const cache = await caches.open(CACHE_NAME);
  const keys = await cache.keys();
  const encoded = publicIds.map((id) => ({
    raw: id,
    uri: encodeURI(id),
  }));
  await Promise.all(
    keys
      .filter((req) => {
        const path = new URL(req.url).pathname;
        return encoded.some(
          (item) => path.includes(item.raw) || path.includes(item.uri),
        );
      })
      .map((req) => cache.delete(req)),
  );
}
