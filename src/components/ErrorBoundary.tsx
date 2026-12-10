import { Component, type ReactNode } from "react";
import { AlertTriangle, RefreshCw, Trash2 } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

/** localStorage keys that hold app state — cleared by the cache-reset recovery. */
const APP_STORAGE_KEYS = [
  "golanjor-estimator-v1",
  "golanjor-portfolio-v1",
  "golanjor-language",
  "golanjor-staff-directory",
];

/**
 * Catches render-time crashes anywhere in the tree and shows a friendly
 * bilingual recovery screen instead of a blank white page.
 *
 * - Primary action: plain reload (restores the last saved state from
 *   localStorage + cloud sync — no work is lost).
 * - Secondary action: clears the app's localStorage keys and reloads,
 *   which recovers from corrupted/legacy cached data that keeps
 *   crashing on every load. Cloud data (Supabase) is untouched and
 *   re-syncs on the next sign-in.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || String(error || "Unknown error") };
  }

  componentDidCatch(error: Error) {
    console.error("[ErrorBoundary] Render crash caught:", error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleClearCacheAndReload = () => {
    try {
      APP_STORAGE_KEYS.forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch {
          /* ignore per-key failures */
        }
      });
      // Also drop any other golanjor-* keys left behind by older versions.
      try {
        Object.keys(localStorage)
          .filter((k) => k.startsWith("golanjor-"))
          .forEach((k) => localStorage.removeItem(k));
      } catch {
        /* storage unavailable — reload anyway */
      }
    } catch {
      /* storage unavailable — reload anyway */
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f1ea] p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#e3dccb] bg-white p-8 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#1a2a4a]">
            केही समस्या भयो · Something went wrong
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            एउटा अप्रत्याशित त्रुटि भयो। तपाईंको काम सुरक्षित छ — पृष्ठ पुनः लोड
            गर्नुहोस् र अन्तिम सुरक्षित अवस्था फर्किनेछ।
            <br />
            An unexpected error occurred. Your work is safe — reload the page
            and your last saved state will be restored.
          </p>

          {this.state.errorMessage && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                त्रुटि विवरण · Error details
              </p>
              <p className="mt-1 break-words font-mono text-xs leading-relaxed text-slate-700">
                {this.state.errorMessage}
              </p>
            </div>
          )}

          <div className="mt-6 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 rounded-full bg-[#1a2a4a] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#243a63]"
            >
              <RefreshCw className="h-4 w-4" />
              पुनः लोड गर्नुहोस् · Reload
            </button>
            <button
              type="button"
              onClick={this.handleClearCacheAndReload}
              className="inline-flex items-center gap-2 rounded-full border border-[#d8cfb8] bg-white px-5 py-2 text-xs font-semibold text-[#5b4a1f] transition hover:bg-[#faf6ea]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              क्यास सफा गरी पुनः लोड गर्नुहोस् (Clear Cache &amp; Reload)
            </button>
            <p className="text-[11px] leading-relaxed text-slate-400">
              क्यास सफा गर्दा यो डिभाइसको स्थानीय डेटा हट्छ; क्लाउड (Supabase) डेटा
              सुरक्षित रहन्छ र लगइनपछि पुनः सिङ्क हुन्छ।
              <br />
              Clearing the cache removes local data on this device only — cloud
              data stays safe and re-syncs after sign-in.
            </p>
          </div>
        </div>
      </div>
    );
  }
}
