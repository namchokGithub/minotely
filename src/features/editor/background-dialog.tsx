import { useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useUiStore } from "@/stores/ui-store";
import {
  DEFAULT_PAGE_BACKGROUND,
  httpsUrl,
  savePageBackground,
  usePageBackground,
  type PageBackground,
} from "./page-background";
import { FrameZoom, FramedImage } from "./framed-image";
import { useFrameDrag } from "./frame-drag";
import type { ImageFrame } from "@/features/notes/note-background";

type Scope = "note" | "device";

type BackgroundDialogProps = {
  uid: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The open note's own background; null when it uses the device default. */
  noteBackground: PageBackground | null;
  /** Sets the note's own background, or null to use the device default (D65). */
  onNoteBackgroundChange: (background: PageBackground | null) => void;
};

/**
 * Settings for the area around the page (D43): for this note, synced (D65), or
 * the default for all notes on this device. Not modal, so there is no dark
 * overlay and every change shows behind the dialog at once.
 */
export function BackgroundDialog({
  uid,
  open,
  onOpenChange,
  noteBackground,
  onNoteBackgroundChange,
}: BackgroundDialogProps) {
  const [scope, setScope] = useState<Scope>("note");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Each opening starts on "This note" (controlled `open` only fires on close).
        if (!next) setScope("note");
        onOpenChange(next);
      }}
      modal={false}
    >
      {/* Not modal: focus moving elsewhere (the menu returning focus to its button,
          the color picker) must not close it. A click outside still does. */}
      <DialogContent
        className="shadow-lg"
        onFocusOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Background</DialogTitle>
          <DialogDescription>
            {scope === "note"
              ? noteBackground
                ? "The area around the page for this note, on every device."
                : "This note uses the default for all notes. A change here gives it its own background, on every device."
              : "The default for all notes on this device. Notes with their own background keep it."}{" "}
            Shown on screens wider than the page.
          </DialogDescription>
        </DialogHeader>

        <div
          role="group"
          aria-label="Apply to"
          className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
        >
          {(
            [
              ["note", "This note"],
              ["device", "All notes (this device)"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={scope === value ? "secondary" : "ghost"}
              className={scope === value ? "bg-background shadow-xs" : ""}
              aria-pressed={scope === value}
              onClick={() => setScope(value)}
            >
              {label}
            </Button>
          ))}
        </div>

        {/* Keyed by scope and open so reopening starts fresh on "This note". */}
        <BackgroundForm
          key={`${scope}-${open}`}
          uid={uid}
          scope={scope}
          noteBackground={noteBackground}
          onNoteBackgroundChange={onNoteBackgroundChange}
        />

        <PageOpacity />
      </DialogContent>
    </Dialog>
  );
}

