import { useCallback, useEffect, useRef, useState } from "react";
import { isPageWidth, type PageWidth } from "@/features/editor/page-width";
import { DEFAULT_ZOOM, toZoom } from "@/features/editor/page-zoom";
import type { FontSize } from "@/features/settings/api";
import { withViewTransition } from "@/lib/motion";

const STORAGE_KEY = "minotely:shared-reader";

export type SharedReaderTheme = "light" | "dark" | "system";

export type SharedReaderPrefs = {
  fontSize: FontSize;
  pageWidth: PageWidth;
  pageZoom: number;
  theme: SharedReaderTheme;
};

const DEFAULT_PREFS: SharedReaderPrefs = {
  fontSize: "md",
  pageWidth: "default",
  pageZoom: DEFAULT_ZOOM,
  theme: "system",
};

function isFontSize(value: unknown): value is FontSize {
  return value === "sm" || value === "md" || value === "lg";
}

function isTheme(value: unknown): value is SharedReaderTheme {
  return value === "light" || value === "dark" || value === "system";
}

function readStoredPrefs(): SharedReaderPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return DEFAULT_PREFS;
    const obj = parsed as Record<string, unknown>;
    return {
      fontSize: isFontSize(obj.fontSize)
        ? obj.fontSize
        : DEFAULT_PREFS.fontSize,
      pageWidth: isPageWidth(obj.pageWidth)
        ? obj.pageWidth
        : DEFAULT_PREFS.pageWidth,
      pageZoom: toZoom(obj.pageZoom),
      theme: isTheme(obj.theme) ? obj.theme : DEFAULT_PREFS.theme,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writeStoredPrefs(prefs: SharedReaderPrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

/**
 * Local reader preferences for `/share/:shareToken` and Visitor Preview.
 * Stored separately from the signed-in owner's settings and never written to
 * Firestore. In preview mode, theme changes apply while the preview is open
 * and restore the owner's theme on close.
 */
export function useSharedReaderPrefs(isPreview: boolean) {
  const [prefs, setPrefs] = useState<SharedReaderPrefs>(() => {
    const stored = readStoredPrefs();
    if (!isPreview) return stored;
    // Start preview matching the owner's current theme on screen.
    const currentlyDark = document.documentElement.classList.contains("dark");
    return { ...stored, theme: currentlyDark ? "dark" : "light" };
  });

  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const initialDarkRef = useRef<boolean | null>(null);
  const firstApplyRef = useRef(true);

  useEffect(() => {
    if (isPreview) {
      initialDarkRef.current =
        document.documentElement.classList.contains("dark");
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(media.matches);
    media.addEventListener("change", onChange);
    return () => {
      media.removeEventListener("change", onChange);
      if (isPreview && initialDarkRef.current !== null) {
        document.documentElement.classList.toggle(
          "dark",
          initialDarkRef.current,
        );
      }
    };
  }, [isPreview]);

  const isDark =
    prefs.theme === "dark" || (prefs.theme === "system" && systemDark);

  useEffect(() => {
    const apply = () => {
      document.documentElement.classList.toggle("dark", isDark);
    };
    if (firstApplyRef.current) {
      firstApplyRef.current = false;
      apply();
    } else {
      withViewTransition(apply);
    }
  }, [isDark]);

  const update = useCallback(
    (patch: Partial<SharedReaderPrefs>) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        if (!isPreview) {
          writeStoredPrefs(next);
        } else {
          // Persist size/width/zoom but don't overwrite standalone theme choice from preview.
          const stored = readStoredPrefs();
          writeStoredPrefs({
            ...stored,
            fontSize: next.fontSize,
            pageWidth: next.pageWidth,
            pageZoom: next.pageZoom,
          });
        }
        return next;
      });
    },
    [isPreview],
  );

  const toggleTheme = useCallback(() => {
    update({ theme: isDark ? "light" : "dark" });
  }, [isDark, update]);

  const resetReader = useCallback(() => {
    update({
      fontSize: DEFAULT_PREFS.fontSize,
      pageWidth: DEFAULT_PREFS.pageWidth,
      pageZoom: DEFAULT_PREFS.pageZoom,
    });
  }, [update]);

  return {
    prefs,
    isDark,
    setFontSize: (fontSize: FontSize) => update({ fontSize }),
    setPageWidth: (pageWidth: PageWidth) => update({ pageWidth }),
    setPageZoom: (pageZoom: number) => update({ pageZoom: toZoom(pageZoom) }),
    toggleTheme,
    resetReader,
  };
}
