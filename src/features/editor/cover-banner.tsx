import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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
import { DURATION, EASE_CALM_CSS, prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { ImageFrame } from "@/features/notes/note-background";
import type { NoteCover } from "@/features/notes/note-cover";
import { FrameZoom, FramedImage } from "./framed-image";
import { useFrameDrag } from "./frame-drag";
import { askCoverUrl } from "./cover-request";
import { peekPeerCoverSnapshot, recordCoverSnapshot } from "./cover-transition";

function sameCover(a: NoteCover | null, b: NoteCover | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.imageUrl === b.imageUrl && a.x === b.x && a.y === b.y && a.zoom === b.zoom
  );
}

function readSlotBox(el: HTMLElement | null) {
  if (!el) return { height: 0, marginTop: 0, marginBottom: 0 };
  const style = getComputedStyle(el);
  return {
    height: el.getBoundingClientRect().height,
    marginTop: parseFloat(style.marginTop) || 0,
    marginBottom: parseFloat(style.marginBottom) || 0,
  };
}

/**
 * Fluid Cover Transition container: keeps a stable slot at the top of the page
 * so switching between subpage tabs with and without covers smoothly expands or
 * collapses cover height/margins, and switching between two covered tabs
 * crossfades images without flashing or shifting the tab bar.
 */
