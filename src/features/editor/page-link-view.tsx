import { useEffect, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { FileText, Pencil } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { isPageLinkFocusPending, takePageLinkFocus } from "./page-link-focus";
import { ghostSuggestKey } from "./ghost-suggest";
import { useUid } from "@/features/auth/auth-context";
import { SECRET_TITLE } from "@/features/vault/secret-notes";
import {
  NoteConflictError,
  isSecretClosed,
  renameNote,
  useAllNotes,
} from "@/features/notes/api";
import { useBooks } from "@/features/books/api";
import { notePath, resolveNoteParam } from "@/lib/routes";
import { NoteIconView } from "@/features/notes/note-icon-view";

const RENAME_DELAY_MS = 600;

/**
 * One Page line (D50): clicking the icon or title opens the page. Hovering
 * reveals a Rename button (and `/` → Sub-page starts in rename mode) that turns
 * the title into an inline field; typing renames the page after a short pause
 * or on leaving the field; Enter moves below the line; Ctrl/⌘+Enter opens the
 * page; Escape cancels; Backspace in an empty field removes the line (the page
 * stays).
 */
export function PageLinkView({ node, editor, getPos }: NodeViewProps) {
  const uid = useUid();
  const navigate = useNavigate();
  const { data: allNotes } = useAllNotes();
  const pageId = String(node.attrs.pageId ?? "");
  const page = resolveNoteParam(pageId, allNotes ?? []);
  const liveTitle = page?.title ?? String(node.attrs.title ?? "");
  const [draft, setDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState(() => isPageLinkFocusPending(pageId));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const exiting = useRef(false);
  const saving = useRef(false);
  const queuedTitle = useRef<string | null>(null);
  const knownTitle = useRef(page?.title ?? "");
  const editable =
    editor.isEditable && Boolean(page) && !(page && isSecretClosed(page));
  const isEditing = editing && editable;
  const displayTitle = draft ?? liveTitle;

  useEffect(() => {
    if (!saving.current && page) knownTitle.current = page.title;
  }, [page]);

  useEffect(() => {
    takePageLinkFocus(pageId);
  }, [pageId]);

  useEffect(() => {
    if (!isEditing) return;
    exiting.current = false;
    if (
      !editor.isDestroyed &&
      ghostSuggestKey.getState(editor.state)?.suggestion
    ) {
      editor.view.dispatch(
        editor.state.tr.setMeta(ghostSuggestKey, { dismiss: true }),
      );
    }
    const el = input.current;
    if (!el) return;
    el.focus();
    if (el.value) el.select();
  }, [isEditing, editor]);

  useEffect(() => () => clearTimeout(timer.current), []);

  // Keep the stored snapshot in step with the live title (Markdown, search
  // text). Not an edit of this note: saved with its next real change. A Secret
  // page's real title never goes into another note (D72), even while unlocked.
  const storedTitle = page?.secret ? SECRET_TITLE : page?.title;
  useEffect(() => {
    if (!page || !editor.isEditable) return;
    if (storedTitle === node.attrs.title && page.bookId === node.attrs.bookId) {
      return;
    }
    const pos = getPos();
    if (typeof pos !== "number") return;
    editor.view.dispatch(
      editor.state.tr
        .setNodeMarkup(pos, undefined, {
          ...node.attrs,
          title: storedTitle,
          bookId: page.bookId,
        })
        .setMeta("addToHistory", false)
        .setMeta(ghostSuggestKey, { dismiss: true }),
    );
  }, [page, storedTitle, node.attrs, editor, getPos]);

  const save = (title: string) => {
    clearTimeout(timer.current);
    if (!page) {
      setDraft(null);
      return;
    }
    if (saving.current) {
      queuedTitle.current = title;
      return;
    }
    if (title === knownTitle.current) {
      setDraft(null);
      return;
    }
    if (!navigator.onLine) {
      toast.error("You are offline. The page name was not changed.");
      setDraft(null);
      return;
    }
    saving.current = true;
    const baseNote = { ...page, title: knownTitle.current };
    renameNote(uid, baseNote, title)
      .then(() => {
        knownTitle.current = title;
        const next = queuedTitle.current;
        queuedTitle.current = null;
        saving.current = false;
        if (next !== null && next !== knownTitle.current) {
          save(next);
          return;
        }
        setDraft(null);
      })
      .catch((error: unknown) => {
        saving.current = false;
        queuedTitle.current = null;
        console.error("Rename page failed", error);
        toast.error(
          error instanceof NoteConflictError
            ? "That page changed elsewhere. The name was not changed."
            : "Could not rename the page.",
        );
        setDraft(null);
      });
  };

  const { data: books = [] } = useBooks();
  const open = () => {
    if (!page) return;
    const book = books.find((b) => b.id === page.bookId);
    navigate(notePath(book, page));
  };

  /** Puts the cursor in the block after this line, adding an empty one at the end. */
  const moveBelow = () => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    const after = pos + node.nodeSize;
    const { state, view } = editor;
    let tr = state.tr;
    if (
      after >= state.doc.content.size ||
      !state.doc.nodeAt(after)?.isTextblock
    ) {
      tr = tr.insert(after, state.schema.nodes.paragraph.create());
    }
    tr.setSelection(TextSelection.near(tr.doc.resolve(after + 1)));
    view.dispatch(tr);
    view.focus();
  };

  const removeLine = () => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    editor.view.dispatch(editor.state.tr.delete(pos, pos + node.nodeSize));
    editor.view.focus();
  };

  const icon = page?.icon ? (
    <NoteIconView icon={page.icon} />
  ) : (
    <FileText className="size-4" />
  );

  return (
    <NodeViewWrapper
      className="page-link-line group flex items-center gap-1.5"
      data-type="page-link"
    >
      {!page ? (
        <>
          <button
            type="button"
            contentEditable={false}
            aria-label="Page not found"
            title="Page not found"
            disabled
            className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-50"
          >
            <FileText className="size-4" />
          </button>
          <span className="text-muted-foreground line-through">
            {String(node.attrs.title || "Untitled")} — page not found
          </span>
        </>
      ) : isEditing ? (
        <>
          <button
            type="button"
            contentEditable={false}
            aria-label={`Open ${displayTitle || "Untitled"}`}
            title="Open page (Ctrl/⌘+Enter)"
            className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              exiting.current = true;
              if (draft !== null) save(draft);
              setEditing(false);
              open();
            }}
          >
            {icon}
          </button>
          <input
            ref={input}
            value={displayTitle}
            placeholder="Untitled"
            aria-label="Page name"
            maxLength={200}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent font-medium underline decoration-muted-foreground/40 underline-offset-4 outline-none placeholder:text-muted-foreground/60"
            onChange={(event) => {
              const value = event.target.value;
              setDraft(value);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => save(value), RENAME_DELAY_MS);
            }}
            onBlur={() => {
              if (exiting.current) return;
              if (draft !== null) save(draft);
              setEditing(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                exiting.current = true;
                if (draft !== null) save(draft);
                setEditing(false);
                open();
              } else if (event.key === "Enter") {
                event.preventDefault();
                exiting.current = true;
                if (draft !== null) save(draft);
                setEditing(false);
                moveBelow();
              } else if (event.key === "Escape") {
                event.preventDefault();
                exiting.current = true;
                clearTimeout(timer.current);
                setDraft(null);
                setEditing(false);
                editor.view.focus();
              } else if (event.key === "Backspace" && displayTitle === "") {
                event.preventDefault();
                exiting.current = true;
                removeLine();
              }
            }}
          />
        </>
      ) : (
        <>
          <button
            type="button"
            contentEditable={false}
            aria-label={`Open ${displayTitle || "Untitled"}`}
            title="Open page"
            className="inline-flex min-w-0 items-center gap-1.5 rounded-md pr-1.5 text-left transition-colors duration-(--motion-fast) hover:bg-muted"
            onClick={open}
          >
            <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
              {icon}
            </span>
            <span
              className={
                displayTitle
                  ? "truncate font-medium underline decoration-muted-foreground/40 underline-offset-4"
                  : "truncate font-medium text-muted-foreground/60 underline decoration-muted-foreground/40 underline-offset-4"
              }
            >
              {displayTitle || "Untitled"}
            </span>
          </button>
          {editable && (
            <button
              type="button"
              contentEditable={false}
              aria-label={`Rename ${displayTitle || "Untitled"}`}
              title="Rename page"
              className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-100 transition-opacity duration-(--motion-fast) hover:bg-muted hover:text-foreground group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(hover:hover)]:opacity-0"
              onClick={() => {
                setDraft(liveTitle);
                setEditing(true);
              }}
            >
              <Pencil className="size-3.5" />
            </button>
          )}
        </>
      )}
    </NodeViewWrapper>
  );
}
