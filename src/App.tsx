import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { Suspense, lazy } from "react";
import NotFound from "@/portfolio/NotFound";
import DorEquipment from "@/pms/pages/DorEquipment";
import ErrorBoundary from "@/components/ErrorBoundary";
import { isPmsPath } from "@/lib/spaNavigate";

const queryClient = new QueryClient();

const PersonalWebsite = lazy(() => import("@/portfolio/PersonalWebsite"));
const PmsApp = lazy(() => import("@/pms/PmsApp"));
const ThekkaSathi = lazy(() => import("@/thekka-sathi/ThekkaSathi"));
const EvaluationApp = lazy(() => import("@/evaluation/EvaluationApp"));

/**
 * Top-level entry router — lightweight dispatch only, no business logic.
 * Four strictly isolated modules under `src/`:
 *
 * - `/` renders the personal portfolio (`src/portfolio/`) — Sudip Hayu's
 *   public website plus the Super Admin CMS (`master_settings.portfolio_cms`).
 * - `/pms` and `/pms/*` render the Golanjor Rural Municipality PMS
 *   (`src/pms/`) — login portal, workspace, sidebar, dashboard, 9 tabs,
 *   print engine and Excel export, completely unchanged.
 * - `/thekka-sathi` and `/thekka-sathi/*` render Thekka Sathi Pro
 *   (`src/thekka-sathi/`) — the Nepal PPMO bidding portal (up to NRs. 20 Million).
 * - `/evaluation` and `/evaluation/*` render the Bid & Technical Evaluation
 *   System (`src/evaluation/`) — single-envelope bid evaluation workspace.
 * - `/dor-equipment` keeps its standalone calculator page (inside `src/pms/`).
 *
 * Shared utilities stay at the top level (`src/lib/`, `src/utils/`,
 * `src/types/`) and are imported by all three modules via `@/lib/*`,
 * `@/utils/*` and `@/types/*`. Switching between modules happens in-place
 * via `navigateSpa` (history.pushState + popstate), so there is no full
 * page reload and PMS state (auth session, cloud sync, workspace) is
 * preserved. Direct visits / refreshes on any route are served by the SPA
 * rewrite in `vercel.json`, so they never 404.
 */
function EntryRouter() {
  const { pathname } = useLocation();
  const inPms = isPmsPath(pathname);

  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-200 text-sm">Loading...</div>}>
      <Routes>
      {/* PMS module — Golanjor Rural Municipality PMS at /pms and /pms/*.
          Listed FIRST so the specific /pms routes win over the root route. */}
      <Route path="/pms" element={<PmsApp />} />
      <Route path="/pms/*" element={<PmsApp />} />

      {/* Standalone DoR equipment calculator (inside the PMS module) */}
      <Route path="/dor-equipment" element={<DorEquipment />} />

      {/* Thekka Sathi Pro module — Nepal PPMO Bidding Portal */}
      <Route path="/thekka-sathi" element={<ThekkaSathi />} />
      <Route path="/thekka-sathi/*" element={<ThekkaSathi />} />

      {/* Bid & Technical Evaluation System module */}
      <Route path="/evaluation" element={<EvaluationApp />} />
      <Route path="/evaluation/*" element={<EvaluationApp />} />

      {/* Portfolio module — personal website + Super Admin CMS at the root.
          Must be LAST among the specific routes so /pms, /thekka-sathi and
          /evaluation are matched first. */}
      <Route path="/" element={<PersonalWebsite />} />

      {/* Unknown /pms/* sub-paths still open the PMS portal; any other
          unknown path shows the friendly 404 page. */}
      <Route path="*" element={inPms ? <PmsApp /> : <NotFound />} />
    </Routes>
    </Suspense>
  );
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <EntryRouter />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
