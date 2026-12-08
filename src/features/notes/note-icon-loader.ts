import { useEffect, useState } from "react";

type IconSet = typeof import("./note-icon-set");

let loaded: IconSet | null = null;
let loading: Promise<IconSet> | null = null;

/** Loads the Lucide note icons once (D87); the chunk is shared by every caller. */
export function loadNoteIconSet(): Promise<IconSet> {
  loading ??= import("./note-icon-set").then((set) => (loaded = set));
  return loading;
}

/** The icon set, loaded on first use; null until it is ready. */
export function useNoteIconSet(enabled = true): IconSet | null {
  const [set, setSet] = useState<IconSet | null>(loaded);
  useEffect(() => {
    if (!enabled || set) return;
    let active = true;
    loadNoteIconSet()
      .then((next) => {
        if (active) setSet(next);
      })
      .catch((error: unknown) =>
        console.error("Loading note icons failed", error),
      );
    return () => {
      active = false;
    };
  }, [enabled, set]);
  return set;
}
