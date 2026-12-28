import { useRef, useState, type ReactNode } from "react";
import {
  ChevronRight,
  CircleDot,
  Flag,
  Plus,
  SlidersHorizontal,
  Tags,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import { useUiStore } from "@/stores/ui-store";
import { setNoteProperty } from "@/features/notes/api";
import { useSettings } from "@/features/settings/api";
import {
  NOTE_PRIORITIES,
  PRIORITY_INFO,
  STATUS_GROUPS,
  statusesInGroup,
  statusInfoOf,
  type NotePriority,
  type NoteStatus,
} from "@/features/notes/note-properties";
import { PriorityFlag, StatusChip } from "@/features/notes/status-chip";
import type { Note } from "@/features/notes/types";
import { reportWriteError } from "@/lib/firestore-error";
import { CustomStatusDialog } from "./custom-status-dialog";
import { TagEditor } from "./tag-editor";

function logError(error: unknown) {
  reportWriteError("Save page property", error);
}

const summaryChipClass =
  "inline-flex h-8 items-center rounded-md px-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const triggerClass =
  "inline-flex h-7 max-w-full items-center rounded-md px-1 outline-none transition-colors duration-(--motion-fast) hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none";

/**
 * Properties under the note title (D89): Status, Priority and Tags, folding
 * as one (kept on this device), with a divider below. Read-only when locked.
 */
export function NoteProperties({
  note,
  readOnly,
}: {
  note: Note;
  readOnly: boolean;
}) {
  const uid = useUid();
  const { customStatuses } = useSettings();
  const open = useUiStore((state) => state.propertiesExpanded);
  const toggle = useUiStore((state) => state.toggleProperties);
  const [manageOpen, setManageOpen] = useState(false);
  const openManageAfterClose = useRef(false);
  const setStatus = (status: NoteStatus | null) =>
    void setNoteProperty(uid, note.id, { status }).catch(logError);
  const setPriority = (priority: NotePriority | null) =>
    void setNoteProperty(uid, note.id, { priority }).catch(logError);

  return (
    <>
      <div className="note-properties text-sm">
        {/* Folded (D129): set values as inline chips; empty ones wait behind the toggle. */}
        <div className="note-properties-summary -ml-1 flex flex-wrap items-center gap-x-1.5">
          {!open && note.status && (
            <button
              type="button"
              onClick={toggle}
              className={summaryChipClass}
              aria-label={`Status: ${statusInfoOf(note.status, customStatuses).label}, show properties`}
            >
              <StatusChip status={note.status} size="sm" />
            </button>
          )}
          {!open && note.priority && (
            <button
              type="button"
              onClick={toggle}
              className={summaryChipClass}
              aria-label={`Priority: ${PRIORITY_INFO[note.priority].label}, show properties`}
            >
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs">
                <PriorityFlag priority={note.priority} label />
              </span>
            </button>
          )}
          {!open &&
            note.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={toggle}
                className={summaryChipClass}
                aria-label={`Tag ${tag}, show properties`}
              >
                <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-xs text-foreground">
                  #{tag}
                </span>
              </button>
            ))}
          <button
            type="button"
            aria-expanded={open}
            onClick={toggle}
            className="note-properties-toggle flex h-8 items-center gap-1 rounded-md px-1 text-xs text-muted-foreground outline-none transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {open ? (
              <ChevronRight
                aria-hidden
                className="size-3.5 rotate-90 transition-transform duration-(--motion-base) ease-(--ease-spring) motion-reduce:transition-none"
              />
            ) : (
              <Plus aria-hidden className="size-3.5" />
            )}
            {open ? "Hide properties" : "Properties"}
          </button>
        </div>
        {open && (
          <dl className="note-props motion-unfold grid grid-cols-[6.5rem_minmax(0,1fr)] items-center sm:grid-cols-[8rem_minmax(0,1fr)]">
            <Row icon={<CircleDot />} label="Status">
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={triggerClass}
                  disabled={readOnly}
                  aria-label={
                    note.status
                      ? `Status: ${statusInfoOf(note.status, customStatuses).label}, change`
                      : "Set status"
                  }
                >
                  {note.status ? (
                    <StatusChip status={note.status} />
                  ) : (
                    <Empty />
                  )}
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="max-h-96 w-auto min-w-72 overflow-y-auto"
                  onCloseAutoFocus={(event) => {
                    if (!openManageAfterClose.current) return;
                    openManageAfterClose.current = false;
                    event.preventDefault();
                    setManageOpen(true);
                  }}
                >
                  {note.status && (
                    <>
                      <DropdownMenuItem onSelect={() => setStatus(null)}>
                        No status
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  {STATUS_GROUPS.map((group) => (
                    <div key={group.key} role="group" aria-label={group.label}>
                      <DropdownMenuLabel className="text-xs text-muted-foreground">
                        {group.label}
                      </DropdownMenuLabel>
                      {statusesInGroup(group.key, customStatuses).map(
                        (status) => {
                          const info = statusInfoOf(status, customStatuses);
                          return (
                            <DropdownMenuItem
                              key={status}
                              onSelect={() => setStatus(status)}
                              className={cn(
                                "gap-3",
                                status === note.status && "bg-accent/60",
                              )}
                            >
                              <span className="w-32 shrink-0">
                                <StatusChip status={status} />
                              </span>
                              {info.description && (
                                <span className="text-xs text-muted-foreground">
                                  {info.description}
                                </span>
                              )}
                            </DropdownMenuItem>
                          );
                        },
                      )}
                    </div>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      openManageAfterClose.current = true;
                    }}
                  >
                    <SlidersHorizontal /> Manage custom statuses…
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </Row>
            <Row icon={<Flag />} label="Priority">
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={triggerClass}
                  disabled={readOnly}
                  aria-label={
                    note.priority
                      ? `Priority: ${PRIORITY_INFO[note.priority].label}, change`
                      : "Set priority"
                  }
                >
                  {note.priority ? (
                    <span className="rounded-md border px-2 py-0.5">
                      <PriorityFlag priority={note.priority} label />
                    </span>
                  ) : (
                    <Empty />
                  )}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-40">
                  <DropdownMenuItem onSelect={() => setPriority(null)}>
                    No priority
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {NOTE_PRIORITIES.map((priority) => (
                    <DropdownMenuItem
                      key={priority}
                      onSelect={() => setPriority(priority)}
                      className={cn(
                        priority === note.priority && "bg-accent/60",
                      )}
                    >
                      <PriorityFlag priority={priority} label />
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </Row>
            <Row icon={<Tags />} label="Tags">
              <TagEditor note={note} readOnly={readOnly} />
            </Row>
          </dl>
        )}
      </div>
      <hr
        aria-hidden="true"
        className="note-tags-divider my-4 border-border/70"
      />
      <CustomStatusDialog
        open={manageOpen}
        onOpenChange={setManageOpen}
        onCreated={(status) => setStatus(status)}
      />
    </>
  );
}

function Row({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <>
      <dt className="flex min-h-9 items-center gap-2 text-muted-foreground [&_svg]:size-4">
        {icon}
        {label}
      </dt>
      <dd className="flex min-h-9 min-w-0 items-center">{children}</dd>
    </>
  );
}

function Empty() {
  return <span className="text-sm text-muted-foreground/60">Empty</span>;
}
