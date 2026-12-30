import { useEffect, useRef, type MouseEvent } from "react";
import { Link } from "react-router";
import { Tabs } from "radix-ui";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ExternalLink, FilePlus, PictureInPicture2, Plus } from "lucide-react";
import { AppContextMenu } from "@/components/app-context-menu";
import { contextKit } from "@/components/menu-kit";
import { HintTooltip } from "@/components/ui/tooltip";
import { DURATION, EASE_CALM_CSS } from "@/lib/motion";
import { ActiveIndicator } from "@/components/active-indicator";
import { notePath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useUid } from "@/features/auth/auth-context";
import { useBooks } from "@/features/books/api";
import { isSecretClosed } from "@/features/notes/api";
import { NoteIconView } from "@/features/notes/note-icon-view";
import { placeNote, siblingDrop } from "@/features/notes/reorder";
import { useAddSubPage } from "@/features/notes/sub-pages";
import { bookPageRoom, canAddChild, pageFamily } from "@/features/notes/tree";
import type { Note } from "@/features/notes/types";
import { useReferenceStore } from "@/features/reference/reference-store";
import { useNoteSort } from "@/stores/ui-store";
import { preloadCoverImage } from "./cover-transition";

const titleOf = (note: Note) => note.title.trim() || "Untitled";

/**
 * Page tabs (D127): another view of the sub-pages in the Notes column, with
 * the same pages and order. Tabs open pages; in Sort: Custom sub-page tabs
 * drag to reorder, saved as the same `order` the Notes column uses.
 */
export function PageTabs({
  note,
  bookNotes,
}: {
  note: Note;
  bookNotes: Note[];
}) {
  const uid = useUid();
  const noteSort = useNoteSort(note.bookId);
  const addSubPage = useAddSubPage();
  const family = pageFamily(note.id, bookNotes, noteSort);
  const sortable = noteSort === "custom";
  // A drag ends with a click on the dragged tab; it must not open it.
  const dragged = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 6 },
    }),
  );

  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[data-state="active"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [note.id]);

  // Gently preload sibling subpage covers so switching tabs crossfades smoothly.
  useEffect(() => {
    if (!family) return;
    const peers = [family.parent, ...family.children].filter(
      (page) => page.id !== note.id && page.cover && !isSecretClosed(page),
    );
    if (peers.length === 0) return;
    const timer = window.setTimeout(() => {
      for (const peer of peers) preloadCoverImage(peer.cover);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [family, note.id]);

  if (!family) return null;
  const { parent, children } = family;
  const canAdd =
    canAddChild(parent.id, bookNotes) &&
    bookPageRoom(parent.bookId, bookNotes) > 0;

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    window.setTimeout(() => (dragged.current = false));
    const moved = children.find((n) => n.id === active.id);
    const target = children.find((n) => n.id === over?.id);
    if (!moved || !target) return;
    const drop = siblingDrop(moved, target, bookNotes);
    if (drop) placeNote(uid, moved, drop);
  };

  const guardClick = (event: MouseEvent) => {
    if (dragged.current) event.preventDefault();
  };

  return (
    <Tabs.Root value={note.id} activationMode="manual">
      <div className="page-tabs mb-2 flex min-w-0 items-end gap-1 border-b">
        <Tabs.List
          ref={listRef}
          aria-label="Page tabs"
          className="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto [scrollbar-width:none]"
        >
          <PageTab
            tab={parent}
            active={note.id === parent.id}
            onClick={guardClick}
          />
          <span
            aria-hidden="true"
            className="mx-1 mb-2 h-4 w-px shrink-0 bg-border"
          />
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={() => (dragged.current = true)}
            onDragCancel={() => (dragged.current = false)}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={children.map((n) => n.id)}
              strategy={horizontalListSortingStrategy}
              disabled={!sortable}
            >
              {children.map((child) => (
                <SortableTab
                  key={child.id}
                  tab={child}
                  active={note.id === child.id}
                  onClick={guardClick}
                />
              ))}
            </SortableContext>
          </DndContext>
        </Tabs.List>
        {canAdd && (
          <HintTooltip label="Add sub-page" side="bottom">
            <button
              type="button"
              aria-label="Add sub-page"
              className="mb-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground [&_svg]:size-4"
              onClick={() => addSubPage(parent)}
            >
              <Plus />
            </button>
          </HintTooltip>
        )}
      </div>
    </Tabs.Root>
  );
}

function SortableTab(props: {
  tab: Note;
  active: boolean;
  onClick: (event: MouseEvent) => void;
}) {
  const { setNodeRef, listeners, transform, transition, isDragging } =
    useSortable({
      id: props.tab.id,
      // Neighbours make room with the motion system's calm curve (D84).
      transition: { duration: DURATION.slow * 1000, easing: EASE_CALM_CSS },
    });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={cn("shrink-0", isDragging && "relative z-10 opacity-80")}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <PageTab {...props} />
    </div>
  );
}

function PageTab({
  tab,
  active,
  onClick,
}: {
  tab: Note;
  active: boolean;
  onClick: (event: MouseEvent) => void;
}) {
  const { data: books = [] } = useBooks();
  const addSubPage = useAddSubPage();
  const href = notePath(
    books.find((b) => b.id === tab.bookId),
    tab,
  );
  const title = titleOf(tab);
  const k = contextKit;

  return (
    <AppContextMenu
      label={`Actions for ${title}`}
      menu={
        <>
          <k.Item onSelect={() => window.open(href, "_blank", "noopener")}>
            <ExternalLink /> Open in new tab
          </k.Item>
          {!isSecretClosed(tab) && (
            <k.Item
              onSelect={() =>
                useReferenceStore.getState().openReference(tab.id)
              }
            >
              <PictureInPicture2 /> Open in Reference View
            </k.Item>
          )}
          <k.Item onSelect={() => addSubPage(tab)}>
            <FilePlus /> Add sub-page
          </k.Item>
        </>
      }
    >
      <Tabs.Trigger value={tab.id} asChild>
        <Link
          to={href}
          draggable={false}
          onClick={onClick}
          onPointerEnter={() => {
            if (!active && !isSecretClosed(tab)) preloadCoverImage(tab.cover);
          }}
          onFocus={() => {
            if (!active && !isSecretClosed(tab)) preloadCoverImage(tab.cover);
          }}
          className={cn(
            "relative flex h-8 max-w-48 shrink-0 items-center gap-1.5 rounded-t-md px-2.5 text-sm whitespace-nowrap outline-none transition-colors duration-(--motion-fast) focus-visible:ring-2 focus-visible:ring-ring/50",
            active
              ? "font-medium text-foreground"
              : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
          )}
        >
          <NoteIconView icon={tab.icon} className="shrink-0" />
          <span className="truncate">{title}</span>
          {active && (
            <ActiveIndicator
              layoutId="page-tab-active"
              className="absolute inset-x-1.5 -bottom-px h-0.5 rounded-full bg-foreground"
            />
          )}
        </Link>
      </Tabs.Trigger>
    </AppContextMenu>
  );
}
