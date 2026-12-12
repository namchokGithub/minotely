import { useId, useState } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { reportWriteError } from "@/lib/firestore-error";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import { updateSettings, useSettings } from "@/features/settings/api";
import {
  customStatusKey,
  makeCustomStatusId,
  MAX_CUSTOM_STATUSES,
  MAX_STATUS_DESCRIPTION,
  MAX_STATUS_LABEL,
  STATUS_GROUPS,
  STATUS_TONE_DOTS,
  STATUS_TONE_KEYS,
  STATUS_TONES,
  type CustomStatus,
  type NoteStatus,
  type StatusGroup,
  type StatusTone,
} from "@/features/notes/note-properties";
import { StatusChip } from "@/features/notes/status-chip";

type CustomStatusDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the new status key when a custom status is created. */
  onCreated?: (status: NoteStatus) => void;
};

/**
 * Manage account-wide custom page statuses (D92): create, edit, and delete up
 * to 20 statuses in `users/{uid}/preferences/settings`, synced across devices.
 */
export function CustomStatusDialog({
  open,
  onOpenChange,
  onCreated,
}: CustomStatusDialogProps) {
  const uid = useUid();
  const { customStatuses } = useSettings();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [group, setGroup] = useState<StatusGroup>("in-progress");
  const [tone, setTone] = useState<StatusTone>("blue");
  const [description, setDescription] = useState("");
  const idPrefix = useId();

  const resetForm = () => {
    setEditingId(null);
    setLabel("");
    setGroup("in-progress");
    setTone("blue");
    setDescription("");
  };

  const startEdit = (item: CustomStatus) => {
    setEditingId(item.id);
    setLabel(item.label);
    setGroup(item.group);
    setTone(item.tone);
    setDescription(item.description ?? "");
  };

  const trimmedLabel = label.trim().slice(0, MAX_STATUS_LABEL);
  const trimmedDesc = description.trim().slice(0, MAX_STATUS_DESCRIPTION);
  const atLimit = !editingId && customStatuses.length >= MAX_CUSTOM_STATUSES;

  const save = (next: CustomStatus[]) =>
    updateSettings(uid, { customStatuses: next }).catch((error: unknown) =>
      reportWriteError("Save custom statuses", error),
    );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!trimmedLabel || atLimit) return;
    if (editingId) {
      const next = customStatuses.map((item) =>
        item.id === editingId
          ? {
              id: item.id,
              label: trimmedLabel,
              group,
              tone,
              ...(trimmedDesc ? { description: trimmedDesc } : {}),
            }
          : item,
      );
      void save(next);
      resetForm();
      return;
    }
    const id = makeCustomStatusId(trimmedLabel, customStatuses);
    const created: CustomStatus = {
      id,
      label: trimmedLabel,
      group,
      tone,
      ...(trimmedDesc ? { description: trimmedDesc } : {}),
    };
    void save([...customStatuses, created]);
    onCreated?.(customStatusKey(id));
    resetForm();
  };

  const handleDelete = (id: string) => {
    if (editingId === id) resetForm();
    void save(customStatuses.filter((item) => item.id !== id));
  };

  const previewItem: CustomStatus = {
    id: editingId ?? "preview",
    label: trimmedLabel || "Status preview",
    group,
    tone,
    ...(trimmedDesc ? { description: trimmedDesc } : {}),
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetForm();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Custom statuses</DialogTitle>
          <DialogDescription>
            Synced across your devices ({customStatuses.length}/
            {MAX_CUSTOM_STATUSES}).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-label`}
              className="text-xs font-medium text-muted-foreground"
            >
              {editingId ? "Edit status" : "New status"}
            </label>
            <StatusChip
              status={customStatusKey(previewItem.id)}
              customStatuses={[previewItem]}
            />
          </div>

          <Input
            id={`${idPrefix}-label`}
            value={label}
            maxLength={MAX_STATUS_LABEL}
            placeholder="e.g. Waiting QA, Published"
            onChange={(event) => setLabel(event.target.value)}
            disabled={atLimit}
          />

          <div className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Group
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
              {STATUS_GROUPS.map((g) => (
                <Button
                  key={g.key}
                  type="button"
                  size="xs"
                  variant={group === g.key ? "secondary" : "ghost"}
                  className={group === g.key ? "bg-background shadow-xs" : ""}
                  onClick={() => setGroup(g.key)}
                  disabled={atLimit}
                >
                  {g.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Color
            </span>
            <div className="flex flex-wrap gap-1.5">
              {STATUS_TONE_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={key}
                  aria-pressed={tone === key}
                  disabled={atLimit}
                  onClick={() => setTone(key)}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-md border transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    STATUS_TONES[key],
                    tone === key
                      ? "scale-105 border-foreground/40"
                      : "border-transparent hover:border-border",
                  )}
                >
                  {tone === key ? (
                    <Check className="size-3.5" />
                  ) : (
                    <span
                      className={cn(
                        "size-2.5 rounded-full",
                        STATUS_TONE_DOTS[key],
                      )}
                    />
                  )}
                </button>
              ))}
            </div>
          </div>

          <Input
            value={description}
            maxLength={MAX_STATUS_DESCRIPTION}
            placeholder="Description (optional)"
            aria-label="Description"
            onChange={(event) => setDescription(event.target.value)}
            disabled={atLimit}
          />

          <div className="flex justify-end gap-2">
            {editingId && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetForm}
              >
                Cancel
              </Button>
            )}
            <Button type="submit" size="sm" disabled={!trimmedLabel || atLimit}>
              {editingId ? (
                "Save changes"
              ) : (
                <>
                  <Plus /> Add status
                </>
              )}
            </Button>
          </div>
        </form>

        {customStatuses.length > 0 && (
          <div className="border-t pt-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Your custom statuses
            </p>
            <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
              {customStatuses.map((item) => {
                const groupLabel =
                  STATUS_GROUPS.find((g) => g.key === item.group)?.label ?? "";
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-md px-1.5 py-1 hover:bg-muted/60"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusChip status={customStatusKey(item.id)} size="sm" />
                      <span className="truncate text-xs text-muted-foreground">
                        {groupLabel}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Edit ${item.label}`}
                        onClick={() => startEdit(item)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Delete ${item.label}`}
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleDelete(item.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
