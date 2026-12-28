import type { Note } from "@/features/notes/types";
import { inlineTagsOf, normalizeTag } from "@/features/notes/tags";

export type SearchResult = { note: Note; snippet: string };

const SNIPPET_RADIUS = 40;

/** A note's tags: its Tags property and the `#tags` in its text (D121); a locked Secret page has only the property. */
export function tagsOfNote(note: Note): Set<string> {
  const locked = Boolean(note.secret && note.secret.status !== "open");
  return new Set([
    ...note.tags,
    ...(locked ? [] : inlineTagsOf(note.plainText)),
  ]);
}

/** Every tag in `notes` with how many notes have it, most used first, then A–Z. */
export function tagCounts(notes: Note[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const note of notes) {
    for (const tag of tagsOfNote(note)) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Client-side search (D4). Every whitespace-separated term must appear in the
 * title, content, or tags; a `#term` must be one of the note's tags exactly
 * (Tags property or `#tag` in the text, D121). Title matches rank first, then
 * most recently updated.
 */
export function searchNotes(notes: Note[], input: string, limit = 50) {
  const terms = input
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term && term !== "#");
  if (terms.length === 0) return [];

  const results: (SearchResult & { titleHit: boolean })[] = [];
  for (const note of notes) {
    // Locked Secret pages hold placeholder text ("Secret page"): only match explicit tags.
    const lockedSecret = Boolean(note.secret && note.secret.status !== "open");
    const title = lockedSecret ? "" : note.title.toLowerCase();
    const text = lockedSecret ? "" : note.plainText.toLowerCase();
    const tags = note.tags.join(" ").toLowerCase();
    let noteTags: Set<string> | null = null;
    const matches = terms.every((t) => {
      if (t.startsWith("#")) {
        noteTags ??= tagsOfNote(note);
        return noteTags.has(normalizeTag(t));
      }
      return (
        (!lockedSecret && (title.includes(t) || text.includes(t))) ||
        tags.includes(t)
      );
    });
    if (!matches) continue;
    results.push({
      note,
      snippet: lockedSecret ? "" : makeSnippet(note.plainText, text, terms),
      titleHit: !lockedSecret && terms.some((t) => title.includes(t)),
    });
  }

  return results
    .sort(
      (a, b) =>
        Number(b.titleHit) - Number(a.titleHit) ||
        b.note.updatedAt.getTime() - a.note.updatedAt.getTime(),
    )
    .slice(0, limit)
    .map(({ note, snippet }) => ({ note, snippet }));
}

function makeSnippet(original: string, lower: string, terms: string[]) {
  const index = terms
    .map((t) => lower.indexOf(t))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0];
  if (index === undefined) return original.slice(0, SNIPPET_RADIUS * 2).trim();
  const start = Math.max(0, index - SNIPPET_RADIUS);
  const end = Math.min(original.length, index + SNIPPET_RADIUS);
  return (
    (start > 0 ? "…" : "") +
    original.slice(start, end).replace(/\s+/g, " ").trim() +
    (end < original.length ? "…" : "")
  );
}
