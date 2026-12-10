import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// The app keeps reading `process.env.NEXT_PUBLIC_*` (shared with the legacy Next app), so those
// values are injected at build time. API calls use relative URLs and go through the dev proxy,
// which avoids CORS entirely.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "NEXT_PUBLIC_");
  const define: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    define[`process.env.${key}`] = JSON.stringify(value);
  }
  const apiTarget = process.env.HMORE_API_PROXY ?? "http://127.0.0.1:8000";
  return {
    plugins: [react({ jsxImportSource: "hmore-async" })],
    define,
    resolve: {
      alias: [
        { find: "hmore-async/jsx-dev-runtime", replacement: path.resolve(__dirname, "src/async-jsx/jsx-dev-runtime.ts") },
        { find: "hmore-async/jsx-runtime", replacement: path.resolve(__dirname, "src/async-jsx/jsx-runtime.ts") },
        { find: "@", replacement: path.resolve(__dirname, "src") },
      ],
    },
    server: {
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
        "/health": { target: apiTarget, changeOrigin: true },
      },
    },
  };
});
