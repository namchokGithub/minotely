import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { ImageFrame } from "@/features/notes/note-background";

const clamp = (value: number, min: number, max: number) =>
  Math.round(Math.min(max, Math.max(min, value)));

/**
 * Pointer and arrow-key handlers that move a frame (D83): dragging the image
 * right shows more of its left side. Spread them on the element over the image.
 */
export function useFrameDrag(
  frame: ImageFrame,
  onChange: (frame: ImageFrame) => void,
) {
  const start = useRef<{
    pointerX: number;
    pointerY: number;
    frame: ImageFrame;
    width: number;
    height: number;
  } | null>(null);

  const move = (dx: number, dy: number, from: ImageFrame) =>
    onChange({
      ...from,
      x: clamp(from.x - dx, 0, 100),
      y: clamp(from.y - dy, 0, 100),
    });

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const box = event.currentTarget.getBoundingClientRect();
      start.current = {
        pointerX: event.clientX,
        pointerY: event.clientY,
        frame,
        width: Math.max(box.width, 1),
        height: Math.max(box.height, 1),
      };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s) return;
      const scale = s.frame.zoom / 100;
      move(
        ((event.clientX - s.pointerX) / s.width) * (100 / scale),
        ((event.clientY - s.pointerY) / s.height) * (100 / scale),
        s.frame,
      );
    },
    onPointerUp: () => {
      start.current = null;
    },
    onPointerCancel: () => {
      start.current = null;
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const step = event.shiftKey ? 10 : 2;
      const delta = {
        ArrowLeft: [step, 0],
        ArrowRight: [-step, 0],
        ArrowUp: [0, step],
        ArrowDown: [0, -step],
      }[event.key];
      if (!delta) return;
      event.preventDefault();
      move(delta[0], delta[1], frame);
    },
  };
}
