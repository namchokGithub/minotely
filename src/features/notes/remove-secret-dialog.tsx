import { useState } from "react";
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
import { Spinner } from "@/components/spinner";
import { useUid } from "@/features/auth/auth-context";
import { unlockVault, useVault, WrongKeyError } from "@/features/vault/api";
import { SecretInput } from "@/features/vault/vault-dialog";
import { setNoteSecret } from "./api";
import type { Note } from "./types";

/**
 * Remove secret (D72) asks for the master password every time, even while
 * Secret pages are unlocked: it saves the page as plain text again.
 */
export function RemoveSecretDialog({
  note,
  open,
  onOpenChange,
}: {
  note: Note;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <RemoveSecretForm note={note} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RemoveSecretForm({
  note,
  onDone,
}: {
  note: Note;
  onDone: () => void;
}) {
  const uid = useUid();
  const vault = useVault();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A locked page has no title to show yet.
  const name =
    note.secret?.status === "open" ? note.title.trim() || "Untitled" : null;

  const submit = async () => {
    if (!vault || !password || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Checks the password (and unlocks Secret pages if they were locked).
      await unlockVault(uid, vault, password);
      await setNoteSecret(uid, note.id, false);
      toast.success("No longer a Secret page: saved as plain text again.");
      onDone();
    } catch (caught) {
      if (caught instanceof WrongKeyError) {
        setError(caught.message);
      } else {
        console.error("Removing the Secret page failed", caught);
        setError(
          navigator.onLine
            ? "Could not remove the secret. Please try again."
            : "You are offline. Try again when connected.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {name ? `Remove secret from “${name}”?` : "Remove secret?"}
        </DialogTitle>
        <DialogDescription>
          Its title and text will be saved as plain text again. Enter your
          master password to continue.
        </DialogDescription>
      </DialogHeader>
      {vault === undefined ? (
        <div className="flex justify-center py-2">
          <Spinner />
        </div>
      ) : vault === null ? (
        <p className="text-sm text-muted-foreground">
          Secret pages are not set up for this account.
        </p>
      ) : (
        <div className="grid gap-2">
          <SecretInput
            autoFocus
            placeholder="Master password"
            aria-label="Master password"
            aria-invalid={error !== null}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="destructive"
          disabled={!vault || !password || busy}
        >
          {busy && <Spinner label="Removing…" />} Remove secret
        </Button>
      </DialogFooter>
    </form>
  );
}
