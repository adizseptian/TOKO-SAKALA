import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const atRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: atRoot("./apps/web"),
  plugins: [react()],
  resolve: {
    alias: [
      { find: "@/domain", replacement: atRoot("./packages/core/src/domain") },
      { find: "@/engine", replacement: atRoot("./packages/core/src/engine") },
      { find: "@/storage/types", replacement: atRoot("./packages/core/src/storage/types.ts") },
      { find: "@", replacement: atRoot("./apps/web/src") },
    ],
    dedupe: ["react", "react-dom"],
  },
  server: {
    host: "127.0.0.1",
    port: 3000,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8080",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "../../dist/web",
    emptyOutDir: true,
  },
  test: {
    environment: "node",
    include: ["../../tests/**/*.test.ts"],
  },
});
