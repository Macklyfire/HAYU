import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import Index from "./pages/Index";
import PersonalWebsite from "./components/PersonalWebsite";
import DorEquipment from "./pages/DorEquipment";
import ThekkaSathi from "./components/ThekkaSathi";
import NotFound from "./pages/NotFound";
import ErrorBoundary from "./components/ErrorBoundary";
import { isPmsPath } from "@/lib/spaNavigate";

const queryClient = new QueryClient();

/**
 * Top-level entry router.
 *
 * - `/` (and anything that is not `/pms` or `/pms/*`) renders the personal
 *   portfolio for Sudip Hayu.
 * - `/pms` and `/pms/*` render the ENTIRE existing Project Management
 *   System (`src/pages/Index.tsx`) completely unchanged — login portal,
 *   workspace, sidebar, dashboard, 9 tabs, print engine and Excel export.
 * - `/dor-equipment` keeps its standalone calculator page.
 *
 * Switching between the portfolio and the PMS happens in-place via
 * `navigateSpa` (history.pushState + popstate), so there is no full page
 * reload and PMS state (auth session, cloud sync, workspace) is preserved.
 * Direct visits / refreshes on `/pms` are served by the SPA rewrite in
 * `vercel.json`, so they never 404.
 */
function EntryRouter() {
  const { pathname } = useLocation();
  const inPms = isPmsPath(pathname);

  return (
    <Routes>
      {/* PMS portal — the existing system, mounted at /pms and /pms/* */}
      <Route path="/pms" element={<Index />} />
      <Route path="/pms/*" element={<Index />} />

      {/* Standalone DoR equipment calculator (unchanged) */}
      <Route path="/dor-equipment" element={<DorEquipment />} />

      {/* Thekka Sathi — Nepal PPMO Bidding Portal (up to NRs. 20 Million) */}
      <Route path="/thekka-sathi" element={<ThekkaSathi />} />

      {/* Personal portfolio website at the root */}
      <Route path="/" element={<PersonalWebsite />} />

      {/* Unknown /pms/* sub-paths still open the PMS portal; any other
          unknown path shows the friendly 404 page. */}
      <Route path="*" element={inPms ? <Index /> : <NotFound />} />
    </Routes>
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
