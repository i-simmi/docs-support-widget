import { defineConfig } from "vite";

// One file, no runtime dependencies on the host page. Preact is bundled; React is not used here.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
  define: { "process.env.NODE_ENV": '"production"' },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2020",
    lib: {
      entry: "src/main.ts",
      name: "DocsSupportWidget",
      formats: ["iife"],
      fileName: () => "widget.js",
    },
  },
});
