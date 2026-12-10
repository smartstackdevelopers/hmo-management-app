import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// Same security headers the Next app sent. Static hosts read public/_headers (Netlify/Cloudflare format);
// for nginx/S3+CloudFront set the same four headers there.
const securityHeaders = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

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
  const proxy = {
    "/api": { target: apiTarget, changeOrigin: true },
  };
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
    server: { proxy, headers: securityHeaders },
    preview: { proxy, headers: securityHeaders },
  };
});
