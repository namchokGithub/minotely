import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import type { Editor } from "@tiptap/react";
import { ExternalLink, FileText, Globe, Quote, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { notePath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useBooks } from "@/features/books/api";
import { useAllNotes } from "@/features/notes/api";
import { NoteIconView } from "@/features/notes/note-icon-view";
import type { Note } from "@/features/notes/types";
import {
  FOOTNOTE_EVENT,
  footnoteContext,
  footnoteEntries,
  footnoteSource,
  insertFootnote,
  removeFootnote,
  updateFootnote,
  type FootnoteAttrs,
  type FootnoteEventDetail,
} from "./footnote";
import { googleFaviconUrl } from "./links";
import { SECRET_MENTION_LABEL } from "./note-mention";
import { ghostSuggestKey } from "./ghost-suggest";

/** A typed web address: `https://…`, or `www.…` / `site.com/…` without one. */
function webUrl(input: string): URL | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text)
    ? text
    : /^[\w-]+(\.[\w-]+)+(\/|$)/.test(text)
      ? `https://${text}`
      : null;
  if (!withScheme) return null;
  try {
    const url = new URL(withScheme);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

type Open = { pos: number; attrs: FootnoteAttrs; editable: boolean };

type Option = { key: string; attrs: FootnoteAttrs; note?: Note };

/**
 * The footnote editor of a note (D123): opened by a click on a footnote
 * number, the "Footnotes" list or "Add footnote". Read only, a note source
 * opens that note.
 */
export function FootnoteDialog({
  editor,
  noteId,
}: {
  editor: Editor;
  noteId: string;
}) {
  const navigate = useNavigate();
  const { data: books } = useBooks();
  const { data: notes } = useAllNotes();
  const [open, setOpen] = useState<Open | null>(null);

  const openNote = (id: string | null) => {
    const page = notes?.find((n) => n.id === id);
    if (!page) return false;
    void navigate(
      notePath(
        books?.find((b) => b.id === page.bookId),
        page,
      ),
    );
    return true;
  };

  // A footnote to a page that became Secret still stores its old title:
  // replace it, as mentions do (D108). Saved with the next real change.
  useEffect(() => {
    if (!notes || editor.isDestroyed || !editor.isEditable) return;
    const secret = new Set(notes.filter((n) => n.secret).map((n) => n.id));
    if (secret.size === 0) return;
    const tr = editor.state.tr;
    for (const { pos, attrs } of footnoteEntries(editor.state)) {
      if (
        attrs.kind === "note" &&
        attrs.noteId &&
        secret.has(attrs.noteId) &&
        attrs.label !== SECRET_MENTION_LABEL
      ) {
        tr.setNodeMarkup(pos, undefined, {
          ...attrs,
          label: SECRET_MENTION_LABEL,
        });
      }
    }
    if (tr.docChanged) {
      editor.view.dispatch(
        tr.setMeta("addToHistory", false).setMeta(ghostSuggestKey, {
          dismiss: true,
        }),
      );
    }
  }, [notes, editor]);

  useEffect(() => {
    const onFootnote = (event: Event) => {
      if (editor.isDestroyed) return;
      // Only this editor's own footnotes: one inside an embedded page (D125)
      // is sent on that page's editor and positions belong to it.
      if (event.target !== editor.view.dom) return;
      const { pos, attrs } = (event as CustomEvent<FootnoteEventDetail>).detail;
      // Read only: a note source opens; others show the source.
      if (!editor.isEditable && attrs.kind === "note" && openNote(attrs.noteId))
        return;
      setOpen({ pos, attrs, editable: editor.isEditable });
    };
    document.addEventListener(FOOTNOTE_EVENT, onFootnote);
    return () => document.removeEventListener(FOOTNOTE_EVENT, onFootnote);
  });

  return (
    <Dialog
      open={open !== null}
      onOpenChange={(next) => !next && setOpen(null)}
    >
      <DialogContent
        className="gap-0 overflow-hidden p-0 sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!editor.isDestroyed && editor.isEditable) editor.view.focus();
        }}
      >
        {open && (
          <FootnoteBody
            key={`${open.pos}`}
            editor={editor}
            noteId={noteId}
            notes={notes ?? []}
            open={open}
            onOpenNote={(id) => {
              if (openNote(id)) setOpen(null);
            }}
            onDone={() => setOpen(null)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FootnoteBody({
  editor,
  noteId,
  notes,
  open,
  onOpenNote,
  onDone,
}: {
  editor: Editor;
  noteId: string;
  notes: Note[];
  open: Open;
  onOpenNote: (id: string | null) => void;
  onDone: () => void;
}) {
  const adding = open.pos < 0;
  const current = adding ? null : open.attrs;
  const [input, setInput] = useState(() =>
    current?.kind === "url"
      ? (current.href ?? "")
      : current?.kind === "text"
        ? current.label
        : "",
  );
  const [active, setActive] = useState(0);

  const at = adding ? editor.state.selection.to : open.pos;
  const word = footnoteContext(editor.state, at);
  const number = adding
    ? null
    : footnoteEntries(editor.state).find((e) => e.pos === open.pos)?.n;

  const options = useMemo<Option[]>(() => {
    const text = input.trim();
    if (!text) return [];
    const list: Option[] = [];
    const url = webUrl(text);
    if (url) {
      list.push({
        key: "url",
        attrs: { kind: "url", href: url.href, noteId: null, label: "" },
      });
    }
    const query = text.toLowerCase();
    // Secret pages are left out: their titles never go into another note.
    for (const note of notes) {
      if (list.length >= 7) break;
      if (note.id === noteId || note.secret) continue;
      const title = note.title.trim() || "Untitled";
      if (!title.toLowerCase().includes(query)) continue;
      list.push({
        key: `note-${note.id}`,
        note,
        attrs: { kind: "note", href: null, noteId: note.id, label: title },
      });
    }
    if (!url) {
      list.push({
        key: "text",
        attrs: { kind: "text", href: null, noteId: null, label: text },
      });
    }
    return list;
  }, [input, notes, noteId]);

  const safeActive = Math.min(active, Math.max(options.length - 1, 0));

  const pick = (option: Option | undefined) => {
    if (!option || !open.editable) return;
    if (adding) insertFootnote(editor, option.attrs);
    else updateFootnote(editor, open.pos, option.attrs);
    onDone();
  };

  return (
    <div className="flex max-h-[70dvh] min-w-0 flex-col">
      <div className="min-w-0 px-4 pt-4 pr-12 pb-3">
        <DialogTitle className="text-base">
          {adding ? "Add footnote" : `Footnote ${number ?? ""}`}
        </DialogTitle>
        <DialogDescription className="truncate">
          {word ? `For “${word}”` : "Where this came from"}
        </DialogDescription>
      </div>

      {current && (
        <div className="mx-3 mb-1 flex min-w-0 items-center gap-2 rounded-md border bg-muted/40 py-1 pr-1 pl-2.5 text-sm">
          <SourceIcon attrs={current} />
          <SourceText attrs={current} />
          {current.kind === "url" && current.href && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Open link"
              onClick={() =>
                window.open(current.href ?? "", "_blank", "noopener,noreferrer")
              }
            >
              <ExternalLink />
            </Button>
          )}
          {current.kind === "note" && current.noteId && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Open page"
              onClick={() => onOpenNote(current.noteId)}
            >
              <ExternalLink />
            </Button>
          )}
          {open.editable && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Remove footnote"
              onClick={() => {
                removeFootnote(editor, open.pos);
                onDone();
              }}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      )}

      {open.editable && (
        <>
          <div className="px-3 pt-2 pb-3">
            <input
              autoFocus
              value={input}
              placeholder="Paste a link, find a page, or type a source…"
              aria-label="Footnote source"
              role="combobox"
              aria-expanded={options.length > 0}
              aria-controls="footnote-options"
              className="h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-base transition-colors duration-(--motion-fast) outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm"
              onChange={(event) => {
                setInput(event.target.value);
                setActive(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActive((i) => Math.min(i + 1, options.length - 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActive((i) => Math.max(i - 1, 0));
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  pick(options[safeActive]);
                }
              }}
            />
          </div>
          {options.length === 0 && (
            <ul className="grid gap-1.5 border-t px-4 py-3 text-xs text-muted-foreground">
              <li className="flex items-center gap-2">
                <Globe className="size-3.5 shrink-0" /> Paste a link to a web
                page
              </li>
              <li className="flex items-center gap-2">
                <FileText className="size-3.5 shrink-0" /> Type part of a page
                title
              </li>
              <li className="flex items-center gap-2">
                <Quote className="size-3.5 shrink-0" /> Or type a book, a
                person, anything
              </li>
            </ul>
          )}
          <ul
            id="footnote-options"
            role="listbox"
            aria-label="Sources"
            className={cn(
              "min-w-0 overflow-y-auto border-t p-1",
              options.length === 0 && "hidden",
            )}
          >
            {options.map((option, index) => (
              <li
                key={option.key}
                role="option"
                aria-selected={index === safeActive}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  className={cn(
                    "flex w-full min-w-0 items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm transition-colors duration-(--motion-fast)",
                    index === safeActive && "bg-muted",
                  )}
                  onMouseMove={() => setActive(index)}
                  onClick={() => pick(option)}
                >
                  {option.note ? (
                    <NoteIconView
                      icon={option.note.icon}
                      className="shrink-0"
                    />
                  ) : (
                    <SourceIcon attrs={option.attrs} />
                  )}
                  <SourceText attrs={option.attrs} />
                  <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground">
                    {option.attrs.kind === "url"
                      ? "Link"
                      : option.attrs.kind === "note"
                        ? "Page"
                        : "Text"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** A link as its site and path, a page as its title, text in quotes. */
export function SourceText({ attrs }: { attrs: FootnoteAttrs }) {
  if (attrs.kind === "url" && attrs.href && !attrs.label) {
    let site = attrs.href;
    let rest = "";
    try {
      const url = new URL(attrs.href);
      site = url.hostname.replace(/^www\./, "");
      rest = decodeURI(`${url.pathname}${url.search}`).replace(/^\/$/, "");
    } catch {
      // Not a URL: shown whole.
    }
    return (
      <span className="flex min-w-0 flex-1 items-baseline gap-1">
        <span className="shrink-0 font-medium">{site}</span>
        <span className="min-w-0 truncate text-xs text-muted-foreground">
          {rest}
        </span>
      </span>
    );
  }
  const text = footnoteSource(attrs) || "No source";
  return (
    <span className="min-w-0 flex-1 truncate">
      {attrs.kind === "text" ? `“${text}”` : text}
    </span>
  );
}

/** The site icon of a link, a page icon, or quote marks for text. */
export function SourceIcon({ attrs }: { attrs: FootnoteAttrs }) {
  if (attrs.kind === "url") {
    let host = "";
    try {
      host = new URL(attrs.href ?? "").hostname;
    } catch {
      // Not a URL: the globe below.
    }
    return host ? (
      <img
        src={googleFaviconUrl(host)}
        alt=""
        className="size-4 shrink-0 rounded-sm"
        referrerPolicy="no-referrer"
      />
    ) : (
      <Globe className="size-4 shrink-0 text-muted-foreground" />
    );
  }
  if (attrs.kind === "note") {
    return <FileText className="size-4 shrink-0 text-muted-foreground" />;
  }
  return <Quote className="size-4 shrink-0 text-muted-foreground" />;
}
