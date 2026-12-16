import { defineConfig, type Plugin } from "vite";
import dyadComponentTagger from "@dyad-sh/react-vite-component-tagger";
import react from "@vitejs/plugin-react-swc";
import { VitePWA } from "vite-plugin-pwa";
import { deflateSync } from "node:zlib";
import path from "path";

/**
 * Thekka Sathi Pro PWA icons — generated at build time (no binary assets
 * in the repo). Draws a navy rounded disc with an amber "C" arc and a
 * white bar (the Thekka Sathi mark) at 192 / 512 / maskable-512, emits
 * them as real PNGs, and serves them in dev so the manifest icons resolve
 * in every environment. The maskable variant keeps the glyph inside the
 * central safe zone.
 */
const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makePng(size: number, maskable: boolean): Buffer {
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.5;
  const innerR = size * (maskable ? 0.34 : 0.4);
  const barW = size * 0.16;
  const barH = size * 0.055;
  const barX0 = cx - barW / 2;
  const barX1 = cx + barW / 2;
  const barY0 = cy + size * 0.16 - barH / 2;
  const barY1 = cy + size * 0.16 + barH / 2;
  const barR = barH / 2;
  const startAng = -Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  const raw = Buffer.alloc(size * (1 + size * 4));
  let o = 0;
  for (let y = 0; y < size; y++) {
    raw[o++] = 0; // filter: none
    const py = y + 0.5;
    const dy = py - cy;
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const dx = px - cx;
      const d2 = dx * dx + dy * dy;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      if (d2 <= R * R) {
        r = 15;
        g = 23;
        b = 42;
        a = 255;
        const d = Math.sqrt(d2);
        if (d <= innerR && d >= innerR * 0.62) {
          let rel = Math.atan2(dy, dx) - startAng;
          while (rel < 0) rel += Math.PI * 2;
          while (rel >= Math.PI * 2) rel -= Math.PI * 2;
          if (rel <= sweep) {
            r = 245;
            g = 158;
            b = 11;
          }
        }
        if (
          r === 15 &&
          px >= barX0 &&
          px <= barX1 &&
          py >= barY0 &&
          py <= barY1
        ) {
          const qx = Math.max(barX0 + barR, Math.min(px, barX1 - barR));
          const qy = Math.max(barY0 + barR, Math.min(py, barY1 - barR));
          const ex = px - qx;
          const ey = py - qy;
          if (ex * ex + ey * ey <= barR * barR) {
            r = 255;
            g = 255;
            b = 255;
          }
        }
      }
      raw[o++] = r;
      raw[o++] = g;
      raw[o++] = b;
      raw[o++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const THEKKA_ICONS: { fileName: string; size: number; maskable: boolean }[] = [
  { fileName: "thekka-icon-192.png", size: 192, maskable: false },
  { fileName: "thekka-icon-512.png", size: 512, maskable: false },
  { fileName: "thekka-icon-maskable-512.png", size: 512, maskable: true },
];

function thekkaPwaIcons(): Plugin {
  const cache = new Map<string, Buffer>();
  const get = (fileName: string): Buffer | undefined => {
    const spec = THEKKA_ICONS.find((i) => i.fileName === fileName);
    if (!spec) return undefined;
    let buf = cache.get(fileName);
    if (!buf) {
      buf = makePng(spec.size, spec.maskable);
      cache.set(fileName, buf);
    }
    return buf;
  };
  return {
    name: "thekka-pwa-icons",
    generateBundle() {
      for (const spec of THEKKA_ICONS) {
        const buf = get(spec.fileName);
        if (buf) {
          this.emitFile({ type: "asset", fileName: spec.fileName, source: buf });
        }
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || "").split("?")[0];
        const name = url.startsWith("/") ? url.slice(1) : url;
        const buf = get(name);
        if (buf) {
          res.setHeader("Content-Type", "image/png");
          res.setHeader("Cache-Control", "public, max-age=86400");
          res.end(buf);
          return;
        }
        next();
      });
    },
  };
}

/**
 * Bolpatra Link Auto-Fetch — dev-server mirror of the Vercel Serverless
 * Function at `api/fetch-bolpatra.ts`. In production Vercel serves
 * `/api/fetch-bolpatra` from that file directly; this middleware only runs
 * under `vite dev` so the Bid Tracker "Auto-Fill" button also works in the
 * local preview. It lazily imports the same handler module (no duplicated
 * parsing logic) and never touches `/`, `/pms` or `/thekka-sathi` routes.
 */
function bolpatraApiDev(): Plugin {
  return {
    name: "bolpatra-api-dev",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || "").split("?")[0];
        if (pathname !== "/api/fetch-bolpatra") {
          next();
          return;
        }
        try {
          if (typeof server.ssrLoadModule !== "function") throw new Error("ssrLoadModule unavailable");
          const mod = await server.ssrLoadModule(path.join(__dirname, "api/fetch-bolpatra.ts"));
          await mod.default(req, res);
        } catch (err) {
          console.error("[bolpatra-api-dev] handler failed", err);
          if (!res.headersSent) {
            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
          }
          res.end(
            JSON.stringify({
              success: false,
              message: "Could not auto-extract from this page",
            }),
          );
        }
      });
    },
  };
}

export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    dyadComponentTagger(),
    react(),
    thekkaPwaIcons(),
    bolpatraApiDev(),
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
