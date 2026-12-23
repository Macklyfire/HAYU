import { useState, useEffect, useRef } from "react";
import { CheckCircle2, Download, Smartphone, Share2, X } from "lucide-react";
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
  const { deferredPrompt, installed, isIOS, isStandalone, promptInstall } = usePwaInstallPrompt();
  const [busy, setBusy] = useState(false);
  const [showIOSModal, setShowIOSModal] = useState(false);
  const handleClickRef = useRef<() => Promise<void> | null>(null);

  // Hide button entirely when running in standalone PWA mode (already installed)
  if (isStandalone) return null;

  const handleClick = async () => {
    if (installed || isStandalone) {
      toast.success(
        np
          ? "ठेक्का साथी एप पहिले नै इन्स्टल छ — होम स्क्रिनबाट खोल्नुहोस्।"
          : "Thekka Sathi is already installed — open it from your home screen.",
      );
      return;
    }
    // iOS / Safari fallback: show instructional modal instead of toast
    if (isIOS || !deferredPrompt) {
      setShowIOSModal(true);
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

  // iOS Install Instructions Modal
  if (showIOSModal) {
    return (
      <>
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowIOSModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label={np ? "iOS इन्स्टल निर्देशन" : "iOS Install Instructions"}
        >
          <div
                      className="fixed bottom-0 left-0 right-0 mx-auto w-full max-w-md rounded-t-2xl bg-slate-900 p-6 shadow-2xl animate-slide-up border border-slate-700"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-semibold text-slate-100">
                          {np ? "iPhone / Safari मा इन्स्टल गर्नुहोस्" : "Install on iPhone / Safari"}
                        </h3>
                        <button
                          type="button"
                          className="p-1 rounded-lg hover:bg-slate-800 text-slate-400"
                          onClick={() => setShowIOSModal(false)}
                          aria-label={np ? "बन्द गर्नुहोस्" : "Close"}
                        >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 text-slate-300">
                          <div className="flex items-start gap-3 p-4 bg-slate-800 rounded-xl border border-slate-700">
                            <Share2 className="h-6 w-6 text-blue-400 mt-0.5 shrink-0" aria-hidden />
                            <div>
                              <p className="font-medium text-slate-100">
                                {np ? "चरण १: Share (↑) बटन थिच्नुहोस्" : "Step 1: Tap the Share (↑) button"}
                              </p>
                              <p className="text-sm text-slate-400 mt-1">
                                {np
                                  ? "तलको मेनुबारमा Share आइकन (वर्गभित्रबाहिर तिरन तीर) देखिन्छ।"
                                  : "Find the Share icon (square with upward arrow) in the bottom toolbar."}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-start gap-3 p-4 bg-slate-800 rounded-xl border border-slate-700">
                            <CheckCircle2 className="h-6 w-6 text-emerald-500 mt-0.5 shrink-0" aria-hidden />
                            <div>
                              <p className="font-medium text-slate-100">
                                {np ? "चरण २: 'Add to Home Screen' छान्नुहोस्" : "Step 2: Choose 'Add to Home Screen'"}
                              </p>
                              <p className="text-sm text-slate-400 mt-1">
                                {np
                                  ? "स्क्रल गरी 'Add to Home Screen' विकल्प खोज्नुहोस् र थिच्नुहोस्।"
                                  : "Scroll down and tap 'Add to Home Screen'."}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-start gap-3 p-4 bg-slate-800 rounded-xl border border-slate-700">
                            <Smartphone className="h-6 w-6 text-amber-500 mt-0.5 shrink-0" aria-hidden />
                            <div>
                              <p className="font-medium text-slate-100">
                                {np ? "चरण ३: 'Add' थिच्नुहोस्" : "Step 3: Tap 'Add'"}
                              </p>
                              <p className="text-sm text-slate-400 mt-1">
                                {np
                                  ? "ठेक्का साथी Pro अब तपाईंको होम स्क्रिनमा एपको रूपमा देखिनेछ।"
                                  : "Thekka Sathi Pro now appears on your home screen like a native app."}
                              </p>
                            </div>
                          </div>
                          <p className="text-xs text-slate-400 text-center">
                            {np
                              ? "यो तरिका सबै iPhone / iPad मा Safari, Chrome, र Firefox मा काम गर्छ।"
                              : "This method works on all iPhone/iPad browsers: Safari, Chrome, and Firefox."}
                          </p>
                        </div>
            <Button
              type="button"
              className="w-full mt-4 rounded-xl"
              onClick={() => setShowIOSModal(false)}
            >
              {np ? "बुझें, बन्द गर्नुहोस्" : "Got it, Close"}
            </Button>
          </div>
        </div>
      </>
    );
  }

  if (variant === "auth") {
    return (
          <Button
            type="button"
            variant="outline"
            onClick={handleClick}
            disabled={busy}
            data-testid="thekka-install-app-auth"
            className={cn(
              "w-full rounded-xl border-slate-700 bg-slate-900 hover:bg-slate-800 text-white font-semibold",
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
                ? "bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-sm hover:bg-emerald-600"
                : "bg-amber-500 text-slate-950 font-bold border-amber-400 shadow-sm hover:bg-amber-600",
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
