import type { JSONContent } from "@tiptap/core";
import type { Editor } from "@tiptap/react";
import type { UploadedImage } from "@/features/images/types";
import type { Note } from "@/features/notes/types";
import { isSecretClosed } from "@/features/notes/api";
import { parseWebUrl } from "./links";

export type TextMetrics = {
  words: number;
  charsWithSpaces: number;
  charsWithoutSpaces: number;
  readingTimeSeconds: number;
};

export type HeadingCounts = {
  total: number;
  h1: number;
  h2: number;
  h3: number;
};

export type TaskProgress = {
  total: number;
  completed: number;
  percent: number;
};

export type StructureCounts = {
  paragraphs: number;
  headings: HeadingCounts;
  links: number;
  images: number;
  tables: number;
  codeBlocks: number;
  listItems: number;
  tasks: TaskProgress;
  dividers: number;
  callouts: number;
};

export type LinkInspectorItem = {
  href: string;
  text: string;
  count: number;
  isExternal: boolean;
  pageTitle?: string;
};

export type ImageInspectorItem = {
  src: string;
  alt: string;
  bytes: number | null;
  width: number | null;
  height: number | null;
  source: "uploaded" | "data" | "external";
  isCover?: boolean;
  pageTitle?: string;
};

export type ImageSizeSummary = {
  knownBytes: number;
  knownCount: number;
  unknownCount: number;
};

export type PageStats = {
  text: TextMetrics;
  structure: StructureCounts;
  documentBytes: number;
  imageSize: ImageSizeSummary;
  links: LinkInspectorItem[];
  images: ImageInspectorItem[];
  pageCount: number;
  excludedLockedSubPages: number;
};

const wordSegmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter("th", { granularity: "word" })
    : null;

const graphemeSegmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

const textEncoder =
  typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

const THAI_RE = /[\u0E00-\u0E7F]/;
const CJK_RE = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/;
const WHITESPACE_ONLY_RE = /^\s+$/;

/** Reading speeds used for language-adjusted estimates. */
const LATIN_WPM = 200;
const THAI_CPM = 400;
const CJK_CPM = 350;

export function utf8ByteLength(value: string): number {
  if (!value) return 0;
  return textEncoder ? textEncoder.encode(value).length : value.length * 2;
}

export function computeTextMetrics(text: string): TextMetrics {
  if (!text) {
    return {
      words: 0,
      charsWithSpaces: 0,
      charsWithoutSpaces: 0,
      readingTimeSeconds: 0,
    };
  }

  let charsWithSpaces = 0;
  let charsWithoutSpaces = 0;
  if (graphemeSegmenter) {
    for (const { segment } of graphemeSegmenter.segment(text)) {
      charsWithSpaces += 1;
      if (!WHITESPACE_ONLY_RE.test(segment)) charsWithoutSpaces += 1;
    }
  } else {
    charsWithSpaces = text.length;
    charsWithoutSpaces = text.replace(/\s+/g, "").length;
  }

  let words = 0;
  let latinWords = 0;
  let thaiChars = 0;
  let cjkChars = 0;

  if (wordSegmenter) {
    for (const seg of wordSegmenter.segment(text)) {
      if (!seg.isWordLike) continue;
      words += 1;
      const chunk = seg.segment;
      if (THAI_RE.test(chunk)) {
        thaiChars += chunk.length;
      } else if (CJK_RE.test(chunk)) {
        cjkChars += chunk.length;
      } else {
        latinWords += 1;
      }
    }
  } else {
    const tokens = text.trim().split(/\s+/).filter(Boolean);
    words = tokens.length;
    latinWords = tokens.length;
  }

  const minutes =
    latinWords / LATIN_WPM + thaiChars / THAI_CPM + cjkChars / CJK_CPM;
  const readingTimeSeconds =
    words > 0 ? Math.max(1, Math.ceil(minutes * 60)) : 0;

  return {
    words,
    charsWithSpaces,
    charsWithoutSpaces,
    readingTimeSeconds,
  };
}

