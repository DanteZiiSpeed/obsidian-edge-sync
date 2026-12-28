import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      obsidian: resolve(__dirname, "test/obsidian-mock.ts"),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["./test/vitest-setup.ts"],
    include: ["test/**/*.test.ts"],
  },
});
