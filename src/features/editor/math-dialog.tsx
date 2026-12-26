import { useId, useMemo, useState } from "react";
import katex from "katex";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  finishMath as finish,
  useMathRequest,
  type MathRequest as Request,
} from "./math-request";

/** Mounted once per editor; shows the request from `requestMath` (D106). */
export function MathDialog() {
  const request = useMathRequest();
  return (
    <Dialog
      open={request !== null}
      onOpenChange={(open) => {
        if (!open) finish(null);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        {request && <MathForm key={request.initial} request={request} />}
      </DialogContent>
    </Dialog>
  );
}

function MathForm({ request }: { request: Request }) {
  const [text, setText] = useState(request.initial);
  const id = useId();
  const latex = text.trim();
  const block = request.kind === "block";
  // KaTeX's own HTML from a string the user typed: `trust` stays off, so no
  // links, classes or styles from \href, \class or \style.
  const preview = useMemo(() => {
    if (!latex) return null;
    return katex.renderToString(latex, {
      displayMode: block,
      throwOnError: false,
      strict: false,
    });
  }, [latex, block]);

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        finish(latex || (request.existing ? "" : null));
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {request.existing
            ? "Edit equation"
            : block
              ? "Equation"
              : "Inline equation"}
        </DialogTitle>
        <DialogDescription>
          LaTeX, for example <code>{"\\frac{a}{b}"}</code> or{" "}
          <code>{"x^2 + y^2 = z^2"}</code>. ⌘/Ctrl+Enter to save.
        </DialogDescription>
      </DialogHeader>
      <textarea
        id={`${id}-latex`}
        autoFocus
        value={text}
        rows={block ? 4 : 2}
        spellCheck={false}
        aria-label="LaTeX"
        placeholder={"\\sum_{i=1}^{n} x_i"}
        className="w-full resize-y rounded-md border bg-transparent px-3 py-2 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <div
        aria-live="polite"
        className="flex min-h-16 items-center justify-center overflow-x-auto rounded-md bg-muted/50 px-3 py-2"
      >
        {preview ? (
          <span dangerouslySetInnerHTML={{ __html: preview }} />
        ) : (
          <span className="text-sm text-muted-foreground">Preview</span>
        )}
      </div>
      <DialogFooter className="sm:justify-between">
        {request.existing ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive"
            onClick={() => finish("")}
          >
            Remove
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => finish(null)}>
            Cancel
          </Button>
          <Button type="submit" disabled={!latex && !request.existing}>
            {request.existing ? "Save" : "Insert"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
