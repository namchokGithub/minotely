/**
 * Guards buttons that write to Firestore against rapid repeat clicks (D57).
 * Each action key remembers when it last ran in this tab.
 */
const lastRun = new Map<string, number>();

/** Milliseconds between two creates of a note, sub-page or Page line. */
export const CREATE_GAP_MS = 1000;
/** Milliseconds between two Pin or Move up/down clicks. */
export const TOGGLE_GAP_MS = 300;

/**
 * True when `key` has not run in the last `gapMs`, and records this run.
 * False means: skip the action, it ran too recently.
 */
export function allowAction(key: string, gapMs: number): boolean {
  const now = Date.now();
  const last = lastRun.get(key);
  if (last !== undefined && now - last < gapMs) return false;
  lastRun.set(key, now);
  return true;
}
