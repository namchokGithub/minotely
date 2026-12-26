import { generateHTML } from "@tiptap/react";
import { toast } from "sonner";
import katex from "katex";
import { editorExtensions, parseContent } from "@/features/editor/extensions";
import { cleanDivider, ornamentOf } from "@/features/editor/divider-model";
import {
  fontStack,
  isFontFamily,
  webFontStylesheet,
  type FontFamily,
} from "@/features/settings/fonts";
import type { Note } from "@/features/notes/types";
import { downloadFile, toFileName } from "./download";
import exportCss from "./html-export.css?inline";

/** Images fetched at once while embedding. */
const IMAGE_FETCHES = 4;

/** No scripts; images only from the file itself, fonts only from Google Fonts. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "img-src data: https:",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
].join("; ");

export type HtmlExport = {
  html: string;
  /** Images that could not be fetched: they stay as links to where they live. */
  linkedImages: number;
};

/**
 * Export HTML (D104): one self-contained `.html` file of this page, as the
 * editor shows it, with its own styles and every image embedded as a data URL,
 * so opening it later loads nothing from Cloudinary. Folded lists and code
 * show in full (folds are view state, D97); hidden comments are left out; a
 * sub-page line links back to the page in Minotely.
 */
export async function noteToHtml(
  note: Pick<Note, "title" | "content"> & {
    fontFamily?: FontFamily | null;
  },
): Promise<HtmlExport> {
  const body = new DOMParser().parseFromString(
    generateHTML(parseContent(note.content), editorExtensions),
    "text/html",
  ).body;

  cleanUp(body);
  await drawDiagrams(body);
  const linkedImages = await embedImages(body);

  const title = note.title.trim() || "Untitled";
  const doc = document.implementation.createHTMLDocument(title);
  const head = doc.head;
  head.prepend(
    element(doc, "meta", { charset: "utf-8" }),
    element(doc, "meta", {
      "http-equiv": "Content-Security-Policy",
      content: CONTENT_SECURITY_POLICY,
    }),
    element(doc, "meta", {
      name: "viewport",
      content: "width=device-width, initial-scale=1",
    }),
  );
  head.append(element(doc, "meta", { name: "generator", content: "Minotely" }));

  const fonts = new Set<FontFamily>();
  if (note.fontFamily) fonts.add(note.fontFamily);
  for (const span of body.querySelectorAll("[data-font]")) {
    const key = span.getAttribute("data-font");
    if (isFontFamily(key)) fonts.add(key);
  }
  for (const font of fonts) {
    const href = webFontStylesheet(font);
    if (href) head.append(element(doc, "link", { rel: "stylesheet", href }));
  }
  const style = doc.createElement("style");
  style.textContent = exportCss;
  head.append(style);

  const page = doc.createElement("main");
  page.className = "page";
  if (note.fontFamily) {
    page.style.fontFamily = fontStack(note.fontFamily);
  }
  const heading = doc.createElement("h1");
  heading.className = "page-title";
  heading.textContent = title;
  const content = doc.createElement("article");
  content.className = "content";
  content.append(...Array.from(body.childNodes));
  page.append(heading, content);
  doc.body.append(page);

  return {
    html: `<!DOCTYPE html>\n${doc.documentElement.outerHTML}\n`,
    linkedImages,
  };
}

function element(
  doc: Document,
  tag: string,
  attributes: Record<string, string>,
): HTMLElement {
  const node = doc.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  return node;
}

