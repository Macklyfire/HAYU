import { useEffect, useState } from "react";

/**
 * Thekka Sathi Pro PWA helpers — scoped strictly to /thekka-sathi.
 *
 * - `useThekkaPwa()` (called from ThekkaSathi.tsx): injects
 *   <link rel="manifest" href="/thekka-manifest.json"> + theme-color /
 *   apple-touch-icon meta while the module is mounted (removed on
 *   unmount, so `/`, `/pms` and `/evaluation` never see it), and registers
 *   the generated service worker /thekka-sw.js with scope "/thekka-sathi"
 *   (production only — the SW file only exists in the build output).
 * - `usePwaInstallPrompt()`: captures the `beforeinstallprompt` event so
 *   the "Install Mobile App" button can trigger the native one-click
 *   install dialog on Android/Chrome. Returns null when the prompt is
 *   unavailable (already installed, iOS, or not yet eligible).
 */

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const MANIFEST_HREF = "/thekka-manifest.json";
const SW_URL = "/thekka-sw.js";
const SW_SCOPE = "/thekka-sathi";

function ensureHeadLink(id: string, rel: string, href: string) {
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = rel;
  link.href = href;
  document.head.appendChild(link);
}

function ensureHeadMeta(id: string, name: string, content: string) {
  if (document.getElementById(id)) return;
  const meta = document.createElement("meta");
  meta.id = id;
  meta.name = name;
  meta.content = content;
  document.head.appendChild(meta);
}

export function useThekkaPwa() {
  useEffect(() => {
    // Manifest + PWA meta — present only while /thekka-sathi is mounted.
    ensureHeadLink("thekka-pwa-manifest", "manifest", MANIFEST_HREF);
    ensureHeadMeta("thekka-pwa-theme-color", "theme-color", "#0f172a");
    ensureHeadMeta("thekka-pwa-mobile-capable", "mobile-web-app-capable", "yes");
    ensureHeadMeta("thekka-pwa-apple-capable", "apple-mobile-web-app-capable", "yes");
    ensureHeadMeta("thekka-pwa-apple-status", "apple-mobile-web-app-status-bar-style", "black-translucent");
    ensureHeadLink("thekka-pwa-apple-icon", "apple-touch-icon", "/thekka-icon-192.png");

    // Drop cached navigation URLs that can contain reversible legacy QR data.
    if ("caches" in window) void window.caches.delete("thekka-navigations").catch(() => undefined);

    // Service worker — production only (devOptions disabled in vite.config).
    let cancelled = false;
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register(SW_URL, { scope: SW_SCOPE })
        .then((reg) => {
          if (cancelled) return;
          // autoUpdate: pick up a newer SW as soon as one is deployed.
          reg.update().catch(() => undefined);
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
      document.getElementById("thekka-pwa-manifest")?.remove();
      document.getElementById("thekka-pwa-theme-color")?.remove();
      document.getElementById("thekka-pwa-mobile-capable")?.remove();
      document.getElementById("thekka-pwa-apple-capable")?.remove();
      document.getElementById("thekka-pwa-apple-status")?.remove();
      document.getElementById("thekka-pwa-apple-icon")?.remove();
    };
  }, []);
}

export interface PwaInstallPromptResult {
  deferredPrompt: BeforeInstallPromptEvent | null;
  installed: boolean;
  isIOS: boolean;
  isStandalone: boolean;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
}

/** Detect iOS Safari / iPhone / iPad. */
function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/** Detect if running in standalone PWA mode (installed). */
function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as any).standalone === true
  );
}

export function usePwaInstallPrompt(): PwaInstallPromptResult {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIOSDevice, setIsIOSDevice] = useState(false);
  const [isStandaloneMode, setIsStandaloneMode] = useState(false);

  useEffect(() => {
    // Detect iOS and standalone mode immediately
    setIsIOSDevice(isIOS());
    setIsStandaloneMode(isStandalone());

    // Check if beforeinstallprompt was already fired before we attached listener
    // (some browsers fire it very early). We can't directly detect past events,
    // but we can infer: if the app is installable and not installed and not iOS,
    // the prompt may still be available. We'll listen for it anyway.
    const onBeforeInstall = (e: Event) => {
      // Prevent Chrome's mini-infobar; we surface our own install button.
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
      setIsStandaloneMode(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    if (!deferred) return "unavailable";
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        setDeferred(null);
        setIsStandaloneMode(true);
      }
      return choice.outcome;
    } catch {
      return "unavailable";
    }
  };

  return {
    deferredPrompt: deferred,
    installed,
    isIOS: isIOSDevice,
    isStandalone: isStandaloneMode,
    promptInstall,
  };
}
