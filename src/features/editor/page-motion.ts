import { useLayoutEffect, type RefObject } from "react";
import {
  EASE_CALM_CSS,
  isExpressive,
  pageTransition,
  playPage,
  prefersReducedMotion,
  speedFactor,
  type PageDirection,
  type PageEnter,
} from "@/lib/motion";
import { pageFamily } from "@/features/notes/tree";
import { cheerMascot } from "@/features/guide/mascot-cheer";
import type { Note, NoteSort } from "@/features/notes/types";

/** A note opened this soon after it was made rises in (Paper Rise, D130). */
const FRESH_MS = 5000;

/** The page shown last in this tab; the first page of a session does not animate (D84). */
let lastShown: string | null = null;
/** New pages that already rose in, so going back to one within FRESH_MS slides as usual. */
const risen = new Set<string>();

const isPhone = () => window.matchMedia("(max-width: 767.98px)").matches;

/** Where `noteId` sits against `previousId` among the rows of the Notes column. */
function listDirection(previousId: string, noteId: string): PageDirection {
  const before = document.querySelector(`[data-note-row="${previousId}"]`);
  const after = document.querySelector(`[data-note-row="${noteId}"]`);
  if (!before || !after) return 0;
  return before.compareDocumentPosition(after) &
    Node.DOCUMENT_POSITION_FOLLOWING
    ? 1
    : -1;
}

/**
 * Living Notebook page enter (D130). Runs once when a note's editor mounts
 * (each note mounts its own editor already, D84), on the page sheet and title
 * row, which sit outside ProseMirror: nothing remounts, the cursor and scroll
 * stay, and typing works while it plays. A sub-page of the same family turns
 * like a tab (Page Flip in Expressive), another note slides from its side of
 * the list (Paper Slide), a new note rises (Paper Rise), and Expressive writes
 * the title in (Ink Reveal). Secret pages only mount here once open, and the
 * page they leave is removed at once, never faded out.
 */
export function usePageEnterMotion(
  paperRef: RefObject<HTMLElement | null>,
  titleRef: RefObject<HTMLElement | null>,
  note: Note,
  bookNotes: Note[],
  noteSort: NoteSort,
) {
  // Before paint: started later, the new page would show in place for a frame
  // and then jump back to where the animation starts.
  useLayoutEffect(() => {
    const previous = lastShown;
    lastShown = note.id;
    // First page, the same page again (StrictMode, a Secret unlock), or no motion.
    if (!previous || previous === note.id || prefersReducedMotion()) return;
    const family = pageFamily(note.id, bookNotes, noteSort);
    const tabs = family ? [family.parent, ...family.children] : [];
    const from = tabs.findIndex((page) => page.id === previous);
    const isTab = from >= 0;
    // Phones already slide the whole editor screen in from the Notes list.
    if (!isTab && isPhone()) return;
    const chosen = pageTransition(isTab ? "tab" : "note");
    const fresh =
      !risen.has(note.id) && Date.now() - note.createdAt.getTime() < FRESH_MS;
    if (fresh) risen.add(note.id);
    const kind =
      fresh && chosen !== "none" && chosen !== "fade" ? "rise" : chosen;
    const direction: PageDirection = isTab
      ? tabs.findIndex((page) => page.id === note.id) > from
        ? 1
        : -1
      : listDirection(previous, note.id);
    // A sub-page keeps its tabs and breadcrumb still; only its own content moves,
    // and stays visible (glide). Minimal (fade) changes it at once; a new
    // sub-page still rises.
    const tabEnter: PageEnter | null =
      isTab && kind !== "rise" ? (kind === "fade" ? "none" : "glide") : null;
    const paper = paperRef.current;
    const flow =
      paper?.querySelector<HTMLElement>(".page-content-flow") ?? paper;
    playPage(
      isTab && flow
        ? Array.from(flow.children).filter(
            (child) =>
              !child.matches(".note-cover-slot") &&
              !child.matches(".note-cover-leaving") &&
              !child.matches(".note-cover-icon") &&
              !child.matches(".note-breadcrumb") &&
              !child.querySelector(".page-tabs"),
          )
        : paper,
      tabEnter ?? kind,
      direction,
    );
    if (fresh) cheerMascot();
    if (isExpressive() && !isTab && kind !== "none") {
      inkReveal(titleRef.current);
    }
    // Mount only: later renders of the same note must never replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Ink Reveal: the title is written in from the start of the line, once (Expressive). */
function inkReveal(element: HTMLElement | null) {
  if (!element) return;
  const rtl = getComputedStyle(element).direction === "rtl";
  element.animate(
    [
      {
        clipPath: rtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)",
        opacity: 0.4,
      },
      { clipPath: "inset(0 0 0 0)", opacity: 1 },
    ],
    {
      duration: 420 * speedFactor(),
      delay: 60 * speedFactor(),
      easing: EASE_CALM_CSS,
    },
  );
}
