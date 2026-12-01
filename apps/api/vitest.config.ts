// Vitest settings for the API. Tests run in Node and never call the network:
// the Claude provider is replaced by a spy or left unused.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
