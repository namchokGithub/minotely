import { useSyncExternalStore } from "react";

export type MathKind = "inline" | "block";

/** The dialog's answer: new LaTeX, "" to remove the equation, or null when cancelled. */
export type MathRequest = {
  kind: MathKind;
  initial: string;
  /** Editing an existing equation (offers Remove). */
  existing: boolean;
  resolve: (latex: string | null) => void;
};

let current: MathRequest | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Asks for an equation in the app's own dialog (D106). */
export function requestMath(
  kind: MathKind,
  initial: string,
  existing: boolean,
): Promise<string | null> {
  current?.resolve(null);
  return new Promise((resolve) => {
    current = { kind, initial, existing, resolve };
    notify();
  });
}

/** Closes the dialog with the answer. */
export function finishMath(latex: string | null) {
  const request = current;
  current = null;
  notify();
  request?.resolve(latex);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The open request, for the dialog. */
export const useMathRequest = () =>
  useSyncExternalStore(subscribe, () => current);
