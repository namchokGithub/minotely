import { useRef, useState } from "react";
import {
  Download,
  Eraser,
  Images,
  Settings2,
  Shield,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { MessageDialog, type Message } from "@/components/message-dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useUid } from "@/features/auth/auth-context";
import { openVault } from "@/features/vault/vault-request";
import { openImages } from "@/features/images/images-request";
import { useUiStore } from "@/stores/ui-store";
import { exportBackup, importBackup, parseBackup } from "./backup";
import { downloadFile } from "./download";

/** Library-wide JSON backup: export everything, import as new books and notes. */
export function DataMenu() {
  const uid = useUid();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const previewHidden = useUiStore((state) => state.previewHidden);
  const setPreviewHidden = useUiStore((state) => state.setPreviewHidden);
  /** Suggestion data on this device (D62), shown before clearing it. */
  const [wordInfo, setWordInfo] = useState<{
    count: number;
    bytes: number;
  } | null>(null);

  const askClearWords = async () => {
    try {
      const { wordStatsInfo } = await import("@/features/editor/word-stats");
      setWordInfo(await wordStatsInfo(uid));
    } catch (error) {
      console.error("Reading suggestion data failed", error);
    }
  };

  const clearWords = async () => {
    setWordInfo(null);
    try {
      const { clearWordStats } = await import("@/features/editor/word-stats");
      await clearWordStats(uid);
      setMessage({
        title: "Suggestion data cleared",
        body: "Words from your notes are no longer suggested on this device until you write them again.",
      });
    } catch (error) {
      console.error("Clearing suggestion data failed", error);
      setMessage({ title: "Could not clear", body: "Please try again." });
    }
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      const { backup, skippedSecret } = await exportBackup(uid);
      const date = backup.exportedAt.slice(0, 10);
      downloadFile(
        `minotely-backup-${date}.json`,
        JSON.stringify(backup, null, 2),
        "application/json",
      );
      if (skippedSecret > 0) {
        setMessage({
          title: "Secret pages not included",
          body: `${skippedSecret} Secret page${skippedSecret === 1 ? " was" : "s were"} left out of this backup. They stay encrypted in your account.`,
        });
      }
    } catch (error) {
      console.error("Export failed", error);
      setMessage({ title: "Export failed", body: "Please try again." });
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async (file: File) => {
    setBusy(true);
    try {
      const result = await importBackup(uid, parseBackup(await file.text()));
      setMessage({
        title: "Import complete",
        body: `Added ${result.books} book(s) and ${result.notes} note(s).`,
      });
    } catch (error) {
      console.error("Import failed", error);
      setMessage({
        title: "Import failed",
        body: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Data and security"
            title="Data and security"
            disabled={busy}
          >
            <Settings2 />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top" className="w-auto min-w-44">
          <DropdownMenuLabel>Backup (JSON)</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => void handleExport()}>
            <Download /> Export all
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => fileInput.current?.click()}>
            <Upload /> Import…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Storage</DropdownMenuLabel>
          <DropdownMenuItem onSelect={openImages}>
            <Images /> Images…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Suggestions (this device)</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => void askClearWords()}>
            <Eraser /> Clear suggestion data…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Display (this device)</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={previewHidden}
            onCheckedChange={(checked) => setPreviewHidden(checked === true)}
          >
            Hide preview of all notes
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Security</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => void openVault()}>
            <Shield /> Secret pages…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void handleImport(file);
        }}
      />

      <MessageDialog message={message} onClose={() => setMessage(null)} />

      <AlertDialog
        open={wordInfo !== null}
        onOpenChange={(open) => !open && setWordInfo(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear suggestion data?</AlertDialogTitle>
            <AlertDialogDescription>
              {wordInfo &&
                `${wordInfo.count.toLocaleString()} words and phrases (about ${formatBytes(wordInfo.bytes)}) kept in this browser will be deleted. Your notes are not changed. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void clearWords()}>
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
