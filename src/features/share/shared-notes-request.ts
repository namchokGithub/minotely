import { useSyncExternalStore } from "react";

/** Opens Shared notes management (D96) from the Data menu or Settings; one host in the app layout. */
let open = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (open === next) return;
  open = next;
  listeners.forEach((notify) => notify());
}

export const openSharedNotes = () => set(true);
export const closeSharedNotes = () => set(false);

export const useSharedNotesOpen = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => open,
  );
