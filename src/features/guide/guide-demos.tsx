import { useState } from "react";
import {
  Info,
  Lightbulb,
  MessageSquareWarning,
  OctagonAlert,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { GuidePreview } from "./guide-content";
import type { GuideDemoId } from "./guide-data";

/** Compact visual example for formatting and tag items in the Help Center. */
export function GuideExample({ kind }: { kind: GuidePreview }) {
  const frame =
    "mt-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs";
  switch (kind) {
    case "headings":
      return (
        <div
          className={cn(
            frame,
            "flex flex-wrap items-baseline gap-x-3 gap-y-0.5",
          )}
        >
          <span className="text-base font-bold tracking-tight">Heading 1</span>
          <span className="text-sm font-semibold tracking-tight">
            Heading 2
          </span>
          <span className="text-xs font-semibold">Heading 3</span>
        </div>
      );
    case "bullet-list":
      return (
        <ul className={cn(frame, "list-disc space-y-0.5 pl-6")}>
          <li>First item</li>
          <li>Second item</li>
        </ul>
      );
    case "numbered-list":
      return (
        <ol className={cn(frame, "list-decimal space-y-0.5 pl-6")}>
          <li>First step</li>
          <li>Second step</li>
        </ol>
      );
    case "checklist":
      return (
        <div className={cn(frame, "space-y-1")}>
          <div className="flex items-center gap-1.5 text-muted-foreground line-through">
            <span
              aria-hidden
              className="inline-flex size-3.5 items-center justify-center rounded-[3px] bg-primary text-4xs text-primary-foreground"
            >
              ✓
            </span>
            Done task
          </div>
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="inline-block size-3.5 rounded-[3px] border border-muted-foreground/60"
            />
            To do
          </div>
        </div>
      );
    case "quote":
      return (
        <div className={frame}>
          <div className="border-l-2 border-border pl-2.5 italic text-muted-foreground">
            A quoted note or thought.
          </div>
        </div>
      );
    case "code-block":
      return (
        <pre className="mt-2 overflow-x-auto rounded-lg border border-border/70 bg-muted/60 px-3 py-2 font-mono text-2xs leading-relaxed">
          <code>{`const note = "Minotely";`}</code>
        </pre>
      );
    case "callout":
      return (
        <div
          className="mt-2 flex items-center gap-2 rounded-lg border-l-3 px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--callout-default-bg)",
            borderLeftColor: "var(--callout-default-border)",
          }}
        >
          <Lightbulb
            className="size-3.5 shrink-0"
            style={{ color: "var(--callout-default-accent)" }}
            aria-hidden
          />
          <span>Highlighted callout box</span>
        </div>
      );
    case "alerts":
      return (
        <div className="mt-2 flex flex-wrap gap-1.5 text-2xs font-semibold">
          {(
            [
              ["note", "Note"],
              ["tip", "Tip"],
              ["important", "Important"],
              ["warning", "Warning"],
              ["caution", "Caution"],
            ] as const
          ).map(([key, label]) => (
            <span
              key={key}
              className="rounded-r border-l-3 px-2 py-0.5"
              style={{
                backgroundColor: `var(--callout-${key}-bg)`,
                borderLeftColor: `var(--callout-${key}-border)`,
                color: `var(--callout-${key}-accent)`,
              }}
            >
              {label}
            </span>
          ))}
        </div>
      );
    case "hidden-comment":
      return (
        <div className="mt-2 rounded-lg border border-dashed border-muted-foreground/40 px-3 py-1.5 font-mono text-2xs text-muted-foreground">
          Hidden note (left out of search)
        </div>
      );
    case "inline-styles":
      return (
        <div
          className={cn(frame, "flex flex-wrap items-center gap-x-2.5 gap-y-1")}
        >
          <strong className="font-semibold">Bold</strong>
          <em className="italic">Italic</em>
          <s className="line-through">Strike</s>
          <mark className="rounded-xs bg-amber-300/40 px-1 text-foreground">
            Highlight
          </mark>
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-2xs">
            code
          </code>
        </div>
      );
    case "html-tags":
      return (
        <div
          className={cn(frame, "flex flex-wrap items-center gap-x-3 gap-y-1")}
        >
          <kbd className="rounded border border-b-2 bg-muted px-1.5 py-px font-mono text-2xs">
            Ctrl
          </kbd>
          <span>
            H<sub>2</sub>O
          </span>
          <span>
            x<sup>2</sup>
          </span>
          <span className="underline underline-offset-2">Underline</span>
        </div>
      );
    case "divider":
      return (
        <div className={cn(frame, "space-y-1.5 py-2.5")}>
          <div className="h-1.5 w-16 rounded-full bg-muted-foreground/20" />
          <hr className="border-border" />
          <div className="h-1.5 w-24 rounded-full bg-muted-foreground/20" />
        </div>
      );
  }
}

