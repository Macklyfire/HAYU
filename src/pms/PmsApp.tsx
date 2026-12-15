import PmsIndex from "@/pms/pages/Index";

/**
 * PMS module entry (`src/pms/`) — rendered at `/pms` and `/pms/*` by the
 * top-level router in `src/App.tsx`. Re-exports the full PMS workspace
 * (login portal, dashboard, rates/norms, specifications, users, settings,
 * print engine and Excel export) unchanged from `src/pms/pages/Index.tsx`.
 */
export default function PmsApp() {
  return <PmsIndex />;
}
