/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const pkg = JSON.parse(
  readFileSync(path.resolve(__dirname, "package.json"), "utf8"),
) as { version: string };

process.env.BROWSER ??=
  process.platform === "win32" ? "chrome" : "google chrome";

/**
 * Fails the build when chunks import each other in a circle (D96). Grouped
 * library chunks run before what they import is ready, which showed only in
 * the browser ("Cannot read properties of undefined").
 */
function noChunkCycles(): Plugin {
  return {
    name: "no-chunk-cycles",
    apply: "build",
    generateBundle(_options, bundle) {
      const imports = new Map<string, string[]>();
      for (const item of Object.values(bundle)) {
        if (item.type === "chunk") imports.set(item.fileName, item.imports);
      }
      const state = new Map<string, "open" | "done">();
      const path: string[] = [];
      const visit = (file: string) => {
        state.set(file, "open");
        path.push(file);
        for (const next of imports.get(file) ?? []) {
          if (state.get(next) === "open") {
            const cycle = [...path.slice(path.indexOf(next)), next];
            this.error(`Chunk import cycle: ${cycle.join(" -> ")}`);
          }
          if (!state.has(next)) visit(next);
        }
        path.pop();
        state.set(file, "done");
      };
      for (const file of imports.keys()) if (!state.has(file)) visit(file);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), noChunkCycles()],
  // Shown in the app so a deploy can be identified (D54). GitHub Actions sets
  // GITHUB_SHA for every step, including the deploy step that builds.
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(
      (process.env.GITHUB_SHA ?? "").slice(0, 7) || "dev",
    ),
    __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  // Libraries in their own chunks that import no app code, so a release that
  // changes only app code keeps their file names and browsers keep them cached.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Only the matched library modules; not the app code they lead to.
          includeDependenciesRecursively: false,
          groups: [
            {
              name: "vendor-react",
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|use-sync-external-store|tslib|@floating-ui[\\/][^\\/]+)[\\/]/,
              priority: 40,
            },
            {
              name: "vendor-ui",
              test: /node_modules[\\/](dexie|zustand|clsx|class-variance-authority|tailwind-merge|@tanstack[\\/][^\\/]+)[\\/]/,
              priority: 35,
            },
            {
              name: "vendor-firebase",
              test: /node_modules[\\/](firebase[\\/](app|auth)|@firebase[\\/](app|auth|util|component|logger)|idb)[\\/]/,
              priority: 30,
            },
            {
              name: "vendor-firestore",
              test: /node_modules[\\/](firebase[\\/]firestore|@firebase[\\/](firestore|webchannel-wrapper)|re2js)[\\/]/,
              priority: 20,
            },
            {
              name: "vendor-editor",
              test: /node_modules[\\/](@tiptap[\\/](?!markdown|extension-code-block-lowlight|extension-mathematics)[^\\/]+|prosemirror-[^\\/]+|linkifyjs|orderedmap|rope-sequence|w3c-keyname|fast-equals|uuid)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
