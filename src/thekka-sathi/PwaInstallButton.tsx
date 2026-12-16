import { useState, useEffect, useRef } from "react";
import { CheckCircle2, Download, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usePwaInstallPrompt } from "./pwa";
import type { UiLang } from "./i18n";

/**
 * "Install Mobile App" button for Thekka Sathi Pro.
 *
 * Uses the captured `beforeinstallprompt` event to trigger Chrome/Android's
 * native one-click install dialog. When the prompt is not (yet) available —
 * already installed, iOS Safari, or Chrome hasn't deemed the page
 * installable — the button still renders and explains how to install from
 * the browser menu, so contractors always find the option in the header.
 */
export function PwaInstallButton({
  uiLang,
  variant = "header",
  className,
}: {
  uiLang: UiLang;
  variant?: "header" | "auth";
  className?: string;
}) {
  const np = uiLang === "np";
  const { deferredPrompt, installed, promptInstall } = usePwaInstallPrompt();
  const [busy, setBusy] = useState(false);
    const handleClickRef = useRef<() => Promise<void> | null>(null);

  const handleClick = async () => {
    if (installed) {
      toast.success(
        np
          ? "ठेक्का साथी एप पहिले नै इन्स्टल छ — होम स्क्रिनबाट खोल्नुहोस्।"
          : "Thekka Sathi is already installed — open it from your home screen.",
      );
      return;
    }
    if (!deferredPrompt) {
      toast.info(
        np
          ? "इन्स्टल गर्न: Chrome मेनु (⋮) → 'एप इन्स्टल गर्नुहोस्' / 'Add to Home screen' छान्नुहोस्।"
          : "To install: open Chrome menu (⋮) → 'Install app' / 'Add to Home screen'.",
        { duration: 6000 },
      );
      return;
    }
    setBusy(true);
    try {
      const outcome = await promptInstall();
      if (outcome === "accepted") {
        toast.success(
          np
            ? "ठेक्का साथी एप इन्स्टल भयो! होम स्क्रिनबाट खोल्नुहोस्।"
            : "Thekka Sathi installed! Open it from your home screen.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  handleClickRef.current = handleClick;

  // Listen for external trigger (from More menu in ProTopHeader)
  useEffect(() => {
    const handleInstallEvent = () => {
      if (handleClickRef.current) handleClickRef.current();
    };
    window.addEventListener("thekka-pwa-install", handleInstallEvent);
    return () => window.removeEventListener("thekka-pwa-install", handleInstallEvent);
  }, []);

  if (variant === "auth") {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={handleClick}
        disabled={busy}
        data-testid="thekka-install-app-auth"
        className={cn(
          "w-full rounded-xl border-white/30 bg-white/10 hover:bg-white/20 text-white font-semibold",
          className,
        )}
      >
        {installed ? (
          <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-300" />
        ) : (
          <Smartphone className="h-4 w-4 mr-2 text-amber-300" />
        )}
        {installed
          ? np
            ? "एप इन्स्टल भइसकेको छ"
            : "App Installed"
          : np
            ? "मोबाइल एप इन्स्टल गर्नुहोस्"
            : "Install Mobile App"}
      </Button>
    );
  }

  return (
    <Button
      type="button"
      onClick={handleClick}
      disabled={busy}
      data-testid="thekka-install-app"
      title={
        installed
          ? np
            ? "एप पहिले नै इन्स्टल छ"
            : "App already installed"
          : np
            ? "ठेक्का साथी Pro लाई मोबाइल एपको रूपमा इन्स्टल गर्नुहोस्"
            : "Install Thekka Sathi Pro as a mobile app"
      }
      className={cn(
        "h-8 rounded-full px-3.5 text-[12px] font-bold whitespace-nowrap",
        installed
          ? "bg-emerald-600 text-white hover:bg-emerald-700"
          : "bg-amber-500 text-slate-950 hover:bg-amber-400",
        className,
      )}
    >
      {installed ? (
        <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
      ) : (
        <Download className="h-3.5 w-3.5 mr-1.5" />
      )}
      {installed
        ? np
          ? "एप इन्स्टल छ"
          : "App Installed"
        : np
          ? "मोबाइल एप इन्स्टल गर्नुहोस्"
          : "Install Mobile App"}
    </Button>
  );
}
