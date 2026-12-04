import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isSecretClosed } from "./api";
import type { Note } from "./types";

const dateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Details from a note's ⋯ or right-click menu: created, last updated, size of
 * its stored content (UTF-8) and characters of its text.
 */
export function NoteDetailsDialog({
  note,
  open,
  onOpenChange,
}: {
  note: Note;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const title = note.title.trim() || "Untitled";
  // Secret pages (D72): no text to measure until unlocked.
  const closed = isSecretClosed(note);
  const rows: [string, string][] = [
    ["Created", dateTime.format(note.createdAt)],
    ["Last updated", dateTime.format(note.updatedAt)],
    [
      "Size",
      closed
        ? "Locked"
        : formatSize(new TextEncoder().encode(note.content).length),
    ],
    [
      "Characters",
      closed
        ? "Locked"
        : [...note.plainText.replace(/\s/g, "")].length.toLocaleString() +
          ` (${[...note.plainText].length.toLocaleString()} with spaces)`,
    ],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="truncate">
            {note.icon && <span aria-hidden="true">{note.icon} </span>}
            {title}
          </DialogTitle>
          <DialogDescription>Page details</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
