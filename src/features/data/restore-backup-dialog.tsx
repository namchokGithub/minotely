import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  DatabaseBackup,
  FileJson,
  FileText,
  Lock,
  Minus,
  Trash2,
  Upload,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUid } from "@/features/auth/auth-context";
import { useBooks } from "@/features/books/api";
import { effectiveParentId, type TreeLink } from "@/features/notes/tree";
import { cn } from "@/lib/utils";
import {
  backupNoteKeys,
  parseBackup,
  restoreBackup,
  type BackupBook,
  type BackupNote,
  type ParsedBackup,
  type RestoreConflictMode,
  type RestoreDestination,
  type RestoreProgress,
  type RestoreResult,
} from "./backup";

type TreeRow = {
  key: string;
  note: BackupNote;
  depth: number;
  descendantKeys: string[];
};

type BookGroup = {
  id: string;
  name: string;
  missing: boolean;
  book?: BackupBook;
  rows: TreeRow[];
};

/** Builds Book -> Note -> Sub-page hierarchy for the selective restore tree. */
function buildTreeGroups(parsed: ParsedBackup): {
  groups: BookGroup[];
  allNoteKeys: string[];
  allBookIds: string[];
} {
  const { books, notes } = parsed.backup;
  const keys = backupNoteKeys(notes);
  const links: TreeLink[] = notes.map((note, idx) => ({
    id: keys[idx],
    bookId: note.bookId,
    parentId: note.parentId || null,
  }));

  const noteByKey = new Map<string, BackupNote>();
  const childrenByParent = new Map<string, string[]>();
  const rootsByBook = new Map<string, string[]>();

  notes.forEach((note, idx) => {
    const key = keys[idx];
    noteByKey.set(key, note);
    const parent = effectiveParentId(key, links);
    if (parent) {
      const list = childrenByParent.get(parent) ?? [];
      list.push(key);
      childrenByParent.set(parent, list);
    } else {
      const list = rootsByBook.get(note.bookId) ?? [];
      list.push(key);
      rootsByBook.set(note.bookId, list);
    }
  });

  const sortKeys = (list: string[]) =>
    list.sort((a, b) => {
      const na = noteByKey.get(a);
      const nb = noteByKey.get(b);
      return (na?.order ?? 0) - (nb?.order ?? 0);
    });

  const collectDescendants = (key: string): string[] => {
    const kids = childrenByParent.get(key) ?? [];
    const out: string[] = [];
    for (const k of kids) {
      out.push(k, ...collectDescendants(k));
    }
    return out;
  };

  const flattenBook = (bookId: string): TreeRow[] => {
    const rows: TreeRow[] = [];
    const walk = (key: string, depth: number) => {
      const note = noteByKey.get(key);
      if (!note) return;
      rows.push({
        key,
        note,
        depth,
        descendantKeys: collectDescendants(key),
      });
      const kids = sortKeys([...(childrenByParent.get(key) ?? [])]);
      for (const k of kids) walk(k, depth + 1);
    };
    const roots = sortKeys([...(rootsByBook.get(bookId) ?? [])]);
    for (const r of roots) walk(r, 0);
    return rows;
  };

  const sortedBooks = [...books].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0),
  );
  const knownBookIds = new Set(sortedBooks.map((b) => b.id));
  const groups: BookGroup[] = sortedBooks.map((book) => ({
    id: book.id,
    name: book.name || "Untitled",
    missing: false,
    book,
    rows: flattenBook(book.id),
  }));

  // Group orphan notes whose bookId is not present in backup.books.
  const orphanBookIds = new Set<string>();
  for (const note of notes) {
    if (!knownBookIds.has(note.bookId)) orphanBookIds.add(note.bookId);
  }
  for (const orphanId of orphanBookIds) {
    groups.push({
      id: orphanId,
      name: "Unassigned book",
      missing: true,
      rows: flattenBook(orphanId),
    });
  }

  return {
    groups,
    allNoteKeys: keys,
    allBookIds: sortedBooks.map((b) => b.id),
  };
}

