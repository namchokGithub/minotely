import { Extension } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  Plugin,
  PluginKey,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { forEachEntry, graphemeCount, topStoredWords } from "./word-stats";

/**
 * Inline Autocomplete (D53): while typing, the rest of a word or two-word
 * phrase already used in this page (or, D62, in any note on this device)
 * shows as faint ghost text at the cursor, and up to three choices show in a
 * small bar above it (D63); after a word and a space, the bar offers the next
 * word. Tab accepts the first; ↑ enters the bar, ←/→ choose, Enter accepts,
 * ↓ or Esc leave it. Nothing reaches the note until a choice is accepted.
 */

const words = new Intl.Segmenter("th", { granularity: "word" });

const MIN_PREFIX_GRAPHEMES = 2;
/** Common Thai words are offered only from this many typed characters (less noise). */
const MIN_COMMON_PREFIX_GRAPHEMES = 3;
/** A suggestion must add at least this many characters (D53). */
const MIN_REST_GRAPHEMES = 2;
/** Words typed before the cursor that are tried together as one prefix. */
const MAX_TAIL_WORDS = 3;
/** Extra score for words used in the block at the cursor, less further away. */
const NEAR_BONUS = 3;
const REBUILD_DELAY_MS = 300;

/** Word or phrase: how often it appears and how close (in blocks) to the cursor. */
type IndexEntry = { count: number; distance: number };
type WordIndex = Map<string, IndexEntry>;

type GhostState = {
  enabled: boolean;
  composing: boolean;
  index: WordIndex;
  suggestion: Suggestion | null;
};

/** One choice: the text to insert at the cursor, and the word shown in the bar. */
export type SuggestionItem = { rest: string; label: string };

/**
 * Choices at `pos` (the cursor). `complete`: the rest of the word being typed
 * (ghost text, Tab); `next`: the word after a space (bar only). `active` is
 * the choice selected in the bar, or -1 while typing.
 */
export type Suggestion = {
  pos: number;
  kind: "complete" | "next";
  items: SuggestionItem[];
  active: number;
};

type GhostMeta = Partial<
  Pick<GhostState, "enabled" | "composing" | "index">
> & {
  dismiss?: boolean;
  /** Select a choice in the bar (-1: back to typing). */
  active?: number;
};

/** Choices shown in the bar. */
const MAX_ITEMS = 3;

export const ghostSuggestKey = new PluginKey<GhostState>("ghostSuggest");

/** Common Thai words (D53), most frequent first; loaded when suggestions turn on. */
let thaiWords: string[] | null = null;
let thaiWordsLoading = false;

function loadThaiWords() {
  if (thaiWords || thaiWordsLoading) return;
  thaiWordsLoading = true;
  import("./thai-words")
    .then(({ THAI_WORDS }) => {
      thaiWords = THAI_WORDS.split("\n");
    })
    .catch((error: unknown) => {
      thaiWordsLoading = false;
      console.error("Loading Thai words failed", error);
    });
}

function addEntry(index: WordIndex, key: string, distance: number) {
  const entry = index.get(key);
  if (entry) {
    entry.count += 1;
    entry.distance = Math.min(entry.distance, distance);
  } else {
    index.set(key, { count: 1, distance });
  }
}

/** Words of one text block, and the two-word phrases of neighboring words. */
function addToIndex(index: WordIndex, text: string, distance: number) {
  forEachEntry(text, (entry) => addEntry(index, entry, distance));
}

/**
 * The words that end at `offset`, last first: up to MAX_TAIL_WORDS, joined
 * directly (Thai) or by one space. Empty when the cursor is not at a word's
 * end. A Thai word still being typed is often cut into pieces ("ประเท" →
 * "ประ" + "เท"), so the pieces are tried together.
 */
function tailWords(text: string, offset: number): number[] {
  const parts = [...words.segment(text.slice(0, offset))];
  const starts: number[] = [];
  let expectWord = true;
  for (
    let i = parts.length - 1;
    i >= 0 && starts.length < MAX_TAIL_WORDS;
    i -= 1
  ) {
    const part = parts[i];
    if (part.isWordLike) {
      starts.push(part.index);
      expectWord = false;
      continue;
    }
    if (expectWord || part.segment !== " ") break;
    expectWord = true;
    const before = parts[i - 1];
    if (!before?.isWordLike) break;
  }
  return starts;
}

