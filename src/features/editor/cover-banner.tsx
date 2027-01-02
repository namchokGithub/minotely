import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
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

function readFlowTop(
  paper: HTMLElement | null,
  flow: HTMLElement | null,
): number {
  if (!paper || !flow) return 0;
  return flow.getBoundingClientRect().top - paper.getBoundingClientRect().top;
}

/**
 * Fluid Cover Transition container: runs a 100% GPU-composited FLIP transition
 * (`transform: translate3d` on `.page-content-flow` + `clip-path`/`opacity` on
 * the cover) instead of animating layout `height`/`margin`, preventing
 * main-thread reflow stutter during subpage tab switches and cover toggles.
 */
export function CoverSlot({
  noteId,
  tabPeerIds,
  paperRef,
  flowRef,
  cover,
  inherited = false,
  coverNonce,
  readOnly,
  autoReposition = false,
  onAutoRepositionHandled,
  onChange,
}: {
  noteId: string;
  tabPeerIds: ReadonlySet<string>;
  paperRef: RefObject<HTMLElement | null>;
  flowRef: RefObject<HTMLElement | null>;
  cover: NoteCover | null;
  /** True when the displayed cover is inherited from a parent page. */
  inherited?: boolean;
  coverNonce: number;
  readOnly: boolean;
  autoReposition?: boolean;
  onAutoRepositionHandled?: () => void;
  onChange: (cover: NoteCover | null) => void;
}) {
  const slotRef = useRef<HTMLDivElement>(null);
  const leavingRef = useRef<HTMLDivElement>(null);
  const coverAnimRef = useRef<Animation | null>(null);
  const flowAnimRef = useRef<Animation | null>(null);

  // Determine outgoing cover on initial mount (subpage tab switch).
  const [outgoingCover, setOutgoingCover] = useState<NoteCover | null>(() => {
    if (prefersReducedMotion()) return null;
    const prev = peekPeerCoverSnapshot(noteId, tabPeerIds);
    if (!prev?.cover) return null;
    if (!cover || !sameCover(prev.cover, cover)) return prev.cover;
    return null;
  });

  // Track same-note cover add/remove/change without remounting the editor.
  const [seenCover, setSeenCover] = useState<NoteCover | null>(cover);
  const prevFlowTopRef = useRef<number | null>(null);

  if (!sameCover(seenCover, cover)) {
    const previous = seenCover;
    setSeenCover(cover);
    if (
      !prefersReducedMotion() &&
      previous &&
      (!cover || !sameCover(previous, cover))
    ) {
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

  // Safety fallback so a slow/failed incoming cover never traps the old underlay,
  // and a collapsing cover overlay can never remain stuck over the page header.
  useEffect(() => {
    if (!isCrossfading && !isCollapsing) return;
    const delay = isCollapsing ? Math.round(DURATION.slow * 1000) + 120 : 1200;
    const fallback = window.setTimeout(() => setOutgoingCover(null), delay);
    return () => {
      window.clearTimeout(fallback);
      window.clearTimeout(clearCrossfadeTimer.current);
    };
  }, [isCrossfading, isCollapsing, cover?.imageUrl]);

  // GPU-composited FLIP animation on mount (tab switch) & same-note cover toggle.
  useLayoutEffect(() => {
    const paper = paperRef.current;
    const flow = flowRef.current;
    const slot = slotRef.current;
    const leaving = leavingRef.current;

    const reduced = prefersReducedMotion();
    const peer =
      prevFlowTopRef.current === null
        ? peekPeerCoverSnapshot(noteId, tabPeerIds)
        : null;
    const fromTop =
      prevFlowTopRef.current !== null
        ? prevFlowTopRef.current
        : peer
          ? peer.flowTop
          : null;

    coverAnimRef.current?.cancel();
    flowAnimRef.current?.cancel();
    coverAnimRef.current = null;
    flowAnimRef.current = null;

    const targetTop = readFlowTop(paper, flow);
    let collapsingHandled = false;

    if (!reduced && fromTop !== null && flow) {
      const rawDelta = fromTop - targetTop;
      const deltaY = Math.max(-280, Math.min(280, rawDelta));
      const duration = Math.round(DURATION.slow * 1000);

      if (Math.abs(deltaY) > 1) {
        // Glide the page header, tabs, and content smoothly on the GPU.
        flowAnimRef.current = flow.animate(
          [
            { transform: `translate3d(0, ${deltaY}px, 0)` },
            { transform: "translate3d(0, 0, 0)" },
          ],
          { duration, easing: EASE_CALM_CSS },
        );

        if (cover && slot) {
          // Expanding: clip-reveal the cover downward without reflowing layout.
          coverAnimRef.current = slot.animate(
            [
              { clipPath: "inset(0 0 100% 0)", opacity: 0.35 },
              { clipPath: "inset(0 0 0% 0)", opacity: 1 },
            ],
            { duration, easing: EASE_CALM_CSS },
          );
        } else if (!cover && leaving) {
          // Collapsing: clip-hide the absolute overlay upward with zero reflow.
          collapsingHandled = true;
          const anim = leaving.animate(
            [
              { clipPath: "inset(0 0 0% 0)", opacity: 1 },
              { clipPath: "inset(0 0 100% 0)", opacity: 0 },
            ],
            { duration, easing: EASE_CALM_CSS },
          );
          coverAnimRef.current = anim;
          const done = () => setOutgoingCover(null);
          anim.onfinish = done;
          anim.oncancel = done;
        }
      } else if (!cover && leaving) {
        collapsingHandled = true;
        const anim = leaving.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: Math.round(DURATION.fast * 1000),
          easing: EASE_CALM_CSS,
        });
        coverAnimRef.current = anim;
        const done = () => setOutgoingCover(null);
        anim.onfinish = done;
        anim.oncancel = done;
      }
    }

    if (!cover && leaving && !collapsingHandled) {
      queueMicrotask(() => setOutgoingCover(null));
    }

    recordCoverSnapshot({
      noteId,
      cover,
      flowTop: targetTop,
    });
    prevFlowTopRef.current = targetTop;

    return () => {
      // Read live visual offset (includes any in-flight GPU translate3d) before
      // cancelling so rapid tab switches reverse seamlessly from mid-flight.
      const liveTop = readFlowTop(paper, flow);
      recordCoverSnapshot(
        {
          noteId,
          cover: cover ?? outgoingCover,
          flowTop: liveTop,
        },
        true,
      );
      prevFlowTopRef.current = liveTop;
      coverAnimRef.current?.cancel();
      flowAnimRef.current?.cancel();
      coverAnimRef.current = null;
      flowAnimRef.current = null;
    };
    // Trigger on note mount or cover presence change (not on reposition drag).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId, Boolean(cover)]);

  return (
    <>
      {/* Collapsing cover overlay: absolute so it causes zero layout reflow. */}
      {isCollapsing && outgoingCover && (
        <div
          ref={leavingRef}
          aria-hidden
          className="note-cover-leaving bg-muted"
        >
          <FramedImage
            url={outgoingCover.imageUrl}
            frame={outgoingCover}
            width={1280}
            loading="eager"
          />
        </div>
      )}
      <div
        ref={slotRef}
        className="note-cover-slot"
        data-open={cover ? "true" : "false"}
        aria-hidden={!cover ? true : undefined}
      >
        {/* Crossfade underlay when switching between two covered pages. */}
        {isCrossfading && outgoingCover && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-muted"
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
          <div className="relative z-1 size-full">
            <CoverBanner
              key={`${cover.imageUrl}:${coverNonce}`}
              cover={cover}
              inherited={inherited}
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
    </>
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
  inherited = false,
  readOnly,
  autoReposition = false,
  onAutoRepositionHandled,
  onChange,
  onLoaded,
  transparentBackdrop = false,
}: {
  cover: NoteCover;
  /** True when this cover is inherited from a parent page (no own cover to remove). */
  inherited?: boolean;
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
          {!inherited && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive" onSelect={remove}>
                <Trash2 />
                Remove cover
              </ContextMenuItem>
            </>
          )}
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
              {!inherited && (
                <Button variant="secondary" size="xs" onClick={remove}>
                  Remove
                </Button>
              )}
            </div>
          )
        )}
      </div>
    </AppContextMenu>
  );
}
