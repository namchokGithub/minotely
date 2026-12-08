import { motion } from "motion/react";
import { DURATION, EASE_CALM } from "@/lib/motion";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LayoutGrid, List, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cloudinaryIdsIn } from "@/lib/cloudinary";
import { formatSize } from "@/lib/format-size";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import {
  isSecretClosed,
  useAllNotes,
  useTrashNotes,
} from "@/features/notes/api";
import type { Note } from "@/features/notes/types";
import { cancelImageDelete, requestImagesDelete, useImages } from "./api";
import type { UploadedImage } from "./types";
import { NoteIconView } from "@/features/notes/note-icon-view";

/**
 * Images (D79): storage used by uploaded images (D76) and where each one is
 * used. Use is checked here against every note, Trash included; an unused
 * image can be deleted, which the next daily cleanup does (D78).
 */

const UNUSED_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Cards shown at first and added by "Show more", so many images stay quick. */
const PAGE_SIZE = 60;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

type Filter = "all" | "used" | "unused";
type Sort = "newest" | "largest";

/** Cloudinary thumbnail: a small cropped copy, made once per image. */
function thumbnail(url: string) {
  return url.replace(
    "/image/upload/",
    "/image/upload/c_fill,w_240,h_240/f_auto,q_auto/",
  );
}

/** Grid cards or a list with small thumbnails; kept on this device. */
type ImagesView = "grid" | "list";
const VIEW_KEY = "minotely:images-view";
const readView = (): ImagesView =>
  localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";

