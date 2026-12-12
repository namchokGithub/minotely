import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Apple,
  Clock,
  Flag,
  Hash,
  Leaf,
  Lightbulb,
  Plane,
  Shuffle,
  Smile,
  SmilePlus,
  User,
  Volleyball,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Spinner } from "@/components/spinner";
import { cn } from "@/lib/utils";
import { setNoteIcon } from "@/features/notes/api";
import {
  ICON_COLORS,
  lucideNoteIcon,
  parseNoteIcon,
  type IconColor,
} from "@/features/notes/note-icon";
import { NoteIconView } from "@/features/notes/note-icon-view";
import { useNoteIconSet } from "@/features/notes/note-icon-loader";
import {
  loadEmojiGroups,
  withSkin,
  type EmojiGroup,
  type PickerEmoji,
  type SkinTone,
} from "./emoji-data";
import { reportWriteError } from "@/lib/firestore-error";
import {
  pickRandom,
  randomIconFor,
  RANDOM_ICON_COLORS,
  topicIconNames,
} from "./icon-topics";

function logError(error: unknown) {
  reportWriteError("Save note icon", error);
}

/** Kept on this device (D87). */
const SKIN_KEY = "minotely:emoji-skin";
const RECENT_KEY = "minotely:emoji-recent";
const RECENT_MAX = 18;

function readSkin(): SkinTone {
  const value = Number(localStorage.getItem(SKIN_KEY));
  return value >= 1 && value <= 5 ? (value as SkinTone) : 0;
}

function readRecent(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(value)
      ? value
          .filter((v): v is string => typeof v === "string")
          .slice(0, RECENT_MAX)
      : [];
  } catch {
    return [];
  }
}

