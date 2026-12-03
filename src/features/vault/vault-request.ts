import { useSyncExternalStore } from "react";

/**
 * Opens the Secret pages dialog (D72) from anywhere: the Data menu, Settings,
 * or a note action that needs Secret pages unlocked first. One dialog is
 * mounted in the app layout (`VaultDialogHost`).
 */
type Request = { resolve: (unlocked: boolean) => void };

let request: Request | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Resolves when the dialog closes: true if Secret pages are unlocked then. */
export function openVault(): Promise<boolean> {
  request?.resolve(false);
  return new Promise((resolve) => {
    request = { resolve };
    notify();
  });
}

export function finishVault(unlocked: boolean) {
  request?.resolve(unlocked);
  request = null;
  notify();
}

export function useVaultRequestOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => request !== null,
  );
}