export function formatReadingTime(seconds: number): string {
  if (seconds <= 0) return "0 min read";
  if (seconds < 60) return "< 1 min read";
  const minutes = Math.round(seconds / 60);
  return `${minutes} min read`;
}

export function formatCompactReadingTime(seconds: number): string {
  if (seconds <= 0) return "0m";
  if (seconds < 60) return "<1m";
  return `${Math.round(seconds / 60)}m`;
}

function dataUrlBytes(src: string): number | null {
  if (!src.startsWith("data:")) return null;
  const comma = src.indexOf(",");
  if (comma < 0) return null;
  const header = src.slice(5, comma);
  const body = src.slice(comma + 1);
  if (header.includes(";base64")) {
    const cleaned = body.replace(/\s+/g, "");
    const padding = cleaned.endsWith("==") ? 2 : cleaned.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
  }
  return utf8ByteLength(decodeURIComponent(body));
}

export type ImageMetaMap = ReadonlyMap<string, UploadedImage>;

export function buildImageMetaMap(images?: UploadedImage[]): ImageMetaMap {
  const map = new Map<string, UploadedImage>();
  if (!images) return map;
  for (const img of images) {
    if (img.url) map.set(img.url, img);
  }
  return map;
}

function makeImageItem(
  src: string,
  alt: string,
  imageMeta: ImageMetaMap,
  options?: { isCover?: boolean; pageTitle?: string },
): ImageInspectorItem {
  const uploaded = imageMeta.get(src);
  if (uploaded) {
    return {
      src,
      alt,
      bytes: uploaded.bytes > 0 ? uploaded.bytes : null,
      width: uploaded.width > 0 ? uploaded.width : null,
      height: uploaded.height > 0 ? uploaded.height : null,
      source: "uploaded",
      isCover: options?.isCover,
      pageTitle: options?.pageTitle,
    };
  }
  const inlineBytes = dataUrlBytes(src);
  if (inlineBytes !== null) {
    return {
      src,
      alt,
      bytes: inlineBytes,
      width: null,
      height: null,
      source: "data",
      isCover: options?.isCover,
      pageTitle: options?.pageTitle,
    };
  }
  return {
    src,
    alt,
    bytes: null,
    width: null,
    height: null,
    source: "external",
    isCover: options?.isCover,
    pageTitle: options?.pageTitle,
  };
}

function summarizeImageSizes(images: ImageInspectorItem[]): ImageSizeSummary {
  const seen = new Set<string>();
  let knownBytes = 0;
  let knownCount = 0;
  let unknownCount = 0;

  for (const img of images) {
    if (seen.has(img.src)) continue;
    seen.add(img.src);
    if (img.bytes !== null) {
      knownBytes += img.bytes;
      knownCount += 1;
    } else {
      unknownCount += 1;
    }
  }
  return { knownBytes, knownCount, unknownCount };
}

function isExternalHref(href: string): boolean {
  if (typeof window === "undefined") return Boolean(parseWebUrl(href));
  const url = parseWebUrl(href);
  if (!url) return false;
  return url.origin !== window.location.origin;
}

function emptyStructure(): StructureCounts {
  return {
    paragraphs: 0,
    headings: { total: 0, h1: 0, h2: 0, h3: 0 },
    links: 0,
    images: 0,
    tables: 0,
    codeBlocks: 0,
    listItems: 0,
    tasks: { total: 0, completed: 0, percent: 0 },
    dividers: 0,
    callouts: 0,
  };
}

function textInsideJson(node: JSONContent): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  if (!node.content?.length) return "";
  return node.content.map(textInsideJson).join("");
}

/**
 * Computes full local statistics from a Tiptap JSON document.
 * Walks every node including items inside collapsed lists.
 */
