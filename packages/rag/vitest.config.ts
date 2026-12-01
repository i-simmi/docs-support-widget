// Vitest settings for the retrieval core. Plain Node: no DOM, no network.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
