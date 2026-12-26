import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

/** Waits this long after the last keystroke before drawing again. */
const RENDER_DELAY_MS = 400;

type Mermaid = (typeof import("mermaid"))["default"];
let mermaidPromise: Promise<Mermaid> | null = null;

/** Loads Mermaid (about 1 MB) only when a note shows a diagram. */
function loadMermaid(): Promise<Mermaid> {
  mermaidPromise ??= import("mermaid")
    .then((module) => module.default)
    .catch((error: unknown) => {
      mermaidPromise = null;
      throw error;
    });
  return mermaidPromise;
}

/** Follows the app's `.dark` class (use-apply-theme.ts). */
function subscribeDark(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}
const isDark = () => document.documentElement.classList.contains("dark");

type State =
  | { status: "loading" }
  | { status: "ready"; svg: string }
  | { status: "error"; message: string };

/**
 * Mermaid diagram under a ```mermaid code block (D107). Drawn with
 * `securityLevel: "strict"`: no scripts, no click handlers, labels sanitized.
 */
export function MermaidPreview({ code }: { code: string }) {
  const dark = useSyncExternalStore(subscribeDark, isDark);
  const [state, setState] = useState<State>({ status: "loading" });
  const baseId = `mermaid-${useId().replace(/[^\w-]/g, "")}`;
  const run = useRef(0);

  useEffect(() => {
    const source = code.trim();
    const current = ++run.current;
    const timer = setTimeout(() => {
      if (!source) {
        setState({
          status: "error",
          message: "Write a diagram, e.g. graph TD; A --> B",
        });
        return;
      }
      void loadMermaid()
        .then(async (mermaid) => {
          // Every time: Export HTML (D104) sets its own light theme.
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: "strict",
            theme: dark ? "dark" : "default",
            fontFamily: "inherit",
          });
          const id = `${baseId}-${current}`;
          try {
            const { svg } = await mermaid.render(id, source);
            if (current === run.current) setState({ status: "ready", svg });
          } finally {
            // A failed render can leave its scratch element in the page.
            document.getElementById(`d${id}`)?.remove();
            document.getElementById(id)?.remove();
          }
        })
        .catch((error: unknown) => {
          if (current !== run.current) return;
          const message =
            error instanceof Error
              ? error.message
              : "Could not draw this diagram";
          setState({ status: "error", message: message.split("\n")[0] });
        });
    }, RENDER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [code, dark, baseId]);

  return (
    <div
      contentEditable={false}
      className="mermaid-preview"
      data-status={state.status}
      aria-label="Diagram"
      role="img"
    >
      {state.status === "ready" ? (
        // Mermaid's own SVG, sanitized by its strict security level.
        <div dangerouslySetInnerHTML={{ __html: state.svg }} />
      ) : (
        <p className="mermaid-message">
          {state.status === "loading" ? "Drawing diagram…" : state.message}
        </p>
      )}
    </div>
  );
}
