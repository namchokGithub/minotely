import { useSyncExternalStore } from "react";

/**
 * The unlocked data key (D72), in this tab's memory only: never stored, so a
 * reload, a closed tab or signing out locks it. It also locks after
 * IDLE_LOCK_MS without a key press, click, tap or scroll.
 */
export const IDLE_LOCK_MS = 15 * 60 * 1000;
const CHECK_EVERY_MS = 30 * 1000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"];

type Session = { uid: string; key: CryptoKey } | null;

let session: Session = null;
let lastActive = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();
const beforeLockListeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

function onActivity() {
  if (!session) return;
  // Coming back after the idle time (a sleeping laptop): lock first.
  if (Date.now() - lastActive > IDLE_LOCK_MS) lockVault();
  else lastActive = Date.now();
}

function checkIdle() {
  if (session && Date.now() - lastActive > IDLE_LOCK_MS) lockVault();
}

export function unlockSession(uid: string, key: CryptoKey) {
  session = { uid, key };
  lastActive = Date.now();
  if (timer === undefined) {
    timer = setInterval(checkIdle, CHECK_EVERY_MS);
    for (const type of ACTIVITY_EVENTS) {
      window.addEventListener(type, onActivity, {
        capture: true,
        passive: true,
      });
    }
  }
  notify();
}

export function lockVault() {
  if (session) {
    // Let open editors start flushing pending Secret page edits while the key is still valid.
    for (const listener of beforeLockListeners) {
      try {
        listener();
      } catch (error) {
        console.error("Before-lock flush failed", error);
      }
    }
  }
  session = null;
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
    for (const type of ACTIVITY_EVENTS) {
      window.removeEventListener(type, onActivity, { capture: true });
    }
  }
  notify();
}

/** Called synchronously right before `lockVault` clears the data key. */
export function onBeforeVaultLock(listener: () => void) {
  beforeLockListeners.add(listener);
  return () => beforeLockListeners.delete(listener);
}

/** Called on every unlock and lock. */
export function subscribeVault(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isVaultUnlocked = () => session !== null;

/** The data key while unlocked for `uid`; null when locked (or unlocked by another account). */
export function getVaultKey(uid: string): CryptoKey | null {
  return session?.uid === uid ? session.key : null;
}

export function useVaultKey(uid: string): CryptoKey | null {
  return useSyncExternalStore(subscribeVault, () => getVaultKey(uid));
}
