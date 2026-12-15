import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/pms/lib/format";
import {
  buildWardOptions,
  computeProjectFinancials,
  extractWardNumber,
  formatDisplayProjectCode,
  formatWardLabel,
  normalizeProjectRecord,
  normalizeTotalWards,
  normalizeWardLocation,
  UNASSIGNED_WARD_VALUE,
  workflowStatusOf,
  type GlobalData,
  type ProjectRecord,
} from "@/pms/lib/projects";
import { WORKFLOW_STATUSES, workflowBadgeClass, workflowStatusLabel, type RoleId, type WorkflowStatus } from "@/pms/lib/auth";
import { EXECUTION_MODE_LABELS } from "@/pms/lib/estimate";
import { normalizeExecutionMode, executionModeConfig } from "@/pms/lib/constants";
import type { Language } from "@/pms/lib/translations";

/**
 * Dedicated Ward-wise "Project List" view (Executive Console portal).
 *
 * Groups every project by its normalized ward — Ward No. 1 … up to
 * `master_settings.totalWards` (via buildWardOptions) — plus a single
 * "Unassigned / वडा नतोकिएको" group (shown only when such projects exist)
 * for empty / legacy free-text `ward_location` values. Raw free-text
 * values never appear as their own ward groups.
 *
 * Toolbar: "+ Add Project" (creates + opens), search by Project Code /
 * Project Name, and filters for Fiscal Year, Execution Mode and Workflow
 * Status. Opening a row switches to the 9-Tab Project Workspace at Tab 1
 * (Project Details) — handled by the parent via `onOpenProject`.
 *
 * Delete RBAC (preserved exactly): visible ONLY when
 * `created_by === auth.uid()`, never on "Approved by CAO" projects, and
 * never for the `cao` role.
 */

const UNASSIGNED_KEY = "__unassigned__";

type WardGroup = {
  key: string;
  label: string;
  projects: ProjectRecord[];
  totalBudget: number;
};

