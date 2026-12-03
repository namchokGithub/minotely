import { Shield, ShieldAlert } from "lucide-react";
import { Spinner } from "@/components/spinner";
import { useUid } from "@/features/auth/auth-context";
import { useVault } from "./api";
import { UnlockForm } from "./vault-dialog";
import { openVault } from "./vault-request";
import { useVaultKey } from "./vault-session";
import { reopenSecret, useSecretClosedHere } from "./secret-notes";

/**
 * In place of the editor while a Secret page's text is not available (D72):
 * the master password field when locked, a spinner while decrypting, or a
 * message when it cannot be decrypted.
 */
export function SecretLocked({
  noteId,
  failed,
}: {
  noteId: string;
  failed: boolean;
}) {
  const uid = useUid();
  const vault = useVault();
  const unlocked = useVaultKey(uid) !== null;
  // Closed in this tab right after Make secret: ask again (D72).
  const closedHere = useSecretClosedHere(noteId);

  if (failed) {
    return (
      <Card
        icon={<ShieldAlert className="size-6 text-destructive" aria-hidden />}
        title="This Secret page cannot be decrypted"
        text="Its data may be damaged, or it was encrypted with another key. Nothing was changed."
      />
    );
  }
  if ((unlocked && !closedHere) || vault === undefined) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner label="Decrypting…" />
      </div>
    );
  }
  if (vault === null) {
    return (
      <Card
        icon={<ShieldAlert className="size-6 text-destructive" aria-hidden />}
        title="Secret pages are not set up"
        text="This page is encrypted, but no master password is set for this account."
      />
    );
  }
  return (
    <Card
      icon={<Shield className="size-6 text-muted-foreground" aria-hidden />}
      title="This page is a Secret page"
      text="Enter your master password to open it."
    >
      <UnlockForm vault={vault} onUnlocked={() => reopenSecret(noteId)} />
      <button
        type="button"
        onClick={() => void openVault()}
        className="justify-self-center text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      >
        Forgot the password?
      </button>
    </Card>
  );
}

function Card({
  icon,
  title,
  text,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <div className="grid w-full max-w-sm gap-4 rounded-xl border p-6 text-center">
        <div className="grid justify-items-center gap-2">
          {icon}
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
