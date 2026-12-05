import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (value: string) => fileURLToPath(new URL(value, import.meta.url));

export default defineConfig({
  test: { include: ["tests/**/*.test.ts"] },
  resolve: {
    alias: { "@": path("./src"), "server-only": path("./tests/server-only.ts") },
  },
});