function CircleCheck({
  state,
  onClick,
  ariaLabel,
}: {
  state: "checked" | "indeterminate" | "unchecked";
  onClick: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={state === "indeterminate" ? "mixed" : state === "checked"}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        state === "unchecked"
          ? "border-muted-foreground/40 bg-background hover:border-foreground/60"
          : "border-foreground bg-foreground text-background",
      )}
    >
      {state === "checked" && <Check className="size-3 stroke-[2.5]" />}
      {state === "indeterminate" && <Minus className="size-3 stroke-[2.5]" />}
    </button>
  );
}

export function RestoreBackupDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const uid = useUid();
  const { data: existingBooks = [] } = useBooks();
  const fileInput = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedBackup | null>(null);
  const [dragging, setDragging] = useState(false);

  const [selectedNoteKeys, setSelectedNoteKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedBookIds, setSelectedBookIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [destMode, setDestMode] = useState<"original" | "existing" | "new">(
    "original",
  );
  const [existingBookId, setExistingBookId] = useState<string>("");
  const [newBookName, setNewBookName] = useState<string>("Restored Backup");
  const [conflict, setConflict] = useState<RestoreConflictMode>("copy");
  const [restoreVersions, setRestoreVersions] = useState(true);
  const [restoreCustomStatuses, setRestoreCustomStatuses] = useState(true);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<RestoreProgress | null>(null);
  const [result, setResult] = useState<RestoreResult | null>(null);
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const tree = useMemo(
    () => (parsed ? buildTreeGroups(parsed) : null),
    [parsed],
  );

  const loadFile = async (file: File) => {
    setFileName(file.name);
    setParseError(null);
    setResult(null);
    setProgress(null);
    try {
      const text = await file.text();
      const next = parseBackup(text);
      const nextTree = buildTreeGroups(next);
      setParsed(next);
      setSelectedNoteKeys(new Set(nextTree.allNoteKeys));
      setSelectedBookIds(new Set(nextTree.allBookIds));
      setRestoreVersions(next.stats.versions > 0);
      setRestoreCustomStatuses(next.stats.customStatuses > 0);
      setDestMode("original");
      if (existingBooks.length > 0 && !existingBookId) {
        setExistingBookId(existingBooks[0].id);
      }
    } catch (err) {
      setParsed(null);
      setParseError(
        err instanceof Error ? err.message : "Could not read backup file.",
      );
    }
  };

  const totalNotes = tree?.allNoteKeys.length ?? 0;
  const selectedNotesCount = selectedNoteKeys.size;
  const allSelected =
    tree !== null &&
    (totalNotes > 0
      ? selectedNotesCount === totalNotes &&
        selectedBookIds.size === tree.allBookIds.length
      : selectedBookIds.size === tree.allBookIds.length &&
        tree.allBookIds.length > 0);

  const toggleSelectAll = () => {
    if (!tree) return;
    if (allSelected) {
      setSelectedNoteKeys(new Set());
      setSelectedBookIds(new Set());
    } else {
      setSelectedNoteKeys(new Set(tree.allNoteKeys));
      setSelectedBookIds(new Set(tree.allBookIds));
    }
  };

  const toggleBook = (group: BookGroup) => {
    const groupKeys = group.rows.map((r) => r.key);
    const allGroupNotesSelected =
      groupKeys.length > 0
        ? groupKeys.every((k) => selectedNoteKeys.has(k))
        : selectedBookIds.has(group.id);

    setSelectedNoteKeys((prev) => {
      const next = new Set(prev);
      for (const k of groupKeys) {
        if (allGroupNotesSelected) next.delete(k);
        else next.add(k);
      }
      return next;
    });

    if (!group.missing) {
      setSelectedBookIds((prev) => {
        const next = new Set(prev);
        if (allGroupNotesSelected) next.delete(group.id);
        else next.add(group.id);
        return next;
      });
    }
  };

  const toggleNote = (row: TreeRow, group: BookGroup) => {
    setSelectedNoteKeys((prev) => {
      const next = new Set(prev);
      const willSelect = !next.has(row.key);
      if (willSelect) {
        next.add(row.key);
        // Selecting a parent also selects its sub-pages to keep hierarchy intact.
        for (const d of row.descendantKeys) next.add(d);
      } else {
        next.delete(row.key);
      }
      return next;
    });
    if (!group.missing && !selectedNoteKeys.has(row.key)) {
      setSelectedBookIds((prev) => new Set(prev).add(group.id));
    }
  };

  const nothingSelected =
    selectedNotesCount === 0 &&
    (destMode !== "original" || selectedBookIds.size === 0);

  const canRestore =
    Boolean(parsed) &&
    !busy &&
    !nothingSelected &&
    (destMode !== "existing" || Boolean(existingBookId)) &&
    (destMode !== "new" || newBookName.trim().length > 0);

  const handleRestore = async () => {
    if (!parsed || !canRestore) return;
    setBusy(true);
    setResult(null);
    setProgress({ phase: "preparing", done: 0, total: 1 });

    const destination: RestoreDestination =
      destMode === "existing"
        ? { mode: "existing", bookId: existingBookId }
        : destMode === "new"
          ? { mode: "new", bookName: newBookName.trim() }
          : { mode: "original" };

    try {
      const res = await restoreBackup(
        uid,
        parsed.backup,
        {
          selectedNoteKeys,
          selectedBookIds,
          destination,
          conflict,
          restoreVersions,
          restoreCustomStatuses,
        },
        setProgress,
      );
      setResult(res);
      if (res.errors.length === 0) {
        toast.success(
          res.queuedOffline
            ? "Restore queued locally — will sync when online"
            : "Restore complete",
        );
      } else {
        toast.warning("Restore completed with some warnings");
      }
    } catch (err) {
      console.error("Restore backup failed", err);
      setResult({
        booksCreated: 0,
        notesCreated: 0,
        notesOverwritten: 0,
        notesSkipped: 0,
        versionsRestored: 0,
        customStatusesAdded: 0,
        queuedOffline: !navigator.onLine,
        errors: [
          err instanceof Error ? err.message : "Restore failed unexpectedly.",
        ],
      });
    } finally {
      setBusy(false);
    }
  };

  const resetAll = () => {
    setFileName(null);
    setParseError(null);
    setParsed(null);
    setSelectedNoteKeys(new Set());
    setSelectedBookIds(new Set());
    setProgress(null);
    setResult(null);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && !busy) resetAll();
    onOpenChange(next);
  };

  const progressLabel = progress
    ? progress.phase === "preparing"
      ? "Checking existing notes…"
      : progress.phase === "writing"
        ? `Restoring batch ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
        : progress.phase === "versions"
          ? "Restoring local version history…"
          : progress.phase === "settings"
            ? "Merging custom statuses…"
            : "Done"
    : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[88vh] flex-col gap-4 overflow-hidden sm:max-w-xl">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <DatabaseBackup className="size-4" aria-hidden />
            Restore Backup
          </DialogTitle>
          <DialogDescription>
            Import a Minotely JSON backup and choose which books, notes, and
            sub-pages to restore. Public sharing links are never re-enabled.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void loadFile(file);
          }}
        />

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {!online && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200">
              <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                You are offline. Restored items will be saved locally and synced
                automatically when you reconnect.
              </span>
            </div>
          )}

          {/* File drop zone or loaded file summary card */}
          {!parsed ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void loadFile(file);
              }}
              className={cn(
                "flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-8 text-center transition-colors",
                dragging
                  ? "border-primary bg-primary/5"
                  : "border-muted-foreground/25 hover:border-muted-foreground/40",
              )}
            >
              <Upload className="size-6 text-muted-foreground" aria-hidden />
              <div className="space-y-0.5">
                <p className="text-sm font-medium">
                  Drop a Minotely backup file here
                </p>
                <p className="text-xs text-muted-foreground">
                  Supports Schema v1 and v2 (.json)
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-1"
                onClick={() => fileInput.current?.click()}
              >
                Choose JSON file…
              </Button>
            </div>
          ) : (
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                    <FileJson
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                    <span className="truncate">{fileName}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {parsed.stats.books} Book
                    {parsed.stats.books === 1 ? "" : "s"} ·{" "}
                    {parsed.stats.activeNotes + parsed.stats.trashedNotes} Notes
                    &amp; Pages · Schema v{parsed.schemaVersion}
                    {parsed.appVersion ? ` · ${parsed.appVersion}` : ""}
                  </p>
                  {parsed.exportedAt && (
                    <p className="text-xs text-muted-foreground">
                      Backed up {parsed.exportedAt.toLocaleString()}
                    </p>
                  )}
                  <p className="flex items-center gap-1 pt-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    Valid backup file
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => fileInput.current?.click()}
                  disabled={busy}
                >
                  Change
                </Button>
              </div>
            </div>
          )}

          {parseError && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div>
                <p className="font-medium">Invalid backup file</p>
                <p className="mt-0.5">{parseError}</p>
              </div>
            </div>
          )}

          {parsed && parsed.warnings.length > 0 && (
            <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200">
              {parsed.warnings.map((w, i) => (
                <p key={i} className="flex items-start gap-1.5">
                  <AlertTriangle
                    className="mt-0.5 size-3.5 shrink-0"
                    aria-hidden
                  />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {/* Tree View selector */}
          {parsed && tree && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">
                    Select items to restore
                  </span>
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    disabled={busy}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
                  >
                    {allSelected ? "Deselect all" : "Select all"}
                  </button>
                </div>

                <div className="space-y-2">
                  {tree.groups.length === 0 ? (
                    <p className="rounded-lg border p-4 text-center text-xs text-muted-foreground">
                      This backup contains no books or notes.
                    </p>
                  ) : (
                    tree.groups.map((group) => {
                      const groupKeys = group.rows.map((r) => r.key);
                      const selectedInGroup = groupKeys.filter((k) =>
                        selectedNoteKeys.has(k),
                      ).length;
                      const bookState:
                        "checked" | "indeterminate" | "unchecked" =
                        groupKeys.length === 0
                          ? selectedBookIds.has(group.id)
                            ? "checked"
                            : "unchecked"
                          : selectedInGroup === groupKeys.length
                            ? "checked"
                            : selectedInGroup > 0
                              ? "indeterminate"
                              : "unchecked";

                      return (
                        <div
                          key={group.id}
                          className="rounded-lg border bg-background p-3"
                        >
                          <div className="flex items-center gap-2.5">
                            <CircleCheck
                              state={bookState}
                              onClick={() => toggleBook(group)}
                              ariaLabel={`Select book ${group.name}`}
                            />
                            <BookOpen
                              className="size-4 shrink-0 text-muted-foreground"
                              aria-hidden
                            />
                            <span className="truncate text-sm font-semibold">
                              {group.name}
                            </span>
                            <span className="ml-auto text-xs text-muted-foreground">
                              {group.rows.length}{" "}
                              {group.rows.length === 1 ? "page" : "pages"}
                            </span>
                          </div>

                          {group.rows.length > 0 && (
                            <div className="mt-2 space-y-1.5 pl-6">
                              {group.rows.map((row) => {
                                const checked = selectedNoteKeys.has(row.key);
                                const isSecret = Boolean(row.note.secret);
                                const isTrashed = Boolean(row.note.deletedAt);
                                const label = isSecret
                                  ? "Secret page (encrypted)"
                                  : row.note.title.trim() || "Untitled";

                                return (
                                  <div
                                    key={row.key}
                                    className="flex items-center gap-2"
                                    style={{
                                      paddingLeft: `${Math.min(row.depth, 5) * 18}px`,
                                    }}
                                  >
                                    <CircleCheck
                                      state={checked ? "checked" : "unchecked"}
                                      onClick={() => toggleNote(row, group)}
                                      ariaLabel={`Select ${label}`}
                                    />
                                    {row.depth > 0 ? (
                                      <span
                                        className="text-xs text-muted-foreground"
                                        aria-hidden
                                      >
                                        ↳
                                      </span>
                                    ) : isSecret ? (
                                      <Lock
                                        className="size-3.5 shrink-0 text-muted-foreground"
                                        aria-hidden
                                      />
                                    ) : (
                                      <FileText
                                        className="size-3.5 shrink-0 text-muted-foreground"
                                        aria-hidden
                                      />
                                    )}
                                    <span
                                      className={cn(
                                        "min-w-0 flex-1 truncate text-sm",
                                        isSecret &&
                                          "italic text-muted-foreground",
                                      )}
                                    >
                                      {label}
                                    </span>
                                    {isSecret && (
                                      <span className="rounded bg-muted px-1.5 py-0.5 text-3xs font-medium text-muted-foreground">
                                        Encrypted
                                      </span>
                                    )}
                                    {isTrashed && (
                                      <span className="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 text-3xs font-medium text-muted-foreground">
                                        <Trash2
                                          className="size-2.5"
                                          aria-hidden
                                        />
                                        Trash
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Extra data toggles */}
              {(parsed.stats.versions > 0 ||
                parsed.stats.customStatuses > 0) && (
                <div className="space-y-1.5 rounded-lg border p-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Additional data in backup
                  </p>
                  {parsed.stats.versions > 0 && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="size-3.5 accent-primary"
                        checked={restoreVersions}
                        onChange={(e) => setRestoreVersions(e.target.checked)}
                        disabled={busy}
                      />
                      <span>
                        Restore Version History ({parsed.stats.versions} local
                        snapshot{parsed.stats.versions === 1 ? "" : "s"} to this
                        device)
                      </span>
                    </label>
                  )}
                  {parsed.stats.customStatuses > 0 && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="size-3.5 accent-primary"
                        checked={restoreCustomStatuses}
                        onChange={(e) =>
                          setRestoreCustomStatuses(e.target.checked)
                        }
                        disabled={busy}
                      />
                      <span>
                        Merge Custom Statuses ({parsed.stats.customStatuses}{" "}
                        status
                        {parsed.stats.customStatuses === 1 ? "" : "es"})
                      </span>
                    </label>
                  )}
                </div>
              )}

              {/* Destination Book */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Destination book
                </p>
                <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-muted p-1 text-xs">
                  {(
                    [
                      ["original", "Original books"],
                      ["existing", "Existing book"],
                      ["new", "New book"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      disabled={
                        busy ||
                        (val === "existing" && existingBooks.length === 0)
                      }
                      onClick={() => {
                        setDestMode(val);
                        if (
                          val === "existing" &&
                          !existingBookId &&
                          existingBooks.length > 0
                        ) {
                          setExistingBookId(existingBooks[0].id);
                        }
                      }}
                      className={cn(
                        "rounded-md px-2 py-1.5 font-medium transition-colors disabled:opacity-40",
                        destMode === val
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {destMode === "existing" && (
                  <select
                    value={existingBookId}
                    onChange={(e) => setExistingBookId(e.target.value)}
                    disabled={busy}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    {existingBooks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                )}

                {destMode === "new" && (
                  <input
                    type="text"
                    value={newBookName}
                    onChange={(e) => setNewBookName(e.target.value)}
                    maxLength={80}
                    placeholder="New book name"
                    disabled={busy}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  />
                )}
              </div>

              {/* Conflict resolution */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Conflict resolution
                </p>
                <div className="space-y-1.5">
                  {(
                    [
                      [
                        "copy",
                        "Restore as new copy (Recommended)",
                        "Creates new IDs and remaps sub-pages and internal links without modifying existing notes.",
                      ],
                      [
                        "skip",
                        "Skip existing notes",
                        "Only restores notes that do not already exist in your account.",
                      ],
                      [
                        "overwrite",
                        "Overwrite existing notes",
                        "Replaces matching notes by ID (saves a local version snapshot first).",
                      ],
                    ] as const
                  ).map(([val, title, desc]) => (
                    <label
                      key={val}
                      className="flex cursor-pointer items-start gap-2.5 rounded-md px-1.5 py-1 hover:bg-muted/50"
                    >
                      <input
                        type="radio"
                        name="conflict-resolution"
                        value={val}
                        checked={conflict === val}
                        onChange={() => setConflict(val)}
                        disabled={busy}
                        className="mt-0.5 size-4 accent-foreground"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">
                          {title}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {desc}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Progress bar */}
          {busy && progress && (
            <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">{progressLabel}</span>
                <span className="text-muted-foreground">
                  {Math.round(
                    (progress.done / Math.max(1, progress.total)) * 100,
                  )}
                  %
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all duration-(--motion-base)"
                  style={{
                    width: `${Math.max(
                      10,
                      Math.round(
                        (progress.done / Math.max(1, progress.total)) * 100,
                      ),
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Result summary & Error summary */}
          {result && (
            <div
              className={cn(
                "space-y-2 rounded-lg border p-3 text-xs",
                result.errors.length === 0
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200",
              )}
            >
              <p className="flex items-center gap-1.5 font-medium">
                {result.errors.length === 0 ? (
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                ) : (
                  <AlertTriangle className="size-4 shrink-0" aria-hidden />
                )}
                <span>
                  {result.queuedOffline
                    ? "Restore queued (offline)"
                    : result.errors.length === 0
                      ? "Restore complete"
                      : "Restore finished with warnings"}
                </span>
              </p>
              <p className="opacity-90">
                {result.booksCreated > 0
                  ? `${result.booksCreated} book${result.booksCreated === 1 ? "" : "s"} created · `
                  : ""}
                {result.notesCreated} note{result.notesCreated === 1 ? "" : "s"}{" "}
                created
                {result.notesOverwritten > 0
                  ? ` · ${result.notesOverwritten} overwritten`
                  : ""}
                {result.notesSkipped > 0
                  ? ` · ${result.notesSkipped} skipped`
                  : ""}
                {result.versionsRestored > 0
                  ? ` · ${result.versionsRestored} version${result.versionsRestored === 1 ? "" : "s"} restored`
                  : ""}
                {result.customStatusesAdded > 0
                  ? ` · ${result.customStatusesAdded} custom status${result.customStatusesAdded === 1 ? "" : "es"} added`
                  : ""}
              </p>
              {result.queuedOffline && (
                <p className="opacity-90">
                  Saved to this device&apos;s local cache — Firestore will sync
                  automatically when you return online.
                </p>
              )}
              {result.errors.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-4 pt-1">
                  {result.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Footer matching mockup */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t pt-3">
          <div className="min-w-0 text-xs text-muted-foreground">
            {parsed ? (
              <span>
                {selectedNotesCount} of {totalNotes} item
                {totalNotes === 1 ? "" : "s"} selected
              </span>
            ) : (
              <span>Select a backup file to begin</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {parsed && !busy && !nothingSelected && !result && (
              <span className="hidden text-xs font-medium text-emerald-700 sm:inline dark:text-emerald-400">
                Ready to restore
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={busy}
            >
              {result ? "Done" : "Cancel"}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleRestore()}
              disabled={!canRestore}
            >
              {busy ? "Restoring…" : "Restore"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
