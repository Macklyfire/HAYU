import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Compass, FolderKanban, Home } from "lucide-react";
import { navigateSpa } from "@/lib/spaNavigate";
import "@/portfolio/PortfolioSite.css";

/**
 * Friendly 404 for unknown top-level paths. The PMS portal (`/pms/*`)
 * never reaches this page — unknown PMS sub-paths render the PMS itself
 * (see the entry router in `src/App.tsx`).
 */
const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error(
      "[NotFound] User attempted to access non-existent route:",
      location.pathname,
    );
  }, [location.pathname]);

  return (
    <div className="pf-site pf-notfound">
      <main className="pf-notfound-card">
        <span className="pf-brand-mark pf-notfound-mark" aria-hidden>
          <Compass size={26} />
        </span>
        <p className="pf-section-eyebrow">Error 404</p>
        <h1>Page not found</h1>
        <p>
          The page you requested is not available or has been moved. Head back
          to the portfolio — or open the Project Management System if you were
          looking for that.
        </p>
        <div className="pf-notfound-actions">
          <button
            type="button"
            className="pf-btn pf-btn-dark"
            onClick={() => navigateSpa("/")}
          >
            <Home size={17} aria-hidden /> Back to Website
          </button>
          <button
            type="button"
            className="pf-btn pf-btn-outline"
            onClick={() => navigateSpa("/pms")}
          >
            <FolderKanban size={17} aria-hidden /> Open PMS Portal
          </button>
        </div>
      </main>
    </div>
  );
};

export default NotFound;
