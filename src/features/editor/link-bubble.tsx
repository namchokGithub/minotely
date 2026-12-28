import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { posToDOMRect } from "@tiptap/core";
import { getMarkRange, useEditorState, type Editor } from "@tiptap/react";
import { editorFocusScope } from "./bubble-focus";
import { BubbleMenu } from "@tiptap/react/menus";
import { CellSelection } from "@tiptap/pm/tables";
import {
  PanelTop,
  Play,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Palette,
  Trash2,
} from "lucide-react";
import { embedFor } from "./embeds";
import { linkLineAt, linkLineToPreview } from "./link-preview";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HintTooltip } from "@/components/ui/tooltip";
import { getSelectedBlockPositions } from "./block-selection";
import {
  LINK_COLORS,
  LINK_URL_FIELD,
  NEW_LINK_HREF,
  googleFaviconUrl,
  isLinkColor,
  linkColorHex,
  normalizeHref,
  openLink,
  parseWebUrl,
  type LinkColor,
} from "./links";

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);

const LINK_BUBBLE_OPTIONS = {
  placement: "top" as const,
  offset: 10,
  flip: true,
  inline: false,
  shift: { padding: 8 },
};

function getLinkRect(view: Editor["view"], from: number, to: number): DOMRect {
  try {
    const start = view.domAtPos(from);
    const end = view.domAtPos(to);
    const domRange = document.createRange();
    domRange.setStart(start.node, start.offset);
    domRange.setEnd(end.node, end.offset);
    const rect = domRange.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) return rect;
  } catch {
    // Fall back to ProseMirror coordinates if DOM nodes are mid-update.
  }
  return posToDOMRect(view, from, to);
}

/**
 * Floating bar above the link under the cursor (M5.7, D87): Alias, Link,
 * Link color, Open in new tab, Remove (keeps the text), and Ctrl/⌘+Click hint.
 */
export function LinkBubble({ editor }: { editor: Editor }) {
  const contentRef = useRef<HTMLDivElement>(null);

  // BubbleMenu measures the element synchronously before React mounts LinkForm
  // (when width is still 0px). Reposition as soon as the real bar width arrives
  // or changes (e.g. viewport resize between 1280px and 360px).
  useEffect(() => {
    const el = contentRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let lastWidth = 0;
    let lastHeight = 0;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width === 0) {
        lastWidth = 0;
        lastHeight = 0;
        return;
      }
      if (rect.width === lastWidth && rect.height === lastHeight) return;
      lastWidth = rect.width;
      lastHeight = rect.height;
      if (!editor.isDestroyed && editor.isActive("link")) {
        editor.view.dispatch(
          editor.state.tr.setMeta("linkBubble", "updatePosition"),
        );
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [editor]);

  // Anchor to the entire link mark range so the bar always centers on the full
  // link text instead of shifting to whichever character was clicked.
  const getLinkElement = useCallback(() => {
    const { state, view } = editor;
    if (!editor.isActive("link")) return null;
    const range = getMarkRange(state.selection.$from, state.schema.marks.link);
    if (!range) return null;
    return {
      getBoundingClientRect: () => getLinkRect(view, range.from, range.to),
      contextElement: view.dom,
    };
  }, [editor]);

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="linkBubble"
      shouldShow={({ editor: e, state }) =>
        e.isEditable &&
        editorFocusScope(e.view) &&
        e.isActive("link") &&
        !(state.selection instanceof CellSelection) &&
        getSelectedBlockPositions(state).length === 0
      }
      getReferencedVirtualElement={getLinkElement}
      options={LINK_BUBBLE_OPTIONS}
      className="editor-bubble motion-pop z-40 origin-bottom"
    >
      {/* Keep BubbleMenu open when clicking the Link color dropdown trigger
          (DropdownMenuTrigger cancels pointerdown so no native mousedown fires;
          TooltipTrigger overwrites data-slot on the button, so match button).
          min-h-[46px] ensures Floating UI measures the real bar height before
          LinkBar mounts its form, so the bar never opens overlapping the link. */}
      <div
        ref={contentRef}
        data-floating-toolbar=""
        className="min-h-[46px]"
        onPointerDownCapture={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("button")
          ) {
            event.currentTarget.dispatchEvent(
              new MouseEvent("mousedown", {
                bubbles: true,
                clientX: event.clientX,
                clientY: event.clientY,
              }),
            );
          }
        }}
      >
        <LinkBar editor={editor} />
      </div>
    </BubbleMenu>
  );
}

