import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    // The Playwright suite (tests/e2e) runs with `npm run test:e2e`; and the
    // installed agent skills under .agents/ ship their own *.test.cjs files
    // that vitest must not collect.
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.agents/**",
      "tests/e2e/**",
    ],
  },
});
