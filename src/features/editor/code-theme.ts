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
 * Rewrites a Highlight.js theme for our code blocks under `scope`: `.hljs`
 * (colors and background) applies to the `pre`, token classes to spans inside
 * it. The theme's own padding and display rules for `code.hljs` are dropped,
 * so Lined paper rows (D40) and our spacing stay.
 */
function scopeThemeCss(css: string, scope: string): string {
  const rules: string[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const match of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1]
      .split(",")
      .map((selector) => selector.trim())
      .filter((selector) => selector && !selector.includes("code.hljs"))
      .map((selector) => {
        const rest = selector.replace(/^\.hljs(?![-\w])/, "").trim();
        return rest ? `${scope} pre ${rest}` : `${scope} pre`;
      });
    if (selectors.length) rules.push(`${selectors.join(", ")} {${match[2]}}`);
  }
  return rules.join("\n");
}

async function themeCss(theme: CodeTheme): Promise<string> {
  const scope = ".code-hl";
  if (theme !== "auto") {
    return scopeThemeCss((await THEME_CSS[theme]()).default, scope);
  }
  const [light, dark] = await Promise.all([
    THEME_CSS.github(),
    THEME_CSS["github-dark"](),
  ]);
  return [
    scopeThemeCss(light.default, `:root:not(.dark) ${scope}`),
    scopeThemeCss(dark.default, `:root.dark ${scope}`),
  ].join("\n");
}

const STYLE_ID = "minotely-code-theme";

/** Puts the chosen theme's CSS in the page (one `<style>`, replaced on change). */
export function useCodeTheme(theme: CodeTheme) {
  useEffect(() => {
    let active = true;
    themeCss(theme)
      .then((css) => {
        if (!active) return;
        let style = document.getElementById(STYLE_ID);
        if (!style) {
          style = document.createElement("style");
          style.id = STYLE_ID;
          document.head.append(style);
        }
        style.textContent = css;
      })
      .catch((error: unknown) =>
        console.error("Loading the code theme failed", error),
      );
    return () => {
      active = false;
    };
  }, [theme]);
}