function LinkBar({ editor }: { editor: Editor }) {
  const link = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e.isActive("link")) return null;
      const { state } = e;
      const range = getMarkRange(
        state.selection.$from,
        state.schema.marks.link,
      );
      if (!range) return null;
      const attrs = e.getAttributes("link");
      return {
        from: range.from,
        to: range.to,
        href: String(attrs.href ?? ""),
        color: isLinkColor(attrs.color) ? attrs.color : null,
        alias: state.doc.textBetween(range.from, range.to),
      };
    },
  });
  if (!link) return null;
  // Remount when another link is selected or the URL changes, so the fields reset.
  return (
    <LinkForm key={`${link.from}-${link.href}`} editor={editor} link={link} />
  );
}

type LinkInfo = {
  from: number;
  to: number;
  href: string;
  color: LinkColor | null;
  alias: string;
};

/**
 * Site favicon with cascading fallback:
 * 1. Direct `{origin}/favicon.ico`
 * 2. Google Favicon API (`https://www.google.com/s2/favicons?domain=<host>&sz=32`)
 * 3. `<Globe />` icon when unavailable or offline
 */
function LinkFavicon({ href }: { href: string }) {
  const url = parseWebUrl(href);
  const [stage, setStage] = useState<"direct" | "google" | "globe">("direct");

  if (!url || stage === "globe") {
    return (
      <span className="flex size-7 shrink-0 items-center justify-center text-muted-foreground">
        <Globe className="size-4" aria-hidden />
      </span>
    );
  }

  const src =
    stage === "direct"
      ? `${url.origin}/favicon.ico`
      : googleFaviconUrl(url.hostname);

  return (
    <span className="flex size-7 shrink-0 items-center justify-center">
      <img
        src={src}
        alt=""
        width={16}
        height={16}
        referrerPolicy="no-referrer"
        className="size-4 rounded-xs object-contain"
        onError={() =>
          setStage((prev) => (prev === "direct" ? "google" : "globe"))
        }
      />
    </span>
  );
}

