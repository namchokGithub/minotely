import {
  BookOpen,
  CalendarRange,
  Code2,
  PenLine,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ViewMode } from "./view-mode";

const MODES: { mode: ViewMode; label: string; icon: LucideIcon }[] = [
  { mode: "reading", label: "Reading", icon: BookOpen },
  { mode: "editor", label: "Editor", icon: PenLine },
  { mode: "source", label: "Source", icon: Code2 },
  { mode: "timeline", label: "Timeline", icon: CalendarRange },
];

/** Reading / Editor / Source / Timeline (D116, D128), in the page stats bar. */
export function ViewModeSwitch({
  value,
  onChange,
}: {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="View mode"
      className="ml-auto flex shrink-0 items-center gap-0.5 rounded-md bg-muted/60 p-0.5"
    >
      {MODES.map(({ mode, label, icon: Icon }) => {
        const active = value === mode;
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => onChange(mode)}
            className={cn(
              "inline-flex h-5 items-center gap-1 rounded px-1.5 text-[11px] transition-colors duration-(--motion-fast) focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
              active
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3" aria-hidden />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
