import {
  Archive,
  Calendar,
  CircleAlert,
  CircleCheck,
  CirclePause,
  Eye,
  FileText,
  Flag,
  Loader,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/features/settings/api";
import {
  isBuiltInStatus,
  PRIORITY_INFO,
  statusInfoOf,
  type BuiltInStatus,
  type CustomStatus,
  type NotePriority,
  type NoteStatus,
} from "./note-properties";

const STATUS_ICONS: Record<BuiltInStatus, LucideIcon | "dot"> = {
  draft: FileText,
  planned: Calendar,
  todo: "dot",
  "in-progress": Loader,
  researching: Search,
  "in-review": Eye,
  "on-hold": CirclePause,
  blocked: CircleAlert,
  completed: CircleCheck,
  verified: ShieldCheck,
  archived: Archive,
};

/** A page status (D89, D92): its icon (or dot for custom statuses) and label on a tinted chip. */
export function StatusChip({
  status,
  size = "md",
  className,
  customStatuses: customProp,
}: {
  status: NoteStatus;
  /** `sm` for the Notes list, `md` in the note's Properties. */
  size?: "sm" | "md";
  className?: string;
  /** Optional override (e.g. live preview while editing a custom status). */
  customStatuses?: CustomStatus[];
}) {
  const { customStatuses: stored } = useSettings();
  const customStatuses = customProp ?? stored;
  const info = statusInfoOf(status, customStatuses);
  const Icon = isBuiltInStatus(status) ? STATUS_ICONS[status] : "dot";
  return (
    <span
      className={cn(
        "inline-flex max-w-full shrink-0 items-center gap-1 rounded-md font-medium whitespace-nowrap",
        size === "sm" ? "px-1.5 py-px text-[0.6875rem]" : "px-2 py-0.5 text-sm",
        info.tone,
        className,
      )}
    >
      {Icon === "dot" ? (
        <span
          aria-hidden
          className={cn(
            "shrink-0 rounded-full bg-current opacity-80",
            size === "sm" ? "size-2" : "size-2.5",
          )}
        />
      ) : (
        <Icon
          aria-hidden
          className={cn("shrink-0", size === "sm" ? "size-3" : "size-3.5")}
        />
      )}
      <span className="truncate">{info.label}</span>
    </span>
  );
}

/** A priority (D89): a flag in its color, with or without the label. */
export function PriorityFlag({
  priority,
  label = false,
  className,
}: {
  priority: NotePriority;
  label?: boolean;
  className?: string;
}) {
  const info = PRIORITY_INFO[priority];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1",
        info.tone,
        className,
      )}
      aria-label={label ? undefined : `${info.label} priority`}
      role={label ? undefined : "img"}
    >
      <Flag
        aria-hidden
        className={cn(
          "size-3 shrink-0",
          priority === "urgent" && "fill-current",
        )}
      />
      {label && <span>{info.label}</span>}
    </span>
  );
}
