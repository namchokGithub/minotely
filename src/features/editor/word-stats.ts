import {
  clearWordStats as clearStoredWordStats,
  getWordStats,
  listWordStats,
  putWordStats,
  deleteWordStats,
  type WordStat,
} from "@/lib/db";
import { getSuggestionsEnabled } from "./suggestions-setting";

/**
 * Suggestions from every page and book (D62): how often each word and
 * two-word phrase was written, kept in this browser (IndexedDB) per account,
 * never in Firestore. Counts only grow when a note syncs with new words, so
 * words stay after their note is deleted. At most MAX_WORDS entries; the
 * lowest scores (count, fading when unused) are dropped first, except the
 * KEEP_TOP most used words seen KEEP_MIN_COUNT times or more.
 */

const MAX_WORDS = 30_000;
/** Prune a little below the cap so it does not run on every sync. */
const PRUNE_TO = 29_000;
const KEEP_TOP = 10;
const KEEP_MIN_COUNT = 10;
/** An unused word's score halves every this long. */
const HALF_LIFE_MS = 90 * 24 * 60 * 60 * 1000;
/** Words written in the open book count this much more. */
const SAME_BOOK_FACTOR = 1.5;
/** Rough IndexedDB bytes per entry besides the word, for the size shown. */
const ENTRY_OVERHEAD_BYTES = 80;

const words = new Intl.Segmenter("th", { granularity: "word" });
const graphemes = new Intl.Segmenter("th", { granularity: "grapheme" });

export const graphemeCount = (text: string) =>
  [...graphemes.segment(text)].length;

/** Words shorter than this are not kept (stray pieces of Thai words). */
export const MIN_WORD_GRAPHEMES = 2;

/**
 * Calls `add` for each word of `text` (two or more characters) and each
 * two-word phrase of neighboring words (joined directly, or by one space).
 */
export function forEachEntry(text: string, add: (entry: string) => void) {
  let previous: { start: number; end: number } | null = null;
  for (const part of words.segment(text)) {
    if (!part.isWordLike) {
      // A single space keeps a phrase together; anything else ends it.
      if (part.segment !== " ") previous = null;
      continue;
    }
    const end = part.index + part.segment.length;
    if (graphemeCount(part.segment) >= MIN_WORD_GRAPHEMES) add(part.segment);
    if (previous) add(text.slice(previous.start, end));
    previous = { start: part.index, end };
  }
}

function countEntries(text: string) {
  const counts = new Map<string, number>();
  forEachEntry(text, (entry) =>
    counts.set(entry, (counts.get(entry) ?? 0) + 1),
  );
  return counts;
}

type Store = {
  uid: string;
  stats: Map<string, WordStat>;
  /** Lower-case keys, sorted, for prefix lookups; rebuilt after changes. */
  sorted: { key: string; word: string }[] | null;
};

let store: Store | null = null;
let loading: Promise<void> | null = null;
let currentBook: string | null = null;
/** Each note's text as last counted, so a sync counts only what it added. */
const noteTexts = new Map<string, string>();
/** Secret pages (D72): their words are never counted. */
const excluded = new Set<string>();

/** Marks the open note as a Secret page (or not), so its words are not counted. */
export function excludeFromWords(noteId: string, exclude: boolean) {
  if (exclude) {
    excluded.add(noteId);
    noteTexts.delete(noteId);
  } else {
    excluded.delete(noteId);
  }
}

/** Loads this account's counts into memory (once). */
export function loadWordStats(uid: string): Promise<void> {
  if (store?.uid === uid) return Promise.resolve();
  if (loading) return loading;
  loading = listWordStats(uid)
    .then((list) => {
      store = {
        uid,
        stats: new Map(list.map((stat) => [stat.word, stat])),
        sorted: null,
      };
    })
    .catch((error: unknown) =>
      console.error("Loading word stats failed", error),
    )
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** The book of the open note: its words rank higher. */
export function setSuggestionBook(bookId: string | null) {
  currentBook = bookId;
}

/** The note's text when it opened: the starting point for its next count. */
export function rememberNoteText(noteId: string, text: string) {
  if (excluded.has(noteId)) return;
  if (!noteTexts.has(noteId)) noteTexts.set(noteId, text);
}

/** After a sync: counts the words this note gained since it was last counted. */
export async function recordNoteText(
  uid: string,
  noteId: string,
  bookId: string | null,
  text: string,
) {
  if (excluded.has(noteId)) return;
  const before = noteTexts.get(noteId);
  noteTexts.set(noteId, text);
  if (before === undefined || before === text) return;
  if (!getSuggestionsEnabled(uid)) return;
  const old = countEntries(before);
  const added = new Map<string, number>();
  for (const [entry, count] of countEntries(text)) {
    const gain = count - (old.get(entry) ?? 0);
    if (gain > 0) added.set(entry, gain);
  }
  if (added.size) await addCounts(uid, bookId ?? currentBook ?? "", added);
}

const seededKey = (uid: string) => `minotely:word-stats-seeded:${uid}`;

/**
 * First use on this device: counts every note once, in small steps while the
 * browser is idle. Later changes come from syncs.
 */
export async function seedWordStats(
  uid: string,
  notes: { id: string; bookId: string; plainText: string; secret: unknown }[],
) {
  try {
    if (localStorage.getItem(seededKey(uid))) return;
    localStorage.setItem(seededKey(uid), String(Date.now()));
  } catch {
    return;
  }
  const byBook = new Map<string, Map<string, number>>();
  for (const note of notes) {
    // Secret pages are not counted (D72).
    if (note.secret) continue;
    await idle();
    noteTexts.set(note.id, note.plainText);
    const counts = byBook.get(note.bookId) ?? new Map<string, number>();
    forEachEntry(note.plainText, (entry) =>
      counts.set(entry, (counts.get(entry) ?? 0) + 1),
    );
    byBook.set(note.bookId, counts);
  }
  for (const [bookId, counts] of byBook) await addCounts(uid, bookId, counts);
}

const idle = () =>
  new Promise<void>((resolve) => {
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(() => resolve(), { timeout: 500 });
    } else {
      setTimeout(resolve, 0);
    }
  });

