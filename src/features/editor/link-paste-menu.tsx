import { useEditorState, type Editor } from "@tiptap/react";
import { createPortal } from "react-dom";
import { Link2, PanelTop, Play, SquareStack } from "lucide-react";
import { cn } from "@/lib/utils";
import { embedFor } from "./embeds";
import {
  choosePasted,
  offerChoices,
  pasteOffer,
  type OfferChoice,
} from "./link-preview";

const LABELS: Record<OfferChoice, string> = {
  link: "Link",
  banner: "Banner",
  embed: "Embed",
  page: "Embed page",
};

const ICONS = { link: Link2, banner: PanelTop, embed: Play, page: SquareStack };

/**
 * After a link is pasted alone on a line (D124): Link, Banner or Embed, under
 * the link. Arrows and Enter pick; Esc, typing or clicking away keeps the link.
 */
export function LinkPasteMenu({ editor }: { editor: Editor }) {
  const offer = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e && !e.isDestroyed ? pasteOffer(e.state) : null,
  });
  if (!offer || editor.isDestroyed) return null;
  const line = editor.state.doc.nodeAt(offer.pos);
  if (!line) return null;
  let rect: { left: number; bottom: number };
  try {
    const start = editor.view.coordsAtPos(offer.pos + 1);
    rect = { left: start.left, bottom: start.bottom };
  } catch {
    return null;
  }
  const choices = offerChoices(offer.href);
  const provider = embedFor(offer.href)?.provider;

  return createPortal(
    <div
      role="menu"
      aria-label="Paste link as"
      className="motion-pop fixed z-50 flex origin-top-left flex-col rounded-lg border bg-popover p-1 text-sm shadow-md"
      style={{
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 200)),
        top: rect.bottom + 6,
      }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <p className="px-2 pt-0.5 pb-1 text-xs text-muted-foreground">Paste as</p>
      {choices.map((choice, index) => {
        const Icon = ICONS[choice];
        return (
          <button
            key={choice}
            type="button"
            role="menuitem"
            className={cn(
              "flex min-w-40 items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors duration-(--motion-fast) [&_svg]:size-4 [&_svg]:text-muted-foreground",
              index === offer.selected && "bg-muted",
            )}
            onClick={() => choosePasted(editor.view, choice)}
          >
            <Icon />
            <span className="flex-1">{LABELS[choice]}</span>
            {choice === "embed" && provider && (
              <span className="text-xs text-muted-foreground">{provider}</span>
            )}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}
