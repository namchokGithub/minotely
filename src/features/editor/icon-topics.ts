import {
  ICON_COLORS,
  lucideNoteIcon,
  type IconColor,
} from "@/features/notes/note-icon";

/**
 * First icon for a note (D87): a rough map from words in the title (English
 * and Thai) to fitting emoji and Lucide icons. A broad guess, not a classifier;
 * the first topic whose word appears in the title wins. Icon names must be in
 * src/features/notes/note-icon-set.ts.
 */
type Topic = { words: string[]; emojis: string[]; icons: string[] };

const TOPICS: Topic[] = [
  {
    words: [
      "trip",
      "travel",
      "flight",
      "vacation",
      "holiday",
      "tour",
      "เที่ยว",
      "ทริป",
      "เดินทาง",
      "บิน",
      "พักร้อน",
    ],
    emojis: ["✈️", "🧳", "🗺️", "🏝️", "🧭", "🏖️"],
    icons: ["plane", "luggage", "map", "compass", "globe", "map-pin"],
  },
  {
    words: [
      "food",
      "recipe",
      "cook",
      "meal",
      "dinner",
      "lunch",
      "breakfast",
      "restaurant",
      "อาหาร",
      "สูตร",
      "ทำอาหาร",
      "กิน",
      "ร้าน",
      "เมนู",
    ],
    emojis: ["🍳", "🍜", "🍲", "🥗", "🍱", "🍕"],
    icons: ["chef-hat", "cooking-pot", "utensils", "soup", "salad", "pizza"],
  },
  {
    words: ["coffee", "cafe", "tea", "กาแฟ", "คาเฟ่", "ชา"],
    emojis: ["☕", "🍵", "🧋"],
    icons: ["coffee", "cup-soda"],
  },
  {
    words: [
      "money",
      "budget",
      "finance",
      "expense",
      "salary",
      "invest",
      "saving",
      "เงิน",
      "งบ",
      "การเงิน",
      "ค่าใช้จ่าย",
      "รายจ่าย",
      "รายรับ",
      "ลงทุน",
      "ออม",
    ],
    emojis: ["💰", "💵", "💳", "📊", "🏦", "🪙"],
    icons: [
      "wallet",
      "piggy-bank",
      "coins",
      "banknote",
      "chart-pie",
      "receipt",
    ],
  },
  {
    words: [
      "shop",
      "shopping",
      "buy",
      "order",
      "ซื้อ",
      "ช้อป",
      "สั่งของ",
      "ของใช้",
    ],
    emojis: ["🛒", "🛍️", "📦"],
    icons: ["shopping-cart", "shopping-bag", "package", "tag"],
  },
  {
    words: [
      "work",
      "meeting",
      "project",
      "office",
      "client",
      "งาน",
      "ประชุม",
      "โปรเจกต์",
      "โปรเจค",
      "ออฟฟิศ",
      "ลูกค้า",
    ],
    emojis: ["💼", "📋", "🗂️", "📈", "🤝"],
    icons: [
      "briefcase",
      "clipboard-list",
      "kanban",
      "presentation",
      "handshake",
    ],
  },
  {
    words: [
      "todo",
      "to-do",
      "task",
      "checklist",
      "plan",
      "goal",
      "สิ่งที่ต้องทำ",
      "งานที่ต้องทำ",
      "เช็คลิสต์",
      "แผน",
      "เป้าหมาย",
    ],
    emojis: ["✅", "📝", "🎯", "📌"],
    icons: [
      "list-todo",
      "list-checks",
      "circle-check",
      "target",
      "clipboard-check",
    ],
  },
  {
    words: [
      "study",
      "learn",
      "class",
      "course",
      "lesson",
      "exam",
      "school",
      "university",
      "เรียน",
      "สอบ",
      "คอร์ส",
      "บทเรียน",
      "โรงเรียน",
      "มหาลัย",
      "การบ้าน",
    ],
    emojis: ["📚", "🎓", "✏️", "🏫", "📖"],
    icons: ["graduation-cap", "book-open", "school", "backpack", "pencil"],
  },
  {
    words: ["book", "read", "reading", "novel", "หนังสือ", "อ่าน", "นิยาย"],
    emojis: ["📖", "📚", "🔖"],
    icons: ["book", "book-open", "library", "bookmark"],
  },
  {
    words: ["idea", "brainstorm", "think", "ไอเดีย", "ความคิด", "คิด"],
    emojis: ["💡", "🧠", "✨"],
    icons: ["lightbulb", "brain", "sparkles"],
  },
  {
    words: [
      "journal",
      "diary",
      "note",
      "memo",
      "ไดอารี่",
      "บันทึก",
      "โน้ต",
      "จด",
    ],
    emojis: ["📓", "📝", "🗒️", "📒"],
    icons: ["notebook-pen", "notebook", "file-text", "pen"],
  },
  {
    words: [
      "code",
      "dev",
      "programming",
      "bug",
      "api",
      "app",
      "web",
      "react",
      "โค้ด",
      "เขียนโปรแกรม",
      "พัฒนา",
    ],
    emojis: ["💻", "🧑‍💻", "🐛", "⚙️"],
    icons: ["code-xml", "terminal", "laptop", "git-branch", "bug", "database"],
  },
  {
    words: [
      "health",
      "doctor",
      "medicine",
      "hospital",
      "สุขภาพ",
      "หมอ",
      "ยา",
      "โรงพยาบาล",
    ],
    emojis: ["🩺", "💊", "❤️‍🩹", "🏥"],
    icons: ["heart-pulse", "heart"],
  },
  {
    words: [
      "workout",
      "gym",
      "exercise",
      "run",
      "fitness",
      "sport",
      "ออกกำลัง",
      "ยิม",
      "วิ่ง",
      "กีฬา",
    ],
    emojis: ["🏋️", "🏃", "🚴", "⚽", "🧘"],
    icons: ["dumbbell", "bike", "trophy", "volleyball", "footprints"],
  },
  {
    words: ["music", "song", "playlist", "เพลง", "ดนตรี"],
    emojis: ["🎵", "🎧", "🎸", "🎹"],
    icons: ["music", "headphones", "guitar", "piano", "mic"],
  },
  {
    words: ["movie", "film", "series", "watch", "หนัง", "ซีรีส์", "ดูหนัง"],
    emojis: ["🎬", "🍿", "📺"],
    icons: ["clapperboard", "film", "popcorn", "tv"],
  },
  {
    words: ["photo", "camera", "picture", "ถ่ายรูป", "รูป", "กล้อง"],
    emojis: ["📷", "🖼️", "📸"],
    icons: ["camera"],
  },
  {
    words: ["design", "art", "draw", "paint", "ออกแบบ", "ศิลปะ", "วาด"],
    emojis: ["🎨", "🖌️", "✏️"],
    icons: ["palette", "paintbrush", "brush", "shapes"],
  },
  {
    words: ["game", "gaming", "เกม"],
    emojis: ["🎮", "🕹️", "🎲"],
    icons: ["gamepad-2", "dices", "puzzle"],
  },
  {
    words: ["home", "house", "family", "บ้าน", "ครอบครัว"],
    emojis: ["🏠", "🏡", "👨‍👩‍👧"],
    icons: ["house", "users", "heart"],
  },
  {
    words: ["pet", "dog", "cat", "สัตว์เลี้ยง", "หมา", "แมว"],
    emojis: ["🐶", "🐱", "🐾"],
    icons: ["dog", "cat", "paw-print"],
  },
  {
    words: ["garden", "plant", "nature", "สวน", "ต้นไม้", "ธรรมชาติ"],
    emojis: ["🌱", "🌿", "🌳", "🌸"],
    icons: ["sprout", "leaf", "trees", "flower"],
  },
  {
    words: [
      "calendar",
      "schedule",
      "event",
      "date",
      "deadline",
      "ตาราง",
      "นัด",
      "ปฏิทิน",
      "กำหนดการ",
      "อีเวนต์",
    ],
    emojis: ["🗓️", "⏰", "📅"],
    icons: ["calendar", "calendar-days", "alarm-clock", "clock"],
  },
  {
    words: [
      "party",
      "birthday",
      "celebrate",
      "gift",
      "ปาร์ตี้",
      "วันเกิด",
      "ฉลอง",
      "ของขวัญ",
    ],
    emojis: ["🎉", "🎂", "🎁", "🥳"],
    icons: ["party-popper", "cake", "gift"],
  },
  {
    words: ["secret", "password", "private", "ความลับ", "รหัส", "ส่วนตัว"],
    emojis: ["🔒", "🔑", "🤫"],
    icons: ["lock", "key", "shield"],
  },
  {
    words: ["love", "relationship", "ความรัก", "แฟน", "รัก"],
    emojis: ["❤️", "💕", "💌"],
    icons: ["heart", "hand-heart"],
  },
];

