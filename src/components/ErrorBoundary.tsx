import { Component, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Catches render-time crashes anywhere in the tree and shows a friendly
 * bilingual recovery screen instead of a blank white page. A reload
 * restores the last saved state (localStorage + cloud sync), so no
 * work is lost.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("[ErrorBoundary] Render crash caught:", error);
  }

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
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#1a2a4a] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#243a63]"
          >
            <RefreshCw className="h-4 w-4" />
            पुनः लोड गर्नुहोस् · Reload
          </button>
        </div>
      </div>
    );
  }
}
