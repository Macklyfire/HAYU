import { useMemo, useState } from "react";
import { FolderOpen, Home, Plus, Search, X } from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/lib/format";
import {
  buildWardOptions,
  normalizeProjectRecord,
  normalizeTotalWards,
  type ProjectRecord,
} from "@/lib/projects";
import type { Language } from "@/lib/translations";

/**
 * Global project navigation sidebar.
 *
 * - Desktop (md+): always-visible sticky column, 320px wide.
 * - Mobile: hidden off-canvas drawer (`.project-sidebar` in
 *   DashboardLayout.css), opened from the topbar "Projects" button.
 *
 * Cards show ONLY the project name + allocated budget. Clicking a card
 * opens that project's workspace at Tab 0 (Dashboard) immediately —
 * the previously open project is closed (handled by `onSelectProject`
 * in Index.tsx via `openProject`).
 */
export default function ProjectSidebar({
  projects,
  activeProjectId,
  onSelectProject,
  onAddProject,
  onGoHome,
  language = "ne",
  precision,
  totalWards = 7,
  mobileOpen = false,
  onCloseMobile,
}: {
  projects: ProjectRecord[];
  /** Currently open project id, or null when on the Overall Dashboard. */
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onAddProject: () => void;
  /** Return to the Overall (Global) Dashboard landing. */
  onGoHome: () => void;
  language?: Language;
  precision: Precision;
  totalWards?: number;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(safeNumber(n), precision);

  const [search, setSearch] = useState("");
  const [wardFilter, setWardFilter] = useState("all");

  const safeProjects = useMemo(
    () => (Array.isArray(projects) ? projects : []).map((p) => normalizeProjectRecord(p)),
    [projects],
  );

  /* Standard ward options (वडा नं. १ … + Municipal Level) plus any legacy
     free-text ward values already stored on projects. */
  const wardOptions = useMemo(() => {
    const standard = buildWardOptions(normalizeTotalWards(totalWards));
    const legacy = Array.from(new Set(safeProjects.map((p) => p.wardLocation).filter(Boolean)))
      .filter((w) => !standard.includes(w))
      .sort();
    return [...standard, ...legacy];
  }, [totalWards, safeProjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeProjects.filter((p) => {
      const matchesSearch =
        !q ||
        String(p.projectName ?? "").toLowerCase().includes(q) ||
        String(p.projectCode ?? "").toLowerCase().includes(q) ||
        String(p.wardLocation ?? "").toLowerCase().includes(q);
      const matchesWard = wardFilter === "all" || p.wardLocation === wardFilter;
      return matchesSearch && matchesWard;
    });
  }, [safeProjects, search, wardFilter]);

  const handleSelect = (id: string) => {
    onSelectProject(id);
    onCloseMobile?.();
  };

  const handleHome = () => {
    onGoHome();
    onCloseMobile?.();
  };

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="project-sidebar-scrim print:hidden"
          aria-label={L("साइडबार बन्द गर्नुहोस्", "Close sidebar")}
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`project-sidebar print:hidden ${mobileOpen ? "open" : ""}`}
        aria-label={L("आयोजना सूची", "Project list")}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <FolderOpen size={17} className="text-teal-700" />
            <h2 className="text-sm font-bold text-slate-800">
              {L("आयोजनाहरू", "Projects")}
            </h2>
            <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[11px] font-bold text-white">
              {safeProjects.length}
            </span>
          </div>
          <button
            type="button"
            className="icon-btn md:hidden"
            aria-label={L("बन्द गर्नुहोस्", "Close")}
            onClick={onCloseMobile}
          >
            <X size={17} />
          </button>
        </div>

        {/* Home / Global Dashboard + Add New Project */}
        <div className="space-y-2 border-b border-slate-200 px-4 py-3">
          <button
            type="button"
            onClick={handleHome}
            className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
              activeProjectId === null
                ? "border-teal-700 bg-teal-700 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:border-teal-600 hover:text-teal-700"
            }`}
          >
            <Home size={16} />
            {L("गृह · समग्र ड्यासबोर्ड", "Home · Global Dashboard")}
          </button>
          <button
            type="button"
            onClick={() => {
              onAddProject();
              onCloseMobile?.();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
          >
            <Plus size={16} />
            {L("नयाँ आयोजना थप्नुहोस्", "Add New Project")}
          </button>
        </div>

        {/* Search + Ward filter */}
        <div className="space-y-2 border-b border-slate-200 px-4 py-3">
          <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 focus-within:border-teal-600">
            <Search size={15} className="shrink-0 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={L("आयोजना खोज्नुहोस्…", "Search projects…")}
              className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
              aria-label={L("आयोजना खोज्नुहोस्", "Search projects")}
            />
            {search && (
              <button
                type="button"
                className="shrink-0 text-slate-400 hover:text-slate-600"
                aria-label={L("खोज हटाउनुहोस्", "Clear search")}
                onClick={() => setSearch("")}
              >
                <X size={14} />
              </button>
            )}
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {L("वडा अनुसार छान्नुहोस्", "Filter by ward")}
            </span>
            <select
              value={wardFilter}
              onChange={(e) => setWardFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-600"
              aria-label={L("वडा अनुसार छान्नुहोस्", "Filter by ward")}
            >
              <option value="all">{L("सबै वडा", "All Wards")}</option>
              {wardOptions.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Project cards: name + budget only */}
        <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
          {filtered.map((p) => {
            const isActive = p.id === activeProjectId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelect(p.id)}
                aria-current={isActive ? "true" : undefined}
                title={isActive ? L("हाल खुला छ", "Currently open") : L("यो आयोजना खोल्नुहोस्", "Open this project")}
                className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                  isActive
                    ? "border-teal-700 bg-teal-50 ring-1 ring-teal-700"
                    : "border-slate-200 bg-white hover:border-teal-500 hover:bg-teal-50/60"
                }`}
              >
                <span className="block truncate text-sm font-semibold text-slate-800">
                  {p.projectName || L("शीर्षकविहीन आयोजना", "Untitled Project")}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  {L("बजेट", "Budget")}:{" "}
                  <b className="font-semibold text-teal-800">रु. {money(p.allocatedBudget)}</b>
                </span>
              </button>
            );
          })}
          {!filtered.length && (
            <p className="px-2 py-6 text-center text-xs text-slate-400">
              {safeProjects.length
                ? L("मिल्ने आयोजना भेटिएन। खोज/फिल्टर परिवर्तन गर्नुहोस्।", "No projects match — adjust search/filter.")
                : L("अहिलेसम्म कुनै आयोजना छैन। नयाँ आयोजना थप्नुहोस्।", "No projects yet — add a new project.")}
            </p>
          )}
        </div>

        {/* Footer count */}
        <div className="border-t border-slate-200 px-4 py-2.5 text-[11px] text-slate-500">
          {L("देखाइँदै", "Showing")} <b>{filtered.length}</b> / {safeProjects.length}{" "}
          {L("आयोजनाहरू", "projects")}
        </div>
      </aside>
    </>
  );
}
