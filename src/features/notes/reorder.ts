import { arrayMove } from "@dnd-kit/sortable";
import { toast } from "sonner";
import { setNoteOrder } from "./api";
import { pulseNotesLayout } from "./layout-motion";
import { sortNotes } from "./sort";
import { effectiveParentId } from "./tree";
import type { Note } from "./types";

/** New order for an item dropped between two neighbours: one write, no renumbering. */
export function orderBetween(
  previous?: { order: number },
  next?: { order: number },
): number {
  if (previous && next) return (previous.order + next.order) / 2;
  if (previous) return previous.order + 1;
  if (next) return next.order - 1;
  return 0;
}

/**
 * Where `note` goes when dropped on its sibling `target` in Sort: Custom:
 * same book, same parent, both pinned or both not. Null when it cannot.
 * Shared by the Notes column and the page tabs (D127).
 */
export function siblingDrop(note: Note, target: Note, bookNotes: Note[]) {
  if (
    note.id === target.id ||
    note.bookId !== target.bookId ||
    note.isPinned !== target.isPinned
  ) {
    return null;
  }
  const parentId = effectiveParentId(note.id, bookNotes);
  if (effectiveParentId(target.id, bookNotes) !== parentId) return null;
  const siblings = sortNotes(
    bookNotes.filter(
      (n) =>
        n.isPinned === note.isPinned &&
        effectiveParentId(n.id, bookNotes) === parentId,
    ),
    "custom",
  );
  const oldIndex = siblings.findIndex((n) => n.id === note.id);
  const newIndex = siblings.findIndex((n) => n.id === target.id);
  if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return null;
  const reordered = arrayMove(siblings, oldIndex, newIndex);
  return {
    order: orderBetween(reordered[newIndex - 1], reordered[newIndex + 1]),
    position: newIndex + 1,
  };
}

function failed(message: string) {
  return (error: unknown) => {
    console.error(message, error);
    toast.error(message, {
      description: error instanceof Error ? error.message : undefined,
    });
  };
}

/** Saves the new place with an Undo toast. */
export function placeNote(
  uid: string,
  note: Note,
  drop: { order: number; position: number },
) {
  const title = note.title.trim() || "Untitled";
  const prevOrder = note.order;
  pulseNotesLayout();
  setNoteOrder(uid, note.id, drop.order)
    .then(() =>
      toast.success(`Moved “${title}” to position ${drop.position}`, {
        action: {
          label: "Undo",
          onClick: () => {
            pulseNotesLayout();
            setNoteOrder(uid, note.id, prevOrder).catch(failed("Undo reorder"));
          },
        },
      }),
    )
    .catch(failed(`Could not move “${title}”`));
}
