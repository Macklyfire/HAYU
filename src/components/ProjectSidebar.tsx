import { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  Database,
  Gauge,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Ruler,
  Search,
  Settings,
  Users,
  X,
} from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/lib/format";
import {
  buildWardOptions,
  normalizeProjectRecord,
  normalizeTotalWards,
  workflowStatusOf,
  type ProjectRecord,
} from "@/lib/projects";
import { ROLE_META, type RoleId } from "@/lib/auth";
import { municipalityNameFor, type MunicipalityProfile } from "@/lib/municipality";
import type { Language } from "@/lib/translations";
import { shortMoney } from "@/components/OverallDashboard";

/**
 * Executive Console sidebar (original grouping).
 * Desktop: 272px, collapses to 76px icons-only. Mobile: slide-in drawer.
 * Sections link ONLY to real existing screens:
 *  Overview (Overall Dashboard) · Projects (list + Add) · Estimation
 *  (selected project workspace) · Master Data (Settings → Rates & Norms)
 *  · Administration (Users / Settings). No dead modules.
 */

const STATUS_DOT: Record<string, string> = {
  "Draft (Sub-Engineer)": "#94A3B8",
  "Submitted to Engineer": "#F59E0B",
  "Checked by Engineer (Sent to CAO)": "#22D3EE",
  "Approved by CAO": "#10B981",
};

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
  collapsed = false,
  onToggleCollapse,
  userName,
  userDesignation,
  userRole,
  onLogout,
  onOpenSettings,
  onOpenUsers,
  isAdmin = false,
  municipalityName,
  municipality,
  fiscalYearLabel,
  logoSrc,
  wardFilter = "all",
}: {
  projects: ProjectRecord[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onAddProject: () => void;
  onGoHome: () => void;
  language?: Language;
  precision: Precision;
  totalWards?: number;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  userName?: string;
  userDesignation?: string;
  userRole?: RoleId | null;
  onLogout?: () => void;
  onOpenSettings?: () => void;
  onOpenUsers?: () => void;
  isAdmin?: boolean;
  municipalityName?: string;
  /** Palika profile (Settings) — drives name, fiscal year and footer credit. */
  municipality?: MunicipalityProfile | null;
  fiscalYearLabel?: string;
  logoSrc?: string;
  wardFilter?: string;
}) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(safeNumber(n), precision);

  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const wasCollapsedRef = useRef(collapsed);

  /* When the sidebar expands after being collapsed, focus the search field
     (the collapsed search icon click expands via onToggleCollapse). */
  useEffect(() => {
    if (wasCollapsedRef.current && !collapsed) {
      searchInputRef.current?.focus();
    }
    wasCollapsedRef.current = collapsed;
  }, [collapsed]);

  const safeProjects = useMemo(
    () => (Array.isArray(projects) ? projects : []).map((p) => normalizeProjectRecord(p)),
    [projects],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeProjects.filter((p) => {
      const okQ =
        !q ||
        String(p.projectName ?? "").toLowerCase().includes(q) ||
        String(p.projectCode ?? "").toLowerCase().includes(q) ||
        String(p.wardLocation ?? "").toLowerCase().includes(q);
      const okWard = wardFilter === "all" || p.wardLocation === wardFilter;
      return okQ && okWard;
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

  const initials = (userName || "U")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "U";

  const roleBadge = userRole ? ROLE_META[userRole]?.badge ?? "" : "";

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
        className={`project-sidebar print:hidden ${mobileOpen ? "open" : ""} ${collapsed ? "ec-collapsed" : ""}`}
        aria-label={L("आयोजना सूची", "Project list")}
      >
        {/* Municipality identity */}
        <div className="ec-muni">
          <span className="ec-muni-mark">
            {logoSrc ? <img src={logoSrc} alt="" /> : <Building2 size={20} />}
          </span>
          <span className="ec-side-hide" style={{ minWidth: 0 }}>
            <span className="ec-muni-name" style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {municipalityName || municipalityNameFor(municipality, language)}
            </span>
            <span className="ec-muni-sub" style={{ display: "block" }}>
              Executive Console{fiscalYearLabel ? ` · F/Y ${fiscalYearLabel}` : municipality?.fiscalYear ? ` · F/Y ${municipality.fiscalYear}` : ""}
            </span>
          </span>
          <button
            type="button"
            className="icon-btn md:hidden"
            style={{ marginLeft: "auto" }}
            aria-label={L("बन्द गर्नुहोस्", "Close")}
            onClick={onCloseMobile}
          >
            <X size={17} />
          </button>
        </div>

        <div className="ec-side-scroll">
          {/* Search — when collapsed, clicking the icon expands the sidebar and focuses the field */}
          <label
            className="ec-side-search"
            onClick={() => {
              if (collapsed) onToggleCollapse?.();
            }}
            style={collapsed ? { cursor: "pointer" } : undefined}
            title={collapsed ? L("खोज्न विस्तार गर्नुहोस्", "Expand to search") : undefined}
          >
            <Search size={15} style={{ flexShrink: 0 }} />
            <input
              ref={searchInputRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={L("आयोजना खोज्नुहोस्…", "Search projects…")}
              aria-label={L("आयोजना खोज्नुहोस्", "Search projects")}
            />
            {search && !collapsed && (
              <button type="button" onClick={() => setSearch("")} aria-label={L("खोज हटाउनुहोस्", "Clear search")} style={{ background: "none", border: 0, color: "var(--ec-muted)", cursor: "pointer", display: "inline-flex" }}>
                <X size={14} />
              </button>
            )}
          </label>

          {/* Overview */}
          <div className="ec-side-section ec-side-hide">{L("अवलोकन", "Overview")}</div>
          <button type="button" onClick={handleHome} className={`ec-side-item ${activeProjectId === null ? "active" : ""}`} title={L("समग्र ड्यासबोर्ड", "Executive Dashboard")}>
            <Gauge size={18} />
            <span className="ec-side-label">{L("कार्यकारी ड्यासबोर्ड", "Executive Dashboard")}</span>
          </button>

          {/* Projects */}
          <div className="ec-side-section ec-side-hide">{L("आयोजनाहरू", "Projects")}</div>
          <button
            type="button"
            onClick={() => {
              onAddProject();
              onCloseMobile?.();
            }}
            className="ec-side-item"
            title={L("नयाँ आयोजना थप्नुहोस्", "Add Project")}
          >
            <Plus size={18} />
            <span className="ec-side-label">{L("नयाँ आयोजना थप्नुहोस्", "Add Project")}</span>
            <span className="ec-side-badge ec-side-hide">{safeProjects.length}</span>
          </button>

          <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 6 }}>
            {filtered.map((p) => {
              const isActive = p.id === activeProjectId;
              const ws = workflowStatusOf(p.workspaceState);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelect(p.id)}
                  aria-current={isActive ? "true" : undefined}
                  className={`ec-proj ${isActive ? "active" : ""}`}
                  title={`${p.projectName || ""} — रु. ${money(p.allocatedBudget)} · ${ws}`}
                >
                  <span className="ec-dot" style={{ background: STATUS_DOT[ws] ?? "#94A3B8" }} />
                  <span className="ec-side-hide" style={{ minWidth: 0 }}>
                    <span className="ec-proj-name">{p.projectName || L("शीर्षकविहीन आयोजना", "Untitled Project")}</span>
                    <span className="ec-proj-meta">
                      रु. {shortMoney(p.allocatedBudget)} · {ws}
                    </span>
                  </span>
                </button>
              );
            })}
            {!filtered.length && (
              <p className="ec-side-hide" style={{ padding: "10px 8px", fontSize: 12, color: "var(--ec-muted)", textAlign: "center" }}>
                {safeProjects.length
                  ? L("मिल्ने आयोजना भेटिएन।", "No projects match.")
                  : L("अहिलेसम्म कुनै आयोजना छैन।", "No projects yet.")}
              </p>
            )}
          </div>

          {/* Estimation */}
          <div className="ec-side-section ec-side-hide">{L("अनुमान", "Estimation")}</div>
          <button
            type="button"
            disabled={!activeProjectId}
            onClick={() => activeProjectId && handleSelect(activeProjectId)}
            className={`ec-side-item ${activeProjectId ? "active" : ""}`}
            title={activeProjectId ? L("खुला आयोजनाको कार्यक्षेत्र", "Open project's workspace") : L("पहिले आयोजना छान्नुहोस्", "Select a project first")}
            style={!activeProjectId ? { opacity: 0.45, cursor: "not-allowed" } : undefined}
          >
            <Ruler size={18} />
            <span className="ec-side-label">{L("आयोजना कार्यक्षेत्र (९ ट्याब)", "Project Workspace (9 tabs)")}</span>
          </button>

          {/* Master Data */}
          <div className="ec-side-section ec-side-hide">{L("मुख्य तथ्याङ्क", "Master Data")}</div>
          <button
            type="button"
            onClick={() => {
              onOpenSettings?.();
              onCloseMobile?.();
            }}
            className="ec-side-item"
            title={L("दररेट र नर्म्स / मास्टर सेटिङ", "Rates & Norms / Master Settings")}
          >
            <Database size={18} />
            <span className="ec-side-label">{L("दररेट र नर्म्स", "Rates & Norms")}</span>
            {!isAdmin && <span className="ec-side-badge ec-side-hide">{L("हेर्न मात्र", "Read-only")}</span>}
          </button>

          {/* Administration */}
          <div className="ec-side-section ec-side-hide">{L("प्रशासन", "Administration")}</div>
          {isAdmin && onOpenUsers && (
            <button
              type="button"
              onClick={() => {
                onOpenUsers();
                onCloseMobile?.();
              }}
              className="ec-side-item"
              title={L("कर्मचारी व्यवस्थापन", "Users")}
            >
              <Users size={18} />
              <span className="ec-side-label">{L("प्रयोगकर्ताहरू", "Users")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onOpenSettings?.();
              onCloseMobile?.();
            }}
            className="ec-side-item"
            title={L("सेटिङ", "Settings")}
          >
            <Settings size={18} />
            <span className="ec-side-label">{L("सेटिङ", "Settings")}</span>
          </button>
          {onToggleCollapse && (
            <button type="button" onClick={onToggleCollapse} className="ec-side-item" title={collapsed ? L("साइडबार विस्तार गर्नुहोस्", "Expand sidebar") : L("साइडबार खुम्च्याउनुहोस्", "Collapse sidebar")}>
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
              <span className="ec-side-label">{collapsed ? L("विस्तार गर्नुहोस्", "Expand") : L("खुम्च्याउनुहोस्", "Collapse")}</span>
            </button>
          )}
        </div>

        {/* User chip + logout */}
        {userName && (
          <div className="ec-user-chip">
            <span className="ec-avatar">{initials}</span>
            <span className="ec-side-hide" style={{ minWidth: 0, flex: 1 }}>
              <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: "var(--ec-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {userName}
              </span>
              <span style={{ display: "block", fontSize: 11, color: "var(--ec-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {[userDesignation, roleBadge].filter(Boolean).join(" · ")}
              </span>
            </span>
            {onLogout && (
              <button
                type="button"
                className="ec-logout-btn"
                onClick={() => void onLogout()}
                title={L("बाहिरिनुहोस्", "Logout")}
                aria-label={L("बाहिरिनुहोस्", "Logout")}
              >
                <LogOut size={16} />
                <span className="ec-side-hide">{L("बाहिरिनुहोस्", "Logout")}</span>
              </button>
            )}
          </div>
        )}

        {/* Branding — developer credit comes from the Palika Profile settings */}
        <div className="ec-brand ec-side-hide">
          <div className="ec-brand-name">{municipality?.developerCredit?.trim() || municipalityNameFor(municipality, language)}</div>
          <div className="ec-brand-sub">{municipalityNameFor(municipality, "en")} • Executive Console</div>
          <div className="ec-brand-credit">{municipality?.appTitleNp?.trim() || "योजना व्यवस्थापन प्रणाली"} • {municipality?.developerCredit?.trim() || "Proudly Developed by Sudip"}</div>
        </div>
      </aside>
    </>
  );
}
