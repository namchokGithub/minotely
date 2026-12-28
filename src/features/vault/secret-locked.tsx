import { Shield, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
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
  onUnlocked,
  closing = false,
}: {
  noteId: string;
  failed: boolean;
  /** Just locked again while open here: the cover swings shut (Secret Reveal, D130). */
  closing?: boolean;
  /** The master password was entered here (not elsewhere). */
  onUnlocked?: () => void;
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
      closing={closing}
    >
      <UnlockForm
        vault={vault}
        onUnlocked={() => {
          reopenSecret(noteId);
          onUnlocked?.();
        }}
      />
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
  closing = false,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  children?: React.ReactNode;
  closing?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-1 items-center justify-center p-4",
        closing && "secret-opening",
      )}
    >
      <div
        className={cn(
          "grid w-full max-w-sm gap-4 rounded-xl border p-6 text-center",
          closing && "secret-closing",
        )}
      >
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

/** Longest the opening cover can stay, in case its animation never ends. */
const OPENING_MAX_MS = 1000;

/**
 * Secret page unlock (D84, signature moment): a copy of the locked card that
 * swings open like a notebook cover on its left edge, over the page that is
 * already opening underneath. It never takes clicks, so nothing waits for it.
 */
export function SecretOpening({
  className,
  onDone,
}: {
  className?: string;
  onDone: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDone, OPENING_MAX_MS);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div
      aria-hidden
      className={cn(
        "secret-opening pointer-events-none absolute flex items-center justify-center p-4",
        className,
      )}
    >
      <div
        className="secret-cover grid w-full max-w-sm gap-4 rounded-xl border bg-background p-6 text-center shadow-lg"
        onAnimationEnd={(event) => {
          if (event.animationName === "secret-cover-open") onDone();
        }}
      >
        <div className="grid justify-items-center gap-2">
          <ShieldCheck className="motion-icon-pop size-6 text-primary" />
          <h2 className="font-semibold">Unlocked</h2>
        </div>
      </div>
    </div>
  );
}
