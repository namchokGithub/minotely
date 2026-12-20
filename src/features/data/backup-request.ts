import { useSyncExternalStore } from "react";

export type BackupDialogMode = "export" | "restore" | null;

/** Opens Export Backup or Selective Restore from DataMenu or mobile Settings. */
let mode: BackupDialogMode = null;
const listeners = new Set<() => void>();

function set(next: BackupDialogMode) {
  if (mode === next) return;
  mode = next;
  listeners.forEach((notify) => notify());
}

export const openExportBackup = () => set("export");
export const openRestoreBackup = () => set("restore");
export const closeBackupDialog = () => set(null);

export const useBackupDialogMode = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => mode,
  );
