import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // relative asset paths, so the build works under any GitHub Pages sub-path
  base: "./",
  plugins: [react()],
  // ship the bundled records as JSON.parse("...") strings, which parse faster than object literals
  json: { stringify: true },
  resolve: {
    alias: {
      "@acute/shared": resolve(here, "../packages/shared/src/index.ts"),
      "@data": resolve(here, "../data"),
    },
  },
  server: { fs: { allow: [resolve(here, "..")] } },
});