/**
 * Self-contained interactive demonstrations inside Help Center articles.
 * Pure local preview state — never touches the active note or editor.
 */
export function GuideInteractiveDemo({ id }: { id: GuideDemoId }) {
  switch (id) {
    case "alerts-switcher":
      return <AlertsDemo />;
    case "markdown-sandbox":
      return <MarkdownDemo />;
    case "paper-styles":
      return <PaperStylesDemo />;
    case "gallery-modes":
      return <GalleryModesDemo />;
  }
}

const ALERT_OPTIONS = [
  {
    key: "note",
    label: "Note",
    syntax: "[!NOTE] ",
    icon: Info,
    copy: "Useful context or reference details that sit calmly beside your writing.",
  },
  {
    key: "tip",
    label: "Tip",
    syntax: "[!TIP] ",
    icon: Lightbulb,
    copy: "Helpful shortcuts or advice to speed up your daily workflow.",
  },
  {
    key: "important",
    label: "Important",
    syntax: "[!IMPORTANT] ",
    icon: MessageSquareWarning,
    copy: "Key decisions or constraints readers should not miss.",
  },
  {
    key: "warning",
    label: "Warning",
    syntax: "[!WARNING] ",
    icon: TriangleAlert,
    copy: "Heads-up before changing settings or editing shared content.",
  },
  {
    key: "caution",
    label: "Caution",
    syntax: "[!CAUTION] ",
    icon: OctagonAlert,
    copy: "Irreversible or destructive actions that need extra care.",
  },
] as const;

