import { lazy, Suspense } from "react";
import { closeBackupDialog, useBackupDialogMode } from "./backup-request";

const ExportBackupDialog = lazy(() =>
  import("./export-backup-dialog").then((m) => ({
    default: m.ExportBackupDialog,
  })),
);

const RestoreBackupDialog = lazy(() =>
  import("./restore-backup-dialog").then((m) => ({
    default: m.RestoreBackupDialog,
  })),
);

/** Mounted once in AppLayout so DataMenu and mobile Settings can open Export/Restore. */
export function BackupDialogHost() {
  const mode = useBackupDialogMode();
  if (!mode) return null;
  return (
    <Suspense fallback={null}>
      {mode === "export" ? (
        <ExportBackupDialog
          open
          onOpenChange={(next) => {
            if (!next) closeBackupDialog();
          }}
        />
      ) : (
        <RestoreBackupDialog
          open
          onOpenChange={(next) => {
            if (!next) closeBackupDialog();
          }}
        />
      )}
    </Suspense>
  );
}
