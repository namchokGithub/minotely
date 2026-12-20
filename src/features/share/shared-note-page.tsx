import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useParams } from "react-router";
import { EditorContent, useEditor } from "@tiptap/react";
import { Clock, Eye, FileX2, Globe } from "lucide-react";
import { Spinner } from "@/components/spinner";
import { editorExtensions } from "@/features/editor/extensions";
import { textFontsOf } from "@/features/editor/text-font";
import { NoteIconView } from "@/features/notes/note-icon-view";
import { fontStack, useWebFont, useWebFonts } from "@/features/settings/fonts";
import { cn } from "@/lib/utils";
import { fetchSharedNote } from "./api";
import {
  EMPTY_SHARED_DOC,
  formatTimeRemaining,
  isValidShareToken,
  type SharedNoteDocument,
} from "./types";

function parseSharedDoc(raw: string) {
  try {
    return JSON.parse(raw || EMPTY_SHARED_DOC);
  } catch {
    return JSON.parse(EMPTY_SHARED_DOC);
  }
}

export function SharedNoteView({
  shared,
  previewBanner,
}: {
  shared: SharedNoteDocument;
  previewBanner?: boolean;
}) {
  const fontFamily = shared.fontFamily ?? "sans";
  useWebFont(fontFamily);

  const initialContent = useMemo(
    () => parseSharedDoc(shared.content),
    [shared.content],
  );

  const editor = useEditor(
    {
      extensions: editorExtensions,
      content: initialContent,
      editable: false,
      editorProps: {
        attributes: {
          class: "minotely-editor outline-none",
        },
      },
    },
    [initialContent],
  );

  const inlineFonts = editor ? textFontsOf(editor.state.doc) : "";
  useWebFonts(inlineFonts);

  useEffect(() => {
    if (previewBanner) return;
    const prev = document.title;
    const name = shared.title.trim();
    document.title = name ? `Minotely | ${name}` : "Minotely";
    return () => {
      document.title = prev;
    };
  }, [shared.title, previewBanner]);

  const bg = shared.background;
  const hasBgImage = Boolean(bg?.imageUrl);
  const bgOpacity = bg ? bg.opacity / 100 : 1;
  const bgBrightness = bg ? 1 + bg.brightness / 100 : 1;

  return (
    <div
      className={cn(
        "relative flex min-h-dvh flex-col bg-background text-foreground",
        previewBanner && "min-h-full",
      )}
    >
      {/* Minimal public header: no Library, Books, Notes, or editing controls. */}
      <header className="sticky top-0 z-20 flex h-11 shrink-0 items-center justify-between gap-3 border-b bg-background/90 px-4 text-xs backdrop-blur">
        <div className="flex min-w-0 items-center gap-2">
          <img
            src="/logo.png"
            alt=""
            className="size-4 shrink-0 rounded-xs"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
          <span className="font-semibold tracking-tight">Minotely</span>
          <span className="inline-flex items-center gap-1 rounded-full border bg-muted/60 px-2 py-0.5 text-[11px] text-muted-foreground">
            {previewBanner ? (
              <>
                <Eye className="size-3" aria-hidden />
                Visitor preview
              </>
            ) : (
              <>
                <Globe className="size-3" aria-hidden />
                {shared.mode === "live" ? "Live" : "Snapshot"} · Read-only
              </>
            )}
          </span>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
          <Clock className="size-3" aria-hidden />
          {formatTimeRemaining(shared.expiresAt)}
        </span>
      </header>

      {/* Page canvas */}
      <div
        className="relative flex-1 overflow-y-auto"
        style={
          bg?.color && !hasBgImage ? { backgroundColor: bg.color } : undefined
        }
      >
        {hasBgImage && bg && (
          <div
            aria-hidden
            className="pointer-events-none fixed inset-0 z-0 bg-cover bg-no-repeat"
            style={{
              backgroundImage: `url("${bg.imageUrl}")`,
              backgroundPosition: `${bg.x ?? 50}% ${bg.y ?? 50}%`,
              backgroundSize:
                bg.zoom && bg.zoom !== 100 ? `${bg.zoom}%` : "cover",
              opacity: bgOpacity,
              filter:
                bgBrightness !== 1 ? `brightness(${bgBrightness})` : undefined,
            }}
          />
        )}

        <article
          style={
            {
              fontFamily: fontStack(fontFamily),
            } as CSSProperties
          }
          className={cn(
            `paper-${shared.paperStyle}`,
            "relative z-10 mx-auto flex min-h-[calc(100dvh-2.75rem)] w-full max-w-3xl flex-col bg-background px-4 pt-6 pb-16 sm:px-8 sm:pt-8",
            (shared.paperStyle === "lined" || shared.paperStyle === "margin") &&
              "pl-14 before:absolute before:inset-y-0 before:left-9 before:w-0.5 before:bg-red-500/75 sm:pl-20 sm:before:left-12 dark:before:bg-red-400/60",
          )}
        >
          {shared.cover && (
            <div className="relative -mx-4 -mt-6 mb-4 h-44 overflow-hidden sm:-mx-8 sm:-mt-8 sm:h-56">
              <div
                className="size-full bg-cover bg-no-repeat"
                style={{
                  backgroundImage: `url("${shared.cover.imageUrl}")`,
                  backgroundPosition: `${shared.cover.x}% ${shared.cover.y}%`,
                  backgroundSize:
                    shared.cover.zoom !== 100
                      ? `${shared.cover.zoom}%`
                      : "cover",
                }}
              />
            </div>
          )}

          {shared.cover && shared.icon && (
            <div className="note-cover-icon">
              <span className="flex size-16 items-center justify-center rounded-xl border bg-background text-4xl shadow-xs">
                <NoteIconView icon={shared.icon} className="size-10" />
              </span>
            </div>
          )}

          <div className="note-title-row mb-4 flex items-center gap-2.5">
            {!shared.cover && shared.icon && (
              <span className="flex size-9 shrink-0 items-center justify-center text-2xl">
                <NoteIconView icon={shared.icon} className="size-7" />
              </span>
            )}
            <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight sm:text-3xl">
              {shared.title.trim() || "Untitled"}
            </h1>
          </div>

          <div className="note-content flex-1">
            {editor && <EditorContent editor={editor} />}
          </div>
        </article>
      </div>
    </div>
  );
}

export default function SharedNotePage() {
  const { shareToken } = useParams();
  const validToken = isValidShareToken(shareToken) ? shareToken : null;
  const [result, setResult] = useState<{
    token: string;
    doc: SharedNoteDocument | null;
  } | null>(null);

  useEffect(() => {
    if (!validToken) return;
    let cancelled = false;
    fetchSharedNote(validToken).then((doc) => {
      if (!cancelled) setResult({ token: validToken, doc });
    });
    return () => {
      cancelled = true;
    };
  }, [validToken]);

  const loading = Boolean(validToken && result?.token !== validToken);
  const doc = validToken && result?.token === validToken ? result.doc : null;

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background text-muted-foreground">
        <Spinner className="size-5" />
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-center text-foreground">
        <div className="flex size-12 items-center justify-center rounded-full border bg-muted/40 text-muted-foreground">
          <FileX2 className="size-5" aria-hidden />
        </div>
        <h1 className="text-base font-semibold">
          This shared note is no longer available
        </h1>
        <p className="max-w-sm text-xs text-muted-foreground">
          The link may have expired, been regenerated, or been turned off by its
          owner.
        </p>
      </div>
    );
  }

  return <SharedNoteView shared={doc} />;
}
