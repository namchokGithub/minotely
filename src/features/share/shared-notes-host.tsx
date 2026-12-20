import { lazy, Suspense } from "react";
import { closeSharedNotes, useSharedNotesOpen } from "./shared-notes-request";

const SharedNotesDialog = lazy(() =>
  import("./shared-notes-dialog").then((m) => ({
    default: m.SharedNotesDialog,
  })),
);

/** Mounted once in AppLayout so Data menu and Settings can open Shared notes. */
export function SharedNotesDialogHost() {
  const open = useSharedNotesOpen();
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <SharedNotesDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) closeSharedNotes();
        }}
      />
    </Suspense>
  );
}
