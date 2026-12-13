import { useEffect, useRef } from "react";

/* ------------------------------------------------------------------ */
/* Cloudflare Turnstile — server-side captcha (सुरक्षा जाँच)          */
/*                                                                     */
/* Renders the Turnstile widget and reports its token to the parent. */
/* The token is passed to Supabase Auth as `options.captchaToken`,   */
/* where Supabase verifies it server-side against Cloudflare — so    */
/* bots cannot bypass it by editing client code (unlike the canvas   */
/* captcha, which is a UX deterrent only).                           */
/*                                                                     */
/* Enable: create a Turnstile site in the Cloudflare dashboard, put  */
/* its Site Key in `.env` as VITE_TURNSTILE_SITE_KEY, and enable      */
/* "Captcha protection" in Supabase → Authentication → Settings      */
/* (provider: Cloudflare Turnstile, with the matching Secret Key).   */
/* Until a site key is configured this component renders nothing     */
/* and `isTurnstileEnabled` is false, so login/signup keep working   */
/* with the canvas captcha alone.                                    */
/* ------------------------------------------------------------------ */

export const TURNSTILE_SITE_KEY =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || "";

export const isTurnstileEnabled = TURNSTILE_SITE_KEY.length > 0;

export const TURNSTILE_ERROR_MESSAGE =
  "कृपया पहिले सुरक्षा जाँच पूरा गर्नुहोस्।";

export const TURNSTILE_ERROR_MESSAGE_EN =
  "Please complete the security check first.";

type TurnstileApi = {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
      theme?: "light" | "dark" | "auto";
    },
  ) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    __turnstileLoadPromise?: Promise<void>;
  }
}

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Load the Turnstile script exactly once (shared across all widgets). */
function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!window.__turnstileLoadPromise) {
    window.__turnstileLoadPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = TURNSTILE_SCRIPT_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        window.__turnstileLoadPromise = undefined;
        reject(new Error("Failed to load Turnstile script"));
      };
      document.head.appendChild(script);
    });
  }
  return window.__turnstileLoadPromise;
}

export type TurnstileCaptchaProps = {
  /** Reports the current token ("" when not yet solved / expired / reset). */
  onTokenChange: (token: string) => void;
  /**
   * Increment to reset the widget (clears the token). Wire this to the
   * same signal that refreshes the canvas captcha so every failed
   * attempt also forces a fresh Turnstile challenge — tokens are
   * single-use and expire after 5 minutes.
   */
  resetSignal?: number;
  disabled?: boolean;
};

export default function TurnstileCaptcha({
  onTokenChange,
  resetSignal = 0,
  disabled,
}: TurnstileCaptchaProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const prevSignalRef = useRef(resetSignal);
  const tokenRef = useRef(onTokenChange);
  tokenRef.current = onTokenChange;

  // Render the widget once the script is ready.
  useEffect(() => {
    if (!isTurnstileEnabled) return;
    let cancelled = false;
    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        if (widgetIdRef.current) return; // already rendered (StrictMode remount guard)
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: "light",
          callback: (token) => tokenRef.current(token),
          "expired-callback": () => tokenRef.current(""),
          "error-callback": () => tokenRef.current(""),
        });
      })
      .catch(() => {
        /* Script blocked (ad-blocker/offline): token stays "" and the
           parent gate shows the "complete the security check" error. */
      });
    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, []);

  // External reset requests (failed attempt / tab switch / modal open).
  useEffect(() => {
    if (resetSignal !== prevSignalRef.current) {
      prevSignalRef.current = resetSignal;
      tokenRef.current("");
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
    }
  }, [resetSignal]);

  if (!isTurnstileEnabled) return null;

  return (
    <div className={disabled ? "pointer-events-none opacity-60" : undefined}>
      <div ref={containerRef} />
    </div>
  );
}
