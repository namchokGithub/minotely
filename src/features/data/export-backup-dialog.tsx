import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HardDriveDownload,
  History,
  Lock,
  Trash2,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUid } from "@/features/auth/auth-context";
import { exportBackup, type ExportResult } from "./backup";
import { downloadFile } from "./download";

export function ExportBackupDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const uid = useUid();
  const [includeTrash, setIncludeTrash] = useState(false);
  const [includeVersions, setIncludeVersions] = useState(false);
  const [includeSecret, setIncludeSecret] = useState(true);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const handleExport = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await exportBackup(uid, {
        includeTrash,
        includeVersions,
        includeSecret,
      });
      downloadFile(
        res.filename,
        JSON.stringify(res.backup, null, 2),
        "application/json",
      );
      setResult(res);
      toast.success(`Downloaded ${res.filename}`);
    } catch (err) {
      console.error("Export backup failed", err);
      setError(
        err instanceof Error ? err.message : "Export failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleClose = (next: boolean) => {
    if (!next && !busy) {
      setResult(null);
      setError(null);
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HardDriveDownload className="size-4" aria-hidden />
            Export Backup
          </DialogTitle>
          <DialogDescription>
            Download a JSON backup of your books, notes, sub-pages, formatting,
            metadata, and image URLs. Credentials and public share links are
            never included.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {!online && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div>
                <p className="font-medium">Offline mode</p>
                <p className="mt-0.5 opacity-90">
                  Exporting from this device&apos;s local database. Notes that
                  have never been synced to this device may be missing.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2 rounded-lg border p-3">
            <p className="text-xs font-medium text-muted-foreground">
              Optional data
            </p>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-md p-1.5 hover:bg-muted/60">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={includeSecret}
                onChange={(e) => setIncludeSecret(e.target.checked)}
                disabled={busy}
              />
              <span className="min-w-0 flex-1 text-sm">
                <span className="flex items-center gap-1.5 font-medium">
                  <Lock
                    className="size-3.5 text-muted-foreground"
                    aria-hidden
                  />
                  Include encrypted Secret pages
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Stored encrypted as-is (never decrypted). Can only be unlocked
                  with your original Vault key.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-md p-1.5 hover:bg-muted/60">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={includeTrash}
                onChange={(e) => setIncludeTrash(e.target.checked)}
                disabled={busy}
              />
              <span className="min-w-0 flex-1 text-sm">
                <span className="flex items-center gap-1.5 font-medium">
                  <Trash2
                    className="size-3.5 text-muted-foreground"
                    aria-hidden
                  />
                  Include Trash
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Include soft-deleted notes currently in Trash.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-md p-1.5 hover:bg-muted/60">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={includeVersions}
                onChange={(e) => setIncludeVersions(e.target.checked)}
                disabled={busy}
              />
              <span className="min-w-0 flex-1 text-sm">
                <span className="flex items-center gap-1.5 font-medium">
                  <History
                    className="size-3.5 text-muted-foreground"
                    aria-hidden
                  />
                  Include Version History (this device)
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Includes local snapshots saved in this browser only.
                </span>
              </span>
            </label>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>{error}</p>
            </div>
          )}

          {result && (
            <div className="space-y-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                <span>Saved {result.filename}</span>
              </div>
              <p className="opacity-90">
                {result.stats.books} book{result.stats.books === 1 ? "" : "s"} ·{" "}
                {result.stats.activeNotes} note
                {result.stats.activeNotes === 1 ? "" : "s"}
                {result.stats.trashedNotes > 0
                  ? ` · ${result.stats.trashedNotes} in Trash`
                  : ""}
                {result.stats.secretNotes > 0
                  ? ` · ${result.stats.secretNotes} encrypted Secret`
                  : ""}
                {result.stats.versions > 0
                  ? ` · ${result.stats.versions} version${result.stats.versions === 1 ? "" : "s"}`
                  : ""}
              </p>
              {result.fromCache && (
                <p className="opacity-90">
                  Exported from local cache while offline — some uncached items
                  may not be included.
                </p>
              )}
              {result.skippedSecret > 0 && (
                <p className="opacity-90">
                  {result.skippedSecret} Secret page
                  {result.skippedSecret === 1 ? " was" : "s were"} excluded.
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleClose(false)}
            disabled={busy}
          >
            Close
          </Button>
          <Button
            type="button"
            onClick={() => void handleExport()}
            disabled={busy}
          >
            <Download className="size-4" aria-hidden />
            {busy ? "Exporting…" : "Download JSON"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
