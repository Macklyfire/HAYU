import { useMemo } from "react";
import {
  Building2,
  Database,
  FolderKanban,
  Gauge,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Ruler,
  Settings,
  Users,
  X,
} from "lucide-react";
import {
  normalizeProjectRecord,
  type ProjectRecord,
} from "@/lib/projects";
import { ROLE_META, isSuperAdminEmail, roleBadgeLabelNe, type RoleId, type SupabaseRole } from "@/lib/auth";
import { municipalityNameFor, normalizeMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import type { Language } from "@/lib/translations";
import { useMasterSettings } from "@/pms/context/MasterSettingsContext";

/**
 * Executive Console sidebar (original grouping).
 * Desktop: 272px, collapses to 76px icons-only. Mobile: slide-in drawer.
 * Sections link ONLY to real existing screens:
 *  Overview (Executive Dashboard) · Projects (Project List) · Estimation
 *  (selected project workspace) · Master Data (Settings → Rates & Norms)
 *  · Administration (Users / Settings). No dead modules.
 */

export default function ProjectSidebar({
  projects,
  activeProjectId,
  onSelectProject,
  onGoHome,
  onOpenProjectList,
  portalView = "dashboard",
  language = "ne",
  mobileOpen = false,
  onCloseMobile,
  collapsed = false,
  onToggleCollapse,
  userName,
  userDesignation,
  userRole,
  userEmail,
  userSupabaseRole,
  onLogout,
  onOpenSettings,
  onOpenUsers,
  isAdmin = false,
  pendingNormsCount = 0,
  municipalityName,
  municipality,
  fiscalYearLabel,
  logoSrc,
}: {
  projects: ProjectRecord[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onGoHome: () => void;
  /** Opens the dedicated Ward-wise Project List view (portal only). */
  onOpenProjectList?: () => void;
  /** Which portal screen is showing ("dashboard" | "project-list") — drives the active tab. */
  portalView?: "dashboard" | "project-list";
  language?: Language;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  userName?: string;
  userDesignation?: string;
  userRole?: RoleId | null;
  /** Signed-in user's email — drives Super Admin recognition. */
  userEmail?: string;
  /** Signed-in user's cloud role (`user_profiles.role`). */
  userSupabaseRole?: SupabaseRole | null;
  onLogout?: () => void;
  onOpenSettings?: () => void;
  onOpenUsers?: () => void;
  isAdmin?: boolean;
  /** Pending norms awaiting verification — badge on Rates & Norms (admin only). */
  pendingNormsCount?: number;
  municipalityName?: string;
  /** Palika profile (Settings) — drives name, fiscal year and footer credit. */
  municipality?: MunicipalityProfile | null;
  fiscalYearLabel?: string;
  logoSrc?: string;
}) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const muniProfile = normalizeMunicipality(municipality ?? undefined);

  const safeProjects = useMemo(
    () => (Array.isArray(projects) ? projects : []).map((p) => normalizeProjectRecord(p)),
    [projects],
  );

  /* Pending-norm badge: prop wins; otherwise count pending norms from
     MasterSettingsContext (wired in Index.tsx). */
  const { pendingNorms } = useMasterSettings();
  const contextPending = pendingNorms.filter((n) => n.status === "pending").length;
  const effectivePendingCount = pendingNormsCount > 0 ? pendingNormsCount : contextPending;

  const handleSelect = (id: string) => {
    onSelectProject(id);
    onCloseMobile?.();
  };
  const handleHome = () => {
    onGoHome();
    onCloseMobile?.();
    window.scrollTo(0, 0);
  };
  const handleProjectList = () => {
    onOpenProjectList?.();
    onCloseMobile?.();
  };
  const handleSettings = () => {
    onOpenSettings?.();
    onCloseMobile?.();
  };

  const initials = (userName || "U")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "U";

  const roleBadge = userRole ? (ne ? roleBadgeLabelNe(userRole) : ROLE_META[userRole]?.badge ?? "") : "";

  /* Super Admin (system creator): the creator email OR the stored
     'super_admin' role. Shown as a clean amber "Super Admin" badge under
     the name — never "· Sub-Engineer" or a duplicated designation. */
  const isSuperAdmin = isSuperAdminEmail(userEmail) || userSupabaseRole === "super_admin";

  /* Bottom profile card subtitle: show designation once when it duplicates
     the formatted role label (case-insensitive), otherwise "designation · role".
     The Super Admin shows NO subtitle text — only the badge below. */
  const designationLabel = userDesignation?.trim() ?? "";
  const roleLabel = roleBadge.trim();
  const userSubtitle = isSuperAdmin
    ? ""
    : designationLabel && roleLabel && designationLabel.toLowerCase() === roleLabel.toLowerCase()
      ? designationLabel
      : [designationLabel, roleLabel].filter(Boolean).join(" · ");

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
        aria-label={L("योजना सूची", "Project list")}
      >
        {/* Municipality identity — clickable header to navigate to Executive Dashboard */}
        <button
          type="button"
          className="ec-muni w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900"
          onClick={handleHome}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleHome();
            }
          }}
          role="button"
          tabIndex={0}
          title={L("कार्यकारी ड्यासबोर्डमा जानुहोस्", "Go to Executive Dashboard")}
          aria-label={L("कार्यकारी ड्यासबोर्डमा जानुहोस्", "Go to Executive Dashboard")}
          style={{ cursor: "pointer" }}
        >
          <span className="ec-muni-mark">
            {logoSrc ? <img src={logoSrc} alt="" /> : <Building2 size={20} />}
          </span>
          <span className="ec-side-hide" style={{ minWidth: 0, flex: 1 }}>
            <span className="ec-muni-name text-sm font-bold leading-snug text-slate-900 dark:text-slate-100" style={{ display: "block" }}>
              {municipalityName || municipalityNameFor(municipality, language)}
            </span>
            <span className="ec-muni-sub text-xs font-medium text-slate-500 mt-0.5" style={{ display: "block" }}>
              Executive Console{fiscalYearLabel ? ` · F/Y ${fiscalYearLabel}` : muniProfile.fiscalYear ? ` · F/Y ${muniProfile.fiscalYear}` : ""}
            </span>
          </span>
          <button
            type="button"
            className="icon-btn md:hidden"
            style={{ marginLeft: "auto" }}
            aria-label={L("बन्द गर्नुहोस्", "Close")}
            onClick={(e) => {
              e.stopPropagation();
              onCloseMobile?.();
            }}
          >
            <X size={17} />
          </button>
        </button>

        <div className="ec-side-scroll">
          {/* Overview */}
          <div className="ec-side-section ec-side-hide">{L("अवलोकन", "Overview")}</div>
          <button type="button" onClick={handleHome} className={`ec-side-item ${activeProjectId === null && portalView === "dashboard" ? "active" : ""}`} title={L("कार्यकारी ड्यासबोर्ड", "Executive Dashboard")}>
            <Gauge size={18} strokeWidth={2.2} />
            <span className="ec-side-label">{L("कार्यकारी ड्यासबोर्ड", "Executive Dashboard")}</span>
          </button>

          {/* Projects — single clean navigation tab to the dedicated Ward-wise Project List */}
          <div className="ec-side-section ec-side-hide">{L("योजनाहरू", "Projects")}</div>
          <button
            type="button"
            onClick={handleProjectList}
            className={`ec-side-item ${activeProjectId === null && portalView === "project-list" ? "active" : ""}`}
            title={L("वडा अनुसार योजना सूची", "Ward-wise Project List")}
          >
            <FolderKanban size={18} strokeWidth={2.2} />
            <span className="ec-side-label">{L("योजना सूची", "Project List")}</span>
            <span className="ec-side-badge ec-side-hide">{safeProjects.length}</span>
          </button>

          {/* Estimation */}
          <div className="ec-side-section ec-side-hide">{L("अनुमान", "Estimation")}</div>
          <button
            type="button"
            disabled={!activeProjectId}
            onClick={() => activeProjectId && handleSelect(activeProjectId)}
            className={`ec-side-item ${activeProjectId ? "active" : ""}`}
            title={activeProjectId ? L("खुला योजनाको कार्यक्षेत्र", "Open project's workspace") : L("पहिले योजना छान्नुहोस्", "Select a project first")}
            style={!activeProjectId ? { opacity: 0.45, cursor: "not-allowed" } : undefined}
          >
            <Ruler size={18} strokeWidth={2.2} />
            <span className="ec-side-label">{L("योजना कार्यक्षेत्र (९ ट्याब)", "Project Workspace (9 Tabs)")}</span>
          </button>

          {/* Master Data */}
          <div className="ec-side-section ec-side-hide">{L("मुख्य तथ्याङ्क", "Master Data")}</div>
          <button
            type="button"
            onClick={handleSettings}
            className="ec-side-item"
            title={L("दररेट र नर्म्स / मास्टर सेटिङ", "Rates & Norms / Master Settings")}
          >
            <Database size={18} strokeWidth={2.2} />
            <span className="ec-side-label">{L("दररेट र नर्म्स", "Rates & Norms")}</span>
            {isAdmin && effectivePendingCount > 0 ? (
              <span
                className="ec-side-badge ec-side-badge-pending ec-side-hide"
                title={L("प्रमाणीकरण बाँकी नर्म्स", "Norms awaiting verification")}
              >
                {effectivePendingCount}
              </span>
            ) : (
              !isAdmin && <span className="ec-side-badge ec-side-hide">{L("हेर्न मात्र", "Read-only")}</span>
            )}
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
              <Users size={18} strokeWidth={2.2} />
              <span className="ec-side-label">{L("प्रयोगकर्ताहरू", "Users")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSettings}
            className="ec-side-item"
            title={L("सेटिङ", "Settings")}
          >
            <Settings size={18} strokeWidth={2.2} />
            <span className="ec-side-label">{L("सेटिङ", "Settings")}</span>
          </button>
          {onToggleCollapse && (
            <button type="button" onClick={onToggleCollapse} className="ec-side-item" title={collapsed ? L("साइडबार विस्तार गर्नुहोस्", "Expand sidebar") : L("साइडबार खुम्च्याउनुहोस्", "Collapse sidebar")}>
              {collapsed ? <PanelLeftOpen size={18} strokeWidth={2.2} /> : <PanelLeftClose size={18} strokeWidth={2.2} />}
              <span className="ec-side-label">{collapsed ? L("विस्तार गर्नुहोस्", "Expand") : L("खुम्च्याउनुहोस्", "Collapse")}</span>
            </button>
          )}
        </div>

        {/* User chip + logout */}
        {userName && (
          <div className="ec-user-chip">
            <span className="ec-avatar">{initials}</span>
            <span className="ec-side-hide" style={{ minWidth: 0, flex: 1 }}>
              <span className="text-sm font-bold leading-snug text-slate-900 dark:text-slate-100" style={{ display: "block", overflowWrap: "anywhere" }} title={userName}>
                {userName}
              </span>
              {isSuperAdmin ? (
                <span className="bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs px-2 py-0.5 rounded-full" style={{ display: "inline-block", marginTop: 2 }}>
                  Super Admin
                </span>
              ) : (
                <span className="text-xs font-medium text-slate-500 mt-0.5" style={{ display: "block", overflowWrap: "anywhere" }} title={userSubtitle}>
                  {userSubtitle}
                </span>
              )}
            </span>
            {onLogout && (
              <button
                type="button"
                className="ec-logout-btn"
                onClick={() => void onLogout()}
                title={L("बाहिरिनुहोस्", "Logout")}
                aria-label={L("बाहिरिनुहोस्", "Logout")}
              >
                <LogOut size={15} />
              </button>
            )}
          </div>
        )}

        {/* Branding card — system title + developer credit only (municipality name lives in the header above) */}
        <div
          className="ec-brand-card ec-side-hide mx-2 mb-2 p-2.5 rounded-lg bg-gradient-to-br from-emerald-50/80 to-slate-50 border border-emerald-200/70 dark:from-emerald-950/30 dark:to-slate-900 dark:border-emerald-800/50"
          title={L("आयोजना व्यवस्थापन प्रणाली — सुधिप हायु द्वारा निर्मित", "Project Management System — Proudly Developed by Sudip Hayu")}
        >
          <div className="ec-brand-title text-xs font-bold tracking-tight text-emerald-900 dark:text-emerald-300">{L("आयोजना व्यवस्थापन प्रणाली", "Project Management System")}</div>
          <div className="ec-brand-credit text-xs font-medium text-slate-600 dark:text-slate-400 mt-0.5">{L("Proudly Developed by Sudip Hayu", "Proudly Developed by Sudip Hayu")}</div>
        </div>
      </aside>
    </>
  );
}