export function CoverSlot({
  noteId,
  tabPeerIds,
  cover,
  coverNonce,
  readOnly,
  autoReposition = false,
  onAutoRepositionHandled,
  onChange,
}: {
  noteId: string;
  tabPeerIds: ReadonlySet<string>;
  cover: NoteCover | null;
  coverNonce: number;
  readOnly: boolean;
  autoReposition?: boolean;
  onAutoRepositionHandled?: () => void;
  onChange: (cover: NoteCover | null) => void;
}) {
  const slotRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<Animation | null>(null);

  // Determine outgoing cover on initial mount (subpage tab switch).
  const [outgoingCover, setOutgoingCover] = useState<NoteCover | null>(() => {
    if (prefersReducedMotion()) return null;
    const prev = peekPeerCoverSnapshot(noteId, tabPeerIds);
    if (!prev?.cover) return null;
    // Collapsing (cover → no cover) or crossfading (cover A → cover B).
    if (!cover || !sameCover(prev.cover, cover)) return prev.cover;
    return null;
  });

  // Track same-note cover add/remove transitions without remounting the editor.
  const [seenCover, setSeenCover] = useState<NoteCover | null>(cover);
  const prevBoxRef = useRef<{
    hasCover: boolean;
    height: number;
    marginTop: number;
    marginBottom: number;
  } | null>(null);

  if (!sameCover(seenCover, cover)) {
    const previous = seenCover;
    setSeenCover(cover);
    if (!prefersReducedMotion() && previous && !cover) {
      // Same-note cover removed: hold outgoing image during smooth collapse.
      setOutgoingCover(previous);
    } else if (!prefersReducedMotion() && previous && cover) {
      // Same-note cover changed: crossfade from previous image.
      setOutgoingCover(previous);
    }
  }

  const isCrossfading = Boolean(cover && outgoingCover);
  const isCollapsing = Boolean(!cover && outgoingCover);

  // Clear crossfade underlay once the incoming cover image finishes fading in.
  const clearCrossfadeTimer = useRef<number | undefined>(undefined);
  const handleIncomingLoaded = useCallback(() => {
    if (!isCrossfading) return;
    window.clearTimeout(clearCrossfadeTimer.current);
    clearCrossfadeTimer.current = window.setTimeout(
      () => {
        setOutgoingCover(null);
      },
      Math.round(DURATION.slow * 1000) + 40,
    );
  }, [isCrossfading]);

  // Safety fallback so a slow/failed incoming cover never traps the old underlay.
  useEffect(() => {
    if (!isCrossfading) return;
    const fallback = window.setTimeout(() => setOutgoingCover(null), 1200);
    return () => {
      window.clearTimeout(fallback);
      window.clearTimeout(clearCrossfadeTimer.current);
    };
  }, [isCrossfading, cover?.imageUrl]);

  // Fluid height/margin/opacity animation on mount (tab switch) & same-note toggle.
  useLayoutEffect(() => {
    const el = slotRef.current;
    if (!el) return;

    const reduced = prefersReducedMotion();
    const peer =
      prevBoxRef.current === null
        ? peekPeerCoverSnapshot(noteId, tabPeerIds)
        : null;
    const from =
      prevBoxRef.current !== null
        ? prevBoxRef.current
        : peer
          ? {
              hasCover: Boolean(peer.cover) || peer.height > 1,
              height: peer.height,
              marginTop: peer.marginTop,
              marginBottom: peer.marginBottom,
            }
          : null;

    const target = readSlotBox(el);
    const hasCoverNow = Boolean(cover);

    animRef.current?.cancel();
    animRef.current = null;

    if (!reduced && from) {
      const expanding = hasCoverNow && from.height < target.height - 1;
      const collapsing = !hasCoverNow && from.height > 1;
      const duration = Math.round(DURATION.slow * 1000);

      if (expanding) {
        animRef.current = el.animate(
          [
            {
              height: `${from.height}px`,
              marginTop: `${from.marginTop}px`,
              marginBottom: `${from.marginBottom}px`,
              opacity: from.height > 1 ? 1 : 0,
            },
            {
              height: `${target.height}px`,
              marginTop: `${target.marginTop}px`,
              marginBottom: `${target.marginBottom}px`,
              opacity: 1,
            },
          ],
          { duration, easing: EASE_CALM_CSS },
        );
      } else if (collapsing) {
        const anim = el.animate(
          [
            {
              height: `${from.height}px`,
              marginTop: `${from.marginTop}px`,
              marginBottom: `${from.marginBottom}px`,
              opacity: 1,
            },
            {
              height: "0px",
              marginTop: "0px",
              marginBottom: "0px",
              opacity: 0,
            },
          ],
          { duration, easing: EASE_CALM_CSS },
        );
        animRef.current = anim;
        const done = () => setOutgoingCover(null);
        anim.onfinish = done;
        anim.oncancel = done;
      }
    }

    // Keep module snapshot current so the next tab's render phase knows our cover.
    recordCoverSnapshot({
      noteId,
      cover,
      height: target.height,
      marginTop: target.marginTop,
      marginBottom: target.marginBottom,
    });
    prevBoxRef.current = {
      hasCover: hasCoverNow,
      ...target,
    };

    return () => {
      // Capture live mid-animation box before cancelling so rapid tab switches
      // continue smoothly from the exact interrupted height.
      const live = readSlotBox(el);
      recordCoverSnapshot({
        noteId,
        cover: cover ?? outgoingCover,
        height: live.height,
        marginTop: live.marginTop,
        marginBottom: live.marginBottom,
      });
      prevBoxRef.current = {
        hasCover: Boolean(cover) || live.height > 1,
        ...live,
      };
      animRef.current?.cancel();
      animRef.current = null;
    };
    // Trigger on note mount or cover presence change (not on reposition drag).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId, Boolean(cover)]);

  return (
    <div
      ref={slotRef}
      className="note-cover-slot"
      data-open={cover ? "true" : "false"}
      aria-hidden={!cover && !isCollapsing ? true : undefined}
    >
      {/* Outgoing cover layer: shown underneath during crossfade or while collapsing. */}
      {outgoingCover && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-0 h-32 w-full overflow-hidden bg-muted sm:h-48"
        >
          <FramedImage
            url={outgoingCover.imageUrl}
            frame={outgoingCover}
            width={1280}
            loading="eager"
          />
        </div>
      )}
      {cover && (
        <div className="relative z-1 h-32 w-full sm:h-48">
          <CoverBanner
            key={`${cover.imageUrl}:${coverNonce}`}
            cover={cover}
            readOnly={readOnly}
            autoReposition={autoReposition}
            onAutoRepositionHandled={onAutoRepositionHandled}
            onChange={onChange}
            onLoaded={handleIncomingLoaded}
            transparentBackdrop={isCrossfading}
          />
        </div>
      )}
    </div>
  );
}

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
  onLoaded,
  transparentBackdrop = false,
}: {
  cover: NoteCover;
  readOnly: boolean;
  /** Enter Reposition mode immediately on mount (after Add/Change cover). */
  autoReposition?: boolean;
  onAutoRepositionHandled?: () => void;
  onChange: (cover: NoteCover | null) => void;
  /** Called once the cover image finishes loading (used to settle crossfades). */
  onLoaded?: () => void;
  /** Keeps the backdrop transparent while an outgoing cover crossfades underneath. */
  transparentBackdrop?: boolean;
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
    if (load.status === "loaded") onLoaded?.();
  }, [load.status, onLoaded]);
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
        className={cn(
          "note-cover group/cover select-none",
          !transparentBackdrop && "bg-muted",
        )}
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