export default function WardProjectList({
  projects,
  globalData,
  precision,
  language = "ne",
  onOpenProject,
  onAddProject,
  onDeleteProject,
  onNotify,
  currentUserId,
  userRole,
}: {
  projects: ProjectRecord[];
  globalData: GlobalData;
  precision: Precision;
  language?: Language;
  /** Opens the project workspace at Tab 1 (Project Details). */
  onOpenProject: (id: string) => void;
  onAddProject?: () => void;
  /** Returns true when the cloud delete succeeded (row actually removed). */
  onDeleteProject?: (id: string) => Promise<boolean>;
  onNotify?: (msg: string) => void;
  currentUserId?: string | null;
  userRole?: RoleId | null;
}) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(safeNumber(n), precision);

  const [search, setSearch] = useState("");
  const [fiscalYear, setFiscalYear] = useState("all");
  const [modeFilter, setModeFilter] = useState<"all" | "user_committee" | "contract">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | WorkflowStatus>("all");
  const [collapsedWards, setCollapsedWards] = useState<Set<string>>(new Set());
  const [showEmptyWards, setShowEmptyWards] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const safeProjects = useMemo(
    () => (Array.isArray(projects) ? projects : []).map((p) => normalizeProjectRecord(p)),
    [projects],
  );

  const fiscalYears = useMemo(
    () => Array.from(new Set(safeProjects.map((p) => p.fiscalYear).filter(Boolean))).sort(),
    [safeProjects],
  );

  /** Estimated cost per project (contract grand when quoted, else estimate grand). */
  const estimatedById = useMemo(() => {
    const map = new Map<string, number>();
    safeProjects.forEach((p) => {
      const fin = computeProjectFinancials(globalData, p.workspaceState, safeNumber(p.allocatedBudget));
      map.set(p.id, safeNumber(fin.contractGrand) > 0 ? safeNumber(fin.contractGrand) : safeNumber(fin.estimateGrand));
    });
    return map;
  }, [safeProjects, globalData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeProjects.filter((p) => {
      const okQ =
        !q ||
        String(p.projectName ?? "").toLowerCase().includes(q) ||
        formatDisplayProjectCode(p).toLowerCase().includes(q) ||
        String(p.wardLocation ?? "").toLowerCase().includes(q) ||
        normalizeWardLocation(p.wardLocation, globalData.totalWards).toLowerCase().includes(q);
      const okFY = fiscalYear === "all" || p.fiscalYear === fiscalYear;
      const mode = normalizeExecutionMode(p.workspaceState.executionMode);
      const okMode = modeFilter === "all" || mode === modeFilter;
      const okStatus = statusFilter === "all" || workflowStatusOf(p.workspaceState) === statusFilter;
      return okQ && okFY && okMode && okStatus;
    });
  }, [safeProjects, search, fiscalYear, modeFilter, statusFilter]);

  const groups = useMemo<WardGroup[]>(() => {
    const totalWards = normalizeTotalWards(globalData.totalWards);
    const standard = buildWardOptions(totalWards);
    /* Bucket by ward NUMBER via extractWardNumber so English (1–7) and
       Nepali (१–७) ward_location values group under the same ward. */
    const byWard = new Map<number, ProjectRecord[]>();
    const unassigned: ProjectRecord[] = [];
    filtered.forEach((p) => {
      const w = extractWardNumber(p.wardLocation, totalWards);
      if (w === null) {
        unassigned.push(p);
        return;
      }
      const list = byWard.get(w) ?? [];
      list.push(p);
      byWard.set(w, list);
    });

    const make = (key: string, label: string, list: ProjectRecord[]): WardGroup => ({
      key,
      label,
      projects: list,
      totalBudget: list.reduce((sum, p) => sum + safeNumber(p.allocatedBudget), 0),
    });

    const out: WardGroup[] = standard.map((w, i) => make(w, w, byWard.get(i + 1) ?? []));
    /* Single Unassigned group at the bottom — only when such projects exist.
       Legacy free-text values are bucketed here, never shown as wards. */
    if (unassigned.length) {
      out.push(make(UNASSIGNED_KEY, UNASSIGNED_WARD_VALUE, unassigned));
    }
    return out;
  }, [filtered, globalData.totalWards]);

  const visibleGroups = groups.filter((g) => g.projects.length > 0);
  const emptyGroups = groups.filter((g) => g.projects.length === 0);
  const totalBudget = filtered.reduce((sum, p) => sum + safeNumber(p.allocatedBudget), 0);
  const totalEstimated = filtered.reduce((sum, p) => sum + (estimatedById.get(p.id) ?? 0), 0);
  const hasFilter = search.trim() !== "" || fiscalYear !== "all" || modeFilter !== "all" || statusFilter !== "all";
  const clearFilters = () => {
    setSearch("");
    setFiscalYear("all");
    setModeFilter("all");
    setStatusFilter("all");
  };

  const toggleWard = (key: string) =>
    setCollapsedWards((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  /** Only the creator may delete, never on an "Approved by CAO" project, and never for the cao role. */
  const canDelete = (p: ProjectRecord): boolean => {
    if (!currentUserId) return false;
    if (currentUserId !== p.createdBy) return false;
    if (workflowStatusOf(p.workspaceState) === "Approved by CAO") return false;
    if (userRole === "cao") return false;
    return true;
  };

  const handleDelete = async (p: ProjectRecord) => {
    if (!onDeleteProject || deletingId) return;
    const confirmed = window.confirm(
      ne
        ? "यो योजना स्थायी रूपमा मेटिनेछ। के तपाईं निश्चित हुनुहुन्छ?"
        : "This project will be permanently deleted. Are you sure?",
    );
    if (!confirmed) return;
    setDeletingId(p.id);
    try {
      const ok = await onDeleteProject(p.id);
      if (ok) onNotify?.(ne ? `योजना हटाइयो: ${p.projectName}` : `Project deleted: ${p.projectName}`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="ec-fade" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Heading */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--ec-cyan)" }}>
            {L("कार्यकारी कन्सोल · योजना सूची", "Executive Console · Project List")}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white" style={{ margin: "4px 0 0", color: "var(--ec-text)" }}>
            {L("वडा अनुसार योजना सूची", "Ward-wise Project List")}
          </h1>
          <p className="text-sm font-normal text-slate-500 mt-0.5" style={{ margin: "4px 0 0", color: "var(--ec-muted)" }}>
            {L(
              "सबै योजनाहरू वडा अनुसार समूहबद्ध — योजना खोल्न पङ्क्ति वा खोल्नुहोस् बटन थिच्नुहोस्।",
              "All projects grouped ward-wise — click a row or the Open button to open a project.",
            )}
          </p>
        </div>
        {onAddProject && (
          <button type="button" onClick={onAddProject} className="btn btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <Plus size={15} /> {L("नयाँ योजना थप्नुहोस्", "Add New Project")}
          </button>
        )}
      </div>

      {/* Toolbar: search + filters */}
      <section className="ec-panel" aria-label={L("खोज र फिल्टर", "Search and filters")} style={{ padding: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <label className="ec-search" style={{ flex: "1 1 260px", maxWidth: 420 }}>
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={L("योजना कोड वा नाम खोज्नुहोस्…", "Search by Project Code or Name…")}
              aria-label={L("योजना कोड वा नाम खोज्नुहोस्", "Search by Project Code or Name")}
            />
            {search && (
              <button type="button" onClick={() => setSearch("")} aria-label={L("खोज हटाउनुहोस्", "Clear search")} style={{ background: "none", border: 0, color: "var(--ec-muted)", cursor: "pointer", display: "inline-flex" }}>
                <X size={14} />
              </button>
            )}
          </label>
          <select className="ec-select" value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)} aria-label={L("आर्थिक वर्ष", "Fiscal Year")}>
            <option value="all">{L("सबै आ.व.", "All F/Y")}</option>
            {fiscalYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            className="ec-select"
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as "all" | "user_committee" | "contract")}
            aria-label={L("कार्यान्वयन विधि", "Execution Mode")}
          >
            <option value="all">{L("सबै विधि", "All Modes")}</option>
            <option value="user_committee">{L(EXECUTION_MODE_LABELS.user_committee.ne, EXECUTION_MODE_LABELS.user_committee.en)}</option>
            <option value="contract">{L(EXECUTION_MODE_LABELS.contract.ne, EXECUTION_MODE_LABELS.contract.en)}</option>
          </select>
          <select
            className="ec-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | WorkflowStatus)}
            aria-label={L("कार्यप्रवाह अवस्था", "Workflow Status")}
          >
            <option value="all">{L("सबै अवस्था", "All Statuses")}</option>
            {WORKFLOW_STATUSES.map((st) => (
              <option key={st} value={st}>
                {workflowStatusLabel(st, language)}
              </option>
            ))}
          </select>
          {hasFilter && (
            <button type="button" onClick={clearFilters} className="btn btn-outline" style={{ height: 40 }}>
              {L("फिल्टर हटाउनुहोस्", "Clear filters")}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowEmptyWards((v) => !v)}
            className="btn btn-outline"
            style={{ height: 40 }}
            aria-pressed={showEmptyWards}
            title={L("खाली वडा समूहहरू देखाउनुहोस् / लुकाउनुहोस्", "Show / hide empty ward groups")}
          >
            {showEmptyWards
              ? L("खाली वडा लुकाउनुहोस्", "Hide empty wards")
              : L("खाली वडा देखाउनुहोस्", "Show empty wards")}
          </button>
        </div>
        <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--ec-muted)" }}>
          <b className="ec-num" style={{ color: "var(--ec-text)" }}>{filtered.length}</b> / {safeProjects.length}{" "}
          {L("योजनाहरू", "projects")} · {L("कुल बजेट", "Total budget")}{" "}
          <b className="ec-num" style={{ color: "var(--ec-text)" }}>रु. {money(totalBudget)}</b> · {L("कुल अनुमान", "Total estimated")}{" "}
          <b className="ec-num" style={{ color: "var(--ec-text)" }}>रु. {money(totalEstimated)}</b>
        </div>
      </section>

      {/* Ward groups */}
      {visibleGroups.length ? (
        <>
        {visibleGroups.map((group) => {
          const collapsed = collapsedWards.has(group.key);
          return (
            <section key={group.key} className="ec-panel" aria-label={group.label} style={{ padding: 0, overflow: "hidden" }}>
              <button
                type="button"
                className="pl-ward-head"
                onClick={() => toggleWard(group.key)}
                aria-expanded={!collapsed}
                title={collapsed ? L("विस्तार गर्नुहोस्", "Expand") : L("खुम्च्याउनुहोस्", "Collapse")}
              >
                <span className="pl-ward-head-main">
                  {collapsed ? <ChevronRight size={17} /> : <ChevronDown size={17} />}
                  <MapPin size={16} style={{ color: "var(--ec-cyan)", flexShrink: 0 }} />
                  <span className="pl-ward-name">{formatWardLabel(group.label, globalData.totalWards, language)}</span>
                </span>
                <span className="pl-ward-meta">
                  <span className="ec-num">
                    {group.projects.length} {L("योजना", "projects")}
                  </span>
                  <span className="ec-num" title={L("कुल विनियोजित बजेट", "Total allocated budget")}>
                    रु. {money(group.totalBudget)}
                  </span>
                </span>
              </button>
              {!collapsed && (
                <div className="ec-table-wrap pl-table-wrap" style={{ border: 0, borderRadius: 0 }}>
                  <table className="ec-table">
                    <thead>
                      <tr>
                        <th>{L("कोड", "Code")}</th>
                        <th>{L("योजनाको नाम", "Project Name")}</th>
                        <th>{L("आ.व.", "F/Y")}</th>
                        <th>{L("विधि", "Mode")}</th>
                        <th style={{ textAlign: "right" }}>{L("बजेट (रु.)", "Budget")}</th>
                        <th style={{ textAlign: "right" }}>{L("अनुमान (रु.)", "Estimated")}</th>
                        <th>{L("अवस्था", "Status")}</th>
                        <th>{L("कार्य", "Action")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.projects.map((p) => {
                        const mode = normalizeExecutionMode(p.workspaceState.executionMode);
                        const ws = workflowStatusOf(p.workspaceState);
                        const est = estimatedById.get(p.id) ?? 0;
                        return (
                          <tr
                            key={p.id}
                            onClick={() => onOpenProject(p.id)}
                            title={L("यो योजना खोल्नुहोस्", "Open this project")}
                            tabIndex={0}
                            role="button"
                            aria-label={`${L("खोल्नुहोस्", "Open")}: ${p.projectName || formatDisplayProjectCode(p)}`}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                onOpenProject(p.id);
                              }
                            }}
                          >
                            <td className="ec-num" style={{ fontFamily: "ui-monospace,monospace", fontSize: 12, color: "var(--ec-cyan)" }}>
                              {formatDisplayProjectCode(p) || "—"}
                            </td>
                            <td className="text-sm font-semibold text-slate-800 dark:text-slate-100" style={{ color: "var(--ec-text)", maxWidth: 300 }}>
                              <span
                                className="pl-proj-name"
                                title={p.projectName || undefined}
                                style={{ display: "block", overflowWrap: "anywhere" }}
                              >
                                {p.projectName || L("शीर्षकविहीन योजना", "Untitled Project")}
                              </span>
                            </td>
                            <td className="ec-num">{p.fiscalYear || "—"}</td>
                            <td>
                              <span className={`ec-pill ${executionModeConfig(mode).isUserCommittee ? "ec-pill-uc" : "ec-pill-contract"}`}>
                                {executionModeConfig(mode).isUserCommittee ? L("उपभोक्ता समिति", "User Committee") : L("ठेक्का", "Contract")}
                              </span>
                            </td>
                            <td className="ec-num" style={{ textAlign: "right", fontWeight: 600, color: "var(--ec-text)" }}>
                              रु. {money(p.allocatedBudget)}
                            </td>
                            <td className="ec-num" style={{ textAlign: "right" }}>
                              रु. {money(est)}
                            </td>
                            <td>
                              <span className={workflowBadgeClass(ws)}>{workflowStatusLabel(ws, language)}</span>
                            </td>
                            <td className="pl-action-cell">
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "nowrap" }}>
                                <button
                                  type="button"
                                  className="ec-open-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenProject(p.id);
                                  }}
                                >
                                  {L("खोल्नुहोस्", "Open")} <ArrowRight size={13} />
                                </button>
                                {onDeleteProject && canDelete(p) && (
                                  <button
                                    type="button"
                                    className="icon-btn delete"
                                    disabled={deletingId === p.id}
                                    title={L("योजना मेटाउनुहोस्", "Delete project")}
                                    aria-label={`${L("मेटाउनुहोस्", "Delete")} ${p.projectName}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleDelete(p);
                                    }}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
        {showEmptyWards && emptyGroups.length > 0 && (
          <section className="ec-panel" aria-label={L("खाली वडा समूहहरू", "Empty ward groups")} style={{ padding: 14 }}>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400" style={{ color: "var(--ec-muted)", marginBottom: 8 }}>
              {L("खाली वडा समूहहरू", "Empty ward groups")} · {emptyGroups.length}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {emptyGroups.map((g) => (
                <span key={g.key} className="ec-pill" style={{ color: "var(--ec-muted)" }}>
                  {formatWardLabel(g.label, globalData.totalWards, language)} · 0 {L("योजना", "projects")}
                </span>
              ))}
            </div>
          </section>
        )}
        </>
      ) : (
        <div className="ec-empty">
          <FolderOpen size={28} style={{ margin: "0 auto 8px", display: "block", color: "var(--ec-faint)" }} />
          <div style={{ fontWeight: 700, color: "var(--ec-text)", fontSize: 14 }}>
            {safeProjects.length ? L("मिल्ने योजना भेटिएन", "No projects match these filters") : L("अहिलेसम्म कुनै योजना छैन", "No projects yet")}
          </div>
          <p style={{ margin: "6px 0 12px", fontSize: 12.5 }}>
            {safeProjects.length
              ? L("खोज वा फिल्टर परिवर्तन गरेर पुनः प्रयास गर्नुहोस्।", "Try a different search or clear the filters.")
              : L("पहिलो योजना थप्नुहोस् — अनुमान कार्यक्षेत्र त्यहीँबाट खुल्छ।", "Add your first project — its estimation workspace opens from here.")}
          </p>
          {safeProjects.length ? (
            <button type="button" onClick={clearFilters} className="btn btn-outline">
              {L("फिल्टर हटाउनुहोस्", "Clear filters")}
            </button>
          ) : (
            onAddProject && (
              <button type="button" onClick={onAddProject} className="btn btn-primary">
                <Plus size={15} /> {L("नयाँ योजना थप्नुहोस्", "Add New Project")}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
