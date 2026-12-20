import { Extension } from "@tiptap/react";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import {
  getMatchHighlights,
  getSearchState,
  search,
  SearchQuery,
  setSearchState,
} from "prosemirror-search";

/**
 * Find and replace in the open note (D59), on `prosemirror-search`: every
 * match is highlighted, the current one is the selection. Matches stay inside
 * one paragraph, heading or list line.
 */
export const FindReplace = Extension.create({
  name: "findReplace",
  addProseMirrorPlugins() {
    return [search()];
  },
});

export type FindQuery = {
  search: string;
  replace: string;
  caseSensitive: boolean;
};

/** Find bar state, kept by the editor panel so it survives closing the bar. */
export type FindState = FindQuery & {
  open: boolean;
  showReplace: boolean;
  /** Where the cursor was when the bar opened; typing searches from there. */
  anchor: number;
  /** Changes on every open request, to focus the search box again. */
  focusKey: number;
};

export const INITIAL_FIND: FindState = {
  open: false,
  search: "",
  replace: "",
  caseSensitive: false,
  showReplace: false,
  anchor: 0,
  focusKey: 0,
};

/** Sets what is highlighted; an empty search clears the highlights. */
export function setFindQuery(view: EditorView, query: FindQuery) {
  view.dispatch(
    setSearchState(
      view.state.tr,
      new SearchQuery({
        search: query.search,
        replace: query.replace,
        caseSensitive: query.caseSensitive,
        // `\n` in the box is two characters, not a line break.
        literal: true,
      }),
    ),
  );
}

/** Selects the first match at or after `from` (wrapping) and scrolls to it. */
export function revealMatchFrom(view: EditorView, from: number) {
  const { state } = view;
  const query = getSearchState(state)?.query;
  if (!query?.valid) return;
  const start = Math.min(from, state.doc.content.size);
  const match = query.findNext(state, start) ?? query.findNext(state, 0);
  if (!match) return;
  view.dispatch(
    state.tr
      .setSelection(TextSelection.create(state.doc, match.from, match.to))
      .scrollIntoView(),
  );
}

/** How many matches, and which one is selected (1-based, 0 when none is). */
export function findCounts(state: EditorState) {
  const matches = getMatchHighlights(state)
    .find()
    .sort((a, b) => a.from - b.from);
  const { from, to } = state.selection;
  const index = matches.findIndex((m) => m.from === from && m.to === to);
  return { total: matches.length, current: index + 1 };
}

export {
  findNext,
  findPrev,
  replaceAll,
  replaceNext,
} from "prosemirror-search";

/**
 * Scrolls the current match into view. ProseMirror's own `scrollIntoView`
 * follows the DOM selection, which stays in the find input, so it does not
 * scroll while the find bar has focus.
 */
export function scrollToActiveMatch(view: EditorView) {
  view.dom
    .querySelector(".ProseMirror-active-search-match")
    ?.scrollIntoView({ block: "center", inline: "nearest" });
}
