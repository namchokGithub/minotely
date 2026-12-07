import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from "react";
import { Copy, Download, Lock, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shake } from "@/lib/motion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/spinner";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import { downloadFile } from "@/features/data/download";
import {
  changePassword,
  createVault,
  MIN_PASSWORD_LENGTH,
  newRecoveryKey,
  resetPasswordWithRecovery,
  unlockVault,
  useVault,
  WrongKeyError,
  type Vault,
} from "./api";
import {
  getVaultKey,
  IDLE_LOCK_MS,
  lockVault,
  useVaultKey,
} from "./vault-session";
import { finishVault, useVaultRequest } from "./vault-request";

/** The one Secret pages dialog, opened with `openVault()` (D72). */
export function VaultDialogHost() {
  const uid = useUid();
  const request = useVaultRequest();
  return (
    <VaultDialog
      open={request !== null}
      forAction={request?.forAction ?? false}
      onOpenChange={(next) => {
        if (!next) finishVault(getVaultKey(uid) !== null);
      }}
    />
  );
}

/**
 * Secret pages (D72): set up the master password and recovery key, unlock,
 * lock, change the password, or make a new recovery key.
 */
function VaultDialog({
  open,
  forAction,
  onOpenChange,
}: {
  open: boolean;
  forAction: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [screen, setScreen] = useState<Screen>({ name: "main" });
  // The recovery key is shown once: the dialog stays until it is saved.
  const showingKey = screen.name === "recovery-key";
  const close = () => {
    setScreen({ name: "main" });
    onOpenChange(false);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else if (!showingKey) close();
      }}
    >
      <DialogContent className="sm:max-w-md" showCloseButton={!showingKey}>
        {open && (
          <VaultScreens
            screen={screen}
            setScreen={setScreen}
            forAction={forAction}
            onDone={close}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type Screen =
  | { name: "main" }
  | { name: "recovery-key"; key: string }
  | { name: "forgot" }
  | { name: "change-password" }
  | { name: "new-recovery" };

function VaultScreens({
  screen,
  setScreen,
  forAction,
  onDone,
}: {
  screen: Screen;
  setScreen: (screen: Screen) => void;
  forAction: boolean;
  onDone: () => void;
}) {
  const uid = useUid();
  const vault = useVault();
  const unlocked = useVaultKey(uid) !== null;
  const back = () => setScreen({ name: "main" });
  // Opened for an action (Make secret): once set up or unlocked, close and let it continue.
  const continueNow = forAction && unlocked && screen.name === "main";
  useEffect(() => {
    if (continueNow) onDone();
  }, [continueNow, onDone]);

  if (screen.name === "recovery-key") {
    return <RecoveryKeyScreen recoveryKey={screen.key} onDone={back} />;
  }
  if (continueNow) return null;
  if (vault === undefined) {
    return (
      <>
        <Header title="Secret pages" description="Loading…" />
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      </>
    );
  }
  if (vault === null) {
    return (
      <SetupForm
        onCreated={(key) => setScreen({ name: "recovery-key", key })}
      />
    );
  }
  if (screen.name === "forgot") {
    return <ForgotForm vault={vault} onBack={back} onDone={back} />;
  }
  if (unlocked && screen.name === "change-password") {
    return <ChangePasswordForm vault={vault} onBack={back} />;
  }
  if (unlocked && screen.name === "new-recovery") {
    return (
      <NewRecoveryForm
        vault={vault}
        onBack={back}
        onCreated={(key) => setScreen({ name: "recovery-key", key })}
      />
    );
  }
  if (!unlocked) {
    return (
      <>
        <Header
          title="Unlock Secret pages"
          description="Enter your master password. It stays in this tab until you lock, reload or stay idle for 15 minutes."
        />
        <UnlockForm vault={vault} onUnlocked={() => undefined} />
        <button
          type="button"
          onClick={() => setScreen({ name: "forgot" })}
          className="justify-self-start text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          Forgot the password? Use the recovery key
        </button>
      </>
    );
  }
  return (
    <>
      <Header
        title="Secret pages"
        description={`Unlocked in this tab. Locks after ${IDLE_LOCK_MS / 60000} minutes without use, on reload, or when you lock it.`}
        icon={<ShieldCheck className="size-5 text-emerald-600" aria-hidden />}
      />
      <div className="grid gap-2">
        <Button
          variant="outline"
          onClick={() => setScreen({ name: "change-password" })}
        >
          Change master password
        </Button>
        <Button
          variant="outline"
          onClick={() => setScreen({ name: "new-recovery" })}
        >
          Make a new recovery key
        </Button>
      </div>
      <DialogFooter>
        <Button
          variant="outline"
          onClick={() => {
            lockVault();
            onDone();
          }}
        >
          <Lock /> Lock now
        </Button>
        <Button onClick={onDone}>Done</Button>
      </DialogFooter>
    </>
  );
}

function Header({
  title,
  description,
  icon,
}: {
  title: string;
  description: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <DialogHeader>
      <DialogTitle className="flex items-center gap-2">
        {icon}
        {title}
      </DialogTitle>
      <DialogDescription>{description}</DialogDescription>
    </DialogHeader>
  );
}

/** Masks typed text with CSS instead of `type="password"` where the browser can. */
const CSS_MASK =
  typeof CSS !== "undefined" && CSS.supports("-webkit-text-security", "disc");

/**
 * Master password field (D72) that browsers and password managers leave
 * alone: not a password input (no save or fill prompt), no autocomplete,
 * spell check or autocorrect (Chrome's enhanced spell check would send it to
 * Google). Falls back to `type="password"` where CSS masking is missing.
 */
export function SecretInput({
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "type" | "autoComplete">) {
  return (
    <Input
      {...props}
      type={CSS_MASK ? "text" : "password"}
      autoComplete="off"
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      data-1p-ignore
      data-lpignore="true"
      data-bwignore
      data-form-type="other"
      className={cn(CSS_MASK && "[-webkit-text-security:disc]", className)}
    />
  );
}

/** Runs a slow key operation, showing busy and its error. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      if (!(caught instanceof WrongKeyError)) {
        console.error("Secret pages action failed", caught);
      }
      setError(
        caught instanceof Error ? caught.message : "Something went wrong.",
      );
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/** An error under a form; `shakeForm` shakes the form once per error, e.g. a wrong password (D84). */
function ErrorText({
  error,
  shakeForm = false,
}: {
  error: string | null;
  shakeForm?: boolean;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error && shakeForm) shake(ref.current?.closest("form"));
  }, [error, shakeForm]);
  if (!error) return null;
  return (
    <p ref={ref} role="alert" className="text-xs text-destructive">
      {error}
    </p>
  );
}

/** Problem with a new password and its confirmation, or null when fine. */
function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters; a long phrase is best.`;
  }
  if (password !== confirm) return "The passwords do not match.";
  return null;
}

function NewPasswordFields({
  password,
  confirm,
  onPassword,
  onConfirm,
  label = "Master password",
}: {
  password: string;
  confirm: string;
  onPassword: (value: string) => void;
  onConfirm: (value: string) => void;
  label?: string;
}) {
  return (
    <div className="grid gap-2">
      <SecretInput
        placeholder={label}
        aria-label={label}
        value={password}
        onChange={(event) => onPassword(event.target.value)}
      />
      <SecretInput
        placeholder="Type it again"
        aria-label="Type the password again"
        value={confirm}
        onChange={(event) => onConfirm(event.target.value)}
      />
    </div>
  );
}

function SetupForm({ onCreated }: { onCreated: (key: string) => void }) {
  const uid = useUid();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [understood, setUnderstood] = useState(false);
  const { busy, error, run } = useAction();
  const problem = passwordProblem(password, confirm);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (problem || !understood) return;
    void run(async () => onCreated(await createVault(uid, password)));
  };

  return (
    <form className="grid gap-4" onSubmit={submit}>
      <Header
        title="Set up Secret pages"
        description="Secret pages are encrypted in this browser before they are saved. The server and Google keep only scrambled text."
      />
      <Warning>
        If you forget the master password and lose the recovery key, your Secret
        pages cannot be opened by anyone, including you.
      </Warning>
      <NewPasswordFields
        password={password}
        confirm={confirm}
        onPassword={setPassword}
        onConfirm={setConfirm}
      />
      {password !== "" && confirm !== "" && problem && (
        <ErrorText error={problem} />
      )}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={understood}
          onChange={(event) => setUnderstood(event.target.checked)}
        />
        I understand the password cannot be reset without the recovery key.
      </label>
      <ErrorText error={error} shakeForm />
      <DialogFooter>
        <Button type="submit" disabled={busy || !!problem || !understood}>
          {busy && <Spinner label="Setting up…" />} Set up
        </Button>
      </DialogFooter>
    </form>
  );
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 rounded-lg bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

function RecoveryKeyScreen({
  recoveryKey,
  onDone,
}: {
  recoveryKey: string;
  onDone: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  return (
    <>
      <Header
        title="Your recovery key"
        description="It opens Secret pages if you forget the master password. It is shown only now."
      />
      <code className="rounded-lg bg-muted p-3 text-center font-mono text-sm break-all select-all">
        {recoveryKey}
      </code>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          onClick={() => {
            void navigator.clipboard
              .writeText(recoveryKey)
              .then(() => setCopied(true))
              .catch((error) => console.error("Copy failed", error));
          }}
        >
          <Copy /> {copied ? "Copied" : "Copy"}
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            downloadFile(
              "minotely-recovery-key.txt",
              `Minotely recovery key for Secret pages\n\n${recoveryKey}\n\nKeep it somewhere safe and offline. Anyone with it and your Google account can open your Secret pages.\n`,
              "text/plain",
            )
          }
        >
          <Download /> Download
        </Button>
      </div>
      <Warning>
        Keep it in a password manager or on paper, not in a Minotely note.
      </Warning>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={saved}
          onChange={(event) => setSaved(event.target.checked)}
        />
        I have saved my recovery key.
      </label>
      <DialogFooter>
        <Button disabled={!saved} onClick={onDone}>
          Done
        </Button>
      </DialogFooter>
    </>
  );
}

/** Master password field; also used where a locked Secret page asks for it. */
export function UnlockForm({
  vault,
  onUnlocked,
}: {
  vault: Vault;
  onUnlocked: () => void;
}) {
  const uid = useUid();
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction();

  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!password) return;
        void run(async () => {
          await unlockVault(uid, vault, password);
          onUnlocked();
        });
      }}
    >
      <SecretInput
        autoFocus
        placeholder="Master password"
        aria-label="Master password"
        aria-invalid={error !== null}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <ErrorText error={error} shakeForm />
      <Button type="submit" disabled={busy || !password}>
        {busy && <Spinner label="Unlocking…" />} Unlock
      </Button>
    </form>
  );
}

function ForgotForm({
  vault,
  onBack,
  onDone,
}: {
  vault: Vault;
  onBack: () => void;
  onDone: () => void;
}) {
  const uid = useUid();
  const [recoveryKey, setRecoveryKey] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const { busy, error, run } = useAction();
  const problem = passwordProblem(password, confirm);

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (problem || !recoveryKey.trim()) return;
        void run(async () => {
          await resetPasswordWithRecovery(uid, vault, recoveryKey, password);
          onDone();
        });
      }}
    >
      <Header
        title="Use the recovery key"
        description="Enter the recovery key and choose a new master password. Your Secret pages stay as they are."
      />
      <Input
        autoFocus
        spellCheck={false}
        autoComplete="off"
        placeholder="XXXX-XXXX-…"
        aria-label="Recovery key"
        className="font-mono"
        value={recoveryKey}
        onChange={(event) => setRecoveryKey(event.target.value)}
      />
      <NewPasswordFields
        password={password}
        confirm={confirm}
        onPassword={setPassword}
        onConfirm={setConfirm}
        label="New master password"
      />
      {password !== "" && confirm !== "" && problem && (
        <ErrorText error={problem} />
      )}
      <ErrorText error={error} shakeForm />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button
          type="submit"
          disabled={busy || !!problem || !recoveryKey.trim()}
        >
          {busy && <Spinner label="Saving…" />} Set new password
        </Button>
      </DialogFooter>
    </form>
  );
}

function ChangePasswordForm({
  vault,
  onBack,
}: {
  vault: Vault;
  onBack: () => void;
}) {
  const uid = useUid();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const { busy, error, run } = useAction();
  const problem = passwordProblem(password, confirm);

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (problem || !current) return;
        void run(async () => {
          await changePassword(uid, vault, current, password);
          onBack();
        });
      }}
    >
      <Header
        title="Change master password"
        description="Secret pages stay as they are; other devices use the new password next time they unlock. The recovery key still works."
      />
      <SecretInput
        autoFocus
        placeholder="Current master password"
        aria-label="Current master password"
        value={current}
        onChange={(event) => setCurrent(event.target.value)}
      />
      <NewPasswordFields
        password={password}
        confirm={confirm}
        onPassword={setPassword}
        onConfirm={setConfirm}
        label="New master password"
      />
      {password !== "" && confirm !== "" && problem && (
        <ErrorText error={problem} />
      )}
      <ErrorText error={error} shakeForm />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" disabled={busy || !!problem || !current}>
          {busy && <Spinner label="Saving…" />} Change password
        </Button>
      </DialogFooter>
    </form>
  );
}

function NewRecoveryForm({
  vault,
  onBack,
  onCreated,
}: {
  vault: Vault;
  onBack: () => void;
  onCreated: (key: string) => void;
}) {
  const uid = useUid();
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction();

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!password) return;
        void run(async () =>
          onCreated(await newRecoveryKey(uid, vault, password)),
        );
      }}
    >
      <Header
        title="Make a new recovery key"
        description="The old recovery key stops working. Enter the master password to continue."
      />
      <SecretInput
        autoFocus
        placeholder="Master password"
        aria-label="Master password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <ErrorText error={error} shakeForm />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" disabled={busy || !password}>
          {busy && <Spinner label="Making…" />} Make new key
        </Button>
      </DialogFooter>
    </form>
  );
}