function BackgroundForm({
  uid,
  scope,
  noteBackground,
  onNoteBackgroundChange,
}: {
  uid: string;
  scope: Scope;
  noteBackground: PageBackground | null;
  onNoteBackgroundChange: (background: PageBackground | null) => void;
}) {
  const deviceBackground = usePageBackground(uid);
  // A note without its own background starts from the device default it shows.
  const background =
    scope === "note" ? (noteBackground ?? deviceBackground) : deviceBackground;
  const [urlDraft, setUrlDraft] = useState<{
    base: string;
    text: string;
  } | null>(null);
  // If background.imageUrl changes externally (sync / another tab), drop stale draft.
  const urlText =
    urlDraft && urlDraft.base === background.imageUrl
      ? urlDraft.text
      : background.imageUrl;
  const id = useId();
  const urlInvalid = urlText.trim() !== "" && httpsUrl(urlText) === null;
  const hasBackground = Boolean(background.color || background.imageUrl);

  const update = (changes: Partial<PageBackground>) => {
    const next = { ...background, ...changes };
    if (scope === "note") onNoteBackgroundChange(next);
    else if (!savePageBackground(uid, next)) {
      toast.error("Could not save the background on this device");
    }
  };

  const editUrl = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      setUrlDraft(null);
      update({ imageUrl: "" });
      return;
    }
    const url = httpsUrl(text);
    if (url) {
      setUrlDraft({ base: url, text });
      update({ imageUrl: url });
    } else {
      setUrlDraft({ base: background.imageUrl, text });
    }
  };

  const reset = () => {
    setUrlDraft(null);
    update(DEFAULT_PAGE_BACKGROUND);
  };

  const followDefault = () => {
    setUrlDraft(null);
    onNoteBackgroundChange(null);
  };

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`${id}-color`}>Color</label>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {background.color ?? "Theme"}
          </span>
          <input
            id={`${id}-color`}
            type="color"
            value={background.color ?? "#ffffff"}
            className="h-8 w-10 cursor-pointer rounded-lg border border-input bg-transparent p-0.5"
            onChange={(event) => update({ color: event.target.value })}
          />
        </div>
      </div>

      <div className="grid gap-1">
        <label htmlFor={`${id}-url`}>Image URL</label>
        <Input
          id={`${id}-url`}
          type="url"
          inputMode="url"
          value={urlText}
          placeholder="https://…"
          maxLength={2000}
          aria-invalid={urlInvalid}
          aria-describedby={`${id}-url-hint`}
          onChange={(event) => editUrl(event.target.value)}
        />
        <p
          id={`${id}-url-hint`}
          className="text-xs text-muted-foreground"
          role={urlInvalid ? "alert" : undefined}
        >
          {urlInvalid
            ? "Use a link that starts with https://"
            : "The image loads from that site each time a note opens."}
        </p>
      </div>

      {httpsUrl(background.imageUrl) && (
        <BackgroundFrame
          url={httpsUrl(background.imageUrl) ?? ""}
          frame={background}
          onChange={(frame) => update(frame)}
        />
      )}

      <div className="grid gap-1">
        <label htmlFor={`${id}-opacity`} className="flex justify-between gap-3">
          Opacity
          <span className="text-xs text-muted-foreground">
            {background.opacity}%
          </span>
        </label>
        <input
          id={`${id}-opacity`}
          type="range"
          min={0}
          max={100}
          value={background.opacity}
          disabled={!hasBackground}
          className="w-full accent-primary disabled:opacity-50"
          onChange={(event) => update({ opacity: Number(event.target.value) })}
        />
      </div>

      <div className="grid gap-1">
        <label
          htmlFor={`${id}-brightness`}
          className="flex justify-between gap-3"
        >
          Darker / Lighter
          <span className="text-xs text-muted-foreground">
            {background.brightness > 0 ? "+" : ""}
            {background.brightness}
          </span>
        </label>
        <input
          id={`${id}-brightness`}
          type="range"
          min={-100}
          max={100}
          value={background.brightness}
          disabled={!hasBackground}
          className="w-full accent-primary disabled:opacity-50"
          onChange={(event) =>
            update({ brightness: Number(event.target.value) })
          }
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={reset}>
          Reset to theme
        </Button>
        {scope === "note" && noteBackground && (
          <Button variant="outline" size="sm" onClick={followDefault}>
            Use the default
          </Button>
        )}
      </div>
    </div>
  );
}

/** Position and zoom of the background image (D83): drag the preview, or use the arrow keys. */
function BackgroundFrame({
  url,
  frame,
  onChange,
}: {
  url: string;
  frame: ImageFrame;
  onChange: (frame: ImageFrame) => void;
}) {
  const drag = useFrameDrag(frame, onChange);
  return (
    <div className="grid gap-1.5">
      <span>Position and zoom</span>
      <div className="relative aspect-[16/7] overflow-hidden rounded-lg border bg-muted">
        <FramedImage url={url} frame={frame} />
        <div
          role="application"
          tabIndex={0}
          aria-label={`Background position, ${frame.x}% across, ${frame.y}% down. Drag or use the arrow keys.`}
          className="absolute inset-0 cursor-move touch-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
          {...drag}
        />
      </div>
      <FrameZoom frame={frame} onChange={onChange} />
    </div>
  );
}

/** Opacity of the page itself, for all notes on this device (UI store). */
function PageOpacity() {
  const id = useId();
  const pageOpacity = useUiStore((state) => state.pageOpacity);
  const setPageOpacity = useUiStore((state) => state.setPageOpacity);
  const backgroundBlur = useUiStore((state) => state.backgroundBlur);
  const setBackgroundBlur = useUiStore((state) => state.setBackgroundBlur);
  return (
    <div className="grid gap-1 border-t pt-3">
      {/* Adaptive background (D129): blur the image behind the page, this device. */}
      <label htmlFor={`${id}-blur`} className="flex justify-between gap-3">
        Background blur (this device)
        <span className="text-xs text-muted-foreground">
          {backgroundBlur}px
        </span>
      </label>
      <input
        id={`${id}-blur`}
        type="range"
        min={0}
        max={24}
        value={backgroundBlur}
        className="mb-2 w-full accent-primary"
        onChange={(event) => setBackgroundBlur(Number(event.target.value))}
      />
      <label htmlFor={`${id}-page`} className="flex justify-between gap-3">
        Page opacity (this device)
        <span className="text-xs text-muted-foreground">{pageOpacity}%</span>
      </label>
      <input
        id={`${id}-page`}
        type="range"
        min={0}
        max={100}
        value={pageOpacity}
        className="w-full accent-primary"
        onChange={(event) => setPageOpacity(Number(event.target.value))}
      />
    </div>
  );
}
