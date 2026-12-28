import { useEffect, useMemo, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { toSourceTokens, type SourceToken } from "./source-tags";

const TOKEN_CLASS: Record<SourceToken["kind"], string> = {
  tag: "text-sky-700 dark:text-sky-300",
  attr: "text-violet-700 dark:text-violet-300",
  value: "text-emerald-700 dark:text-emerald-300",
  text: "",
};

/**
 * Source mode (D116): the page as our own tags, read only. Follows the note
 * live (synced edits from other devices), so it is rebuilt shortly after each
 * change, not on every keystroke.
 */
export function SourceView({ editor }: { editor: Editor }) {
  const [doc, setDoc] = useState(() => editor.state.doc);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onUpdate = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setDoc(editor.state.doc), 150);
    };
    editor.on("update", onUpdate);
    return () => {
      clearTimeout(timer);
      editor.off("update", onUpdate);
    };
  }, [editor]);

  const tokens = useMemo(() => toSourceTokens(doc), [doc]);
  const text = useMemo(
    () => tokens.map((token) => token.text).join(""),
    [tokens],
  );
  const lines = text ? text.split("\n").length - 1 : 0;

  const copy = () => {
    navigator.clipboard.writeText(text).then(
      () => toast.success("Copied source"),
      () => toast.error("Could not copy"),
    );
  };

  return (
    <div className="flex flex-col gap-2 pb-[50dvh]">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="tabular-nums">
          Source · read only · {lines} {lines === 1 ? "line" : "lines"}
        </span>
        <Button size="xs" variant="ghost" onClick={copy} disabled={!text}>
          <Copy /> Copy all
        </Button>
      </div>
      <pre
        tabIndex={0}
        aria-label="Page source"
        className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-xs leading-5 whitespace-pre select-text"
      >
        {text
          ? tokens.map((token, index) =>
              token.kind === "text" ? (
                token.text
              ) : (
                <span key={index} className={TOKEN_CLASS[token.kind]}>
                  {token.text}
                </span>
              ),
            )
          : "Empty page"}
      </pre>
    </div>
  );
}
