import { defineConfig } from "vite";
import dyadComponentTagger from "@dyad-sh/react-vite-component-tagger";
import react from "@vitejs/plugin-react-swc";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    dyadComponentTagger(),
    react(),
    // ── Thekka Sathi Pro PWA (scoped to /thekka-sathi ONLY) ──────────────
    // The generated service worker is emitted as /thekka-sw.js and is
    // registered manually (injectRegister: false) from ThekkaSathi.tsx with
    // scope "/thekka-sathi" — it never registers on `/`, `/pms` or
    // `/evaluation`. The web app manifest is the dedicated static file
    // public/thekka-manifest.json (manifest: false), injected into <head>
    // only while the /thekka-sathi module is mounted, so installing the
    // app opens straight into /thekka-sathi. The SPA navigation fallback
    // is allowlisted to the /thekka-sathi subpath, so the SW never serves
    // the app shell for `/` or `/pms` navigations.
    VitePWA({
      strategies: "generateSW",
      registerType: "autoUpdate",
      injectRegister: false,
      manifest: false,
      filename: "thekka-sw.js",
      scope: "/thekka-sathi",
      devOptions: { enabled: false },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,json}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: "/index.html",
        navigateFallbackAllowlist: [/^\/thekka-sathi(\/.*)?$/],
        runtimeCaching: [
          {
            urlPattern: ({ url, request }) =>
              request.mode === "navigate" &&
              (url.pathname === "/thekka-sathi" ||
                url.pathname.startsWith("/thekka-sathi/")),
            handler: "NetworkFirst",
            options: {
              cacheName: "thekka-navigations",
              networkTimeoutSeconds: 5,
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
