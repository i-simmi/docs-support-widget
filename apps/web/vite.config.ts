import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const apiTarget = process.env["API_URL"] ?? "http://localhost:8787";

// In development the page and the API share one origin through this proxy, so the widget script
// can use data-api="" just as it does in the built demo.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": apiTarget,
      "/widget.js": apiTarget,
    },
    fs: { allow: [repoRoot] },
  },
});
