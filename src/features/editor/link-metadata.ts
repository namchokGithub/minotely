/** What a Banner shows for a link (D124). */
export type LinkMetadata = {
  title: string;
  description: string;
  image: string;
  site: string;
};

const ENDPOINT = "https://api.microlink.io/";
const TIMEOUT_MS = 8000;
const cache = new Map<string, Promise<LinkMetadata | null>>();

const text = (value: unknown, max: number) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";

const httpsUrl = (value: unknown) =>
  typeof value === "string" &&
  /^https:\/\/\S+$/.test(value) &&
  value.length <= 2048
    ? value
    : "";

/**
 * The title, description and picture of a web page, from Microlink's public
 * API (D124): the URL is sent to microlink.io once, when a link becomes a
 * Banner; the answer is stored in the note, so it is never asked again. Null
 * when the lookup fails (offline, daily limit, page without metadata).
 */
export function fetchLinkMetadata(href: string): Promise<LinkMetadata | null> {
  const cached = cache.get(href);
  if (cached) return cached;
  const request = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(
        `${ENDPOINT}?url=${encodeURIComponent(href)}`,
        {
          signal: controller.signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
        },
      );
      if (!response.ok) return null;
      const body: unknown = await response.json();
      const data =
        body && typeof body === "object" && "data" in body
          ? (body.data as Record<string, unknown> | null)
          : null;
      if (!data) return null;
      const image = data.image as { url?: unknown } | null | undefined;
      const metadata: LinkMetadata = {
        title: text(data.title, 300),
        description: text(data.description, 500),
        image: httpsUrl(image?.url),
        site: text(data.publisher, 100),
      };
      return metadata.title || metadata.description || metadata.image
        ? metadata
        : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  })();
  cache.set(href, request);
  // A failed lookup can be tried again later (the daily limit resets).
  void request.then((result) => {
    if (!result) cache.delete(href);
  });
  return request;
}
