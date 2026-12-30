import { cloudinarySrcSet, cloudinaryUrl } from "@/lib/cloudinary";
import { DURATION, EASE_CALM_CSS, prefersReducedMotion } from "@/lib/motion";
import { SLOW_MS } from "@/features/images/use-image-load";
import Image from "@tiptap/extension-image";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { toast } from "sonner";
import { imageUploadPlugin, type ImageUploadStorage } from "./image-upload";

/**
 * Images by URL (D55): an image block that can be resized from its corners
 * and sides (width and height are stored in the note), a pasted image URL that
 * becomes an image when it loads, a frame for images that cannot load, and
 * image heights rounded up to whole rows on Lined paper (D40). Files are not
 * stored: the image loads from its own site every time.
 */

const PROBE_TIMEOUT_MS = 3000;

/** A pasted https URL on its own, or null. */
function pastedUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!/^https:\/\/\S+$/.test(trimmed) || trimmed.length > 2048) return null;
  try {
    return new URL(trimmed).href;
  } catch {
    return null;
  }
}

/** Discord attachment links carry `ex=` (expiry) and stop working after it. */
function expires(url: string) {
  const { hostname, searchParams } = new URL(url);
  return (
    /(^|\.)discord(app)?\.(com|net)$/.test(hostname) && searchParams.has("ex")
  );
}

/** Loads the URL as an image; true when it is one. */
function isImage(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = new window.Image();
    const timer = setTimeout(() => {
      probe.onload = null;
      probe.onerror = null;
      probe.src = "";
      resolve(false);
    }, PROBE_TIMEOUT_MS);
    probe.referrerPolicy = "no-referrer";
    probe.onload = () => {
      clearTimeout(timer);
      resolve(probe.naturalWidth > 0);
    };
    probe.onerror = () => {
      clearTimeout(timer);
      resolve(false);
    };
    probe.src = url;
  });
}

type Pending = { id: number; from: number; to: number; url: string };

const pasteKey = new PluginKey<Pending[]>("imageUrlPaste");
let nextId = 1;

/**
 * Pasting an image URL: the URL goes in as text (a link) at once; when it
 * loads as an image, that text is replaced by an image block. Ctrl/⌘+Shift+V
 * and code blocks keep plain text.
 */
const imageUrlPaste = new Plugin<Pending[]>({
  key: pasteKey,
  state: {
    init: () => [],
    apply: (tr, pending) => {
      const meta = tr.getMeta(pasteKey) as
        { add?: Pending; remove?: number } | undefined;
      let next = pending.map((p) => ({
        ...p,
        from: tr.mapping.map(p.from, 1),
        to: tr.mapping.map(p.to, -1),
      }));
      if (meta?.add) next = [...next, meta.add];
      if (meta?.remove) next = next.filter((p) => p.id !== meta.remove);
      return next;
    },
  },
  props: {
    handlePaste: (view, event) => {
      const data = event.clipboardData;
      if (!data || data.files.length > 0) return false;
      // A plain-text paste (Ctrl/⌘+Shift+V) is never turned into an image.
      const input = (view as unknown as { input?: { shiftKey?: boolean } })
        .input;
      if (input?.shiftKey) return false;
      const url = pastedUrl(data.getData("text/plain"));
      if (!url || data.getData("text/html").includes("<img")) return false;
      if (view.state.selection.$from.parent.type.spec.code) return false;

      const id = nextId++;
      const from = view.state.selection.from;
      view.pasteText(url);
      const to = view.state.selection.from;
      view.dispatch(
        view.state.tr.setMeta(pasteKey, { add: { id, from, to, url } }),
      );
      void isImage(url).then((ok) => replaceWithImage(view, id, ok));
      return true;
    },
  },
});

function replaceWithImage(view: EditorView, id: number, ok: boolean) {
  if (view.isDestroyed) return;
  const pending = pasteKey.getState(view.state)?.find((p) => p.id === id);
  const tr = view.state.tr.setMeta(pasteKey, { remove: id });
  // Still the pasted URL, untouched since: replace it with the image.
  if (
    ok &&
    pending &&
    view.state.doc.textBetween(pending.from, pending.to) === pending.url
  ) {
    const image = view.state.schema.nodes.image.create({ src: pending.url });
    tr.replaceRangeWith(pending.from, pending.to, image);
    if (expires(pending.url)) {
      toast.warning(
        "This Discord link expires, usually within a day. The image will stop showing then.",
      );
    }
  }
  view.dispatch(tr);
}