function rememberEmoji(emoji: string) {
  const next = [emoji, ...readRecent().filter((e) => e !== emoji)].slice(
    0,
    RECENT_MAX,
  );
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

/** The skin tone choices: default yellow, then light to dark. */
const SKIN_SAMPLES = ["✋", "✋🏻", "✋🏼", "✋🏽", "✋🏾", "✋🏿"];

const EMOJI_GROUP_ICONS: Record<string, ReactNode> = {
  recent: <Clock />,
  smileys: <Smile />,
  people: <User />,
  nature: <Leaf />,
  food: <Apple />,
  travel: <Plane />,
  activities: <Volleyball />,
  objects: <Lightbulb />,
  symbols: <Hash />,
  flags: <Flag />,
};

/**
 * Icon before the note title (D46, D87). Without an icon, "Add icon" picks one
 * at random that fits the title; clicking the icon opens the picker: Emoji
 * (with skin tones) or Icon (Lucide, with a color), a filter and Shuffle.
 */
export function NoteIconPicker({
  uid,
  noteId,
  icon,
  title,
  readOnly,
  variant = "inline",
}: {
  uid: string;
  noteId: string;
  icon: string;
  /** The note's title, for the random first icon. */
  title: string;
  readOnly: boolean;
  variant?: "inline" | "cover";
}) {
  const [open, setOpen] = useState(false);
  const save = (next: string) => setNoteIcon(uid, noteId, next).catch(logError);

  if (readOnly && !icon) return null;

  if (!icon) {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Add icon"
        title="Add icon"
        className="shrink-0 self-center text-muted-foreground/60 hover:text-muted-foreground"
        onClick={() => void save(randomIconFor(title))}
      >
        <SmilePlus />
      </Button>
    );
  }

  const isCover = variant === "cover";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={readOnly}>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Change icon"
          title="Change icon"
          className={cn(
            "shrink-0 self-center disabled:opacity-100",
            isCover
              ? "size-16 rounded-xl border border-border/80 bg-background text-4xl leading-none shadow-sm hover:bg-background/95"
              : "size-10 text-2xl sm:text-3xl",
          )}
        >
          <NoteIconView icon={icon} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="flex w-[22rem] max-w-[calc(100vw-1rem)] flex-col"
        // The filter field takes focus instead (fine pointers only: no
        // keyboard popping up over the grid on phones).
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <IconPickerPanel
          icon={icon}
          onPick={(next) => {
            setOpen(false);
            void save(next);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

type Tab = "emoji" | "icon";

/** Emoji and Icon tabs; `emojiOnly` shows the Emoji tab alone. */
export function IconPickerPanel({
  icon,
  onPick,
  emojiOnly = false,
}: {
  icon: string;
  onPick: (icon: string) => void;
  emojiOnly?: boolean;
}) {
  const current = parseNoteIcon(icon);
  const [tab, setTab] = useState<Tab>(
    current?.kind === "lucide" && !emojiOnly ? "icon" : "emoji",
  );
  const [query, setQuery] = useState("");
  const [swatchesOpen, setSwatchesOpen] = useState(false);
  const [skin, setSkin] = useState<SkinTone>(readSkin);
  const [color, setColor] = useState<IconColor>(
    current?.kind === "lucide" ? current.color : "default",
  );

  const pickEmoji = (emoji: string) => {
    rememberEmoji(emoji);
    onPick(emoji);
  };
  const pickIcon = (name: string) => onPick(lucideNoteIcon(name, color));
  const tabs: Tab[] = emojiOnly ? ["emoji"] : ["emoji", "icon"];

  return (
    <>
      <div className="flex items-center gap-1 border-b px-2 pt-1">
        {tabs.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
              setSwatchesOpen(false);
            }}
            className={cn(
              "-mb-px border-b-2 px-2 py-1.5 text-sm transition-colors duration-(--motion-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              tab === key
                ? "border-foreground font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {key === "emoji" ? "Emoji" : "Icon"}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPick("")}
          className="ml-auto rounded-sm px-2 py-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          Remove
        </button>
      </div>

      <div className="flex items-center gap-1.5 p-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter…"
          autoFocus={window.matchMedia("(pointer: fine)").matches}
          aria-label={tab === "emoji" ? "Filter emoji" : "Filter icons"}
          className="h-8"
        />
        <ShuffleButton tab={tab} skin={skin} color={color} onPick={onPick} />
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={tab === "emoji" ? "Skin tone" : "Icon color"}
          aria-expanded={swatchesOpen}
          title={tab === "emoji" ? "Skin tone" : "Icon color"}
          onClick={() => setSwatchesOpen((shown) => !shown)}
        >
          {tab === "emoji" ? (
            <span className="text-base leading-none">{SKIN_SAMPLES[skin]}</span>
          ) : (
            <span
              className="size-3.5 rounded-full ring-1 ring-foreground/20"
              style={{
                background:
                  color === "default"
                    ? "var(--foreground)"
                    : ICON_COLORS[color],
              }}
            />
          )}
        </Button>
      </div>

      {swatchesOpen && (
        <div className="motion-fade flex flex-wrap gap-1 px-2 pb-2">
          {tab === "emoji"
            ? SKIN_SAMPLES.map((sample, index) => (
                <button
                  key={sample}
                  type="button"
                  aria-label={
                    index === 0 ? "Default skin tone" : `Skin tone ${index}`
                  }
                  aria-pressed={skin === index}
                  onClick={() => {
                    setSkin(index as SkinTone);
                    localStorage.setItem(SKIN_KEY, String(index));
                    setSwatchesOpen(false);
                  }}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-md text-lg outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
                    skin === index && "bg-muted",
                  )}
                >
                  {sample}
                </button>
              ))
            : (Object.keys(ICON_COLORS) as IconColor[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={`${key[0].toUpperCase()}${key.slice(1)} color`}
                  aria-pressed={color === key}
                  onClick={() => {
                    setColor(key);
                    setSwatchesOpen(false);
                  }}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
                    color === key && "bg-muted",
                  )}
                >
                  <span
                    className="size-4 rounded-full ring-1 ring-foreground/20"
                    style={{
                      background:
                        key === "default"
                          ? "var(--foreground)"
                          : ICON_COLORS[key],
                    }}
                  />
                </button>
              ))}
        </div>
      )}

      {tab === "emoji" ? (
        <EmojiGrid query={query} skin={skin} onPick={pickEmoji} />
      ) : (
        <IconGrid query={query} color={color} onPick={pickIcon} />
      )}
    </>
  );
}

function ShuffleButton({
  tab,
  skin,
  color,
  onPick,
}: {
  tab: Tab;
  skin: SkinTone;
  color: IconColor;
  onPick: (icon: string) => void;
}) {
  const set = useNoteIconSet(tab === "icon");
  const [groups, setGroups] = useState<EmojiGroup[] | null>(null);
  useEffect(() => {
    let active = true;
    loadEmojiGroups()
      .then((next) => active && setGroups(next))
      .catch(logError);
    return () => {
      active = false;
    };
  }, []);

  const shuffle = () => {
    if (tab === "emoji") {
      if (!groups) return;
      const all = groups.flatMap((group) => group.emojis);
      const emoji = withSkin(pickRandom(all), skin);
      rememberEmoji(emoji);
      onPick(emoji);
    } else {
      if (!set) return;
      const name = pickRandom(Object.keys(set.NOTE_ICONS));
      onPick(
        lucideNoteIcon(
          name,
          color === "default" ? pickRandom(RANDOM_ICON_COLORS) : color,
        ),
      );
    }
  };

  return (
    <Button
      variant="outline"
      size="icon-sm"
      aria-label="Random"
      title="Random"
      onClick={shuffle}
    >
      <Shuffle />
    </Button>
  );
}

