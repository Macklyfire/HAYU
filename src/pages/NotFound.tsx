import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error(
      "[NotFound] User attempted to access non-existent route:",
      location.pathname,
    );
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--ec-bg-2)] p-4">
      <div className="w-full max-w-md rounded-md border border-[var(--ec-border)] bg-[var(--ec-panel-2)] px-8 py-10 text-center shadow-[var(--ec-shadow)]">
        <div className="border-b-2 border-[var(--ec-emerald)] pb-5">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--ec-emerald)]">
            त्रुटि ४०४ · Error 404
          </p>
          <h1 className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">पृष्ठ फेला परेन</h1>
          <p className="mt-1 text-base font-semibold text-[var(--ec-body)]">Page Not Found</p>
        </div>
        <p className="mt-5 text-sm leading-relaxed text-[var(--ec-muted)]">
          तपाईंले खोज्नुभएको पृष्ठ उपलब्ध छैन वा सारिएको छ। कृपया मुख्य पृष्ठबाट पुनः प्रयास गर्नुहोस्।
          <br />
          The page you requested is not available or has been moved. Please return to the main page.
        </p>
        <a
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-md bg-[var(--ec-emerald)] px-6 py-3 text-[15px] font-bold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ec-cyan)] focus-visible:ring-offset-2"
        >
          मुख्य पृष्ठमा फर्कनुहोस् · Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