/** Row height of Lined paper in px, or 0 when the note is not on Lined paper. */
function linedRow(view: EditorView) {
  const paper = view.dom.closest(".paper-lined");
  if (!paper) return 0;
  const value = getComputedStyle(paper).getPropertyValue("--paper-row").trim();
  const rem = Number.parseFloat(
    getComputedStyle(document.documentElement).fontSize,
  );
  return value.endsWith("rem")
    ? Number.parseFloat(value) * rem
    : Number.parseFloat(value) || 0;
}

/** Fired on an `<img>` by the image toolbar's Reload, so its loading state shows again (D90). */
export const IMAGE_RELOAD_EVENT = "minotely:image-reload";

/**
 * Marks images that are loading (a placeholder), slow (loading SLOW_MS while in
 * view: "select it, then Reload") or cannot load ("Image unavailable") (D90),
 * and, on Lined paper, rounds each image block up to whole rows so the text
 * after it stays on the lines. Classes only: the note does not change.
 */
const imageFrames = new Plugin({
  key: new PluginKey("imageFrames"),
  view: (view) => {
    const containers = () =>
      view.dom.querySelectorAll<HTMLElement>(
        '[data-resize-container][data-node="image"], [data-resize-container][data-node="inlineImage"]',
      );

    const fitRows = () => {
      const row = linedRow(view);
      for (const box of containers()) {
        if (!row) {
          box.style.minHeight = "";
          continue;
        }
        const img = box.querySelector("img");
        // Layout height, not screen height: the same at any page zoom (D81).
        const height = img?.offsetHeight ?? 0;
        box.style.minHeight = height
          ? `${Math.ceil(height / row) * row}px`
          : "";
      }
    };
    const sizes = new ResizeObserver(fitRows);
    /** Images that already showed a dimmed upload preview; skip fading from 0 when the final URL loads. */
    const wasUploading = new WeakSet<HTMLImageElement>();
    const observeAll = () => {
      sizes.disconnect();
      for (const box of containers()) {
        const img = box.querySelector("img");
        if (img) {
          sizes.observe(img);
          if (img.hasAttribute("data-upload")) wasUploading.add(img);
          // An upload that just finished keeps its dimmed preview instead (D76).
          if (
            !wasUploading.has(img) &&
            !box.classList.contains("image-loading")
          ) {
            markLoading(img);
          }
        }
      }
      fitRows();
    };

    // Loading and slow (D90). The slow timer starts once the image is in view (images load lazily).
    const boxOf = (img: HTMLImageElement) =>
      img.closest<HTMLElement>("[data-resize-container]");
    const slowTimers = new Map<
      HTMLImageElement,
      ReturnType<typeof setTimeout>
    >();
    const stopTimer = (img: HTMLImageElement) => {
      clearTimeout(slowTimers.get(img));
      slowTimers.delete(img);
    };
    const inView = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const img = entry.target as HTMLImageElement;
        if (!entry.isIntersecting || slowTimers.has(img)) continue;
        slowTimers.set(
          img,
          setTimeout(() => {
            slowTimers.delete(img);
            inView.unobserve(img);
            if (!img.complete) boxOf(img)?.classList.add("image-slow");
          }, SLOW_MS),
        );
      }
    });
    const markLoading = (img: HTMLImageElement) => {
      const box = boxOf(img);
      if (!box || img.complete || img.hasAttribute("data-upload")) return;
      box.classList.remove("image-unavailable", "image-slow");
      box.removeAttribute("title");
      box.classList.add("image-loading");
      stopTimer(img);
      inView.unobserve(img);
      inView.observe(img);
    };
    const settle = (img: HTMLImageElement) => {
      boxOf(img)?.classList.remove("image-loading", "image-slow");
      stopTimer(img);
      inView.unobserve(img);
    };
    const onReload = (event: Event) => {
      const img = event.target;
      if (img instanceof HTMLImageElement && view.dom.contains(img)) {
        markLoading(img);
      }
    };

    const onError = (event: Event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement) || !view.dom.contains(img)) return;
      settle(img);
      const box = img.closest<HTMLElement>("[data-resize-container]");
      box?.classList.add("image-unavailable");
      box?.setAttribute("title", `Image unavailable: ${img.src}`);
    };
    const onLoad = (event: Event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement) || !view.dom.contains(img)) return;
      settle(img);
      const box = img.closest<HTMLElement>("[data-resize-container]");
      box?.classList.remove("image-unavailable");
      box?.removeAttribute("title");
      fitRows();
      if (img.hasAttribute("data-upload")) {
        wasUploading.add(img);
      } else if (wasUploading.has(img)) {
        // Upload finished: CSS transitions opacity from 0.5 to 1 without flashing back to 0.
        wasUploading.delete(img);
        return;
      }
      // A newly loaded or URL-replaced image fades in (D84).
      if (!prefersReducedMotion()) {
        img.animate(
          { opacity: ["0", getComputedStyle(img).opacity] },
          { duration: DURATION.slow * 1000, easing: EASE_CALM_CSS },
        );
      }
    };
    view.dom.addEventListener("error", onError, true);
    view.dom.addEventListener("load", onLoad, true);
    view.dom.addEventListener(IMAGE_RELOAD_EVENT, onReload, true);
    observeAll();

    return {
      update: (nextView, prevState) => {
        if (nextView.state.doc !== prevState.doc) observeAll();
      },
      destroy: () => {
        sizes.disconnect();
        inView.disconnect();
        for (const timer of slowTimers.values()) clearTimeout(timer);
        slowTimers.clear();
        view.dom.removeEventListener("error", onError, true);
        view.dom.removeEventListener("load", onLoad, true);
        view.dom.removeEventListener(IMAGE_RELOAD_EVENT, onReload, true);
      },
    };
  },
});

