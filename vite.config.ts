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
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("/react/") || id.includes("/react-dom/") || id.includes("/scheduler/")) {
              return "vendor-react";
            }
            if (id.includes("/motion/") || id.includes("/framer-motion/")) {
              return "vendor-motion";
            }
            if (id.includes("/lucide-react/")) {
              return "vendor-icons";
            }
            if (id.includes("/@tanstack/") || id.includes("/zod/") || id.includes("/sonner/") || id.includes("/vaul/")) {
              return "vendor-ui-data";
            }
          }
          if (id.includes("/packages/core/")) {
            return "core-ledger";
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["../../tests/**/*.test.ts"],
  },
});
