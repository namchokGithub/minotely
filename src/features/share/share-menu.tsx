import { lazy, Suspense, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useUid } from "@/features/auth/auth-context";
import type { Note } from "@/features/notes/types";
import { reportWriteError } from "@/lib/firestore-error";
import { cn } from "@/lib/utils";
import {
  publishNoteShare,
  stopSharing,
  updateNoteShare,
  useNoteShare,
} from "./api";
import { sanitizeContentForShare } from "./sanitize";
import {
  DEFAULT_SHARE_EXPIRY,
  SHARE_EXPIRY_PRESETS,
  expiryDateFromPreset,
  formatTimeRemaining,
  isShareExpired,
  shareUrl,
  type ShareExpiryPreset,
  type ShareMode,
  type SharedNoteDocument,
} from "./types";

const LazySharedNoteView = lazy(() =>
  import("./shared-note-page").then((m) => ({ default: m.SharedNoteView })),
);

type ShareMenuProps = {
  note: Note;
  liveTitle: string;
  getLiveContent: () => string;
};

export function ShareMenu({ note, liveTitle, getLiveContent }: ShareMenuProps) {
  const uid = useUid();
  const share = useNoteShare(note.id);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ShareMode>("live");
  const [expiry, setExpiry] = useState<ShareExpiryPreset>(DEFAULT_SHARE_EXPIRY);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<SharedNoteDocument | null>(null);

  const isSecret = Boolean(note.secret);
  const expired = share ? isShareExpired(share) : false;
  const active = Boolean(share && !expired);

  const copyLink = (token: string) => {
    const url = shareUrl(token);
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      toast.success("Share link copied");
      setTimeout(() => setCopied(false), 1600);
    });
  };

  const requireOnline = () => {
    if (!navigator.onLine) {
      toast.error("You are offline. Connect to manage shared links.");
      return false;
    }
    return true;
  };

  const handlePublish = async () => {
    if (!requireOnline() || isSecret) return;
    setBusy(true);
    try {
      const token = await publishNoteShare(uid, note, {
        mode,
        expiryPreset: expiry,
        liveTitle,
        liveContent: getLiveContent(),
        replaceToken: share?.token ?? null,
      });
      copyLink(token);
    } catch (error: unknown) {
      reportWriteError("Create share link", error);
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = async () => {
    if (!requireOnline() || !share || isSecret) return;
    setBusy(true);
    try {
      const token = await publishNoteShare(uid, note, {
        mode: share.mode,
        expiryPreset: expiry,
        liveTitle,
        liveContent: getLiveContent(),
        replaceToken: share.token,
      });
      copyLink(token);
      toast.success("New link generated; the old link no longer works.");
    } catch (error: unknown) {
      reportWriteError("Regenerate share link", error);
    } finally {
      setBusy(false);
    }
  };

  const handleChangeMode = async (nextMode: ShareMode) => {
    if (!share) {
      setMode(nextMode);
      return;
    }
    if (!requireOnline() || nextMode === share.mode) return;
    setBusy(true);
    try {
      await updateNoteShare(uid, share, note, {
        mode: nextMode,
        refreshContent: nextMode === "live",
        liveTitle,
        liveContent: getLiveContent(),
      });
      toast.success(
        nextMode === "live"
          ? "Switched to Live Share"
          : "Switched to Snapshot Share",
      );
    } catch (error: unknown) {
      reportWriteError("Update share mode", error);
    } finally {
      setBusy(false);
    }
  };

  const handleChangeExpiry = async (preset: ShareExpiryPreset) => {
    setExpiry(preset);
    if (!share || expired) return;
    if (!requireOnline()) return;
    setBusy(true);
    try {
      await updateNoteShare(uid, share, note, {
        expiryPreset: preset,
        liveTitle,
        liveContent: getLiveContent(),
      });
      toast.success("Expiration updated");
    } catch (error: unknown) {
      reportWriteError("Update share expiration", error);
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshSnapshot = async () => {
    if (!share || !requireOnline()) return;
    setBusy(true);
    try {
      await updateNoteShare(uid, share, note, {
        refreshContent: true,
        liveTitle,
        liveContent: getLiveContent(),
      });
      toast.success("Snapshot updated");
    } catch (error: unknown) {
      reportWriteError("Update snapshot", error);
    } finally {
      setBusy(false);
    }
  };

  const handleStop = async () => {
    if (!share || !requireOnline()) return;
    setBusy(true);
    try {
      await stopSharing(uid, share.token);
      toast.success("Sharing stopped");
    } catch (error: unknown) {
      reportWriteError("Stop sharing", error);
    } finally {
      setBusy(false);
    }
  };

  const openVisitorPreview = () => {
    if (active && share) {
      window.open(shareUrl(share.token), "_blank", "noopener,noreferrer");
      return;
    }
    const now = new Date();
    setPreviewDoc({
      token: "preview",
      title: liveTitle,
      icon: note.icon,
      content: sanitizeContentForShare(getLiveContent()),
      paperStyle: note.paperStyle,
      background: note.background ?? undefined,
      cover: note.cover ?? undefined,
      fontFamily: note.fontFamily ?? undefined,
      mode,
      expiresAt: expiryDateFromPreset(expiry),
      createdAt: now,
      updatedAt: now,
    });
    setOpen(false);
  };

  if (isSecret) {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        className="shrink-0"
        disabled
        aria-label="Secret pages cannot be shared"
        title="Secret pages cannot be shared"
      >
        <Share2 />
      </Button>
    );
  }

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant={active ? "secondary" : "ghost"}
            size="icon-sm"
            className="relative shrink-0"
            aria-label={active ? "Manage shared link" : "Share note"}
            title={
              active && share
                ? `Shared (${share.mode === "live" ? "Live" : "Snapshot"} · ${formatTimeRemaining(share.expiresAt)})`
                : "Share note"
            }
          >
            {active ? <Globe /> : <Share2 />}
            {active && (
              <span
                aria-hidden
                className="absolute top-1 right-1 size-1.5 rounded-full bg-emerald-500"
              />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={6}
          className="w-[min(22rem,calc(100vw-1rem))] space-y-3 p-3.5 text-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 font-semibold">
                <Globe className="size-3.5 text-muted-foreground" aria-hidden />
                {active ? "Public link active" : "Share note"}
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Anyone with the link can view read-only without signing in.
              </p>
            </div>
            {active && share && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                <Clock className="size-2.5" aria-hidden />
                {formatTimeRemaining(share.expiresAt)}
              </span>
            )}
          </div>

          {expired && share && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
              The previous share link expired. Create a new link to share again.
            </div>
          )}

          {/* Mode selector */}
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted-foreground">
              Share mode
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  {
                    id: "live",
                    title: "Live",
                    desc: "Updates when saved",
                  },
                  {
                    id: "snapshot",
                    title: "Snapshot",
                    desc: "Frozen at publish",
                  },
                ] as const
              ).map((option) => {
                const selected =
                  (active && share ? share.mode : mode) === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleChangeMode(option.id)}
                    className={cn(
                      "rounded-md border px-2.5 py-1.5 text-left transition-colors",
                      selected
                        ? "border-primary bg-primary/5 text-foreground"
                        : "border-border hover:bg-muted/50",
                    )}
                  >
                    <div className="font-medium">{option.title}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {option.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Expiration selector (no permanent links) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-muted-foreground">
                Expires in
              </span>
              <span className="text-[10px] text-muted-foreground">
                Max 30 days
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {SHARE_EXPIRY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleChangeExpiry(preset.id)}
                  className={cn(
                    "rounded-md border py-1 text-center text-[11px] transition-colors",
                    expiry === preset.id
                      ? "border-primary bg-primary/10 font-medium text-foreground"
                      : "border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {active && share ? (
            <>
              {/* Share URL + Copy */}
              <div className="flex items-center gap-1.5 rounded-md border bg-muted/40 px-2 py-1.5">
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground">
                  {shareUrl(share.token)}
                </span>
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => copyLink(share.token)}
                >
                  {copied ? <Check /> : <Copy />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>

              {share.mode === "snapshot" && (
                <Button
                  size="xs"
                  variant="outline"
                  className="w-full"
                  disabled={busy}
                  onClick={() => void handleRefreshSnapshot()}
                >
                  <RefreshCw />
                  Update snapshot with latest edits
                </Button>
              )}

              <div className="flex items-center justify-between gap-1.5 border-t pt-2.5">
                <div className="flex items-center gap-1">
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={busy}
                    onClick={openVisitorPreview}
                  >
                    <ExternalLink />
                    Preview
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleRegenerate()}
                  >
                    <RefreshCw />
                    Regenerate
                  </Button>
                </div>
                <Button
                  size="xs"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  disabled={busy}
                  onClick={() => void handleStop()}
                >
                  <Trash2 />
                  Stop
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-1.5 rounded-md bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>
                  Only this page is shared. Hidden comments, sub-pages, tags,
                  and workspace info stay private.
                </span>
              </div>

              <div className="flex items-center justify-end gap-1.5 pt-1">
                <Button
                  size="xs"
                  variant="outline"
                  disabled={busy}
                  onClick={openVisitorPreview}
                >
                  <Eye />
                  Preview as visitor
                </Button>
                <Button
                  size="xs"
                  disabled={busy}
                  onClick={() => void handlePublish()}
                >
                  <Share2 />
                  Create link
                </Button>
              </div>
            </>
          )}
        </PopoverContent>
      </Popover>

      {/* Full-screen in-app visitor preview before publishing */}
      <Dialog
        open={Boolean(previewDoc)}
        onOpenChange={(next) => {
          if (!next) setPreviewDoc(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          onEscapeKeyDown={(event) => {
            if (document.querySelector('[role="search"]')) {
              event.preventDefault();
            }
          }}
          className="flex h-[96dvh] w-[96vw] max-w-[96vw] flex-col gap-0 overflow-hidden p-0 sm:max-w-[96vw]"
        >
          <DialogTitle className="sr-only">Visitor preview</DialogTitle>
          <DialogDescription className="sr-only">
            Preview of how this note appears to visitors with a share link.
          </DialogDescription>
          {previewDoc && (
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center">
                  <Spinner className="size-5" />
                </div>
              }
            >
              <LazySharedNoteView
                shared={previewDoc}
                previewBanner
                onClosePreview={() => setPreviewDoc(null)}
              />
            </Suspense>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
