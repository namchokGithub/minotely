/**
 * Page properties (D89, D92): a status from the 11 built-in keys or up to 20
 * user-defined custom statuses (`custom:<id>`) in three groups, and a priority.
 * Keep key formats in step with firestore.rules.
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

export type BuiltInStatus = (typeof NOTE_STATUSES)[number];
export type CustomStatusKey = `custom:${string}`;
export type NoteStatus = BuiltInStatus | CustomStatusKey;

export type StatusGroup = "not-started" | "in-progress" | "completed";

export const STATUS_GROUPS: { key: StatusGroup; label: string }[] = [
  { key: "not-started", label: "Not started" },
  { key: "in-progress", label: "In progress" },
  { key: "completed", label: "Completed" },
];

/** Tailwind classes for a status chip: tinted background and text. */
export const STATUS_TONES = {
  gray: "bg-muted text-muted-foreground",
  blue: "bg-blue-500/12 text-blue-700 dark:text-blue-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  purple: "bg-purple-500/12 text-purple-700 dark:text-purple-300",
  orange: "bg-orange-500/12 text-orange-700 dark:text-orange-300",
  red: "bg-red-500/12 text-red-700 dark:text-red-300",
  green: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  teal: "bg-teal-500/12 text-teal-700 dark:text-teal-300",
} as const;

export type StatusTone = keyof typeof STATUS_TONES;

export const STATUS_TONE_KEYS = Object.keys(STATUS_TONES) as StatusTone[];

export const STATUS_TONE_DOTS: Record<StatusTone, string> = {
  gray: "bg-zinc-400",
  blue: "bg-blue-500",
  amber: "bg-amber-500",
  purple: "bg-purple-500",
  orange: "bg-orange-500",
  red: "bg-red-500",
  green: "bg-emerald-500",
  teal: "bg-teal-500",
};

export type CustomStatus = {
  id: string;
  label: string;
  group: StatusGroup;
  tone: StatusTone;
  description?: string;
};

export const MAX_CUSTOM_STATUSES = 20;
export const MAX_STATUS_LABEL = 32;
export const MAX_STATUS_DESCRIPTION = 80;

const CUSTOM_STATUS_ID = /^[a-z0-9][a-z0-9-]{0,31}$/;
const CUSTOM_STATUS_KEY = /^custom:[a-z0-9][a-z0-9-]{0,31}$/;

export const customStatusKey = (id: string): CustomStatusKey => `custom:${id}`;

export const isBuiltInStatus = (value: string): value is BuiltInStatus =>
  (NOTE_STATUSES as readonly string[]).includes(value);

export const isCustomStatusKey = (value: string): value is CustomStatusKey =>
  CUSTOM_STATUS_KEY.test(value);

export const isStatusGroup = (value: unknown): value is StatusGroup =>
  value === "not-started" || value === "in-progress" || value === "completed";

export const isStatusTone = (value: unknown): value is StatusTone =>
  typeof value === "string" && Object.hasOwn(STATUS_TONES, value);

export const STATUS_INFO: Record<
  BuiltInStatus,
  { label: string; group: StatusGroup; tone: string; description: string }