/** Scrolling list of sections with a bar of section buttons below it. */
function Sections({
  sections,
}: {
  sections: {
    key: string;
    label: string;
    icon: ReactNode;
    body: ReactNode;
  }[];
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const jump = (key: string) => {
    scroller.current
      ?.querySelector(`[data-section="${key}"]`)
      ?.scrollIntoView({ block: "start" });
  };
  return (
    <>
      <div ref={scroller} className="h-72 overflow-y-auto px-2 pb-2">
        {sections.map((section) => (
          <section
            key={section.key}
            data-section={section.key}
            aria-label={section.label}
            // Sections far down are laid out only when scrolled near.
            style={{
              contentVisibility: "auto",
              containIntrinsicSize: "auto 320px",
            }}
          >
            <h3 className="sticky top-0 z-10 bg-popover py-1.5 text-xs font-medium text-muted-foreground">
              {section.label}
            </h3>
            {section.body}
          </section>
        ))}
      </div>
      {sections.length > 1 && (
        <div className="flex justify-between gap-0.5 border-t px-1.5 py-1">
          {sections.map((section) => (
            <button
              key={section.key}
              type="button"
              aria-label={section.label}
              title={section.label}
              onClick={() => jump(section.key)}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-4"
            >
              {section.icon}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

const cellClass =
  "flex size-8 items-center justify-center rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50";

function EmojiGrid({
  query,
  skin,
  onPick,
}: {
  query: string;
  skin: SkinTone;
  onPick: (emoji: string) => void;
}) {
  const [groups, setGroups] = useState<EmojiGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [recent] = useState(readRecent);
  useEffect(() => {
    let active = true;
    loadEmojiGroups()
      .then((next) => active && setGroups(next))
      .catch((error: unknown) => {
        logError(error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const q = query.trim().toLowerCase();
  const results = useMemo(
    () =>
      groups && q
        ? groups.flatMap((group) =>
            group.emojis.filter((item) => item.search.includes(q)),
          )
        : null,
    [groups, q],
  );

  if (failed) {
    return (
      <p className="h-72 px-3 py-6 text-center text-sm text-muted-foreground">
        Could not load emoji.
      </p>
    );
  }
  if (!groups) {
    return (
      <div className="flex h-72 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const grid = (items: PickerEmoji[]) => (
    <div className="grid grid-cols-9 gap-0.5">
      {items.map((item) => {
        const emoji = withSkin(item, skin);
        return (
          <button
            key={item.emoji}
            type="button"
            aria-label={item.label}
            title={item.label}
            onClick={() => onPick(emoji)}
            className={cn(cellClass, "text-xl leading-none")}
          >
            {emoji}
          </button>
        );
      })}
    </div>
  );

  if (results) {
    return (
      <Sections
        sections={[
          {
            key: "results",
            label: results.length ? "Results" : "No emoji found",
            icon: null,
            body: grid(results),
          },
        ]}
      />
    );
  }

  return (
    <Sections
      sections={[
        ...(recent.length
          ? [
              {
                key: "recent",
                label: "Recent",
                icon: EMOJI_GROUP_ICONS.recent,
                body: (
                  <div className="grid grid-cols-9 gap-0.5">
                    {recent.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        aria-label={emoji}
                        onClick={() => onPick(emoji)}
                        className={cn(cellClass, "text-xl leading-none")}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                ),
              },
            ]
          : []),
        ...groups.map((group) => ({
          key: group.key,
          label: group.label,
          icon: EMOJI_GROUP_ICONS[group.key],
          body: grid(group.emojis),
        })),
      ]}
    />
  );
}

function IconGrid({
  query,
  color,
  onPick,
}: {
  query: string;
  color: IconColor;
  onPick: (name: string) => void;
}) {
  const set = useNoteIconSet();
  if (!set) {
    return (
      <div className="flex h-72 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const q = query.trim().toLowerCase();
  const fromTopics = q ? topicIconNames(q) : new Set<string>();
  const style = { color: ICON_COLORS[color] };
  const grid = (names: string[]) => (
    <div className="grid grid-cols-9 gap-0.5">
      {names.map((name) => {
        const Icon = set.NOTE_ICONS[name];
        return (
          <button
            key={name}
            type="button"
            aria-label={name.replace(/-/g, " ")}
            title={name.replace(/-/g, " ")}
            onClick={() => onPick(name)}
            className={cellClass}
          >
            <Icon className="size-5" style={style} />
          </button>
        );
      })}
    </div>
  );

  if (q) {
    const names = set.ICON_CATEGORIES.flatMap((category) =>
      Object.keys(category.icons).filter(
        (name) =>
          name.includes(q) ||
          fromTopics.has(name) ||
          category.label.toLowerCase().includes(q),
      ),
    );
    const unique = [...new Set(names)];
    return (
      <Sections
        sections={[
          {
            key: "results",
            label: unique.length ? "Results" : "No icons found",
            icon: null,
            body: grid(unique),
          },
        ]}
      />
    );
  }

  return (
    <Sections
      sections={set.ICON_CATEGORIES.map((category) => {
        const [first] = Object.values(category.icons);
        const First = first;
        return {
          key: category.key,
          label: category.label,
          icon: <First />,
          body: grid(Object.keys(category.icons)),
        };
      })}
    />
  );
}
