import { useSyncExternalStore } from "react";

/**
 * Opens the Secret pages dialog (D72) from anywhere: the Data menu, Settings,
 * or a note action that needs Secret pages unlocked first. One dialog is
 * mounted in the app layout (`VaultDialogHost`).
 */
type Request = {
  resolve: (unlocked: boolean) => void;
  /** Opened for an action (Make secret): closes on its own once unlocked. */
  forAction: boolean;
};

let request: Request | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/**
 * Resolves when the dialog closes: true if Secret pages are unlocked then.
 * `forAction`: set up or unlock only, then close and let the action continue.
 */
export function openVault(forAction = false): Promise<boolean> {
  request?.resolve(false);
  return new Promise((resolve) => {
    request = { resolve, forAction };
    notify();
  });
}

export function finishVault(unlocked: boolean) {
  request?.resolve(unlocked);
  request = null;
  notify();
}

/** null when closed; otherwise whether it was opened for an action. */
export function useVaultRequest(): { forAction: boolean } | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => request,
  );
}