const GENERAL: Topic = {
  words: [],
  emojis: ["📝", "📒", "💡", "⭐", "🌱", "✨", "📌", "🎯", "🔥", "🧠"],
  icons: [
    "notebook",
    "file-text",
    "lightbulb",
    "star",
    "sparkles",
    "bookmark",
    "leaf",
    "pin",
  ],
};

const COLORS = (Object.keys(ICON_COLORS) as IconColor[]).filter(
  (color) => color !== "default",
);

const pick = <T>(items: readonly T[]) =>
  items[Math.floor(Math.random() * items.length)];

/** Topics that fit a title or search text (English words, Thai anywhere). */
export function topicsFor(text: string): Topic[] {
  const lower = text.toLowerCase();
  // English: whole words ("art" is not in "party"); Thai has no spaces, so anywhere.
  const latinWords = new Set(lower.split(/[^a-z0-9-]+/).filter(Boolean));
  const matches = (word: string) =>
    /^[a-z0-9-]+$/.test(word) ? latinWords.has(word) : lower.includes(word);
  return TOPICS.filter((topic) => topic.words.some(matches));
}

/** A random emoji or Lucide icon (random color) that fits the title. */
export function randomIconFor(title: string): string {
  const topic = topicsFor(title)[0] ?? GENERAL;
  return Math.random() < 0.5
    ? pick(topic.emojis)
    : lucideNoteIcon(pick(topic.icons), pick(COLORS));
}

/** Icon names from topics that match the search text (e.g. Thai words). */
export function topicIconNames(text: string): Set<string> {
  return new Set(topicsFor(text).flatMap((topic) => topic.icons));
}

export { pick as pickRandom, COLORS as RANDOM_ICON_COLORS };