/**
 * The page's words, leaving out the words being typed at the cursor, so a
 * half-typed word never suggests itself. Each entry also keeps how far, in
 * blocks, it is from the cursor's block.
 */
function buildIndex(doc: PMNode, cursor: number | null): WordIndex {
  const blocks: string[] = [];
  let cursorBlock = -1;
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.type.spec.code) return false;
    let text = node.textBetween(0, node.content.size, undefined, " ");
    const start = pos + 1;
    if (
      cursor !== null &&
      cursor >= start &&
      cursor <= start + node.content.size
    ) {
      cursorBlock = blocks.length;
      const offset = cursor - start;
      const tail = tailWords(text, offset);
      if (tail.length) text = text.slice(0, tail.at(-1)) + text.slice(offset);
    }
    blocks.push(text);
    return false;
  });
  const index: WordIndex = new Map();
  blocks.forEach((text, i) =>
    addToIndex(
      index,
      text,
      cursorBlock < 0 ? Infinity : Math.abs(i - cursorBlock),
    ),
  );
  return index;
}

/**
 * Up to MAX_ITEMS longer entries that start with `prefix`, ignoring upper and
 * lower case, best first: the page's (most used, with a bonus near the cursor;
 * ties to the shorter), then words from every note on this device (D62), then,
 * for a Thai prefix, common Thai words. The rest must add at least
 * MIN_REST_GRAPHEMES characters and start a new character, not a vowel or tone
 * mark that belongs to the last typed letter: drawn apart from that letter,
 * such marks float ("เพ" + "ิ่ม").
 */
function completions(index: WordIndex, prefix: string): string[] {
  const wanted = prefix.toLowerCase();
  const fitsEntry = (entry: string) =>
    entry.length > prefix.length &&
    // Letters whose lower case has another length cannot be lined up by position.
    entry.toLowerCase().length === entry.length &&
    entry.toLowerCase().startsWith(wanted) &&
    restFits(entry.slice(prefix.length));

  const page: { entry: string; score: number }[] = [];
  for (const [entry, { count, distance }] of index) {
    if (fitsEntry(entry)) {
      page.push({ entry, score: count + NEAR_BONUS / (1 + distance) });
    }
  }
  page.sort((a, b) => b.score - a.score || a.entry.length - b.entry.length);
  const found: string[] = [];
  const add = (entry: string) => {
    const key = entry.toLowerCase();
    if (
      found.length < MAX_ITEMS &&
      !found.some((f) => f.toLowerCase() === key)
    ) {
      found.push(entry);
    }
  };
  for (const { entry } of page) add(entry);
  if (found.length < MAX_ITEMS) {
    for (const entry of topStoredWords(prefix, fitsEntry, MAX_ITEMS))
      add(entry);
  }
  if (
    found.length < MAX_ITEMS &&
    /[\u0E00-\u0E7F]/.test(prefix) &&
    graphemeCount(prefix) >= MIN_COMMON_PREFIX_GRAPHEMES
  ) {
    if (!thaiWords) {
      loadThaiWords();
    } else {
      for (const word of thaiWords) {
        if (found.length >= MAX_ITEMS) break;
        if (fitsEntry(word)) add(word);
      }
    }
  }
  return found;
}

/** The added part starts a new character and adds enough of them. */
function restFits(rest: string) {
  return !/^\p{M}/u.test(rest) && graphemeCount(rest) >= MIN_REST_GRAPHEMES;
}

/** The word shown in the bar: a phrase shows its last word. */
function labelOf(entry: string) {
  return entry.slice(entry.lastIndexOf(" ") + 1);
}

/**
 * Next word after `word` and a space: the second words of stored and page
 * phrases that start with it, best first.
 */
function nextWords(index: WordIndex, word: string): string[] {
  const prefix = `${word} `;
  const wanted = prefix.toLowerCase();
  const fitsEntry = (entry: string) =>
    entry.length > prefix.length &&
    entry.toLowerCase().length === entry.length &&
    entry.toLowerCase().startsWith(wanted) &&
    !entry.slice(prefix.length).includes(" ");
  const page = [...index]
    .filter(([entry]) => fitsEntry(entry))
    .sort(([, a], [, b]) => b.count - a.count)
    .map(([entry]) => entry.slice(prefix.length));
  const found: string[] = [];
  const add = (next: string) => {
    if (found.length < MAX_ITEMS && !found.includes(next)) found.push(next);
  };
  for (const next of page) add(next);
  if (found.length < MAX_ITEMS) {
    for (const entry of topStoredWords(prefix, fitsEntry, MAX_ITEMS)) {
      add(entry.slice(prefix.length));
    }
  }
  return found;
}