/** What the editor draws with node views or keeps for itself. */
function cleanUp(body: HTMLElement) {
  for (const comment of body.querySelectorAll('[data-type="html-comment"]')) {
    comment.remove();
  }
  // Block ids (D48) and upload states are the editor's own.
  for (const node of body.querySelectorAll("[data-id], [data-upload]")) {
    node.removeAttribute("data-id");
    node.removeAttribute("data-upload");
  }

  // A sub-page line (D50): a link back to the page in Minotely.
  for (const line of body.querySelectorAll('[data-type="page-link"]')) {
    const pageId = line.getAttribute("data-page-id");
    const bookId = line.getAttribute("data-book-id");
    const paragraph = body.ownerDocument.createElement("p");
    paragraph.className = "page-link";
    const label = `📄 ${line.textContent?.trim() || "Untitled"}`;
    if (pageId && bookId) {
      const link = body.ownerDocument.createElement("a");
      link.href = `${window.location.origin}/books/${encodeURIComponent(bookId)}/notes/${encodeURIComponent(pageId)}`;
      link.textContent = label;
      paragraph.append(link);
    } else {
      paragraph.textContent = label;
    }
    line.replaceWith(paragraph);
  }

  // Decorative and Labeled dividers: line, text, line, as the editor draws them.
  for (const hr of body.querySelectorAll("hr")) {
    const divider: Record<string, string> = {};
    for (const { name, value } of Array.from(hr.attributes)) {
      if (name.startsWith("data-divider-")) {
        divider[name.slice("data-divider-".length)] = value;
      }
    }
    const ornament = ornamentOf(cleanDivider(divider));
    if (!ornament) continue;
    const box = body.ownerDocument.createElement("div");
    for (const { name, value } of Array.from(hr.attributes)) {
      box.setAttribute(name, value);
    }
    box.classList.add("divider-ornament");
    box.setAttribute("role", "separator");
    const text = body.ownerDocument.createElement("span");
    text.className = "divider-ornament-text";
    text.textContent = ornament.text;
    box.append(text);
    hr.replaceWith(box);
  }

  // Equations (D106) as MathML: browsers draw it without KaTeX's CSS and fonts.
  for (const math of body.querySelectorAll<HTMLElement>(
    '[data-type="block-math"], [data-type="inline-math"]',
  )) {
    const latex = math.getAttribute("data-latex") ?? "";
    math.innerHTML = katex.renderToString(latex, {
      displayMode: math.dataset.type === "block-math",
      output: "mathml",
      throwOnError: false,
      strict: false,
    });
  }

  // Toggle blocks (D109) open, like folds: the file shows everything.
  for (const details of body.querySelectorAll("details")) {
    details.setAttribute("open", "");
  }

  // Checklists are a record here, not something to tick.
  for (const box of body.querySelectorAll<HTMLInputElement>(
    'input[type="checkbox"]',
  )) {
    box.setAttribute("disabled", "");
  }

  // Fit to page width (D110): full width, columns as shares of it.
  for (const table of body.querySelectorAll<HTMLElement>("table[data-fit]")) {
    const cols = Array.from(table.querySelectorAll<HTMLElement>("col"));
    const weights = cols.map(
      (col) =>
        parseFloat(col.style.width) || parseFloat(col.style.minWidth) || 1,
    );
    const total = weights.reduce((sum, w) => sum + w, 0);
    cols.forEach((col, i) => {
      col.style.minWidth = "";
      col.style.width = `${(weights[i] / total) * 100}%`;
    });
    table.style.width = "100%";
    table.style.minWidth = "";
    table.style.tableLayout = "fixed";
  }

  // Wide tables scroll inside the page.
  for (const table of body.querySelectorAll("table")) {
    const wrap = body.ownerDocument.createElement("div");
    wrap.className = "table-wrap";
    table.replaceWith(wrap);
    wrap.append(table);
  }

  for (const image of body.querySelectorAll("img")) {
    const src = image.getAttribute("src") ?? "";
    if (!/^https:\/\//i.test(src) && !/^data:image\//i.test(src)) {
      image.remove();
      continue;
    }
    image.setAttribute("loading", "lazy");
    if (!image.hasAttribute("data-inline-image")) {
      image.classList.add("block-image");
    }
  }
}

/**
 * ```mermaid code blocks (D107): the diagram as SVG under the code, drawn now
 * with the strict security level; one that fails stays code only.
 */
async function drawDiagrams(body: HTMLElement) {
  const blocks = Array.from(
    body.querySelectorAll<HTMLElement>("pre > code.language-mermaid"),
  );
  if (blocks.length === 0) return;
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "default",
  });
  let n = 0;
  for (const code of blocks) {
    const id = `export-mermaid-${n++}`;
    try {
      const { svg } = await mermaid.render(id, code.textContent ?? "");
      const figure = body.ownerDocument.createElement("figure");
      figure.className = "diagram";
      figure.innerHTML = svg;
      code.parentElement?.after(figure);
    } catch {
      // Not drawable: the code alone.
    } finally {
      document.getElementById(`d${id}`)?.remove();
      document.getElementById(id)?.remove();
    }
  }
}

/** Replaces each https image with a data URL; returns how many stayed links. */
async function embedImages(body: HTMLElement): Promise<number> {
  const images = Array.from(body.querySelectorAll("img")).filter((image) =>
    /^https:\/\//i.test(image.getAttribute("src") ?? ""),
  );
  const sources = [
    ...new Set(images.map((image) => image.getAttribute("src") ?? "")),
  ];
  const embedded = new Map<string, string>();
  let next = 0;
  const worker = async () => {
    while (next < sources.length) {
      const src = sources[next++];
      const dataUrl = await toDataUrl(src);
      if (dataUrl) embedded.set(src, dataUrl);
    }
  };
  await Promise.all(Array.from({ length: IMAGE_FETCHES }, worker));

  let linked = 0;
  for (const image of images) {
    const dataUrl = embedded.get(image.getAttribute("src") ?? "");
    if (dataUrl) image.setAttribute("src", dataUrl);
    else linked++;
  }
  return linked;
}

async function toDataUrl(src: string): Promise<string | null> {
  try {
    const response = await fetch(src, { mode: "cors", credentials: "omit" });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return null;
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    // Blocked by CORS or offline: the image stays a link.
    return null;
  }
}

/**
 * Export HTML from a menu: builds the file, then downloads it as
 * `<title>.html`, with progress and the result in a toast.
 */
export async function downloadNoteHtml(
  note: Parameters<typeof noteToHtml>[0],
): Promise<void> {
  const toastId = toast.loading("Exporting HTML…");
  try {
    const { html, linkedImages } = await noteToHtml(note);
    downloadFile(
      toFileName(note.title.trim() || "Untitled", "html"),
      html,
      "text/html",
    );
    if (linkedImages > 0) {
      toast.warning(
        linkedImages === 1
          ? "Exported. 1 image could not be embedded and stays a link."
          : `Exported. ${linkedImages} images could not be embedded and stay links.`,
        { id: toastId },
      );
    } else {
      toast.success("Exported HTML", { id: toastId });
    }
  } catch (error) {
    console.error("Export HTML failed", error);
    toast.error("Could not export this page", { id: toastId });
  }
}
