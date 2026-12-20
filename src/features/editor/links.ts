import type { Editor } from "@tiptap/react";

export const LINK_COLORS = [
  { id: "yellow", label: "Yellow", value: "#fff200" },
  { id: "blue", label: "Blue", value: "#3b82f6" },
  { id: "green", label: "Green", value: "#22c55e" },
  { id: "orange", label: "Orange", value: "#f97316" },
  { id: "red", label: "Red", value: "#ef4444" },
  { id: "purple", label: "Purple", value: "#a855f7" },
  { id: "pink", label: "Pink", value: "#ec4899" },
  { id: "gray", label: "Gray", value: "#71717a" },
] as const;

export type LinkColor = (typeof LINK_COLORS)[number]["id"];

export const DEFAULT_LINK_COLOR: LinkColor = "yellow";

export function isLinkColor(value: unknown): value is LinkColor {
  return typeof value === "string" && LINK_COLORS.some((c) => c.id === value);
}

export function toLinkColor(value: unknown): LinkColor {
  return isLinkColor(value) ? value : DEFAULT_LINK_COLOR;
}

export function linkColorHex(color: LinkColor): string {
  return LINK_COLORS.find((c) => c.id === color)?.value ?? LINK_COLORS[0].value;
}

const SAFE_PROTOCOL = /^(https?:|mailto:|tel:)/i;

/** "example.com" → "https://example.com"; keeps http(s), mailto and tel links; "" stays "". */
export function normalizeHref(input: string): string {
  const value = input.trim();
  if (!value) return "";
  if (SAFE_PROTOCOL.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value; // other scheme: Link's validator decides
  return `https://${value}`;
}

/** Opens a link in a new tab. Only http(s), mailto and tel; never javascript: or data:. */
export function openLink(href: unknown) {
  if (typeof href !== "string" || !SAFE_PROTOCOL.test(href)) return;
  window.open(href, "_blank", "noopener,noreferrer");
}

/** Parses public http(s) URLs that can have a site favicon (skips localhost and raw IPs). */
export function parseWebUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (
      !url.hostname ||
      !url.hostname.includes(".") ||
      url.hostname === "localhost" ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(url.hostname)
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

export function googleFaviconUrl(hostname: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=32`;
}

const probedFaviconOrigins = new Set<string>();
let faviconStyleEl: HTMLStyleElement | null = null;

function probeImage(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => resolve(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

function escapeCssString(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function registerFaviconCss(origin: string, iconUrl: string) {
  if (typeof document === "undefined") return;
  if (!faviconStyleEl || !faviconStyleEl.isConnected) {
    faviconStyleEl = document.createElement("style");
    faviconStyleEl.dataset.minotelyLinkFavicons = "";
    document.head.appendChild(faviconStyleEl);
  }
  const safeOrigin = escapeCssString(origin);
  const safeIcon = escapeCssString(iconUrl);
  const selectors = [
    `.minotely-editor a[href="${safeOrigin}" i]::before`,
    `.minotely-editor a[href^="${safeOrigin}/" i]::before`,
    `.minotely-editor a[href^="${safeOrigin}?" i]::before`,
    `.minotely-editor a[href^="${safeOrigin}#" i]::before`,
  ].join(",");
  const rule = `${selectors}{content:"";width:0.95em;height:0.95em;margin-right:0.25em;vertical-align:-0.15em;border-radius:0.15em;background:url("${safeIcon}") center/contain no-repeat}`;
  try {
    faviconStyleEl.sheet?.insertRule(
      rule,
      faviconStyleEl.sheet.cssRules.length,
    );
  } catch {
    faviconStyleEl.appendChild(document.createTextNode(rule));
  }
}

/**
 * Probes `{origin}/favicon.ico`, falls back to Google Favicon API, and registers
 * a CSS `::before` rule for matching inline links. Keeps the default CSS globe
 * when offline or unavailable, without mutating ProseMirror's DOM.
 */
export function ensureLinkFavicon(href: string) {
  if (typeof window === "undefined") return;
  const url = parseWebUrl(href);
  if (!url) return;
  if (probedFaviconOrigins.has(url.origin)) return;
  probedFaviconOrigins.add(url.origin);

  const direct = `${url.origin}/favicon.ico`;
  void probeImage(direct).then((ok) => {
    if (ok) {
      registerFaviconCss(url.origin, direct);
      return;
    }
    const fallback = googleFaviconUrl(url.hostname);
    return probeImage(fallback).then((fallbackOk) => {
      if (fallbackOk) registerFaviconCss(url.origin, fallback);
    });
  });
}

/** Placeholder href of a just-inserted link; the link bar focuses its URL field. */
export const NEW_LINK_HREF = "https://";

/** Marks the link bar's URL field so the shortcut can focus it. */
export const LINK_URL_FIELD = "data-link-url";

/**
 * Ctrl/⌘+K, the toolbar Link button and the right-click Link item (M5.9, D27):
 * on a link → move focus to the link bar's URL field; with selected text → make it a link;
 * otherwise insert a "link" placeholder. New links open the bar with the URL field focused.
 */
export function insertOrEditLink(editor: Editor): boolean {
  if (!editor.isEditable) return false;
  if (editor.isActive("link")) {
    // The bar is already shown for this link; focus once it has rendered.
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>(`[${LINK_URL_FIELD}]`)?.focus(),
    );
    return true;
  }
  const { from, empty } = editor.state.selection;
  if (!empty)
    return editor.chain().focus().setLink({ href: NEW_LINK_HREF }).run();
  return editor
    .chain()
    .focus()
    .insertContent({
      type: "text",
      text: "link",
      marks: [{ type: "link", attrs: { href: NEW_LINK_HREF } }],
    })
    .setTextSelection({ from, to: from + 4 })
    .run();
}
