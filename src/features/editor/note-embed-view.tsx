import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import {
  EditorContent,
  NodeViewWrapper,
  useEditor,
  type JSONContent,
  type NodeViewProps,
} from "@tiptap/react";
import {
  ExternalLink,
  FileQuestion,
  FileText,
  Lock,
  PictureInPicture2,
} from "lucide-react";
import { HintTooltip } from "@/components/ui/tooltip";
import { notePath, resolveNoteParam } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useBooks } from "@/features/books/api";
import { useAllNotes } from "@/features/notes/api";
import { NoteIconView } from "@/features/notes/note-icon-view";
import type { Note } from "@/features/notes/types";
import { useReferenceStore } from "@/features/reference/reference-store";
import { editorExtensions, parseContent } from "./extensions";
import { embeddedPart } from "./note-embed";

/** Embeds inside embeds go at most this deep; deeper ones show as a link. */
const MAX_DEPTH = 2;

/**
 * The notes around an embed, outermost first: the note being edited, then each
 * embedded note. A note already in the chain is not embedded again (A in B in A).
 */
const EmbedChain = createContext<readonly string[]>([]);
export const EmbedChainProvider = EmbedChain.Provider;

const Box = ({
  children,
  selected,
}: {
  children: React.ReactNode;
  selected: boolean;
}) => (
  <NodeViewWrapper
    className={cn("note-embed my-2", selected && "is-selected")}
    contentEditable={false}
  >
    {children}
  </NodeViewWrapper>
);

/** A one-line box: a lock, a missing page, a page too deep to show. */
function Notice({
  icon,
  text,
  action,
}: {
  icon: React.ReactNode;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="note-embed-frame flex min-w-0 items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2.5 text-sm text-muted-foreground">
      {icon}
      <span className="min-w-0 flex-1 truncate">{text}</span>
      {action}
    </div>
  );
}

/**
 * Embedded note (D125). Without a note id (a shared page strips it) it shows
 * only that a private page is embedded.
 */
export function NoteEmbedView(props: NodeViewProps) {
  const noteId = props.node.attrs.noteId as string | null;
  if (!noteId) {
    return (
      <Box selected={props.selected}>
        <Notice
          icon={<Lock className="size-4 shrink-0" />}
          text="Embedded private page"
        />
      </Box>
    );
  }
  return <EmbedBody {...props} noteId={noteId} />;
}

