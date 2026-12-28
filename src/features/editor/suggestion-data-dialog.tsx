import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { WordStat } from "@/lib/db";
import { formatSize } from "@/lib/format-size";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import {
  clearWordStats,
  deleteWordEntries,
  isPhrase,
  listWordEntries,
  wordStatsBytes,
} from "./word-stats";

/**
 * Suggestion data (D80): the words and two-word phrases counted on this
 * device for suggestions (D62), with how often and when each was last
 * written. Entries can be deleted one by one, or all at once.
 */

type Sort = "used" | "recent" | "az";
/** Rows shown at first and added by "Show more"; up to 30,000 entries are kept. */
const PAGE_SIZE = 200;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const collator = new Intl.Collator(undefined, { sensitivity: "base" });

export default function SuggestionDataDialog({
  onClose,
}: {
  onClose: () => void;
}) {
  const uid = useUid();
  const [entries, setEntries] = useState<WordStat[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("used");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listWordEntries(uid)
      .then((list) => !cancelled && setEntries(list))
      .catch((error: unknown) => {
        console.error("Reading suggestion data failed", error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const phrases = useMemo(
    () => (entries ?? []).filter((entry) => isPhrase(entry.word)).length,
    [entries],
  );

  const shown = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    const list = wanted
      ? (entries ?? []).filter((entry) =>
          entry.word.toLowerCase().includes(wanted),
        )
      : [...(entries ?? [])];
    return list.sort((a, b) =>
      sort === "used"
        ? b.count - a.count
        : sort === "recent"
          ? b.lastSeen - a.lastSeen
          : collator.compare(a.word, b.word),
    );
  }, [entries, query, sort]);

  const remove = (word: string) => {
    setEntries((list) => list?.filter((entry) => entry.word !== word) ?? null);
    deleteWordEntries(uid, [word]).catch((error: unknown) => {
      console.error("Deleting a suggestion failed", error);
      toast.error("Could not delete. Please try again.");
    });
  };

  const clearAll = async () => {
    setConfirmClear(false);
    try {
      await clearWordStats(uid);
      setEntries([]);
    } catch (error) {
      console.error("Clearing suggestion data failed", error);
      toast.error("Could not clear. Please try again.");
    }
  };

  const total = entries?.length ?? 0;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-4 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Suggestion data</DialogTitle>
          <DialogDescription>
            Words and phrases from your notes, kept in this browser only for
            suggestions. Secret pages are not counted.
          </DialogDescription>
        </DialogHeader>

        {failed ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Could not read suggestion data.
          </p>
        ) : entries === null ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : total === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nothing kept yet. Words are counted when a note syncs.
          </p>
        ) : (
          <>
            <div className="grid gap-0.5 text-sm">
              <p>
                <span className="font-medium">
                  {total.toLocaleString()} entries
                </span>{" "}
                · about {formatSize(wordStatsBytes(entries))}
              </p>
              <p className="text-xs text-muted-foreground">
                {(total - phrases).toLocaleString()} words ·{" "}
                {phrases.toLocaleString()} two-word phrases
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="search"
                value={query}
                placeholder="Search…"
                aria-label="Search suggestion data"
                className="h-8 min-w-0 flex-1"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLimit(PAGE_SIZE);
                }}
              />
              <div
                role="group"
                aria-label="Sort"
                className="flex gap-0.5 rounded-lg bg-muted p-0.5"
              >
                {(
                  [
                    ["used", "Most used"],
                    ["recent", "Recent"],
                    ["az", "A–Z"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={sort === value}
                    onClick={() => {
                      setSort(value);
                      setLimit(PAGE_SIZE);
                    }}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs transition-colors duration-(--motion-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      sort === value
                        ? "bg-background shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <ul className="-mx-2 min-h-0 overflow-y-auto">
              {shown.length === 0 && (
                <li className="px-2 py-6 text-center text-sm text-muted-foreground">
                  No matches.
                </li>
              )}
              {shown.slice(0, limit).map((entry) => (
                <li
                  key={entry.word}
                  className="group flex items-center gap-3 rounded-md px-2 py-1 text-sm hover:bg-muted"
                >
                  <span className="min-w-0 flex-1 truncate">{entry.word}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {entry.count.toLocaleString()}×
                  </span>
                  <span className="hidden w-24 shrink-0 text-right text-xs text-muted-foreground sm:inline">
                    {dateFormat.format(entry.lastSeen)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Delete “${entry.word}”`}
                    title="Delete"
                    onClick={() => remove(entry.word)}
                  >
                    <X />
                  </Button>
                </li>
              ))}
              {shown.length > limit && (
                <li className="flex justify-center py-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLimit((n) => n + PAGE_SIZE)}
                  >
                    Show more ({(shown.length - limit).toLocaleString()})
                  </Button>
                </li>
              )}
            </ul>

            <div className="flex justify-end">
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmClear(true)}
              >
                Clear all…
              </Button>
            </div>
          </>
        )}
      </DialogContent>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear suggestion data?</AlertDialogTitle>
            <AlertDialogDescription>
              {`${total.toLocaleString()} words and phrases (about ${formatSize(wordStatsBytes(entries ?? []))}) kept in this browser will be deleted. Your notes are not changed. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void clearAll()}>
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
