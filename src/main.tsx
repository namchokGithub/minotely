import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./app/app";
import { registerImageCacheSw } from "./lib/image-cache-sw";

registerImageCacheSw();

const scrollTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>();
document.addEventListener(
  "scroll",
  (event) => {
    const target =
      event.target === document ? document.documentElement : event.target;
    if (!(target instanceof Element)) return;

    target.classList.add("is-scrolling");
    clearTimeout(scrollTimers.get(target));
    scrollTimers.set(
      target,
      setTimeout(() => target.classList.remove("is-scrolling"), 1000),
    );
  },
  { capture: true, passive: true },
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