export function computeStatsFromJson(options: {
  title: string;
  doc: JSONContent | null;
  serializedBytes?: number;
  coverUrl?: string | null;
  imageMeta: ImageMetaMap;
  pageTitle?: string;
}): PageStats {
  const { title, doc, coverUrl, imageMeta, pageTitle } = options;
  const structure = emptyStructure();
  const textBlocks: string[] = [];
  if (title.trim()) textBlocks.push(title.trim());

  const linkMap = new Map<string, LinkInspectorItem>();
  const images: ImageInspectorItem[] = [];

  if (coverUrl) {
    images.push(
      makeImageItem(coverUrl, "Cover image", imageMeta, {
        isCover: true,
        pageTitle,
      }),
    );
  }

  const recordLink = (href: string, text: string) => {
    structure.links += 1;
    const key = `${pageTitle ?? ""}::${href}`;
    const existing = linkMap.get(key);
    if (existing) {
      existing.count += 1;
      if (!existing.text && text) existing.text = text;
    } else {
      linkMap.set(key, {
        href,
        text: text.trim() || href,
        count: 1,
        isExternal: isExternalHref(href),
        pageTitle,
      });
    }
  };

  const collectInlineLinks = (children: JSONContent[] | undefined) => {
    if (!children?.length) return;
    let activeHref: string | null = null;
    let activeText = "";

    const flush = () => {
      if (activeHref) {
        recordLink(activeHref, activeText);
        activeHref = null;
        activeText = "";
      }
    };

    for (const child of children) {
      if (child.type === "text") {
        const linkMark = child.marks?.find((m) => m.type === "link");
        const href =
          typeof linkMark?.attrs?.href === "string"
            ? linkMark.attrs.href.trim()
            : "";
        if (href) {
          if (href === activeHref) {
            activeText += child.text ?? "";
          } else {
            flush();
            activeHref = href;
            activeText = child.text ?? "";
          }
        } else {
          flush();
        }
      } else {
        flush();
        if (child.type === "inlineImage") {
          const src =
            typeof child.attrs?.src === "string" ? child.attrs.src : "";
          const alt =
            typeof child.attrs?.alt === "string" ? child.attrs.alt : "";
          if (src) {
            structure.images += 1;
            images.push(makeImageItem(src, alt, imageMeta, { pageTitle }));
          }
        }
      }
    }
    flush();
  };

  const walk = (node: JSONContent, parentType: string | null) => {
    const type = node.type ?? "";

    switch (type) {
      case "paragraph": {
        const blockText = textInsideJson(node);
        if (blockText.trim()) {
          textBlocks.push(blockText);
          if (
            parentType !== "listItem" &&
            parentType !== "taskItem" &&
            parentType !== "tableCell" &&
            parentType !== "tableHeader"
          ) {
            structure.paragraphs += 1;
          }
        }
        collectInlineLinks(node.content);
        return;
      }
      case "heading": {
        const blockText = textInsideJson(node);
        if (blockText.trim()) textBlocks.push(blockText);
        const level = Number(node.attrs?.level);
        structure.headings.total += 1;
        if (level === 1) structure.headings.h1 += 1;
        else if (level === 2) structure.headings.h2 += 1;
        else if (level === 3) structure.headings.h3 += 1;
        collectInlineLinks(node.content);
        return;
      }
      case "codeBlock": {
        structure.codeBlocks += 1;
        const blockText = textInsideJson(node);
        if (blockText.trim()) textBlocks.push(blockText);
        return;
      }
      case "table": {
        structure.tables += 1;
        break;
      }
      case "listItem": {
        structure.listItems += 1;
        break;
      }
      case "taskItem": {
        structure.tasks.total += 1;
        if (node.attrs?.checked === true) structure.tasks.completed += 1;
        break;
      }
      case "horizontalRule": {
        structure.dividers += 1;
        return;
      }
      case "callout": {
        structure.callouts += 1;
        break;
      }
      case "image": {
        const src = typeof node.attrs?.src === "string" ? node.attrs.src : "";
        const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
        if (src) {
          structure.images += 1;
          images.push(makeImageItem(src, alt, imageMeta, { pageTitle }));
        }
        return;
      }
      default:
        break;
    }

    if (node.content?.length) {
      for (const child of node.content) {
        walk(child, type);
      }
    }
  };

  if (doc) walk(doc, null);

  if (structure.tasks.total > 0) {
    structure.tasks.percent = Math.round(
      (structure.tasks.completed / structure.tasks.total) * 100,
    );
  }

  const documentBytes =
    options.serializedBytes ??
    utf8ByteLength(title) + utf8ByteLength(doc ? JSON.stringify(doc) : "");

  return {
    text: computeTextMetrics(textBlocks.join("\n")),
    structure,
    documentBytes,
    imageSize: summarizeImageSizes(images),
    links: Array.from(linkMap.values()),
    images,
    pageCount: 1,
    excludedLockedSubPages: 0,
  };
}

