import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FirebaseError } from "firebase/app";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase";
import { clearAllLocalEdits } from "@/features/notes/local-edits";
import { clearNoteActivity } from "@/features/notes/note-activity";
import { clearImageCache } from "@/lib/image-cache-sw";
import { lockVault } from "@/features/vault/vault-session";
import { useUiStore } from "@/stores/ui-store";
import { AuthContext, type AuthStatus } from "./auth-context";

const IGNORED_POPUP_ERRORS = new Set([
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
]);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastUid = useRef<string | null>(null);

  const clearAccountSession = useCallback(() => {
    lockVault();
    clearImageCache();
    if (lastUid.current) clearNoteActivity(lastUid.current);
    clearAllLocalEdits();
    queryClient.clear();
    useUiStore.getState().clearAccountUi();
  }, [queryClient]);

  useEffect(() => {
    return onAuthStateChanged(auth, (next) => {
      const nextUid = next?.uid ?? null;
      if (lastUid.current !== null && lastUid.current !== nextUid) {
        clearAccountSession();
      }
      lastUid.current = nextUid;
      setUser(next);
      setStatus(next ? "signed-in" : "signed-out");
    });
  }, [clearAccountSession]);

  const signIn = useCallback(async () => {
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      if (err instanceof FirebaseError && IGNORED_POPUP_ERRORS.has(err.code)) {
        return;
      }
      setError("Sign-in failed. Please try again.");
    }
  }, []);

  const signOut = useCallback(async () => {
    // Secret pages, cached queries, local edits and account UI IDs clear on sign-out.
    clearAccountSession();
    lastUid.current = null;
    await firebaseSignOut(auth);
  }, [clearAccountSession]);

  const value = useMemo(
    () => ({ status, user, error, signIn, signOut }),
    [status, user, error, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
