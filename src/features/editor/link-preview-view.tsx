import { useEffect, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { ExternalLink, Link2, PanelTop, Play } from "lucide-react";
import { HintTooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { embedFor } from "./embeds";
import { fetchLinkMetadata } from "./link-metadata";
import { previewToLink, type LinkView } from "./link-preview";
import { googleFaviconUrl, openLink } from "./links";

const hostOf = (href: string) => {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
};

/** X tells its embed's height by message; the frame grows to fit the post. */
function useTweetHeight(
  frame: React.RefObject<HTMLIFrameElement | null>,
  on: boolean,
) {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "https://platform.twitter.com") return;
      if (event.source !== frame.current?.contentWindow) return;
      let data: unknown = event.data;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      const embed = (
        data as {
          "twttr.embed"?: { method?: string; params?: { height?: unknown }[] };
        }
      )?.["twttr.embed"];
      const next = Number(embed?.params?.[0]?.height);
      if (embed?.method === "twttr.private.resize" && next > 0 && next < 4000) {
        setHeight(Math.ceil(next));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frame, on]);
  return height;
}

/**
 * A Banner card or an embedded player for a link (D124). A Banner without its
 * page details looks them up once in an editable note and stores them.
 */
export function LinkPreviewView({
  node,
  editor,
  getPos,
  selected,
  updateAttributes,
}: NodeViewProps) {
  const href = String(node.attrs.href ?? "");
  const view: LinkView = node.attrs.view === "embed" ? "embed" : "banner";
  const embed = embedFor(href);
  const showEmbed = view === "embed" && embed !== null;
  const title = String(node.attrs.title ?? "");
  const description = String(node.attrs.description ?? "");
  const image = String(node.attrs.image ?? "");
  const site = String(node.attrs.site ?? "") || hostOf(href);
  const editable = editor.isEditable;
  // The link whose lookup has ended (found or not).
  const [lookedUp, setLookedUp] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const tweetHeight = useTweetHeight(
    frame,
    showEmbed && embed?.provider === "X",
  );

  const needsDetails = !showEmbed && !title && !description && !image;
  useEffect(() => {
    if (!needsDetails || !editable || !href) return;
    let live = true;
    void fetchLinkMetadata(href).then((found) => {
      if (!live) return;
      setLookedUp(href);
      if (found && !editor.isDestroyed) updateAttributes(found);
    });
    return () => {
      live = false;
    };
  }, [needsDetails, editable, href, editor, updateAttributes]);
  const loading = needsDetails && editable && lookedUp !== href;

  const setView = (next: LinkView | "link") => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    if (next === "link") previewToLink(editor, pos);
    else updateAttributes({ view: next });
  };

  const dark =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark");
  const frameSrc =
    showEmbed && embed
      ? embed.provider === "X"
        ? `${embed.src}${dark ? "&theme=dark" : ""}`
        : embed.src
      : "";

  return (
    <NodeViewWrapper
      className={cn(
        "link-preview group/preview relative my-2",
        selected && "is-selected",
      )}
      data-view={view}
      contentEditable={false}
    >
      {showEmbed && embed ? (
        <div
          className="link-preview-embed overflow-hidden rounded-lg border bg-muted/40"
          style={
            embed.ratio
              ? {
                  aspectRatio: String(embed.ratio),
                  maxWidth: embed.ratio < 1 ? "22rem" : undefined,
                }
              : { height: tweetHeight ?? embed.height }
          }
        >
          <iframe
            ref={frame}
            src={frameSrc}
            title={`${embed.provider} embed`}
            loading="lazy"
            className="size-full border-0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
          />
        </div>
      ) : (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          draggable={false}
          className="link-preview-card flex min-h-24 overflow-hidden rounded-lg border bg-card text-card-foreground no-underline transition-colors duration-150 hover:bg-muted/40"
          onClick={(event) => {
            event.preventDefault();
            openLink(href);
          }}
        >
          {image && !imageFailed && (
            <img
              src={image}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-28 shrink-0 border-r object-cover sm:w-40"
              onError={() => setImageFailed(true)}
            />
          )}
          <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-3 py-2.5">
            <span className="line-clamp-1 text-sm font-semibold">
              {title || (loading ? "Loading preview…" : href)}
            </span>
            {description && (
              <span className="line-clamp-2 text-xs text-muted-foreground">
                {description}
              </span>
            )}
            <span className="mt-auto flex min-w-0 items-center gap-1.5 pt-1 text-xs text-muted-foreground">
              <img
                src={googleFaviconUrl(hostOf(href))}
                alt=""
                className="size-3.5 shrink-0 rounded-sm"
                referrerPolicy="no-referrer"
              />
              <span className="truncate">{site}</span>
            </span>
          </span>
        </a>
      )}

      {editable && (
        <div
          className={cn(
            "link-preview-tools absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-md border bg-popover p-0.5 shadow-sm transition-opacity duration-150",
            selected
              ? "opacity-100"
              : "opacity-0 group-focus-within/preview:opacity-100 group-hover/preview:opacity-100 [@media(hover:none)]:opacity-100",
          )}
        >
          <ToolButton label="Show as link" onClick={() => setView("link")}>
            <Link2 />
          </ToolButton>
          <ToolButton
            label="Show as banner"
            active={!showEmbed}
            onClick={() => setView("banner")}
          >
            <PanelTop />
          </ToolButton>
          {embed && (
            <ToolButton
              label={`Embed ${embed.provider}`}
              active={showEmbed}
              onClick={() => setView("embed")}
            >
              <Play />
            </ToolButton>
          )}
          <ToolButton label="Open link" onClick={() => openLink(href)}>
            <ExternalLink />
          </ToolButton>
        </div>
      )}
    </NodeViewWrapper>
  );
}

function ToolButton({
  label,
  active = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <HintTooltip label={label} side="top">
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        className={cn(
          "inline-flex size-7 items-center justify-center rounded text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground [&_svg]:size-3.5",
          active && "bg-muted text-foreground",
        )}
        // Mousedown, not click: the editor keeps its selection.
        onMouseDown={(event) => event.preventDefault()}
        onClick={onClick}
      >
        {children}
      </button>
    </HintTooltip>
  );
}
