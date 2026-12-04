import { useSyncExternalStore } from "react";

/** Opens Suggestion data (D80) from the Data menu or Settings; one host in the app layout. */
let open = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  open = next;
  listeners.forEach((listener) => listener());
}

export const openSuggestionData = () => set(true);
export const closeSuggestionData = () => set(false);

export const useSuggestionDataOpen = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
