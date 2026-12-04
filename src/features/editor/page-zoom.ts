/**
 * Page zoom (D81): the whole page (text, images, tables, paper lines) shown
 * larger or smaller with CSS `zoom`, this device only. Not on phones, which
 * have pinch zoom. Browser zoom (Ctrl/⌘ +/−) still works on top of it.
 */
export const ZOOM_LEVELS = [50, 75, 90, 100, 110, 125, 150, 200] as const;

export const DEFAULT_ZOOM = 100;

/** A stored or picked value as a level; anything else reads as 100%. */
export function toZoom(value: unknown): number {
  return ZOOM_LEVELS.find((level) => level === value) ?? DEFAULT_ZOOM;
}

export function nextZoom(current: number, step: 1 | -1): number {
  const at = ZOOM_LEVELS.indexOf(
    toZoom(current) as (typeof ZOOM_LEVELS)[number],
  );
  return ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, Math.max(0, at + step))];
}

/**
 * The CSS zoom of `element`, to turn screen distances (getBoundingClientRect)
 * into distances inside it for absolutely placed children.
 */
export function cssZoom(element: Element): number {
  const current = (element as Element & { currentCSSZoom?: number })
    .currentCSSZoom;
  if (typeof current === "number" && current > 0) return current;
  const computed = Number.parseFloat(getComputedStyle(element).zoom);
  return computed > 0 ? computed : 1;
}
