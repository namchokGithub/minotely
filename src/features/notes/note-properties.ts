/**
 * Page properties (D89): a status from a fixed list in three groups, and a
 * priority. Keys are stored; labels, colors and icons live in the app. Keep the
 * keys in step with firestore.rules.
 */

export const NOTE_STATUSES = [
  "draft",
  "planned",
  "todo",
  "in-progress",
  "researching",
  "in-review",
  "on-hold",
  "blocked",
  "completed",
  "verified",
  "archived",
] as const;

export type NoteStatus = (typeof NOTE_STATUSES)[number];

export type StatusGroup = "not-started" | "in-progress" | "completed";

export const STATUS_GROUPS: { key: StatusGroup; label: string }[] = [
  { key: "not-started", label: "Not started" },
  { key: "in-progress", label: "In progress" },
  { key: "completed", label: "Completed" },
];

/** Tailwind classes for a status chip: tinted background and text. */
const TONES = {
  gray: "bg-muted text-muted-foreground",
  blue: "bg-blue-500/12 text-blue-700 dark:text-blue-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  purple: "bg-purple-500/12 text-purple-700 dark:text-purple-300",
  orange: "bg-orange-500/12 text-orange-700 dark:text-orange-300",
  red: "bg-red-500/12 text-red-700 dark:text-red-300",
  green: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  teal: "bg-teal-500/12 text-teal-700 dark:text-teal-300",
} as const;

export const STATUS_INFO: Record<
  NoteStatus,
  { label: string; group: StatusGroup; tone: string; description: string }
> = {
  draft: {
    label: "Draft",
    group: "not-started",
    tone: TONES.gray,
    description: "ฉบับร่าง ยังเขียนไม่เสร็จ",
  },
  planned: {
    label: "Planned",
    group: "not-started",
    tone: TONES.blue,
    description: "วางแผนไว้ว่าจะทำ",
  },
  todo: {
    label: "To Do",
    group: "not-started",
    tone: TONES.gray,
    description: "ยังไม่ได้เริ่ม",
  },
  "in-progress": {
    label: "In Progress",
    group: "in-progress",
    tone: TONES.amber,
    description: "กำลังดำเนินการ",
  },
  researching: {
    label: "Researching",
    group: "in-progress",
    tone: TONES.purple,
    description: "กำลังศึกษาหาข้อมูล",
  },
  "in-review": {
    label: "In Review",
    group: "in-progress",
    tone: TONES.blue,
    description: "กำลังตรวจสอบเนื้อหา",
  },
  "on-hold": {
    label: "On Hold",
    group: "in-progress",
    tone: TONES.orange,
    description: "พักไว้ชั่วคราว",
  },
  blocked: {
    label: "Blocked",
    group: "in-progress",
    tone: TONES.red,
    description: "ติดปัญหา ยังไปต่อไม่ได้",
  },
  completed: {
    label: "Completed",
    group: "completed",
    tone: TONES.green,
    description: "ดำเนินการเสร็จแล้ว",
  },
  verified: {
    label: "Verified",
    group: "completed",
    tone: TONES.teal,
    description: "ตรวจสอบความถูกต้องแล้ว",
  },
  archived: {
    label: "Archived",
    group: "completed",
    tone: TONES.gray,
    description: "เก็บไว้อ้างอิง",
  },
};

export const NOTE_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

export type NotePriority = (typeof NOTE_PRIORITIES)[number];

export const PRIORITY_INFO: Record<
  NotePriority,
  { label: string; tone: string }
> = {
  low: { label: "Low", tone: "text-muted-foreground" },
  medium: { label: "Medium", tone: "text-blue-600 dark:text-blue-400" },
  high: { label: "High", tone: "text-orange-600 dark:text-orange-400" },
  urgent: { label: "Urgent", tone: "text-red-600 dark:text-red-400" },
};

export const toNoteStatus = (value: unknown): NoteStatus | null =>
  typeof value === "string" &&
  (NOTE_STATUSES as readonly string[]).includes(value)
    ? (value as NoteStatus)
    : null;

export const toNotePriority = (value: unknown): NotePriority | null =>
  typeof value === "string" &&
  (NOTE_PRIORITIES as readonly string[]).includes(value)
    ? (value as NotePriority)
    : null;
