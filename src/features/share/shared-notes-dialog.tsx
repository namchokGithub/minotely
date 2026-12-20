import { useState } from "react";
import { useNavigate } from "react-router";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUid } from "@/features/auth/auth-context";
import { useBooks } from "@/features/books/api";
import { useAllNotes } from "@/features/notes/api";
import { reportWriteError } from "@/lib/firestore-error";
import { notePath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { cleanupExpiredShares, stopSharing, useOwnerShares } from "./api";
import {
  formatTimeRemaining,
  isShareExpired,
  shareUrl,
  type OwnerShare,
} from "./types";

export function SharedNotesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const uid = useUid();
  const navigate = useNavigate();
  const { data: shares = [] } = useOwnerShares();
  const { data: notes = [] } = useAllNotes();
  const { data: books = [] } = useBooks();
  const [busyToken, setBusyToken] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const activeCount = shares.filter((s) => !isShareExpired(s)).length;
  const expiredCount = shares.length - activeCount;

  const copyLink = (token: string) => {
    void navigator.clipboard.writeText(shareUrl(token)).then(() => {
      setCopiedToken(token);
      toast.success("Share link copied");
      setTimeout(
        () => setCopiedToken((cur) => (cur === token ? null : cur)),
        1500,
      );
    });
  };

  const handleStop = async (share: OwnerShare) => {
    if (!navigator.onLine) {
      toast.error("You are offline. Connect to stop sharing.");
      return;
    }
    setBusyToken(share.token);
    try {
      await stopSharing(uid, share.token);
      toast.success("Sharing stopped");
    } catch (error: unknown) {
      reportWriteError("Stop sharing", error);
    } finally {
      setBusyToken(null);
    }
  };

  const handleCleanupExpired = async () => {
    if (!navigator.onLine) {
      toast.error("You are offline. Connect to clean up expired links.");
      return;
    }
    setCleaning(true);
    try {
      const removed = await cleanupExpiredShares(uid, shares);
      if (removed > 0) {
        toast.success(
          `Removed ${removed} expired ${removed === 1 ? "link" : "links"}`,
        );
      }
    } catch (error: unknown) {
      reportWriteError("Clean up expired shares", error);
    } finally {
      setCleaning(false);
    }
  };

  const openOriginalNote = (noteId: string) => {
    const note = notes.find((n) => n.id === noteId);
    if (!note) return;
    const book = books.find((b) => b.id === note.bookId);
    onOpenChange(false);
    navigate(notePath(book, note));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Globe className="size-4 text-muted-foreground" aria-hidden />
            Shared notes
          </DialogTitle>
          <DialogDescription>
            Public read-only links you have created. Every link expires
            automatically.
          </DialogDescription>
        </DialogHeader>

        {shares.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
            <Globe className="size-5 opacity-50" aria-hidden />
            <p>No shared notes yet.</p>
            <p className="max-w-xs text-[11px]">
              Open any note and click the Share button in the header to create a
              temporary read-only link.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {activeCount} active
                {expiredCount > 0 ? ` · ${expiredCount} expired` : ""}
              </span>
              {expiredCount > 0 && (
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={cleaning}
                  onClick={() => void handleCleanupExpired()}
                >
                  Clean up expired
                </Button>
              )}
            </div>

            <div className="max-h-80 divide-y overflow-y-auto rounded-lg border">
              {shares.map((share) => {
                const expired = isShareExpired(share);
                const note = notes.find((n) => n.id === share.noteId);
                const displayTitle =
                  note?.title.trim() || share.title.trim() || "Untitled";

                return (
                  <div
                    key={share.token}
                    className="flex items-center gap-2.5 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-medium">
                          {displayTitle}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                            expired
                              ? "bg-muted text-muted-foreground"
                              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
                          )}
                        >
                          {share.mode === "live" ? "Live" : "Snapshot"}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" aria-hidden />
                          {formatTimeRemaining(share.expiresAt)}
                        </span>
                        {!note && <span>· Note deleted</span>}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {note && (
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="Open note"
                          title="Open note"
                          onClick={() => openOriginalNote(note.id)}
                        >
                          <FileText />
                        </Button>
                      )}
                      {!expired && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Copy share link"
                            title="Copy share link"
                            onClick={() => copyLink(share.token)}
                          >
                            {copiedToken === share.token ? <Check /> : <Copy />}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Open shared link"
                            title="Open shared link"
                            onClick={() =>
                              window.open(
                                shareUrl(share.token),
                                "_blank",
                                "noopener,noreferrer",
                              )
                            }
                          >
                            <ExternalLink />
                          </Button>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="text-destructive hover:text-destructive"
                        aria-label={
                          expired ? "Remove expired link" : "Stop sharing"
                        }
                        title={expired ? "Remove expired link" : "Stop sharing"}
                        disabled={busyToken === share.token}
                        onClick={() => void handleStop(share)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