function AlertsDemo() {
  const [selected, setSelected] =
    useState<(typeof ALERT_OPTIONS)[number]["key"]>("tip");
  const current =
    ALERT_OPTIONS.find((opt) => opt.key === selected) ?? ALERT_OPTIONS[0];
  const Icon = current.icon;

  return (
    <div className="rounded-xl border border-border/70 bg-background p-3.5 shadow-xs">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
          Interactive preview · Alerts
        </span>
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-2xs text-foreground">
          {current.syntax}
        </code>
      </div>
      <div className="mb-3 flex flex-wrap gap-1">
        {ALERT_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setSelected(opt.key)}
            className={cn(
              "rounded-full px-2.5 py-1 text-2xs font-medium transition-colors duration-(--motion-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              selected === opt.key
                ? "bg-brand-soft text-foreground"
                : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
      <div
        className="rounded-lg border-l-3 px-3.5 py-2.5 transition-colors duration-(--motion-base) ease-(--ease-calm)"
        style={{
          backgroundColor: `var(--callout-${current.key}-bg)`,
          borderLeftColor: `var(--callout-${current.key}-border)`,
        }}
      >
        <div
          className="mb-1 flex items-center gap-1.5 text-xs font-semibold"
          style={{ color: `var(--callout-${current.key}-accent)` }}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden />
          {current.label}
        </div>
        <p className="text-xs leading-relaxed text-foreground/90">
          {current.copy}
        </p>
      </div>
    </div>
  );
}

const MARKDOWN_SAMPLES = [
  {
    id: "heading",
    label: "Heading",
    typed: "## Weekly Plan",
    preview: "headings" as const,
  },
  {
    id: "checklist",
    label: "Checklist",
    typed: "[ ] Review notes",
    preview: "checklist" as const,
  },
  {
    id: "code",
    label: "Code",
    typed: "```ts ",
    preview: "code-block" as const,
  },
  {
    id: "inline",
    label: "Inline",
    typed: "**Bold** ==Highlight==",
    preview: "inline-styles" as const,
  },
];

function MarkdownDemo() {
  const [active, setActive] = useState(MARKDOWN_SAMPLES[0].id);
  const current =
    MARKDOWN_SAMPLES.find((sample) => sample.id === active) ??
    MARKDOWN_SAMPLES[0];

  return (
    <div className="rounded-xl border border-border/70 bg-background p-3.5 shadow-xs">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
          Live syntax → Rich text
        </span>
      </div>
      <div className="mb-2.5 flex flex-wrap gap-1">
        {MARKDOWN_SAMPLES.map((sample) => (
          <button
            key={sample.id}
            type="button"
            onClick={() => setActive(sample.id)}
            className={cn(
              "rounded-full px-2.5 py-1 text-2xs font-medium transition-colors duration-(--motion-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              active === sample.id
                ? "bg-brand-soft text-foreground"
                : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {sample.label}
          </button>
        ))}
      </div>
      <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs">
        <div className="mb-1 text-3xs font-medium text-muted-foreground uppercase">
          You type
        </div>
        <code className="font-mono text-xs text-foreground">
          {current.typed}
        </code>
      </div>
      <GuideExample kind={current.preview} />
    </div>
  );
}

const PAPER_SAMPLES = [
  { id: "plain", label: "Plain", style: {} },
  {
    id: "lined",
    label: "Lined",
    style: {
      backgroundImage:
        "linear-gradient(to bottom, transparent 23px, color-mix(in oklch, var(--foreground) 12%, transparent) 23px)",
      backgroundSize: "100% 24px",
    },
  },
  {
    id: "grid",
    label: "Grid",
    style: {
      backgroundImage:
        "linear-gradient(to right, color-mix(in oklch, var(--foreground) 10%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklch, var(--foreground) 10%, transparent) 1px, transparent 1px)",
      backgroundSize: "18px 18px",
    },
  },
  {
    id: "dotted",
    label: "Dotted",
    style: {
      backgroundImage:
        "radial-gradient(color-mix(in oklch, var(--foreground) 18%, transparent) 1px, transparent 1px)",
      backgroundSize: "16px 16px",
    },
  },
] as const;

function PaperStylesDemo() {
  const [paper, setPaper] =
    useState<(typeof PAPER_SAMPLES)[number]["id"]>("lined");
  const current =
    PAPER_SAMPLES.find((item) => item.id === paper) ?? PAPER_SAMPLES[0];

  return (
    <div className="rounded-xl border border-border/70 bg-background p-3.5 shadow-xs">
      <div className="mb-2.5 text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
        Interactive preview · Paper style
      </div>
      <div className="mb-3 flex flex-wrap gap-1">
        {PAPER_SAMPLES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPaper(item.id)}
            className={cn(
              "rounded-full px-2.5 py-1 text-2xs font-medium transition-colors duration-(--motion-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              paper === item.id
                ? "bg-brand-soft text-foreground"
                : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div
        className="relative overflow-hidden rounded-lg border border-border/70 bg-background px-4 py-3 text-xs leading-6 text-foreground/90"
        style={current.style}
      >
        {paper === "lined" && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-3 w-px bg-red-500/60"
          />
        )}
        <p className={paper === "lined" ? "pl-2 font-medium" : "font-medium"}>
          Quiet pages for focused writing.
        </p>
        <p className={cn("text-muted-foreground", paper === "lined" && "pl-2")}>
          Switch paper styles anytime from Appearance Studio.
        </p>
      </div>
    </div>
  );
}

const VIEW_MODES = [
  {
    id: "list",
    label: "List",
    desc: "Editorial cards with nested tree guides.",
  },
  {
    id: "grid",
    label: "Grid",
    desc: "Equal-height soft tiles with quick metadata.",
  },
  {
    id: "masonry",
    label: "Smart Masonry",
    desc: "Balanced columns sized by how often you open notes.",
  },
] as const;

function GalleryModesDemo() {
  const [mode, setMode] =
    useState<(typeof VIEW_MODES)[number]["id"]>("masonry");
  const current = VIEW_MODES.find((m) => m.id === mode) ?? VIEW_MODES[0];

  return (
    <div className="rounded-xl border border-border/70 bg-background p-3.5 shadow-xs">
      <div className="mb-2.5 text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
        Interactive preview · Notes views
      </div>
      <div className="mb-2.5 flex flex-wrap gap-1">
        {VIEW_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={cn(
              "rounded-full px-2.5 py-1 text-2xs font-medium transition-colors duration-(--motion-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              mode === m.id
                ? "bg-brand-soft text-foreground"
                : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="mb-2.5 text-xs text-muted-foreground">{current.desc}</p>
      {mode === "list" && (
        <div className="space-y-1.5">
          <div className="h-5 rounded-md bg-brand-soft/80" />
          <div className="ml-4 h-5 rounded-md bg-muted/70" />
          <div className="h-5 rounded-md bg-muted/70" />
        </div>
      )}
      {mode === "grid" && (
        <div className="grid grid-cols-3 gap-1.5">
          <div className="h-12 rounded-md bg-brand-soft/80" />
          <div className="h-12 rounded-md bg-muted/70" />
          <div className="h-12 rounded-md bg-muted/70" />
        </div>
      )}
      {mode === "masonry" && (
        <div className="grid grid-cols-3 items-start gap-1.5">
          <div className="space-y-1.5">
            <div className="h-14 rounded-md bg-brand-soft/80" />
            <div className="h-7 rounded-md bg-muted/70" />
          </div>
          <div className="space-y-1.5">
            <div className="h-8 rounded-md bg-muted/70" />
            <div className="h-12 rounded-md bg-muted/70" />
          </div>
          <div className="space-y-1.5">
            <div className="h-11 rounded-md bg-muted/70" />
            <div className="h-9 rounded-md bg-muted/70" />
          </div>
        </div>
      )}
    </div>
  );
}
