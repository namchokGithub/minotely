import { useState } from "react";

const HIDDEN_KEY = "minotely:mermaid-code-hidden";
const HIDDEN_MAX = 300;

function readHidden(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]");
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * Hide code under a diagram: a view state on this device, by block id, like
 * folds (D97). Never part of the note, so toggling it saves nothing.
 */
export function useDiagramCodeHidden(
  blockId: string | null,
): [boolean, () => void] {
  const [hidden, setHidden] = useState(
    () => blockId !== null && readHidden().includes(blockId),
  );
  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    if (!blockId) return;
    const others = readHidden().filter((id) => id !== blockId);
    const list = next ? [...others, blockId].slice(-HIDDEN_MAX) : others;
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(list));
    } catch {
      // Storage full or blocked: the choice lasts until reload.
    }
  };
  return [hidden, toggle];
}
