import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@acute/shared": resolve(here, "../packages/shared/src/index.ts"),
      "@data": resolve(here, "../data"),
    },
  },
  server: { fs: { allow: [resolve(here, "..")] } },
});
