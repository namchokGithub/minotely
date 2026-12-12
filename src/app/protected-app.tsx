import { lazy, Suspense, useEffect } from "react";
import { Spinner } from "@/components/spinner";
import { RequireAuth } from "@/features/auth/require-auth";

const loadAppLayout = () =>
  import("./app-layout").then((m) => ({ default: m.AppLayout }));

// The signed-in app (Firestore, editor) loads after sign-in, not on the login screen.
const AppLayout = lazy(loadAppLayout);

export function ProtectedApp() {
  // Start downloading AppLayout in parallel with Firebase Auth's session check
  // so slow networks avoid a serial Auth -> AppLayout waterfall. `/login` never
  // mounts ProtectedApp, so the sign-in screen stays small (D18).
  // On a note's address the editor is needed next: start it too, instead of
  // waiting for AppLayout to load and then ask for it.
  useEffect(() => {
    void loadAppLayout();
    if (/^\/books\/[^/]+\/notes\/[^/]+/.test(window.location.pathname)) {
      void import("@/features/editor/editor-panel");
    }
  }, []);

  return (
    <RequireAuth>
      <Suspense
        fallback={
          <div className="flex h-dvh items-center justify-center text-muted-foreground">
            <Spinner className="size-5" />
          </div>
        }
      >
        <AppLayout />
      </Suspense>
    </RequireAuth>
  );
}