export type ImageAlign = "left" | "center" | "right";

export const IMAGE_ALIGNS: { value: ImageAlign; label: string }[] = [
  { value: "left", label: "Align left" },
  { value: "center", label: "Align center" },
  { value: "right", label: "Align right" },
];

export const NoteImage = Image.extend<
  Parameters<typeof Image.configure>[0] & object,
  ImageUploadStorage
>({
  addStorage() {
    return { uid: "", noteId: "", blocked: false };
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      // Upload in progress in this tab (D76); never read from HTML, never saved.
      uploadId: {
        default: null,
        parseHTML: () => null,
        renderHTML: () => ({}),
      },
      // Replace image (D76): the link saved while the new file uploads; never saved itself.
      uploadReplaces: {
        default: null,
        parseHTML: () => null,
        renderHTML: () => ({}),
      },
      uploadState: {
        default: null,
        parseHTML: () => null,
        renderHTML: (attributes) =>
          attributes.uploadState
            ? { "data-upload": attributes.uploadState }
            : {},
      },
      // Intrinsic dimensions stored on upload to reserve aspect-ratio before load (zero CLS).
      naturalWidth: {
        default: null,
        parseHTML: (el) => {
          const n = Number(el.getAttribute("data-natural-width"));
          return Number.isFinite(n) && n > 0 ? n : null;
        },
        renderHTML: (attrs) =>
          attrs.naturalWidth
            ? { "data-natural-width": String(attrs.naturalWidth) }
            : {},
      },
      naturalHeight: {
        default: null,
        parseHTML: (el) => {
          const n = Number(el.getAttribute("data-natural-height"));
          return Number.isFinite(n) && n > 0 ? n : null;
        },
        renderHTML: (attrs) =>
          attrs.naturalHeight
            ? { "data-natural-height": String(attrs.naturalHeight) }
            : {},
      },
      // Left, center or right in the page (D55); not kept in Markdown.
      align: {
        default: "left",
        parseHTML: (element) => {
          const value = element.getAttribute("data-align");
          return value === "center" || value === "right" ? value : "left";
        },
        renderHTML: (attributes) =>
          attributes.align && attributes.align !== "left"
            ? { "data-align": attributes.align }
            : {},
      },
    };
  },
  renderHTML({ HTMLAttributes }) {
    const rawSrc =
      typeof HTMLAttributes.src === "string" ? HTMLAttributes.src : "";
    const srcSet = rawSrc ? cloudinarySrcSet(rawSrc) : undefined;
    const nw = Number(HTMLAttributes["data-natural-width"]);
    const nh = Number(HTMLAttributes["data-natural-height"]);
    const aspectStyle =
      Number.isFinite(nw) && nw > 0 && Number.isFinite(nh) && nh > 0
        ? `aspect-ratio: ${nw} / ${nh};`
        : undefined;
    const existingStyle =
      typeof HTMLAttributes.style === "string" ? HTMLAttributes.style : "";
    return [
      "img",
      {
        ...this.options.HTMLAttributes,
        ...HTMLAttributes,
        ...(srcSet
          ? {
              src: cloudinaryUrl(rawSrc, 1280),
              srcset: srcSet,
              sizes: "(max-width: 768px) 92vw, 720px",
            }
          : {}),
        ...(aspectStyle
          ? { style: `${existingStyle} ${aspectStyle}`.trim() }
          : {}),
      },
    ];
  },
  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      imageUploadPlugin(this.storage),
      imageUrlPaste,
      imageFrames,
    ];
  },
}).configure({
  // Hotlinked images: send no Referer, which some sites require.
  HTMLAttributes: {
    referrerpolicy: "no-referrer",
    loading: "lazy",
    decoding: "async",
  },
  resize: {
    enabled: true,
    directions: ["left", "right", "bottom-left", "bottom-right"],
    minWidth: 80,
    minHeight: 40,
    alwaysPreserveAspectRatio: true,
  },
});
