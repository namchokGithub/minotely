import { isExpressive } from "@/lib/motion";

/** Window event the Guide button listens to for a mascot reaction (D130). */
export const MASCOT_CHEER_EVENT = "minotely:mascot-cheer";

/** A small hop of the Guide mascot for a happy moment (a new page, an unlock); Expressive only. */
export function cheerMascot() {
  if (isExpressive()) window.dispatchEvent(new Event(MASCOT_CHEER_EVENT));
}