> = {
  draft: {
    label: "Draft",
    group: "not-started",
    tone: STATUS_TONES.gray,
    description: "ฉบับร่าง ยังเขียนไม่เสร็จ",
  },
  planned: {
    label: "Planned",
    group: "not-started",
    tone: STATUS_TONES.blue,
    description: "วางแผนไว้ว่าจะทำ",
  },
  todo: {
    label: "To Do",
    group: "not-started",
    tone: STATUS_TONES.gray,
    description: "ยังไม่ได้เริ่ม",
  },
  "in-progress": {
    label: "In Progress",
    group: "in-progress",
    tone: STATUS_TONES.amber,
    description: "กำลังดำเนินการ",
  },
  researching: {
    label: "Researching",
    group: "in-progress",
    tone: STATUS_TONES.purple,
    description: "กำลังศึกษาหาข้อมูล",
  },
  "in-review": {
    label: "In Review",
    group: "in-progress",
    tone: STATUS_TONES.blue,
    description: "กำลังตรวจสอบเนื้อหา",
  },
  "on-hold": {
    label: "On Hold",
    group: "in-progress",
    tone: STATUS_TONES.orange,
    description: "พักไว้ชั่วคราว",
  },
  blocked: {
    label: "Blocked",
    group: "in-progress",
    tone: STATUS_TONES.red,
    description: "ติดปัญหา ยังไปต่อไม่ได้",
  },
  completed: {
    label: "Completed",
    group: "completed",
    tone: STATUS_TONES.green,
    description: "ดำเนินการเสร็จแล้ว",
  },
  verified: {
    label: "Verified",
    group: "completed",
    tone: STATUS_TONES.teal,
    description: "ตรวจสอบความถูกต้องแล้ว",
  },
  archived: {
    label: "Archived",
    group: "completed",
    tone: STATUS_TONES.gray,
    description: "เก็บไว้อ้างอิง",
  },
};

/** Validates and clamps a custom status list from Firestore. */
export function toCustomStatuses(value: unknown): CustomStatus[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: CustomStatus[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const label =
      typeof raw.label === "string"
        ? raw.label.trim().slice(0, MAX_STATUS_LABEL)
        : "";
    if (!id || !CUSTOM_STATUS_ID.test(id) || seen.has(id) || !label) continue;
    const group: StatusGroup = isStatusGroup(raw.group)
      ? raw.group
      : "in-progress";
    const tone: StatusTone = isStatusTone(raw.tone) ? raw.tone : "gray";
    const description =
      typeof raw.description === "string"
        ? raw.description.trim().slice(0, MAX_STATUS_DESCRIPTION)
        : "";
    seen.add(id);
    out.push({
      id,
      label,
      group,
      tone,
      ...(description ? { description } : {}),
    });
    if (out.length >= MAX_CUSTOM_STATUSES) break;
  }
  return out;
}

/** Generates a valid, unique id for a new custom status. */
export function makeCustomStatusId(
  label: string,
  existing: CustomStatus[],
): string {
  const taken = new Set(existing.map((s) => s.id));
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  const base =
    slug && CUSTOM_STATUS_ID.test(slug)
      ? slug
      : `s-${Date.now().toString(36).slice(-6)}`;
  if (!taken.has(base)) return base;
  for (let i = 2; i < 100; i += 1) {
    const candidate = `${base.slice(0, 28)}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `s-${Math.random().toString(36).slice(2, 10)}`;
}

/** Display metadata for any status (built-in, custom, or deleted custom fallback). */
export function statusInfoOf(
  status: NoteStatus,
  customStatuses: CustomStatus[],
): { label: string; group: StatusGroup; tone: string; description: string } {
  if (isBuiltInStatus(status)) return STATUS_INFO[status];
  const id = status.slice("custom:".length);
  const found = customStatuses.find((s) => s.id === id);
  if (found) {
    return {
      label: found.label,
      group: found.group,
      tone: STATUS_TONES[found.tone],
      description: found.description ?? "",
    };
  }
  return {
    label: id.replace(/-/g, " "),
    group: "not-started",
    tone: STATUS_TONES.gray,
    description: "",
  };
}

/** All status keys (built-in + custom) for a given group. */
export function statusesInGroup(
  group: StatusGroup,
  customStatuses: CustomStatus[],
): NoteStatus[] {
  const builtIn = NOTE_STATUSES.filter((s) => STATUS_INFO[s].group === group);
  const custom = customStatuses
    .filter((s) => s.group === group)
    .map((s) => customStatusKey(s.id));
  return [...builtIn, ...custom];
}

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
  (isBuiltInStatus(value) || isCustomStatusKey(value))
    ? value
    : null;

export const toNotePriority = (value: unknown): NotePriority | null =>
  typeof value === "string" &&
  (NOTE_PRIORITIES as readonly string[]).includes(value)
    ? (value as NotePriority)
    : null;