export default function ImagesDialog({ onClose }: { onClose: () => void }) {
  const uid = useUid();
  const navigate = useNavigate();
  const images = useImages();
  const live = useAllNotes();
  const trash = useTrashNotes();
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [confirm, setConfirm] = useState<UploadedImage[] | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [view, setView] = useState<ImagesView>(readView);

  const loading = images.isPending || live.isPending || trash.isPending;
  const notes = useMemo(
    () => [...(live.data ?? []), ...(trash.data ?? [])],
    [live.data, trash.data],
  );
  // Locked Secret pages cannot be read here (D72).
  const lockedSecrets = notes.filter(isSecretClosed).length;

  /**
   * Notes that hold each image, by image id. Each note is read once for its
   * Cloudinary links; only images not found that way (a link written without
   * its version) are searched for in every note.
   */
  const usedIn = useMemo(() => {
    const text = (note: Note) =>
      `${note.content}\n${note.background?.imageUrl ?? ""}\n${note.cover?.imageUrl ?? ""}`;
    const byPublicId = new Map<string, Note[]>();
    for (const note of notes) {
      for (const id of cloudinaryIdsIn(text(note))) {
        byPublicId.set(id, [...(byPublicId.get(id) ?? []), note]);
      }
    }
    const map = new Map<string, Note[]>();
    for (const image of images.data ?? []) {
      map.set(
        image.id,
        byPublicId.get(image.publicId) ??
          notes.filter((note) => text(note).includes(image.publicId)),
      );
    }
    return map;
  }, [images.data, notes]);

  const all = images.data ?? [];
  const used = (image: UploadedImage) =>
    (usedIn.get(image.id)?.length ?? 0) > 0;
  const totalBytes = all.reduce((sum, image) => sum + image.bytes, 0);
  const usedBytes = all
    .filter(used)
    .reduce((sum, image) => sum + image.bytes, 0);
  const unusedCount = all.filter((image) => !used(image)).length;
  const deletable = all.filter(
    (image) => !used(image) && !image.deleteRequestedAt,
  );

  const shown = all
    .filter((image) =>
      filter === "all" ? true : filter === "used" ? used(image) : !used(image),
    )
    .sort((a, b) =>
      sort === "largest"
        ? b.bytes - a.bytes
        : b.createdAt.getTime() - a.createdAt.getTime(),
    );

  const openNote = (note: Note) => {
    onClose();
    navigate(
      note.deletedAt ? "/trash" : `/books/${note.bookId}/notes/${note.id}`,
    );
  };

  const askDelete = async (list: UploadedImage[]) => {
    setConfirm(null);
    try {
      await requestImagesDelete(
        uid,
        list.map((image) => image.id),
      );
    } catch (error) {
      console.error("Asking to delete the image failed", error);
      toast.error(
        "Could not delete. If this keeps happening, the Security Rules may need publishing.",
      );
    }
  };

  const undoDelete = (image: UploadedImage) => {
    cancelImageDelete(uid, image.id).catch((error: unknown) => {
      console.error("Undoing the delete failed", error);
      toast.error("Could not undo. Please try again.");
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-4 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Images</DialogTitle>
          <DialogDescription>
            Uploaded images in this account. Unused images are deleted 30 days
            after the daily cleanup first finds them unused.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : images.isError ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Could not load images.
          </p>
        ) : all.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No uploaded images yet. Paste or drop an image into a note.
          </p>
        ) : (
          <>
            <section aria-label="Storage used" className="grid gap-2">
              <p className="text-sm">
                <span className="font-medium">
                  {all.length} image{all.length === 1 ? "" : "s"}
                </span>{" "}
                · {formatSize(totalBytes)}
              </p>
              <div
                className="flex h-2 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`In use ${formatSize(usedBytes)}, unused ${formatSize(totalBytes - usedBytes)}`}
              >
                {/* Fills from empty on opening and follows deletes (D84). */}
                <motion.div
                  className="bg-foreground/70"
                  initial={{ width: 0 }}
                  animate={{
                    width: `${totalBytes ? (usedBytes / totalBytes) * 100 : 0}%`,
                  }}
                  transition={{ duration: DURATION.signature, ease: EASE_CALM }}
                />
              </div>
              <p className="flex flex-wrap items-center gap-x-4 text-xs text-muted-foreground">
                <span>In use {formatSize(usedBytes)}</span>
                <span>Unused {formatSize(totalBytes - usedBytes)}</span>
                {deletable.length > 0 && (
                  <Button
                    variant="ghost"
                    size="xs"
                    className="ml-auto text-destructive hover:text-destructive"
                    onClick={() => setConfirm(deletable)}
                  >
                    Delete all unused ({deletable.length})
                  </Button>
                )}
              </p>
              {lockedSecrets > 0 && (
                <p className="text-xs text-muted-foreground">
                  {lockedSecrets} locked Secret page
                  {lockedSecrets === 1 ? " was" : "s were"} not checked. Unlock
                  Secret pages to check them too.
                </p>
              )}
            </section>

            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                label="Show"
                value={filter}
                onChange={(value) => {
                  setFilter(value);
                  setLimit(PAGE_SIZE);
                }}
                options={[
                  { value: "all", label: `All ${all.length}` },
                  {
                    value: "used",
                    label: `In use ${all.length - unusedCount}`,
                  },
                  { value: "unused", label: `Unused ${unusedCount}` },
                ]}
              />
              <Segmented
                label="Sort"
                value={sort}
                onChange={(value) => {
                  setSort(value);
                  setLimit(PAGE_SIZE);
                }}
                className="sm:ml-auto"
                options={[
                  { value: "newest", label: "Newest" },
                  { value: "largest", label: "Largest" },
                ]}
              />
              <Segmented
                label="View"
                value={view}
                onChange={(value) => {
                  setView(value);
                  localStorage.setItem(VIEW_KEY, value);
                }}
                options={[
                  {
                    value: "grid",
                    label: <LayoutGrid className="size-3.5" />,
                    title: "Grid",
                  },
                  {
                    value: "list",
                    label: <List className="size-3.5" />,
                    title: "List",
                  },
                ]}
              />
            </div>

            <ul
              className={cn(
                // `auto-rows-max`: rows keep their full height in the scrolling
                // list; without it many images squeeze each card's details away.
                "-mx-1 grid min-h-0 auto-rows-max overflow-y-auto px-1 pb-1",
                view === "grid"
                  ? "grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
                  : "gap-1.5",
              )}
            >
              {shown.slice(0, limit).map((image) => (
                <ImageCard
                  key={image.id}
                  view={view}
                  image={image}
                  notes={usedIn.get(image.id) ?? []}
                  onOpenNote={openNote}
                  onDelete={() => setConfirm([image])}
                  onUndo={() => undoDelete(image)}
                />
              ))}
              {shown.length > limit && (
                <li className="col-span-full flex justify-center py-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLimit((n) => n + PAGE_SIZE)}
                  >
                    Show more ({shown.length - limit})
                  </Button>
                </li>
              )}
            </ul>
          </>
        )}
      </DialogContent>

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm && confirm.length > 1
                ? `Delete ${confirm.length} unused images?`
                : "Delete this image?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm && confirm.length > 1
                ? `No note uses them (${formatSize(confirm.reduce((sum, image) => sum + image.bytes, 0))}). They are deleted from storage at the next daily cleanup, at most 200 a day; until then each can be undone.`
                : "No note uses it. It is deleted from storage at the next daily cleanup; until then you can undo."}
              {lockedSecrets > 0 &&
                " Locked Secret pages were not checked: an image in one will stop showing there."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => confirm && void askDelete(confirm)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

function ImageCard({
  view,
  image,
  notes,
  onOpenNote,
  onDelete,
  onUndo,
}: {
  view: ImagesView;
  image: UploadedImage;
  notes: Note[];
  onOpenNote: (note: Note) => void;
  onDelete: () => void;
  onUndo: () => void;
}) {
  const inUse = notes.length > 0;
  const asked = Boolean(image.deleteRequestedAt) && !inUse;
  const list = view === "list";
  return (
    <li
      className={cn(
        // Asked to delete (D79): the card settles back and dims; Undo lifts it again (D84).
        "overflow-hidden rounded-lg border transition-[scale,opacity] duration-(--motion-slow) ease-(--ease-calm)",
        list ? "flex items-start gap-3 p-2" : "grid content-start",
        asked && (list ? "scale-[0.99]" : "scale-[0.97]"),
      )}
    >
      <Thumbnail url={image.url} list={list} dimmed={asked} />
      <div
        className={cn(
          "grid min-w-0 gap-1 text-xs",
          list ? "flex-1 sm:grid-cols-[10rem_minmax(0,1fr)]" : "p-2",
        )}
      >
        <span className="grid gap-1">
          <span className="tabular-nums">
            {formatSize(image.bytes)}
            {image.width > 0 && ` · ${image.width}×${image.height}`}
          </span>
          <span className="text-muted-foreground">
            {dateFormat.format(image.createdAt)}
          </span>
        </span>
        <ImageUse
          image={image}
          notes={notes}
          onOpenNote={onOpenNote}
          onDelete={onDelete}
          onUndo={onUndo}
        />
      </div>
    </li>
  );
}

/** Loading this long counts as slow: Reload shows over the spinner. */
const SLOW_MS = 8000;

/**
 * An image's thumbnail, which opens the full image: a spinner while it loads,
 * and Reload when it is slow (in view for SLOW_MS) or fails. Reload asks for a
 * fresh copy with a cache-busting query (Cloudinary ignores it).
 */
function Thumbnail({
  url,
  list,
  dimmed,
}: {
  url: string;
  list: boolean;
  dimmed: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "loaded" | "failed">(
    "loading",
  );
  const [slow, setSlow] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // The slow timer starts once the thumbnail is in view (it loads lazily).
  useEffect(() => {
    const element = box.current;
    if (state !== "loading" || !element) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && timer === undefined) {
        timer = setTimeout(() => setSlow(true), SLOW_MS);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [state, attempt]);

  const reload = () => {
    setSlow(false);
    setState("loading");
    setAttempt((n) => n + 1);
  };
  const src = thumbnail(url) + (attempt ? `?reload=${attempt}` : "");
  const showReload = state === "failed" || (state === "loading" && slow);

  return (
    <div
      ref={box}
      className={cn(
        "relative shrink-0 bg-muted",
        list ? "size-14 overflow-hidden rounded-md" : "aspect-square w-full",
      )}
    >
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        aria-label="Open the image"
        className="block size-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <img
          key={attempt}
          src={src}
          alt=""
          loading="lazy"
          // A cached image may finish before React listens.
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0) setState("loaded");
          }}
          onLoad={() => setState("loaded")}
          onError={() => setState("failed")}
          className={cn(
            "size-full object-cover transition-[opacity,filter] duration-(--motion-slow) ease-(--ease-calm)",
            state !== "loaded" && "opacity-0",
            dimmed && state === "loaded" && "opacity-40 grayscale",
          )}
        />
      </a>
      {state === "loading" && !showReload && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      )}
      {showReload && (
        <span className="motion-fade absolute inset-0 flex flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
          {state === "failed" && !list && <span>Could not load</span>}
          <Button
            variant="outline"
            size={list ? "icon-xs" : "xs"}
            aria-label="Reload image"
            title="Reload image"
            onClick={reload}
          >
            <RefreshCw />
            {!list && "Reload"}
          </Button>
        </span>
      )}
    </div>
  );
}