/**
 * Computes approximate local statistics when editing in Raw Markdown mode.
 */
export function computeStatsFromMarkdown(options: {
  title: string;
  markdown: string;
  coverUrl?: string | null;
  imageMeta: ImageMetaMap;
  pageTitle?: string;
}): PageStats {
  const { title, markdown, coverUrl, imageMeta, pageTitle } = options;
  const structure = emptyStructure();
  const linkMap = new Map<string, LinkInspectorItem>();
  const images: ImageInspectorItem[] = [];

  if (coverUrl) {
    images.push(
      makeImageItem(coverUrl, "Cover image", imageMeta, {
        isCover: true,
        pageTitle,
      }),
    );
  }

  const lines = markdown.split(/\r?\n/);
  let inCodeFence = false;
  let inTable = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^```/.test(trimmed)) {
      if (!inCodeFence) structure.codeBlocks += 1;
      inCodeFence = !inCodeFence;
      inTable = false;
      continue;
    }
    if (inCodeFence) continue;

    if (/^\|.*\|$/.test(trimmed)) {
      if (!inTable) {
        structure.tables += 1;
        inTable = true;
      }
      continue;
    }
    inTable = false;

    if (!trimmed) continue;
    const heading = /^(#{1,3})\s+/.exec(trimmed);
    if (heading) {
      structure.headings.total += 1;
      const lvl = heading[1].length;
      if (lvl === 1) structure.headings.h1 += 1;
      else if (lvl === 2) structure.headings.h2 += 1;
      else structure.headings.h3 += 1;
      continue;
    }
    if (/^(?:---+|___+|\*\*\*+)$/.test(trimmed)) {
      structure.dividers += 1;
      continue;
    }
    const task = /^[-*+]\s+\[([ xX])\]\s*/.exec(trimmed);
    if (task) {
      structure.tasks.total += 1;
      if (task[1].toLowerCase() === "x") structure.tasks.completed += 1;
      continue;
    }
    if (/^(?:[-*+]|\d+\.)\s+/.test(trimmed)) {
      structure.listItems += 1;
      continue;
    }
    if (
      /^!?>\s*\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i.test(trimmed) ||
      /^!>\s*/.test(trimmed)
    ) {
      structure.callouts += 1;
      continue;
    }
    structure.paragraphs += 1;
  }

  for (const match of markdown.matchAll(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
  )) {
    const alt = match[1] ?? "";
    const src = match[2] ?? "";
    if (!src) continue;
    structure.images += 1;
    images.push(makeImageItem(src, alt, imageMeta, { pageTitle }));
  }

  for (const match of markdown.matchAll(
    /(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
  )) {
    const text = match[1] ?? "";
    const href = match[2] ?? "";
    if (!href) continue;
    structure.links += 1;
    const key = `${pageTitle ?? ""}::${href}`;
    const existing = linkMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      linkMap.set(key, {
        href,
        text: text.trim() || href,
        count: 1,
        isExternal: isExternalHref(href),
        pageTitle,
      });
    }
  }

  if (structure.tasks.total > 0) {
    structure.tasks.percent = Math.round(
      (structure.tasks.completed / structure.tasks.total) * 100,
    );
  }

  const combinedText = [title.trim(), markdown].filter(Boolean).join("\n");

  return {
    text: computeTextMetrics(combinedText),
    structure,
    documentBytes: utf8ByteLength(title) + utf8ByteLength(markdown),
    imageSize: summarizeImageSizes(images),
    links: Array.from(linkMap.values()),
    images,
    pageCount: 1,
    excludedLockedSubPages: 0,
  };
}

/** Computes stats for a stored Note (used for sub-page aggregation). */
export function computeStatsForStoredNote(
  note: Note,
  imageMeta: ImageMetaMap,
): PageStats | null {
  if (isSecretClosed(note)) return null;
  let parsed: JSONContent | null = null;
  if (note.content) {
    try {
      parsed = JSON.parse(note.content) as JSONContent;
    } catch {
      parsed = null;
    }
  }
  return computeStatsFromJson({
    title: note.title,
    doc: parsed,
    serializedBytes: utf8ByteLength(note.title) + utf8ByteLength(note.content),
    coverUrl: note.cover?.imageUrl ?? null,
    imageMeta,
    pageTitle: note.title.trim() || "Untitled",
  });
}

/** Combines current page stats with unlocked descendant sub-pages. */
export function aggregatePageStats(
  current: PageStats,
  subNotes: Note[],
  imageMeta: ImageMetaMap,
): PageStats {
  let excludedLockedSubPages = 0;
  const unlockedStats: PageStats[] = [];

  for (const sub of subNotes) {
    if (isSecretClosed(sub)) {
      excludedLockedSubPages += 1;
      continue;
    }
    const s = computeStatsForStoredNote(sub, imageMeta);
    if (s) unlockedStats.push(s);
  }

  if (unlockedStats.length === 0 && excludedLockedSubPages === 0) {
    return current;
  }

  const all = [current, ...unlockedStats];
  const structure = emptyStructure();
  let words = 0;
  let charsWithSpaces = 0;
  let charsWithoutSpaces = 0;
  let readingTimeSeconds = 0;
  let documentBytes = 0;
  const links: LinkInspectorItem[] = [];
  const images: ImageInspectorItem[] = [];

  for (const part of all) {
    words += part.text.words;
    charsWithSpaces += part.text.charsWithSpaces;
    charsWithoutSpaces += part.text.charsWithoutSpaces;
    readingTimeSeconds += part.text.readingTimeSeconds;
    documentBytes += part.documentBytes;

    structure.paragraphs += part.structure.paragraphs;
    structure.headings.total += part.structure.headings.total;
    structure.headings.h1 += part.structure.headings.h1;
    structure.headings.h2 += part.structure.headings.h2;
    structure.headings.h3 += part.structure.headings.h3;
    structure.links += part.structure.links;
    structure.images += part.structure.images;
    structure.tables += part.structure.tables;
    structure.codeBlocks += part.structure.codeBlocks;
    structure.listItems += part.structure.listItems;
    structure.tasks.total += part.structure.tasks.total;
    structure.tasks.completed += part.structure.tasks.completed;
    structure.dividers += part.structure.dividers;
    structure.callouts += part.structure.callouts;

    links.push(...part.links);
    images.push(...part.images);
  }

  if (structure.tasks.total > 0) {
    structure.tasks.percent = Math.round(
      (structure.tasks.completed / structure.tasks.total) * 100,
    );
  }

  return {
    text: {
      words,
      charsWithSpaces,
      charsWithoutSpaces,
      readingTimeSeconds,
    },
    structure,
    documentBytes,
    imageSize: summarizeImageSizes(images),
    links,
    images,
    pageCount: all.length,
    excludedLockedSubPages,
  };
}

/** Computes live metrics for the current editor text selection (null when collapsed). */
export function computeSelectionStats(editor: Editor): TextMetrics | null {
  if (editor.isDestroyed) return null;
  const { selection, doc } = editor.state;
  if (selection.empty) return null;
  const text = doc.textBetween(selection.from, selection.to, "\n", " ");
  if (!text) return null;
  return computeTextMetrics(text);
}
