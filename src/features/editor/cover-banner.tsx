import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Move, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppContextMenu } from "@/components/app-context-menu";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import {
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import { useImageLoad } from "@/features/images/use-image-load";
import { cn } from "@/lib/utils";
import type { ImageFrame } from "@/features/notes/note-background";
import type { NoteCover } from "@/features/notes/note-cover";
import { FrameZoom, FramedImage } from "./framed-image";
import { useFrameDrag } from "./frame-drag";
import { askCoverUrl } from "./cover-request";

/**
 * The note's cover at the top of the page (D83), as wide as the page. On
 * hover or right-click: Change (opens directly into Reposition so the frame
 * can be chosen before saving), Reposition (drag and zoom, then Save or
 * Cancel) and Remove. Locked notes show the cover only. The image fades in
 * once loaded; a spinner shows while it loads, and Reload when it is slow or
 * fails (even when locked).
 */
export function CoverBanner({
  cover,
  readOnly,
  autoReposition = false,
  onAutoRepositionHandled,
  onChange,
}: {
  cover: NoteCover;
  readOnly: boolean;
  /** Enter Reposition mode immediately on mount (after Add/Change cover). */
  autoReposition?: boolean;
  onAutoRepositionHandled?: () => void;
  onChange: (cover: NoteCover | null) => void;
}) {
  const [draft, setDraft] = useState<NoteCover | null>(() =>
    autoReposition && !readOnly ? cover : null,
  );
  const shown = draft ?? cover;
  const setFrame = (frame: ImageFrame) => setDraft({ ...shown, ...frame });
  const drag = useFrameDrag(shown, setFrame);
  const surface = useRef<HTMLDivElement>(null);
  const pendingMenuAction = useRef<"change" | "reposition" | null>(null);
  const repositioning = draft !== null;
  const load = useImageLoad(shown.imageUrl);
  useEffect(() => {
    if (autoReposition) onAutoRepositionHandled?.();
  }, [autoReposition, onAutoRepositionHandled]);
  // Focus on entering Reposition, so arrow keys work at once.
  useEffect(() => {
    if (repositioning) surface.current?.focus({ preventScroll: true });
  }, [repositioning]);

  const change = () => {
    void askCoverUrl(cover).then((next) => {
      if (next) setDraft(next);
    });
  };

  const remove = () => {
    onChange(null);
    toast("Cover removed", {
      action: { label: "Undo", onClick: () => onChange(cover) },
    });
  };

  const save = () => {
    if (draft) onChange(draft);
    setDraft(null);
  };

  return (
    <AppContextMenu
      label="Cover actions"
      disabled={readOnly || repositioning}
      onCloseAutoFocus={(event) => {
        const action = pendingMenuAction.current;
        if (!action) return;
        pendingMenuAction.current = null;
        event.preventDefault();
        if (action === "change") change();
        else setDraft(cover);
      }}
      menu={
        <>
          <ContextMenuItem
            onSelect={() => {
              pendingMenuAction.current = "change";
            }}
          >
            <ImageIcon />
            Change cover…
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() => {
              pendingMenuAction.current = "reposition";
            }}
          >
            <Move />
            Reposition
          </ContextMenuItem>
          {load.showReload && (
            <ContextMenuItem onSelect={load.reload}>
              <RefreshCw />
              Reload image
            </ContextMenuItem>
          )}
          <ContextMenuSeparator />
          <ContextMenuItem variant="destructive" onSelect={remove}>
            <Trash2 />
            Remove cover
          </ContextMenuItem>
        </>
      }
    >
      <div
        className="note-cover group/cover bg-muted select-none"
        data-cover-url={cover.imageUrl}
        data-repositioning={repositioning ? "" : undefined}
      >
        <FramedImage
          url={load.src}
          frame={shown}
          width={1280}
          loading="eager"
          fetchPriority="high"
          onLoad={load.onLoad}
          onError={load.onError}
          className={cn(
            "transition-opacity duration-(--motion-slow) ease-(--ease-calm)",
            load.status !== "loaded" && "opacity-0",
          )}
        />
        {load.status === "loading" && !load.showReload && (
          <span className="pointer-events-none absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-background/70">
            <Spinner />
          </span>
        )}
        {load.showReload && !repositioning && (
          <div className="motion-fade absolute top-2 right-2 flex items-center gap-2 rounded-lg bg-popover/95 py-1 pr-1 pl-2.5 text-xs text-popover-foreground shadow-md">
            {load.status === "failed"
              ? "Could not load cover"
              : "Cover is slow"}
            <Button variant="outline" size="xs" onClick={load.reload}>
              <RefreshCw /> Reload
            </Button>
          </div>
        )}
        {draft ? (
          <>
            <div
              ref={surface}
              role="application"
              tabIndex={0}
              aria-label={`Cover position, ${draft.x}% across, ${draft.y}% down. Drag or use the arrow keys; Enter saves, Escape cancels.`}
              className="absolute inset-0 cursor-move touch-none outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
              {...drag}
              onKeyDown={(event) => {
                if (event.key === "Escape") setDraft(null);
                else if (event.key === "Enter") save();
                else drag.onKeyDown(event);
              }}
            />
            <span className="pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 rounded-md bg-black/50 px-2 py-1 text-xs text-white">
              Drag to reposition
            </span>
            <div className="absolute right-2 bottom-2 flex w-[min(22rem,calc(100%-1rem))] items-center gap-2 rounded-lg bg-popover/95 p-1.5 pl-3 text-popover-foreground shadow-md">
              <FrameZoom
                frame={draft}
                onChange={setFrame}
                className="min-w-0 flex-1"
              />
              <Button variant="ghost" size="xs" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button size="xs" onClick={save}>
                Save
              </Button>
            </div>
          </>
        ) : (
          !readOnly && (
            <div className="pointer-events-none absolute right-2 bottom-2 flex gap-1 opacity-0 transition-opacity duration-(--motion-fast) group-hover/cover:pointer-events-auto group-hover/cover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100">
              <Button variant="secondary" size="xs" onClick={change}>
                Change
              </Button>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => setDraft(cover)}
              >
                Reposition
              </Button>
              <Button variant="secondary" size="xs" onClick={remove}>
                Remove
              </Button>
            </div>
          )
        )}
      </div>
    </AppContextMenu>
  );
}