/** The choices for the cursor in `state`, or null. */
function suggestionFor(
  state: EditorState,
  index: WordIndex,
): Suggestion | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const { $from } = selection;
  if (!$from.parent.isTextblock || $from.parent.type.spec.code) return null;
  const text = $from.parent.textBetween(
    0,
    $from.parent.content.size,
    undefined,
    " ",
  );
  const offset = $from.parentOffset;
  // Only at the end of a word: next is nothing, a space or punctuation.
  if (/^[^\s.,;:!?)\]}"'”’]/.test(text.slice(offset, offset + 1))) return null;

  // Not while the `/` block menu is being typed (Tab picks from that menu).
  if (/(?:^|\s)\/\S*$/.test(text.slice(0, offset))) return null;

  // After a word and one space: the next word (bar only).
  if (text[offset - 1] === " " && text[offset - 2] !== " ") {
    const tail = tailWords(text, offset - 1);
    if (!tail.length) return null;
    const word = text.slice(tail[0], offset - 1);
    const next = nextWords(index, word);
    return next.length
      ? {
          pos: selection.from,
          kind: "next",
          items: next.map((rest) => ({ rest, label: rest })),
          active: -1,
        }
      : null;
  }

  // Longest prefix first: the last words together (a phrase, or the pieces of
  // a Thai word), then fewer.
  const tail = tailWords(text, offset);
  for (let k = tail.length; k >= 1; k -= 1) {
    const prefix = text.slice(tail[k - 1], offset);
    if (graphemeCount(prefix) < MIN_PREFIX_GRAPHEMES) continue;
    const found = completions(index, prefix);
    if (found.length) {
      return {
        pos: selection.from,
        kind: "complete",
        items: found.map((entry) => ({
          rest: entry.slice(prefix.length),
          label: labelOf(entry),
        })),
        active: -1,
      };
    }
  }
  return null;
}

/** Inserts a choice at the cursor (bar click, Tab, Enter). */
export function acceptSuggestion(view: EditorView, index: number) {
  const suggestion = ghostSuggestKey.getState(view.state)?.suggestion;
  const item = suggestion?.items[index];
  if (!suggestion || !item) return;
  view.dispatch(
    view.state.tr.insertText(item.rest, suggestion.pos).scrollIntoView(),
  );
}

/** The choice whose rest shows as ghost text: the selected one, else the first. */
function ghostText(suggestion: Suggestion) {
  if (suggestion.kind !== "complete") return null;
  return suggestion.items[Math.max(0, suggestion.active)]?.rest ?? null;
}

function ghostWidget(text: string) {
  const span = document.createElement("span");
  span.className = "ghost-suggestion";
  span.textContent = text;
  span.setAttribute("aria-hidden", "true");
  return span;
}

/** Turns suggestions on or off for this editor (device setting, D53). */
export function setGhostSuggestEnabled(view: EditorView, enabled: boolean) {
  view.dispatch(
    view.state.tr.setMeta(ghostSuggestKey, { enabled } satisfies GhostMeta),
  );
}

