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
  css: {
    devSourcemap: false,
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/react-virtual",
      "@use-gesture/react",
      "lucide-react",
      "motion/react",
      "react-number-format",
      "sonner",
      "vaul",
      "zod",
    ],
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    allowedHosts: true,
    hmr: false,
    ws: false,
    fs: {
      allow: [atRoot(".")],
    },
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
    sourcemap: false,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (
              id.includes("/node_modules/react/") ||
              id.includes("/node_modules/react-dom/") ||
              id.includes("/node_modules/scheduler/")
            ) {
              return "vendor-react";
            }
            if (id.includes("/node_modules/motion/") || id.includes("/node_modules/framer-motion/")) {
              return "vendor-motion";
            }
            if (id.includes("/node_modules/lucide-react/")) {
              return "vendor-icons";
            }
            if (id.includes("/node_modules/@tanstack/react-virtual/")) {
              return "vendor-virtual";
            }
            if (id.includes("/node_modules/vaul/")) {
              return "vendor-vaul";
            }
            if (id.includes("/node_modules/@use-gesture/") || id.includes("/node_modules/react-number-format/")) {
              return "vendor-inputs";
            }
            if (id.includes("/node_modules/zod/")) {
              return "vendor-zod";
            }
            if (id.includes("/node_modules/@tanstack/react-query/") || id.includes("/node_modules/sonner/")) {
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
    include: ["../../tests/**/*.test.ts", "src/**/__tests__/**/*.test.ts"],
  },
});
