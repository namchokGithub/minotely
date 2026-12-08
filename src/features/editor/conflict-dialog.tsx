import { useEffect, useState } from "react";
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
import { Spinner } from "@/components/spinner";
import { cn } from "@/lib/utils";
import { STAGGER, STAGGER_MAX } from "@/lib/motion";
import { contentToMarkdown } from "@/features/data/markdown";
import type { NoteContentFields } from "@/features/notes/types";
import { parseContent } from "./extensions";
import type { ContentDiff, DiffPart } from "./content-diff";

type ConflictDialogProps = {
  /** The version in Firestore from another device, or null when there is no conflict. */
  remote: NoteContentFields | null;
  /** This device's unsynced title and content. */
  getMine: () => NoteContentFields;
  onUseOther: (remote: NoteContentFields) => void;
  onKeepMine: () => void;
};

type Comparison = {
  remote: NoteContentFields;
  titles: { other: string; mine: string } | null;
  diff: ContentDiff;
};

const markdownOf = (content: string) =>
  contentToMarkdown(parseContent(content), { keepStyles: true });

/**
 * "This note changed on another device" (D32) with what differs (D58): the two
 * versions as Markdown, other device in red (−), this device in green (+).
 * Must choose: Esc and outside clicks do not close it.
 */
export function ConflictDialog({
  remote,
  getMine,
  onUseOther,
  onKeepMine,
}: ConflictDialogProps) {
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [failed, setFailed] = useState<NoteContentFields | null>(null);
  // The side chosen: the other side fades while the dialog closes (D84).
  const [choice, setChoice] = useState<{
    remote: NoteContentFields;
    side: "mine" | "other";
  } | null>(null);

  useEffect(() => {
    if (!remote) return;
    let cancelled = false;
    const mine = getMine();
    import("./content-diff")
      .then(({ diffMarkdown }) => {
        if (cancelled) return;
        setComparison({
          remote,
          titles:
            remote.title === mine.title
              ? null
              : { other: remote.title, mine: mine.title },
          diff: diffMarkdown(
            markdownOf(remote.content),
            markdownOf(mine.content),
          ),
        });
      })
      .catch((error: unknown) => {
        console.error("Comparing versions failed", error);
        if (!cancelled) setFailed(remote);
      });
    return () => {
      cancelled = true;
    };
  }, [remote, getMine]);

  // While closing (`remote` is null) the last comparison stays, not a spinner.
  const current =
    comparison && (remote === null || comparison.remote === remote)
      ? comparison
      : null;
  const chosen =
    choice && (remote === null || choice.remote === remote)
      ? choice.side
      : undefined;
  // Changed lines rise in one after another (D84).
  let changedIndex = 0;
  const riseDelay = () => `${Math.min(changedIndex++, STAGGER_MAX) * STAGGER}s`;
  const noDiff =
    current &&
    !current.titles &&
    current.diff.rows.every((r) => r.kind !== "added" && r.kind !== "removed");

  return (
    <AlertDialog open={remote !== null}>
      <AlertDialogContent className="data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>
            This note changed on another device
          </AlertDialogTitle>
          <AlertDialogDescription>
            Your edits here are saved on this device but not synced. Keep yours
            to replace the other version, or use the other version and discard
            your unsynced edits.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="diff-swatch diff-removed" /> − Other device
            </span>
            <span className="flex items-center gap-1.5">
              <span className="diff-swatch diff-added" /> + This device
            </span>
            {current && (
              <span className="ml-auto tabular-nums">
                +{current.diff.added} −{current.diff.removed} lines
              </span>
            )}
          </div>

          <div
            data-choice={chosen}
            className="conflict-diff max-h-[50vh] overflow-auto rounded-md border bg-background font-mono text-xs leading-5"
          >
            {!current && failed !== remote && (
              <div className="flex justify-center p-4">
                <Spinner />
              </div>
            )}
            {!current && failed === remote && (
              <p className="p-3 text-muted-foreground">
                Could not compare the two versions.
              </p>
            )}
            {current?.titles && (
              <div className="border-b">
                <DiffLine
                  kind="removed"
                  parts={[
                    {
                      text: `Title: ${current.titles.other || "Untitled"}`,
                      changed: false,
                    },
                  ]}
                />
                <DiffLine
                  kind="added"
                  parts={[
                    {
                      text: `Title: ${current.titles.mine || "Untitled"}`,
                      changed: false,
                    },
                  ]}
                />
              </div>
            )}
            {noDiff && (
              <p className="p-3 text-muted-foreground">
                The text is the same; only formatting not shown in Markdown
                differs.
              </p>
            )}
            {current?.diff.rows.map((row, index) =>
              row.kind === "folded" ? (
                <div
                  key={index}
                  className="bg-muted/50 px-3 text-muted-foreground"
                >
                  … {row.count} unchanged {row.count === 1 ? "line" : "lines"}
                </div>
              ) : (
                <DiffLine
                  key={index}
                  kind={row.kind}
                  parts={row.parts}
                  delay={row.kind === "same" ? undefined : riseDelay()}
                />
              ),
            )}
          </div>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel
            onClick={() => {
              if (!remote) return;
              setChoice({ remote, side: "other" });
              onUseOther(remote);
            }}
          >
            Use other version
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (remote) setChoice({ remote, side: "mine" });
              onKeepMine();
            }}
          >
            Keep mine
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const SIGN = { same: " ", removed: "−", added: "+" } as const;

function DiffLine({
  kind,
  parts,
  delay,
}: {
  kind: "same" | "removed" | "added";
  parts: DiffPart[];
  /** Changed lines rise in after this delay (D84). */
  delay?: string;
}) {
  return (
    <div
      style={delay ? { animationDelay: delay } : undefined}
      className={cn(
        "flex",
        delay && "motion-rise",
        kind === "removed" && "diff-removed",
        kind === "added" && "diff-added",
      )}
    >
      <span
        aria-hidden
        className="w-6 shrink-0 text-center select-none opacity-60"
      >
        {SIGN[kind]}
      </span>
      <span className="min-w-0 pr-3 break-words whitespace-pre-wrap">
        {kind === "removed" && <span className="sr-only">Removed: </span>}
        {kind === "added" && <span className="sr-only">Added: </span>}
        {parts.length === 1 && parts[0].text === "" ? " " : null}
        {parts.map((part, index) =>
          part.changed ? (
            <mark key={index} className="diff-word">
              {part.text}
            </mark>
          ) : (
            <span key={index}>{part.text}</span>
          ),
        )}
      </span>
    </div>
  );
}
