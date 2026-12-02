import { Extension } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  Plugin,
  PluginKey,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

/**
 * Inline Autocomplete (D53): while typing, the rest of a word or two-word
 * phrase already used in this page shows as faint ghost text at the cursor.
 * Tab accepts it, Esc hides it. The suggestion is a decoration only; nothing
 * reaches the note until it is accepted.
 */

const words = new Intl.Segmenter("th", { granularity: "word" });
const graphemes = new Intl.Segmenter("th", { granularity: "grapheme" });

const MIN_PREFIX_GRAPHEMES = 2;
/** Common Thai words are offered only from this many typed characters (less noise). */
const MIN_COMMON_PREFIX_GRAPHEMES = 3;
/** A suggestion must add at least this many characters (D53). */
const MIN_REST_GRAPHEMES = 2;
/** Words shorter than this are not suggested (stray pieces of Thai words). */
const MIN_WORD_GRAPHEMES = 2;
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
  /** The suggested rest of the word, shown at `pos` (the cursor). */
  suggestion: { pos: number; text: string } | null;
};

type GhostMeta = Partial<
  Pick<GhostState, "enabled" | "composing" | "index">
> & {
  dismiss?: boolean;
};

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

const graphemeCount = (text: string) => [...graphemes.segment(text)].length;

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
  let previous: { start: number; end: number } | null = null;
  for (const part of words.segment(text)) {
    if (!part.isWordLike) {
      // A single space keeps a phrase together; anything else ends it.
      if (part.segment !== " ") previous = null;
      continue;
    }
    const end = part.index + part.segment.length;
    // Thai text is often cut into short pieces; one letter is not worth suggesting.
    if (graphemeCount(part.segment) >= MIN_WORD_GRAPHEMES) {
      addEntry(index, part.segment, distance);
    }
    if (previous) addEntry(index, text.slice(previous.start, end), distance);
    previous = { start: part.index, end };
  }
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
 * The best longer entry that starts with `prefix`, ignoring upper and lower
 * case: most used, with a bonus for words used near the cursor; ties go to the
 * shorter one. The rest must add at least MIN_REST_GRAPHEMES characters and
 * start a new character, not a vowel or tone mark that belongs to the last
 * typed letter: drawn apart from that letter, such marks float ("เพ" + "ิ่ม").
 * With no match in the page, a Thai prefix falls back to common Thai words.
 */
function bestCompletion(index: WordIndex, prefix: string): string | null {
  const wanted = prefix.toLowerCase();
  let best: string | null = null;
  let bestScore = 0;
  for (const [entry, { count, distance }] of index) {
    if (entry.length <= prefix.length) continue;
    const lower = entry.toLowerCase();
    // Letters whose lower case has another length cannot be lined up by position.
    if (lower.length !== entry.length || !lower.startsWith(wanted)) continue;
    const rest = entry.slice(prefix.length);
    if (/^\p{M}/u.test(rest) || graphemeCount(rest) < MIN_REST_GRAPHEMES) {
      continue;
    }
    const score = count + NEAR_BONUS / (1 + distance);
    if (
      score > bestScore ||
      (score === bestScore && best !== null && entry.length < best.length)
    ) {
      best = entry;
      bestScore = score;
    }
  }
  if (
    best ||
    !thaiWords ||
    !/[\u0E00-\u0E7F]/.test(prefix) ||
    graphemeCount(prefix) < MIN_COMMON_PREFIX_GRAPHEMES
  ) {
    return best;
  }
  // Nothing in the page: the most frequent common Thai word that fits.
  for (const word of thaiWords) {
    if (word.length > prefix.length && fits(word, prefix)) return word;
  }
  return null;
}

/** Thai words have no case; the same rest rules as page words. */
function fits(word: string, prefix: string) {
  if (!word.startsWith(prefix)) return false;
  const rest = word.slice(prefix.length);
  return !/^\p{M}/u.test(rest) && graphemeCount(rest) >= MIN_REST_GRAPHEMES;
}

/** The ghost text for the cursor in `state`, or null. */
function suggestionFor(
  state: EditorState,
  index: WordIndex,
): GhostState["suggestion"] {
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

  // Longest prefix first: the last words together (a phrase, or the pieces of
  // a Thai word), then fewer.
  const tail = tailWords(text, offset);
  for (let k = tail.length; k >= 1; k -= 1) {
    const prefix = text.slice(tail[k - 1], offset);
    if (graphemeCount(prefix) < MIN_PREFIX_GRAPHEMES) continue;
    const completion = bestCompletion(index, prefix);
    if (completion) {
      return { pos: selection.from, text: completion.slice(prefix.length) };
    }
  }
  return null;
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
  if (enabled) loadThaiWords();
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
            const next: GhostState = { ...value, ...meta, suggestion: null };
            if (!next.enabled || next.composing || meta?.dismiss) return next;
            if (tr.docChanged || meta?.index || meta?.enabled) {
              // Typing, or a fresh index after a pause: look again at the cursor.
              next.suggestion = suggestionFor(state, next.index);
            } else if (!meta && tr.selection.eq(old.selection)) {
              // Unrelated updates (decorations, focus) keep it; moving the cursor drops it.
              next.suggestion = value.suggestion;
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
                } satisfies GhostMeta),
              );
            };
            rebuildTimer = setTimeout(rebuild, REBUILD_DELAY_MS);
          },
          destroy: () => clearTimeout(rebuildTimer),
        }),

        props: {
          decorations: (state) => {
            const ghost = ghostSuggestKey.getState(state)?.suggestion;
            if (!ghost) return null;
            return DecorationSet.create(state.doc, [
              Decoration.widget(ghost.pos, () => ghostWidget(ghost.text), {
                side: 1,
                ignoreSelection: true,
                key: `ghost:${ghost.text}`,
              }),
            ]);
          },

          handleKeyDown: (view, event) => {
            const ghost = ghostSuggestKey.getState(view.state)?.suggestion;
            if (!ghost || view.composing) return false;
            if (
              event.key === "Tab" &&
              !event.shiftKey &&
              !event.altKey &&
              !event.ctrlKey &&
              !event.metaKey
            ) {
              event.preventDefault();
              view.dispatch(
                view.state.tr
                  .insertText(ghost.text, ghost.pos)
                  .scrollIntoView(),
              );
              return true;
            }
            if (event.key === "Escape") {
              view.dispatch(
                view.state.tr.setMeta(ghostSuggestKey, {
                  dismiss: true,
                } satisfies GhostMeta),
              );
              return true;
            }
            return false;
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
