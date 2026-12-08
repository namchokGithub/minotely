/**
 * Emoji for the icon picker (D87), from emojibase-data: English data with
 * versions, Thai labels and tags for search. Loaded only when the picker opens.
 * Emoji newer than 15.1 are left out: many systems cannot draw them yet.
 */

/** 0 is the default yellow; 1–5 are light to dark. */
export type SkinTone = 0 | 1 | 2 | 3 | 4 | 5;

export type PickerEmoji = {
  emoji: string;
  label: string;
  /** Lowercase English and Thai label and tags, for search. */
  search: string;
  /** The emoji in skin tones 1–5, when it has them. */
  skins?: string[];
};

export type EmojiGroup = { key: string; label: string; emojis: PickerEmoji[] };

type RawSkin = { emoji?: string; unicode?: string; tone?: number | number[] };
type RawEmoji = {
  hexcode: string;
  label: string;
  emoji?: string;
  unicode?: string;
  group?: number;
  order?: number;
  version?: number;
  tags?: string[];
  skins?: RawSkin[];
};

const MAX_VERSION = 15.1;
/** The "component" group holds bare skin tones and hair parts. */
const COMPONENT_GROUP = 2;
const GROUP_LABELS = [
  "Smileys & emotion",
  "People & body",
  "",
  "Animals & nature",
  "Food & drink",
  "Travel & places",
  "Activities",
  "Objects",
  "Symbols",
  "Flags",
];
const GROUP_KEYS = [
  "smileys",
  "people",
  "",
  "nature",
  "food",
  "travel",
  "activities",
  "objects",
  "symbols",
  "flags",
];

/** One tone (a number, or the same number twice): its 1–5 index; else null. */
function singleTone(tone: RawSkin["tone"]): number | null {
  if (typeof tone === "number") return tone;
  if (Array.isArray(tone) && tone.every((t) => t === tone[0])) return tone[0];
  return null;
}

function skinsOf(raw: RawEmoji): string[] | undefined {
  if (!raw.skins?.length) return undefined;
  const skins: string[] = [];
  for (const skin of raw.skins) {
    const tone = singleTone(skin.tone);
    const text = skin.emoji ?? skin.unicode;
    if (tone && tone >= 1 && tone <= 5 && text && !skins[tone - 1]) {
      skins[tone - 1] = text;
    }
  }
  return skins.length === 5 && skins.every(Boolean) ? skins : undefined;
}

let loading: Promise<EmojiGroup[]> | null = null;

/** Every emoji by group, in the standard order; loaded once. */
export function loadEmojiGroups(): Promise<EmojiGroup[]> {
  loading ??= Promise.all([
    import("emojibase-data/en/data.json"),
    import("emojibase-data/th/compact.json"),
  ])
    .then(([en, th]) => {
      const thai = new Map<string, RawEmoji>();
      for (const item of th.default as unknown as RawEmoji[]) {
        thai.set(item.hexcode, item);
      }
      const groups: EmojiGroup[] = GROUP_LABELS.map((label, index) => ({
        key: GROUP_KEYS[index],
        label,
        emojis: [],
      }));
      const items = (en.default as unknown as RawEmoji[])
        .filter(
          (item) =>
            item.group !== undefined &&
            item.group !== COMPONENT_GROUP &&
            (item.version ?? 0) <= MAX_VERSION &&
            item.emoji,
        )
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      for (const item of items) {
        const th = thai.get(item.hexcode);
        const words = [
          item.label,
          ...(item.tags ?? []),
          th?.label ?? "",
          ...(th?.tags ?? []),
        ];
        groups[item.group as number]?.emojis.push({
          emoji: item.emoji as string,
          label: item.label,
          search: words.join(" ").toLowerCase(),
          skins: skinsOf(item),
        });
      }
      return groups.filter((group) => group.emojis.length > 0);
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

/** The emoji in the chosen skin tone, when it has tones. */
export const withSkin = (item: PickerEmoji, tone: SkinTone) =>
  tone > 0 && item.skins ? item.skins[tone - 1] : item.emoji;
