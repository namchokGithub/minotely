import { useEffect, useRef } from "react";
import { ICON_COLORS, parseNoteIcon } from "./note-icon";
import { useNoteIconSet } from "./note-icon-loader";

const DEFAULT_FAVICON_HREF = "/favicon.ico";

function getFaviconLink(): HTMLLinkElement {
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.append(link);
  }
  return link;
}

function setDefaultFavicon() {
  const link = getFaviconLink();
  if (link.getAttribute("href") === DEFAULT_FAVICON_HREF) return;
  link.removeAttribute("type");
  link.setAttribute("sizes", "32x32");
  link.href = DEFAULT_FAVICON_HREF;
}

function setSvgFavicon(svg: string) {
  const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  const link = getFaviconLink();
  if (link.getAttribute("href") === href) return;
  link.type = "image/svg+xml";
  link.removeAttribute("sizes");
  link.href = href;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Syncs the browser tab favicon to the active note's icon (emoji or colored
 * Lucide icon). Falls back to the default Minotely logo when the note has no
 * icon or when unmounted. Pass `pending` while a note is still loading so the
 * tab does not flicker back to the default logo between notes.
 */
export function NoteFavicon({
  icon,
  pending = false,
}: {
  icon: string;
  pending?: boolean;
}) {
  const parsed = parseNoteIcon(icon);
  const set = useNoteIconSet(parsed?.kind === "lucide");
  const svgHostRef = useRef<HTMLSpanElement>(null);
  const LucideIcon =
    parsed?.kind === "lucide" ? set?.NOTE_ICONS[parsed.name] : undefined;

  // Restore default logo only when leaving the editor completely.
  useEffect(() => () => setDefaultFavicon(), []);

  useEffect(() => {
    if (pending) return;
    const current = parseNoteIcon(icon);
    if (!current) {
      setDefaultFavicon();
      return;
    }
    if (current.kind === "emoji") {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><text x="50%" y="54%" dominant-baseline="central" text-anchor="middle" font-size="52">${escapeXml(current.emoji)}</text></svg>`;
      setSvgFavicon(svg);
      return;
    }
    // Wait for the Lucide icon chunk to finish loading instead of flashing default.
    const rawSvg = svgHostRef.current?.querySelector("svg");
    if (!rawSvg) return;
    const clone = rawSvg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.removeAttribute("class");
    clone.removeAttribute("width");
    clone.removeAttribute("height");
    if (current.color === "default") {
      const style = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "style",
      );
      style.textContent =
        "svg{color:#18181b}@media(prefers-color-scheme:dark){svg{color:#f4f4f5}}";
      clone.prepend(style);
      clone.setAttribute("stroke", "currentColor");
    } else {
      clone.setAttribute("stroke", ICON_COLORS[current.color]);
    }
    setSvgFavicon(new XMLSerializer().serializeToString(clone));
  }, [icon, LucideIcon, pending]);

  if (!LucideIcon) return null;
  return (
    <span ref={svgHostRef} className="hidden" aria-hidden="true">
      <LucideIcon />
    </span>
  );
}
