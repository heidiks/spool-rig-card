import { defineConfig } from "vitest/config";

export default defineConfig({
  build: {
    lib: {
      entry: "src/spool-rig-card.ts",
      formats: ["es"],
      fileName: () => "spool-rig-card.js",
    },
    outDir: "dist",
    target: "es2022",
    sourcemap: false,
  },
  test: {
    include: ["test/**/*.test.ts"],
  },
});