export const GhostSuggest = Extension.create({
  name: "ghostSuggest",
  // Before list and `/` menu keymaps, so Tab accepts a shown suggestion first.
  priority: 900,

  addProseMirrorPlugins() {
    let rebuildTimer: ReturnType<typeof setTimeout> | undefined;

    return [
      new Plugin<GhostState>({
        key: ghostSuggestKey,

        state: {
          init: (_config, state) => ({
            enabled: false,
            composing: false,
            index: buildIndex(state.doc, null),
            suggestion: null,
          }),
          apply: (tr: Transaction, value, old, state) => {
            const meta = tr.getMeta(ghostSuggestKey) as GhostMeta | undefined;
            const { active, dismiss, ...rest } = meta ?? {};
            const next: GhostState = { ...value, ...rest, suggestion: null };
            if (!next.enabled || next.composing || dismiss) return next;
            if (tr.docChanged || meta?.index || meta?.enabled) {
              // Typing, or a fresh index after a pause: look again at the cursor.
              next.suggestion = suggestionFor(state, next.index);
            } else if (
              value.suggestion &&
              tr.selection.eq(old.selection) &&
              (!meta || active !== undefined)
            ) {
              // Unrelated updates (decorations, focus) keep it, and the bar can
              // change its selected choice; moving the cursor drops it.
              next.suggestion =
                active === undefined
                  ? value.suggestion
                  : { ...value.suggestion, active };
            }
            return next;
          },
        },

        view: () => ({
          update: (view, previous) => {
            if (view.state.doc.eq(previous.doc)) return;
            clearTimeout(rebuildTimer);
            const rebuild = () => {
              // Never dispatch in the middle of an IME composition.
              if (view.composing) {
                rebuildTimer = setTimeout(rebuild, REBUILD_DELAY_MS);
                return;
              }
              const { state } = view;
              const cursor = state.selection.empty
                ? state.selection.from
                : null;
              view.dispatch(
                state.tr.setMeta(ghostSuggestKey, {
                  index: buildIndex(state.doc, cursor),
                  dismiss: !view.hasFocus(),
                } satisfies GhostMeta),
              );
            };
            rebuildTimer = setTimeout(rebuild, REBUILD_DELAY_MS);
          },
          destroy: () => clearTimeout(rebuildTimer),
        }),

        props: {
          decorations: (state) => {
            const suggestion = ghostSuggestKey.getState(state)?.suggestion;
            const text = suggestion && ghostText(suggestion);
            if (!suggestion || !text) return null;
            return DecorationSet.create(state.doc, [
              Decoration.widget(suggestion.pos, () => ghostWidget(text), {
                side: 1,
                ignoreSelection: true,
                key: `ghost:${text}`,
              }),
            ]);
          },

          handleKeyDown: (view, event) => {
            const suggestion = ghostSuggestKey.getState(view.state)?.suggestion;
            if (!suggestion || view.composing) return false;
            const plain =
              !event.shiftKey &&
              !event.altKey &&
              !event.ctrlKey &&
              !event.metaKey;
            const select = (active: number) =>
              view.dispatch(
                view.state.tr.setMeta(ghostSuggestKey, {
                  active,
                } satisfies GhostMeta),
              );
            const count = suggestion.items.length;

            if (event.key === "Escape") {
              view.dispatch(
                view.state.tr.setMeta(ghostSuggestKey, {
                  dismiss: true,
                } satisfies GhostMeta),
              );
              return true;
            }
            if (!plain) return false;

            if (suggestion.active < 0) {
              // Typing: Tab takes the first completion; ↑ enters the bar.
              if (event.key === "Tab" && suggestion.kind === "complete") {
                event.preventDefault();
                acceptSuggestion(view, 0);
                return true;
              }
              if (event.key === "ArrowUp") {
                select(0);
                return true;
              }
              return false;
            }

            // In the bar.
            switch (event.key) {
              case "ArrowLeft":
                select((suggestion.active - 1 + count) % count);
                return true;
              case "ArrowRight":
                select((suggestion.active + 1) % count);
                return true;
              case "Enter":
              case "Tab":
                event.preventDefault();
                acceptSuggestion(view, suggestion.active);
                return true;
              case "ArrowDown":
                select(-1);
                return true;
              case "ArrowUp":
                // A second ↑ leaves the bar and moves up a line as usual.
                select(-1);
                return false;
              default:
                // Typing goes on; the bar follows the new text.
                return false;
            }
          },

          handleDOMEvents: {
            compositionstart: (view) => {
              view.dispatch(
                view.state.tr.setMeta(ghostSuggestKey, {
                  composing: true,
                } satisfies GhostMeta),
              );
              return false;
            },
            compositionend: (view) => {
              // After the composed text lands, so the next keystroke can suggest again.
              setTimeout(() => {
                if (view.isDestroyed) return;
                view.dispatch(
                  view.state.tr.setMeta(ghostSuggestKey, {
                    composing: false,
                  } satisfies GhostMeta),
                );
              }, 0);
              return false;
            },
            blur: (view) => {
              if (ghostSuggestKey.getState(view.state)?.suggestion) {
                view.dispatch(
                  view.state.tr.setMeta(ghostSuggestKey, {
                    dismiss: true,
                  } satisfies GhostMeta),
                );
              }
              return false;
            },
          },
        },
      }),
    ];
  },
});