function LinkForm({ editor, link }: { editor: Editor; link: LinkInfo }) {
  const [alias, setAlias] = useState(link.alias);
  const [href, setHref] = useState(
    link.href === NEW_LINK_HREF ? "" : link.href,
  );
  const [invalid, setInvalid] = useState(false);
  const [copied, setCopied] = useState(false);
  const range = { from: link.from, to: link.to };
  const resolvedHref = normalizeHref(href) || link.href;

  const linkAttrs = (nextHref: string, nextColor: LinkColor | null) => ({
    href: nextHref,
    ...(nextColor ? { color: nextColor } : { color: null }),
  });

  const saveAlias = () => {
    const text = alias.trim() ? alias : link.alias;
    if (text === link.alias) return setAlias(link.alias);
    editor
      .chain()
      .insertContentAt(range, {
        type: "text",
        text,
        marks: [{ type: "link", attrs: linkAttrs(link.href, link.color) }],
      })
      .run();
  };

  const saveHref = () => {
    const next = normalizeHref(href);
    if (next === link.href) return;
    if (!next) {
      editor.chain().setTextSelection(range).unsetLink().run();
      return;
    }
    const ok = editor
      .chain()
      .setTextSelection(range)
      .setLink(linkAttrs(next, link.color) as { href: string })
      .run();
    setInvalid(!ok);
  };

  const setColor = (color: LinkColor | null) => {
    editor
      .chain()
      .focus()
      .setTextSelection(range)
      .setLink(linkAttrs(link.href, color) as { href: string })
      .run();
  };

  const remove = () => {
    editor.chain().focus().setTextSelection(range).unsetLink().run();
  };

  // A link alone on its line can show as a Banner or an embed (D124).
  const line = linkLineAt(editor, link.from, link.to);
  const embed = line !== null ? embedFor(link.href) : null;

  const onKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    save: () => void,
  ) => {
    if (event.key === "Enter" && event.altKey) {
      event.preventDefault();
      openLink(normalizeHref(href) || link.href);
    } else if (event.key === "Enter") {
      event.preventDefault();
      save();
      editor.commands.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      editor.commands.focus();
    }
  };

  const copyHref = () => {
    if (!resolvedHref || resolvedHref === NEW_LINK_HREF) return;
    void navigator.clipboard.writeText(resolvedHref).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const swatchHex = link.color ? linkColorHex(link.color) : undefined;

  return (
    <div
      role="group"
      aria-label="Edit link"
      className="flex max-w-[calc(100vw-1rem)] items-center gap-1.5 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg"
    >
      <LinkFavicon key={resolvedHref} href={resolvedHref} />
      <input
        value={alias}
        aria-label="Link text"
        placeholder="Text"
        className="h-8 w-28 min-w-0 rounded-md bg-muted px-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:w-36 sm:text-sm"
        onChange={(event) => setAlias(event.target.value)}
        onBlur={saveAlias}
        onKeyDown={(event) => onKeyDown(event, saveAlias)}
      />
      <input
        value={href}
        autoFocus={link.href === NEW_LINK_HREF}
        aria-label="Link URL"
        {...{ [LINK_URL_FIELD]: "" }}
        aria-invalid={invalid}
        placeholder="https://"
        inputMode="url"
        className="h-8 w-36 min-w-0 rounded-md bg-muted px-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-invalid:ring-2 aria-invalid:ring-destructive/50 sm:w-56 sm:text-sm"
        onChange={(event) => {
          setHref(event.target.value);
          setInvalid(false);
        }}
        onBlur={saveHref}
        onKeyDown={(event) => onKeyDown(event, saveHref)}
      />
      <DropdownMenu>
        <HintTooltip label="Link color" side="top">
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Link color">
              <Palette style={swatchHex ? { color: swatchHex } : undefined} />
            </Button>
          </DropdownMenuTrigger>
        </HintTooltip>
        <DropdownMenuContent align="end" className="w-40">
          {LINK_COLORS.map((c) => (
            <DropdownMenuItem key={c.id} onSelect={() => setColor(c.id)}>
              <span
                className="size-3 rounded-full border border-foreground/15"
                style={{ background: c.value }}
              />
              {c.label}
              {link.color === c.id && " ✓"}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setColor(null)}>
            Default
            {link.color === null && " ✓"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <HintTooltip label={copied ? "Copied" : "Copy link"} side="top">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Copy link URL"
          onClick={copyHref}
        >
          {copied ? <Check /> : <Copy />}
        </Button>
      </HintTooltip>
      <HintTooltip
        label={`Open in new tab (${isMac ? "⌘+Click / ⌥Enter" : "Ctrl+Click / Alt+Enter"})`}
        side="top"
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Open link in new tab"
          onClick={() => openLink(resolvedHref)}
        >
          <ExternalLink />
        </Button>
      </HintTooltip>
      {line !== null && (
        <HintTooltip label="Show as banner" side="top">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Show as banner"
            onClick={() => linkLineToPreview(editor, line, link.href, "banner")}
          >
            <PanelTop />
          </Button>
        </HintTooltip>
      )}
      {line !== null && embed && (
        <HintTooltip label={`Embed ${embed.provider}`} side="top">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Embed ${embed.provider}`}
            onClick={() => linkLineToPreview(editor, line, link.href, "embed")}
          >
            <Play />
          </Button>
        </HintTooltip>
      )}
      <HintTooltip label="Remove link" side="top">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Remove link, keep text"
          className="text-destructive"
          onClick={remove}
        >
          <Trash2 />
        </Button>
      </HintTooltip>
      <kbd className="hidden px-1 text-xs text-muted-foreground sm:inline">
        {isMac ? "⌘+Click" : "Ctrl+Click"}
      </kbd>
    </div>
  );
}
