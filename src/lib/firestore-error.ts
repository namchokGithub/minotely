import { toast } from "sonner";

/** True when Firebase rejected an operation due to Firestore Security Rules. */
export function isPermissionDenied(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  return code === "permission-denied" || code.endsWith("/permission-denied");
}

/**
 * Logs a Firestore write error and notifies the user with a toast. For
 * `permission-denied`, points directly to deploying `firestore.rules` and
 * reuses one toast id so retries or rapid actions never stack.
 */
export function reportWriteError(action: string, error: unknown) {
  console.error(`${action} failed`, error);
  if (isPermissionDenied(error)) {
    toast.error(
      `${action} was rejected by Firestore Security Rules. Deploy firestore.rules (firebase deploy --only firestore:rules) and try again.`,
      { id: "firestore-permission-denied", duration: 6000 },
    );
    return;
  }
  toast.error(`Could not ${action.toLowerCase()}. Please try again.`);
}
