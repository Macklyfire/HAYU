import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname,
    );
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-md border border-slate-300 bg-white px-8 py-10 text-center shadow-[0_18px_44px_rgba(15,23,42,.18)]">
        <div className="border-b-2 border-[#1e3a5f] pb-5">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#1e3a5f]">
            त्रुटि ४०४ · Error 404
          </p>
          <h1 className="mt-2 text-4xl font-extrabold text-slate-900">पृष्ठ फेला परेन</h1>
          <p className="mt-1 text-base font-semibold text-slate-600">Page Not Found</p>
        </div>
        <p className="mt-5 text-sm leading-relaxed text-slate-500">
          तपाईंले खोज्नुभएको पृष्ठ उपलब्ध छैन वा सारिएको छ। कृपया मुख्य पृष्ठबाट पुनः प्रयास गर्नुहोस्।
          <br />
          The page you requested is not available or has been moved. Please return to the main page.
        </p>
        <a
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-md bg-[#1e3a5f] px-6 py-3 text-[15px] font-bold text-white transition hover:bg-[#162c49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a5f] focus-visible:ring-offset-2"
        >
          मुख्य पृष्ठमा फर्कनुहोस् · Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
