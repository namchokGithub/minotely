import { Fragment, useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMediaQuery } from "@/lib/use-media-query";
import { shortcut } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { GUIDE, GREETINGS, type GuideSection } from "./guide-content";

const LOGO = "/Kawaii Gold Slime with Embossed N-64x64.png";

/**
 * Guide (D71): the logo at the bottom right opens a panel listing every tool
 * in the app, with a filter. A reminder only; nothing in it runs an action.
 * Phones get it too, without the keyboard shortcuts.
 */
/** The greeting shows this long after the app opens, and stays this long. */
const GREETING_DELAY_MS = 800;
const GREETING_SHOWN_MS = 7000;

export function GuideButton({ aboveBottomNav }: { aboveBottomNav: boolean }) {
  const [open, setOpen] = useState(false);
  // One random greeting each time the app opens (a new tab or a reload).
  const [greeting] = useState(
    () => GREETINGS[Math.floor(Math.random() * GREETINGS.length)],
  );
  const [greetingShown, setGreetingShown] = useState(false);
  useEffect(() => {
    const show = setTimeout(() => setGreetingShown(true), GREETING_DELAY_MS);
    const hide = setTimeout(
      () => setGreetingShown(false),
      GREETING_DELAY_MS + GREETING_SHOWN_MS,
    );
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, []);

  const openGuide = () => {
    setGreetingShown(false);
    setOpen(true);
  };

  return (
    <>
      <div
        className={cn(
          "pointer-events-none fixed right-4 z-30 flex items-center gap-2",
          aboveBottomNav ? "bottom-[5.5rem] md:bottom-5" : "bottom-5",
        )}
      >
        {/* Speech bubble from the logo: a random greeting (D71). Click opens the Guide. */}
        <div
          role="status"
          aria-hidden={!greetingShown}
          className={cn(
            "relative max-w-60 rounded-2xl border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md transition-[opacity,translate] duration-200 motion-reduce:transition-none",
            greetingShown
              ? "pointer-events-auto translate-x-0 opacity-100"
              : "translate-x-2 opacity-0",
          )}
        >
          <button
            type="button"
            tabIndex={greetingShown ? 0 : -1}
            onClick={openGuide}
            className="block pr-4 text-left outline-none focus-visible:underline"
          >
            <span className="block font-medium">{greeting.en}</span>
            <span className="block text-xs text-muted-foreground">
              {greeting.th}
            </span>
          </button>
          <button
            type="button"
            tabIndex={greetingShown ? 0 : -1}
            aria-label="Close"
            onClick={() => setGreetingShown(false)}
            className="absolute top-1.5 right-1.5 rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-3.5" />
          </button>
          {/* Tail pointing at the logo. */}
          <span
            aria-hidden
            className="absolute top-1/2 -right-1.5 size-3 -translate-y-1/2 rotate-45 border-t border-r bg-popover"
          />
        </div>
        <button
          type="button"
          aria-label="Guide: what Minotely can do"
          title="Guide"
          onClick={openGuide}
          className={cn(
            // No frame: the logo alone; the focus ring shows only for keyboard focus.
            "pointer-events-auto size-16 shrink-0 rounded-lg transition-transform duration-150 outline-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
          )}
        >
          <img src={LOGO} alt="" width={64} height={64} className="size-16" />
        </button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={cn(
            "flex flex-col gap-3 p-0",
            // Phones: a sheet from the bottom. Wider: a panel above the button.
            "top-auto bottom-0 left-0 h-[85dvh] max-w-full translate-x-0 translate-y-0 rounded-b-none sm:max-w-full",
            "md:right-4 md:bottom-4 md:left-auto md:h-[min(560px,calc(100dvh-2rem))] md:w-[380px] md:max-w-[380px] md:rounded-xl",
          )}
        >
          <GuidePanel />
        </DialogContent>
      </Dialog>
    </>
  );
}

function GuidePanel() {
  const [query, setQuery] = useState("");
  const isPhone = useMediaQuery("(max-width: 767.98px)");
  const sections = useMemo(() => filterGuide(query, isPhone), [query, isPhone]);
  const searching = query.trim() !== "";

  return (
    <>
      <div className="flex items-center gap-3 px-4 pt-4 pr-12">
        <img src={LOGO} alt="" width={32} height={32} className="size-8" />
        <div className="min-w-0">
          <DialogTitle>Guide</DialogTitle>
          <DialogDescription className="text-xs">
            Everything Minotely can do, and how to reach it.
          </DialogDescription>
        </div>
      </div>
      <div className="relative px-4">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-6.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={query}
          placeholder="Find a tool…"
          aria-label="Find a tool"
          className="pl-8"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {sections.length === 0 && (
          <p className="py-8 text-center text-muted-foreground">
            Nothing matches “{query.trim()}”.
          </p>
        )}
        {sections.map((section) => (
          // Re-mounted when searching starts or stops, so matches show opened.
          <details
            key={`${section.id}-${searching}`}
            open={searching || undefined}
            className="group border-b last:border-b-0"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between py-2.5 font-medium select-none [&::-webkit-details-marker]:hidden">
              {section.title}
              <span
                aria-hidden
                className="text-muted-foreground transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none"
              >
                ›
              </span>
            </summary>
            <ul className="space-y-2.5 pb-3">
              {section.items.map((item) => (
                <li key={item.title}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="font-medium">{item.title}</span>
                    <span className="flex flex-wrap gap-1">
                      {item.type && (
                        <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                          {item.type}
                        </code>
                      )}
                      {!isPhone &&
                        item.keys?.map((keys, index) => (
                          <Fragment key={keys}>
                            {index > 0 && (
                              <span className="text-xs text-muted-foreground">
                                /
                              </span>
                            )}
                            <kbd className="rounded border bg-muted px-1 font-sans text-xs">
                              {shortcut(keys).label}
                            </kbd>
                          </Fragment>
                        ))}
                    </span>
                  </div>
                  {item.detail && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.detail}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </>
  );
}

/** Sections and items that match `query` (title, detail or typed text); phones skip desktop-only ones. */
function filterGuide(query: string, isPhone: boolean): GuideSection[] {
  const q = query.trim().toLowerCase();
  return GUIDE.filter((section) => !(isPhone && section.desktop))
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (isPhone && item.desktop) return false;
        if (!q) return true;
        return [section.title, item.title, item.detail, item.type ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(q);
      }),
    }))
    .filter((section) => section.items.length > 0);
}