/** Where the image is used, or that it is unused, with Delete or Undo. */
function ImageUse({
  image,
  notes,
  onOpenNote,
  onDelete,
  onUndo,
}: {
  image: UploadedImage;
  notes: Note[];
  onOpenNote: (note: Note) => void;
  onDelete: () => void;
  onUndo: () => void;
}) {
  if (notes.length > 0) {
    return (
      <span className="grid min-w-0 gap-0.5">
        <span className="text-muted-foreground">In use in</span>
        {notes.slice(0, 2).map((note) => (
          <button
            key={note.id}
            type="button"
            onClick={() => onOpenNote(note)}
            className="truncate text-left underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            <NoteIconView icon={note.icon} className="mr-[0.3em]" />
            {note.title.trim() || "Untitled"}
            {note.deletedAt && " (Trash)"}
          </button>
        ))}
        {notes.length > 2 && (
          <span className="text-muted-foreground">
            and {notes.length - 2} more
          </span>
        )}
      </span>
    );
  }
  if (image.deleteRequestedAt) {
    return (
      <span className="flex items-center justify-between gap-1">
        <span className="text-destructive">Deletes at next cleanup</span>
        <Button variant="ghost" size="xs" onClick={onUndo}>
          Undo
        </Button>
      </span>
    );
  }
  return (
    <span className="flex items-center justify-between gap-1">
      <span className="text-muted-foreground">
        {image.unusedSince
          ? `Unused · deleted ${dateFormat.format(
              new Date(image.unusedSince.getTime() + UNUSED_DAYS * DAY_MS),
            )}`
          : "Unused"}
      </span>
      <Button
        variant="ghost"
        size="xs"
        className="text-destructive hover:text-destructive"
        onClick={onDelete}
      >
        Delete
      </Button>
    </span>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("flex gap-0.5 rounded-lg bg-muted p-0.5", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          title={option.title}
          aria-label={option.title}
          onClick={() => onChange(option.value)}
          className={cn(
            "rounded-md px-2.5 py-1 text-xs transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            value === option.value
              ? "bg-background shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
