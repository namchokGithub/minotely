import { useEffect, useId, useRef, type CSSProperties } from "react";
import { cloudinaryUrl, type CloudinaryWidth } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";
import {
  DEFAULT_FRAME,
  MAX_ZOOM,
  MIN_ZOOM,
  httpsUrl,
  type ImageFrame,
  type NoteBackground,
} from "@/features/notes/note-background";

/**
 * An image filling its box (cover), showing the part chosen by its frame
 * (D83): the point at x/y stays in view and zoom enlarges around it. Uses a
 * native `<img>` so lazy loading, async decoding, fetchPriority, and
 * `no-referrer` work natively without redundant JS probes.
 */
export function FramedImage({
  url,
  frame,
  className,
  width = 1280,
  loading = "lazy",
  fetchPriority,
  onLoad,
  onError,
}: {
  url: string;
  frame: ImageFrame;
  className?: string;
  /** Responsive Cloudinary width bucket (ignored for non-Cloudinary URLs). */
  width?: CloudinaryWidth;
  loading?: "lazy" | "eager";
  fetchPriority?: "high" | "low" | "auto";
  onLoad?: () => void;
  onError?: () => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const safe = httpsUrl(url);
  const src = safe ? cloudinaryUrl(safe, width) : "";
  useEffect(() => {
    const img = imgRef.current;
    if (src && onLoad && img?.complete && img.naturalWidth > 0) onLoad();
  }, [src, onLoad]);
  if (!safe) return null;
  const origin = `${frame.x}% ${frame.y}%`;
  return (
    <span
      aria-hidden="true"
      className={cn("absolute inset-0 overflow-hidden", className)}
    >
      <img
        ref={imgRef}
        key={src}
        src={src}
        alt=""
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        referrerPolicy="no-referrer"
        draggable={false}
        onLoad={onLoad}
        onError={onError}
        className="absolute inset-0 size-full object-cover"
        style={{
          objectPosition: origin,
          transform:
            frame.zoom !== MIN_ZOOM ? `scale(${frame.zoom / 100})` : undefined,
          transformOrigin: origin,
        }}
      />
    </span>
  );
}

/**
 * A background (D43): color, framed image (D83) and a darker/lighter shade, at
 * its opacity. Nothing when it has neither color nor image (the theme shows).
 * With `load`, the color shows first and the image fades in over it (D90).
 */
export function BackgroundLayer({
  background,
  className,
  load,
  blur = 0,
  width = 1920,
  loading = "lazy",
}: {
  background: NoteBackground;
  className?: string;
  /** Blur of the image in px (Adaptive background, D129); scaled up so its edges stay sharp. */
  blur?: number;
  /** From `useImageLoad`: the src to show (with any reload query) and load callbacks. */
  load?: {
    src: string;
    loaded: boolean;
    onLoad?: () => void;
    onError?: () => void;
  };
  width?: CloudinaryWidth;
  loading?: "lazy" | "eager";
}) {
  const image = httpsUrl(background.imageUrl);
  if (!background.color && !image) return null;
  const tone = background.brightness > 0 ? "255 255 255" : "0 0 0";
  const style: CSSProperties = {
    backgroundColor: background.color ?? undefined,
    opacity: background.opacity / 100,
  };
  return (
    <span
      aria-hidden="true"
      className={cn(
        // Background Transition (D130): color, opacity and dim ease between settings.
        "pointer-events-none absolute inset-0 overflow-hidden transition-[opacity,background-color] duration-(--motion-slow) ease-(--ease-calm)",
        className,
      )}
      style={style}
    >
      {image && (
        <span
          className="absolute inset-0"
          style={
            blur > 0
              ? { filter: `blur(${blur}px)`, transform: "scale(1.08)" }
              : undefined
          }
        >
          <FramedImage
            url={load?.src || image}
            frame={background}
            width={width}
            loading={loading}
            onLoad={load?.onLoad}
            onError={load?.onError}
            className={
              load &&
              cn(
                "transition-opacity duration-(--motion-slow) ease-(--ease-calm)",
                !load.loaded && "opacity-0",
              )
            }
          />
        </span>
      )}
      {background.brightness !== 0 && (
        <span
          className="absolute inset-0 transition-colors duration-(--motion-slow) ease-(--ease-calm)"
          style={{
            backgroundColor: `rgb(${tone} / ${Math.abs(background.brightness) / 100})`,
          }}
        />
      )}
    </span>
  );
}

/** Zoom slider (100–300%) and Reset for a frame (D83). */
export function FrameZoom({
  frame,
  onChange,
  className,
}: {
  frame: ImageFrame;
  onChange: (frame: ImageFrame) => void;
  className?: string;
}) {
  const id = useId();
  const centered =
    frame.x === DEFAULT_FRAME.x &&
    frame.y === DEFAULT_FRAME.y &&
    frame.zoom === DEFAULT_FRAME.zoom;
  return (
    <div className={cn("flex items-center gap-2 text-xs", className)}>
      <label htmlFor={id} className="shrink-0">
        Zoom
      </label>
      <input
        id={id}
        type="range"
        min={MIN_ZOOM}
        max={MAX_ZOOM}
        step={5}
        value={frame.zoom}
        className="min-w-0 flex-1 accent-primary"
        onChange={(event) =>
          onChange({ ...frame, zoom: Number(event.target.value) })
        }
      />
      <span className="w-9 shrink-0 text-right tabular-nums">
        {frame.zoom}%
      </span>
      <button
        type="button"
        disabled={centered}
        className="shrink-0 rounded px-1.5 py-0.5 underline-offset-2 hover:underline disabled:opacity-50 disabled:hover:no-underline"
        onClick={() => onChange({ ...frame, ...DEFAULT_FRAME })}
      >
        Reset
      </button>
    </div>
  );
}
