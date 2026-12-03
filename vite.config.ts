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
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    allowedHosts: true,
    hmr: false,
    ws: false,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3000",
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