function EmbedBody({
  node,
  editor,
  selected,
  updateAttributes,
  noteId,
}: NodeViewProps & { noteId: string }) {
  const navigate = useNavigate();
  const chain = useContext(EmbedChain);
  const { data: notes, isPending } = useAllNotes();
  const { data: books } = useBooks();
  const blockId = (node.attrs.blockId as string | null) ?? null;
  const page = notes ? resolveNoteParam(noteId, notes) : undefined;
  const title = page
    ? page.title.trim() || "Untitled"
    : String(node.attrs.title || "Untitled");

  // Keep the stored id the note's own id (a pasted link may hold its public
  // id) and its title current, for Backlinks and Markdown. Not an edit of
  // this note: saved with its next real change.
  const secret = Boolean(page?.secret);
  const storedTitle = secret ? "Secret page" : title;
  useEffect(() => {
    if (!page || !editor.isEditable || chain.length > 1) return;
    if (node.attrs.noteId === page.id && node.attrs.title === storedTitle) {
      return;
    }
    updateAttributes({ noteId: page.id, title: storedTitle });
  }, [page, storedTitle, node.attrs, editor, updateAttributes, chain.length]);

  const open = (event: React.MouseEvent) => {
    if (!page) return;
    const path = `${notePath(
      books?.find((b) => b.id === page.bookId),
      page,
    )}${blockId ? `#block-${blockId}` : ""}`;
    if (event.metaKey || event.ctrlKey) window.open(path, "_blank", "noopener");
    else void navigate(path);
  };

  if (isPending && !page) {
    return (
      <Box selected={selected}>
        <Notice
          icon={<FileText className="size-4 shrink-0" />}
          text="Loading embedded page…"
        />
      </Box>
    );
  }
  if (!page) {
    return (
      <Box selected={selected}>
        <Notice
          icon={<FileQuestion className="size-4 shrink-0" />}
          text={`Page not found: ${String(node.attrs.title || "Untitled")}`}
        />
      </Box>
    );
  }
  // Secret pages never show their content in another page (D72).
  if (page.secret) {
    return (
      <Box selected={selected}>
        <Notice
          icon={<Lock className="size-4 shrink-0" />}
          text="Secret page"
        />
      </Box>
    );
  }
  const tooDeep = chain.length > MAX_DEPTH || chain.includes(page.id);

  return (
    <Box selected={selected}>
      <div className="note-embed-frame overflow-hidden rounded-lg border">
        <div className="flex min-w-0 items-center gap-1 border-b bg-muted/30 py-1 pr-1 pl-3 text-sm">
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-medium hover:underline"
            onClick={open}
          >
            {page.icon ? (
              <NoteIconView icon={page.icon} className="shrink-0" />
            ) : (
              <FileText className="size-4 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate">{title}</span>
            {blockId && (
              <span className="shrink-0 text-xs font-normal text-muted-foreground">
                · block
              </span>
            )}
          </button>
          <HintTooltip label="Open in Reference View" side="top">
            <button
              type="button"
              aria-label="Open in Reference View"
              className="inline-flex size-7 items-center justify-center rounded text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground [&_svg]:size-3.5"
              onClick={() =>
                useReferenceStore.getState().openReference(page.id, { blockId })
              }
            >
              <PictureInPicture2 />
            </button>
          </HintTooltip>
          <HintTooltip label="Open page" side="top">
            <button
              type="button"
              aria-label="Open page"
              className="inline-flex size-7 items-center justify-center rounded text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground [&_svg]:size-3.5"
              onClick={open}
            >
              <ExternalLink />
            </button>
          </HintTooltip>
        </div>
        {tooDeep ? (
          <p className="px-3 py-2.5 text-sm text-muted-foreground">
            {chain.includes(page.id)
              ? "This page is already shown above."
              : "Open the page to see more."}
          </p>
        ) : (
          <EmbedChain.Provider value={[...chain, page.id]}>
            <EmbeddedContent page={page} blockId={blockId} />
          </EmbedChain.Provider>
        )}
      </div>
    </Box>
  );
}

/** Taller content is cut here until "Show more". */
const COLLAPSED_PX = 420;

function EmbeddedContent({
  page,
  blockId,
}: {
  page: Note;
  blockId: string | null;
}) {
  const content = useMemo(
    () => embeddedPart(parseContent(page.content), blockId),
    [page.content, blockId],
  );
  // Draw the page only once it is near the screen: many embeds stay quick.
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = holder.current;
    if (!element || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "400px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  if (!content) {
    return (
      <p className="px-3 py-2.5 text-sm text-muted-foreground">
        This block is no longer in the page.
      </p>
    );
  }
  return (
    <div ref={holder} className="min-h-12">
      {near && <ReadOnlyPage content={content} />}
    </div>
  );
}

function ReadOnlyPage({ content }: { content: JSONContent }) {
  const [expanded, setExpanded] = useState(false);
  const [tall, setTall] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const editor = useEditor({
    extensions: editorExtensions,
    content,
    editable: false,
    editorProps: {
      attributes: { class: "minotely-editor note-embed-content outline-none" },
    },
  });

  // Live: the other note's changes show here as they sync.
  const json = useMemo(() => JSON.stringify(content), [content]);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (JSON.stringify(editor.getJSON()) === json) return;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [editor, json, content]);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setTall(element.scrollHeight > COLLAPSED_PX + 40),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const cut = tall && !expanded;
  return (
    <div className="relative">
      <div
        ref={box}
        className="overflow-hidden px-3 py-1"
        style={cut ? { maxHeight: COLLAPSED_PX } : undefined}
      >
        <EditorContent editor={editor} />
      </div>
      {tall && (
        <div
          className={cn(
            "flex justify-center pb-2",
            cut &&
              "absolute inset-x-0 bottom-0 bg-linear-to-t from-background via-background/90 to-transparent pt-10",
          )}
        >
          <button
            type="button"
            className="rounded-md border bg-background px-2.5 py-1 text-xs text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        </div>
      )}
    </div>
  );
}