async function addCounts(
  uid: string,
  bookId: string,
  added: Map<string, number>,
) {
  const now = Date.now();
  const keys = [...added.keys()];
  const stored = await getWordStats(uid, keys);
  const next: WordStat[] = keys.map((word, i) => ({
    uid,
    word,
    count: (stored[i]?.count ?? 0) + (added.get(word) ?? 0),
    lastSeen: now,
    bookId,
  }));
  await putWordStats(next);
  if (store?.uid === uid) {
    for (const stat of next) store.stats.set(stat.word, stat);
    store.sorted = null;
  }
  await prune(uid);
}

function score(stat: WordStat, now: number) {
  const fade = 0.5 ** (Math.max(0, now - stat.lastSeen) / HALF_LIFE_MS);
  return stat.count * fade;
}

/** Over MAX_WORDS: drops the lowest scores, keeping the KEEP_TOP most used words. */
async function prune(uid: string) {
  const all =
    store?.uid === uid ? [...store.stats.values()] : await listWordStats(uid);
  if (all.length <= MAX_WORDS) return;
  const now = Date.now();
  const kept = new Set(
    all
      .filter((stat) => stat.count >= KEEP_MIN_COUNT)
      .sort((a, b) => b.count - a.count)
      .slice(0, KEEP_TOP)
      .map((stat) => stat.word),
  );
  const drop = all
    .filter((stat) => !kept.has(stat.word))
    .sort((a, b) => score(a, now) - score(b, now))
    .slice(0, all.length - PRUNE_TO)
    .map((stat) => stat.word);
  await deleteWordStats(uid, drop);
  if (store?.uid === uid) {
    for (const word of drop) store.stats.delete(word);
    store.sorted = null;
  }
}

/**
 * Up to `limit` stored entries that start with `prefix` (ignoring case) and
 * pass `fits`, best first. Scores fade when unused; the open book's words rank
 * higher.
 */
export function topStoredWords(
  prefix: string,
  fits: (entry: string) => boolean,
  limit: number,
): string[] {
  if (!store) return [];
  store.sorted ??= [...store.stats.keys()]
    .map((word) => ({ key: word.toLowerCase(), word }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const sorted = store.sorted;
  const wanted = prefix.toLowerCase();
  // First key not below the prefix; matches follow it.
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid].key < wanted) lo = mid + 1;
    else hi = mid;
  }
  const now = Date.now();
  const found: { word: string; value: number }[] = [];
  for (
    let i = lo;
    i < sorted.length && sorted[i].key.startsWith(wanted);
    i += 1
  ) {
    const { word } = sorted[i];
    const stat = store.stats.get(word);
    if (!stat || !fits(word)) continue;
    found.push({
      word,
      value:
        score(stat, now) * (stat.bookId === currentBook ? SAME_BOOK_FACTOR : 1),
    });
  }
  return found
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
    .map((f) => f.word);
}

/** About how many bytes `stats` take in IndexedDB. */
export const wordStatsBytes = (stats: WordStat[]) =>
  stats.reduce(
    (sum, stat) => sum + stat.word.length * 3 + ENTRY_OVERHEAD_BYTES,
    0,
  );

/** How many entries are kept for this account, and about how many bytes. */
export async function wordStatsInfo(uid: string) {
  const list = await listWordStats(uid);
  return { count: list.length, bytes: wordStatsBytes(list) };
}

/** Every stored entry of this account (Suggestion data, D80). */
export function listWordEntries(uid: string): Promise<WordStat[]> {
  return listWordStats(uid);
}

/** True for a two-word phrase, false for one word. */
export function isPhrase(entry: string) {
  let count = 0;
  for (const part of words.segment(entry)) {
    if (part.isWordLike && ++count > 1) return true;
  }
  return false;
}

/** Deletes entries (Suggestion data, D80); written again only when typed in a synced note. */
export async function deleteWordEntries(uid: string, entries: string[]) {
  await deleteWordStats(uid, entries);
  if (store?.uid === uid) {
    for (const word of entries) store.stats.delete(word);
    store.sorted = null;
  }
}

/** Deletes this account's counts on this device; they are not rebuilt from notes. */
export async function clearWordStats(uid: string) {
  await clearStoredWordStats(uid);
  if (store?.uid === uid) {
    store.stats.clear();
    store.sorted = null;
  }
  noteTexts.clear();
}
