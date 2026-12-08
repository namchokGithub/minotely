import { cn } from "@/lib/utils";
import { ICON_COLORS, parseNoteIcon } from "./note-icon";
import { useNoteIconSet } from "./note-icon-loader";

/**
 * A note's icon (D46, D87): the emoji as text, or the Lucide icon in its color,
 * 1em square so it sits in text like an emoji. Renders nothing without an icon.
 */
export function NoteIconView({
  icon,
  className,
}: {
  icon: string;
  className?: string;
}) {
  const parsed = parseNoteIcon(icon);
  const set = useNoteIconSet(parsed?.kind === "lucide");
  if (!parsed) return null;
  if (parsed.kind === "emoji") {
    return (
      <span aria-hidden="true" className={className}>
        {parsed.emoji}
      </span>
    );
  }
  const Icon = set?.NOTE_ICONS[parsed.name];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-[1em] shrink-0 items-center justify-center align-[-0.125em]",
        className,
      )}
    >
      {Icon && (
        <Icon
          className="size-full"
          style={{ color: ICON_COLORS[parsed.color] }}
        />
      )}
    </span>
  );
}
