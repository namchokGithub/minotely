import { lazy, Suspense } from "react";
import { Spinner } from "@/components/spinner";

const SharedNotePage = lazy(() => import("./shared-note-page"));

/** Route wrapper so the public viewer stays lazy and isolated from private app bundles (D98). */
export function SharedNoteRoute() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-background text-muted-foreground">
          <Spinner className="size-5" />
        </div>
      }
    >
      <SharedNotePage />
    </Suspense>
  );
}
