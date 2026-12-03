import type { Node as PMNode } from "@tiptap/pm/model";
import { useEffect } from "react";

/**
 * Code block themes (D70): Highlight.js themes for code blocks, a per-device
 * setting for all notes, like page width (D45). Auto follows the app theme
 * (GitHub, GitHub Dark). Themes from before D70 (Default, Dark, Sepia, Blue,
 * Green) read as Auto.
 */
export type CodeTheme =
  | "auto"
  | "github"
  | "github-dark"
  | "atom-one-light"
  | "atom-one-dark"
  | "monokai"
  | "tokyo-night-dark"
  | "night-owl";

export const CODE_THEMES: Record<CodeTheme, string> = {
  auto: "Auto (light / dark)",
  github: "GitHub",
  "github-dark": "GitHub Dark",
  "atom-one-light": "Atom One Light",
  "atom-one-dark": "Atom One Dark",
  monokai: "Monokai",
  "tokyo-night-dark": "Tokyo Night Dark",
  "night-owl": "Night Owl",
};

export const isCodeTheme = (value: unknown): value is CodeTheme =>
  typeof value === "string" && Object.hasOwn(CODE_THEMES, value);

export const toCodeTheme = (value: unknown): CodeTheme =>
  isCodeTheme(value) ? value : "auto";

type CssModule = { default: string };

/** Each theme's CSS, loaded only when used. */
const THEME_CSS: Record<
  Exclude<CodeTheme, "auto">,
  () => Promise<CssModule>
> = {
  github: () => import("highlight.js/styles/github.css?inline"),
  "github-dark": () => import("highlight.js/styles/github-dark.css?inline"),
  "atom-one-light": () =>
    import("highlight.js/styles/atom-one-light.css?inline"),
  "atom-one-dark": () => import("highlight.js/styles/atom-one-dark.css?inline"),
  monokai: () => import("highlight.js/styles/monokai.css?inline"),
  "tokyo-night-dark": () =>
    import("highlight.js/styles/tokyo-night-dark.css?inline"),
  "night-owl": () => import("highlight.js/styles/night-owl.css?inline"),
};

/**
 * Rewrites a Highlight.js theme for the code blocks matched by `pre` (a
 * selector for the `pre` element): `.hljs` (colors and background) applies to
 * the `pre`, token classes to spans inside it. The theme's own padding and
 * display rules for `code.hljs` are dropped, so Lined paper rows (D40) and our
 * spacing stay.
 */
function scopeThemeCss(css: string, pre: string): string {
  const rules: string[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const match of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1]
      .split(",")
      .map((selector) => selector.trim())
      .filter((selector) => selector && !selector.includes("code.hljs"))
      .map((selector) => {
        const rest = selector.replace(/^\.hljs(?![-\w])/, "").trim();
        return rest ? `${pre} ${rest}` : pre;
      });
    if (selectors.length) rules.push(`${selectors.join(", ")} {${match[2]}}`);
  }
  return rules.join("\n");
}

/** A theme's CSS for the code blocks matched by `pre`. */
async function themeCss(theme: CodeTheme, pre: string): Promise<string> {
  if (theme !== "auto") {
    return scopeThemeCss((await THEME_CSS[theme]()).default, pre);
  }
  const [light, dark] = await Promise.all([
    THEME_CSS.github(),
    THEME_CSS["github-dark"](),
  ]);
  return [
    scopeThemeCss(light.default, `:root:not(.dark) ${pre}`),
    scopeThemeCss(dark.default, `:root.dark ${pre}`),
  ].join("\n");
}

const STYLE_ID = "minotely-code-theme";

/**
 * Puts the code theme CSS in the page (one `<style>`, replaced on change): the
 * device theme for blocks without their own, and each theme `blockThemes`
 * (space-separated) names for blocks that set one (D70).
 */
export function useCodeTheme(theme: CodeTheme, blockThemes: string) {
  useEffect(() => {
    let active = true;
    const own = blockThemes.split(" ").filter(isCodeTheme);
    Promise.all([
      themeCss(theme, ".code-hl pre:not([data-theme])"),
      ...own.map((name) =>
        themeCss(name, `.code-hl pre[data-theme="${name}"]`),
      ),
    ])
      .then((parts) => {
        if (!active) return;
        let style = document.getElementById(STYLE_ID);
        if (!style) {
          style = document.createElement("style");
          style.id = STYLE_ID;
          document.head.append(style);
        }
        style.textContent = parts.join("\n");
      })
      .catch((error: unknown) =>
        console.error("Loading the code theme failed", error),
      );
    return () => {
      active = false;
    };
  }, [theme, blockThemes]);
}

/** Themes set on code blocks in `doc`, space-separated and sorted (D70). */
export function blockThemesOf(doc: PMNode): string {
  const found = new Set<string>();
  doc.descendants((node) => {
    if (node.type.name === "codeBlock" && isCodeTheme(node.attrs.theme)) {
      found.add(node.attrs.theme);
    }
    return true;
  });
  return [...found].sort().join(" ");
}
