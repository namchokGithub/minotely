import { useSyncExternalStore } from "react";

/** Opens the Images dialog (D79) from the Data menu or Settings; one host in the app layout. */
let open = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  open = next;
  listeners.forEach((listener) => listener());
}

export const openImages = () => set(true);
export const closeImages = () => set(false);

export const useImagesOpen = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
