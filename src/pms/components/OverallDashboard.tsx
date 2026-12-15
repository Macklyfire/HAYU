import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  BadgeCheck,
  Clock3,
  Copy,
  DatabaseBackup,
  DatabaseZap,
  Download,
  FileDown,
  FileEdit,
  FolderOpen,
  IndianRupee,
  Layers,
  MapPin,
  Scale,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
  FileSignature,
  ArrowRight,
  X,
} from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/pms/lib/format";
import { normalizeExecutionMode, executionModeConfig } from "@/pms/lib/constants";
import {
  buildWardOptions,
  computeProjectFinancials,
  extractWardNumber,
  formatDisplayProjectCode,
  formatWardLabel,
  normalizeProjectRecord,
  normalizeTotalWards,
  normalizeWardLocation,
  toDevanagari,
  UNASSIGNED_WARD_VALUE,
  wardOptionValue,
  workflowStatusOf,
  type GlobalData,
  type ProjectRecord,
  type State,
} from "@/pms/lib/projects";
import { WORKFLOW_STATUSES, workflowBadgeClass, workflowStatusLabel, type RoleId, type WorkflowStatus } from "@/pms/lib/auth";
import { EXECUTION_MODE_LABELS } from "@/pms/lib/estimate";
import { buildSingleProjectFile, downloadJson, singleProjectFileName } from "@/pms/lib/backup";
import ProjectExcelImport, { downloadSampleTemplate } from "@/pms/components/ProjectExcelImport";
import { municipalitySlug, normalizeMunicipality } from "@/pms/lib/municipality";
import type { Language } from "@/pms/lib/translations";

/**
 * Overall (Global) Dashboard — Executive Console landing screen.
 * REAL aggregates only, computed from the live portfolio (Supabase-backed
 * `projects` + shared global rates/norms). No demo numbers.
 * Filters (search / fiscal year / ward) are owned by Index.tsx topbar +
 * this panel's search box; KPIs + table always reflect the same filtered set.
 */

const EMERALD = "#10B981";
const CYAN = "#22D3EE";
const AMBER = "#F59E0B";
const ROSE = "#FB7185";
const VIOLET = "#A78BFA";
const SLATE = "#94A3B8";

const WORKFLOW_COLORS: Record<WorkflowStatus, string> = {
  "Draft (Sub-Engineer)": SLATE,
  "Submitted to Engineer": AMBER,
  "Checked by Engineer (Sent to CAO)": CYAN,
  "Approved by CAO": EMERALD,
};

const parseEventDate = (d?: string): number => {
  if (!d) return 0;
  const m = String(d).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
  const t = Date.parse(d);
  return Number.isFinite(t) ? t : 0;
};

/** NRs. short form: 1.25 Cr / 45.6 Lakh / 12.3K */
export const shortMoney = (n: number): string => {
  const v = Math.abs(safeNumber(n));
  if (v >= 1e7) return `${(v / 1e7).toFixed(2).replace(/\.?0+$/, "")} Cr`;
  if (v >= 1e5) return `${(v / 1e5).toFixed(2).replace(/\.?0+$/, "")} Lakh`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  return `${Math.round(v)}`;
};

export default function OverallDashboard({
  projects,
  globalData,
  baseState,
  precision,
  language = "ne",
  onOpenProject,
  onAddProject,
  onImportProjects,
  onDeleteProject,
  onDuplicateProject,
  onDownloadBackup,
  onRestoreClick,
  onNotify,
  currentUserId,
  userRole,
  search,
  setSearch,
  fiscalYear,
  setFiscalYear,
  wardFilter,
  setWardFilter,
}: {
  projects: ProjectRecord[];
  globalData: GlobalData;
  /** Workspace template used to seed imported projects (from Index). */
  baseState?: State;
  precision: Precision;
  language?: Language;
  onOpenProject: (id: string) => void;
  onAddProject?: () => void;
  onImportProjects?: (ps: ProjectRecord[]) => void;
  /** Returns true when the cloud delete succeeded (row actually removed). */
  onDeleteProject?: (id: string) => Promise<boolean>;
  onDuplicateProject?: (p: ProjectRecord) => void;
  onDownloadBackup?: () => void;
  onRestoreClick?: () => void;
  onNotify?: (msg: string) => void;
  currentUserId?: string | null;
  userRole?: RoleId | null;
  search?: string;
  setSearch?: (v: string) => void;
  fiscalYear?: string;
  setFiscalYear?: (v: string) => void;
  wardFilter?: string;
  setWardFilter?: (v: string) => void;
}) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(safeNumber(n), precision);

  const [localSearch, setLocalSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | "user_committee" | "contract">("all");
  const importInputRef = useRef<HTMLInputElement>(null);
  const effSearch = search ?? localSearch;
  const effSetSearch = setSearch ?? setLocalSearch;
  const effFY = fiscalYear ?? "all";
  const effWard = wardFilter ?? "all";

  const safeProjects = useMemo(
    () => (Array.isArray(projects) ? projects : []).map((p) => normalizeProjectRecord(p)),
    [projects],
  );

  const enrichedAll = useMemo(
    () =>
      safeProjects.map((p) => {
        const workflowStatus = workflowStatusOf(p.workspaceState);
        return {
          project: p,
          fin: computeProjectFinancials(globalData, p.workspaceState, safeNumber(p.allocatedBudget)),
          workflowStatus,
          mode: normalizeExecutionMode(p.workspaceState.executionMode),
          ts: (() => {
            const ev = p.workspaceState.workflow?.events ?? [];
            return ev.length ? parseEventDate(ev[ev.length - 1]?.date) : 0;
          })(),
        };
      }),
    [safeProjects, globalData],
  );

  const fiscalYears = useMemo(
    () => Array.from(new Set(safeProjects.map((p) => p.fiscalYear).filter(Boolean))).sort(),
    [safeProjects],
  );
  /* Ward filter options: strictly the official wards 1..totalWards, plus a
     single "Unassigned" entry only when some project actually falls in that
     bucket (empty / legacy free-text ward_location). Never raw free-text.
     Bucketing uses extractWardNumber so English (1–7) and Nepali (१–७)
     ward_location values land in the same ward. */
  const wardOptions = useMemo(() => {
    const totalWards = normalizeTotalWards(globalData.totalWards);
    const standard = buildWardOptions(totalWards);
    const hasUnassigned = safeProjects.some(
      (p) => extractWardNumber(p.wardLocation, totalWards) === null,
    );
    return hasUnassigned ? [...standard, UNASSIGNED_WARD_VALUE] : standard;
  }, [globalData.totalWards, safeProjects]);

  /* The ward filter value is the canonical ward label (or "all" /
     UNASSIGNED_WARD_VALUE). Resolve it to a ward number once via
     extractWardNumber and compare numbers — never raw strings — so
     clicking Ward 1 shows every Ward 1 project regardless of whether its
     stored ward_location uses English or Nepali digits. */
  const effWardNumber = useMemo(() => {
    if (effWard === "all") return "all" as const;
    if (effWard === UNASSIGNED_WARD_VALUE) return null;
    return extractWardNumber(effWard, globalData.totalWards);
  }, [effWard, globalData.totalWards]);

  const enriched = useMemo(() => {
    const q = effSearch.trim().toLowerCase();
    const totalWards = normalizeTotalWards(globalData.totalWards);
    return enrichedAll.filter((e) => {
      const p = e.project;
      const okQ =
        !q ||
        String(p.projectName ?? "").toLowerCase().includes(q) ||
        formatDisplayProjectCode(p).toLowerCase().includes(q) ||
        String(p.wardLocation ?? "").toLowerCase().includes(q) ||
        normalizeWardLocation(p.wardLocation, totalWards).toLowerCase().includes(q);
      const okFY = effFY === "all" || p.fiscalYear === effFY;
      const okWard =
        effWardNumber === "all" ||
        extractWardNumber(p.wardLocation, totalWards) === effWardNumber;
      const okMode = modeFilter === "all" || e.mode === modeFilter;
      return okQ && okFY && okWard && okMode;
    });
  }, [enrichedAll, effSearch, effFY, effWardNumber, modeFilter, globalData.totalWards]);

  const totals = useMemo(() => {
    let budget = 0;
    let estimate = 0;
    let paid = 0;
    let within = 0;
    let over = 0;
    let uc = 0;
    let contract = 0;
    let ucAmt = 0;
    let contractAmt = 0;
    enriched.forEach(({ project, fin, mode }) => {
      budget += safeNumber(project.allocatedBudget);
      const est = safeNumber(fin.contractGrand) > 0 ? safeNumber(fin.contractGrand) : safeNumber(fin.estimateGrand);
      estimate += est;
      paid += safeNumber(fin.netPaid);
      if (safeNumber(project.allocatedBudget) > 0) {
        if (est <= safeNumber(project.allocatedBudget)) within += 1;
        else over += 1;
      }
      if (executionModeConfig(mode).isUserCommittee) {
        uc += 1;
        ucAmt += est;
      } else {
        contract += 1;
        contractAmt += est;
      }
    });
    return { budget, estimate, paid, within, over, uc, contract, ucAmt, contractAmt };
  }, [enriched]);

  const draftCount = enriched.filter((e) => e.workflowStatus === "Draft (Sub-Engineer)").length;
  const inWorkflow = enriched.filter(
    (e) => e.workflowStatus === "Submitted to Engineer" || e.workflowStatus === "Checked by Engineer (Sent to CAO)",
  ).length;
  const approvedCount = enriched.filter((e) => e.workflowStatus === "Approved by CAO").length;
  const approvedPct = enriched.length ? Math.round((approvedCount / enriched.length) * 100) : 0;

  const workflowData = useMemo(
    () =>
      WORKFLOW_STATUSES.map((status) => ({
        name: status,
        value: enriched.filter((e) => e.workflowStatus === status).length,
        color: WORKFLOW_COLORS[status],
      })).filter((d) => d.value > 0),
    [enriched],
  );

  /* Donut geometry (accessible SVG, real values in title/tooltip) */
  const donut = useMemo(() => {
    const total = enriched.length;
    const R = 62;
    const C = 2 * Math.PI * R;
    let acc = 0;
    const segs = workflowData.map((d) => {
      const frac = total ? d.value / total : 0;
      const seg = { ...d, frac, dash: frac * C, offset: -acc * C };
      acc += frac;
      return seg;
    });
    return { total, R, C, segs };
  }, [workflowData, enriched.length]);

  /* Projects by Ward: for each ward w in 1..totalWards (from
     master_settings via globalData.totalWards — never hard-coded), count
     every project where extractWardNumber(ward_location) === w. The
     dataset is the same one the Workflow Status card uses — all projects
     matching the active Fiscal Year filter (effFY) — so the card total
     always agrees with the Recent Projects table. extractWardNumber
     normalizes Nepali Devanagari digits (१–७) and English digits (1–7)
     alike, so `वडा नं. १ (Ward No. 1)` counts under Ward 1. Projects with
     no valid ward number fall into the single Unassigned row below. */
  const wardData = useMemo(() => {
    const totalWards = normalizeTotalWards(globalData.totalWards);
    const counts = new Array<number>(totalWards + 1).fill(0);
    let unassignedCount = 0;
    enrichedAll.forEach(({ project }) => {
      if (effFY !== "all" && project.fiscalYear !== effFY) return;
      const w = extractWardNumber(project.wardLocation, totalWards);
      if (w === null) unassignedCount += 1;
      else counts[w] += 1;
    });
    const rows: { ward: string; wardNumber: number | null; count: number }[] = [];
    for (let w = 1; w <= totalWards; w++) {
      rows.push({ ward: wardOptionValue(w), wardNumber: w, count: counts[w] });
    }
    /* Single Unassigned row at the bottom — only when such projects exist. */
    if (unassignedCount > 0) {
      rows.push({ ward: UNASSIGNED_WARD_VALUE, wardNumber: null, count: unassignedCount });
    }
    return rows;
  }, [enrichedAll, globalData.totalWards, effFY]);

  const maxWardCount = Math.max(1, ...wardData.map((w) => w.count));

  const recent = useMemo(
    () => [...enriched].sort((a, b) => b.ts - a.ts).slice(0, 12),
    [enriched],
  );

  const tiles = [
    {
      icon: Layers,
      color: CYAN,
      bg: "rgba(34,211,238,.12)",
      label: L("कुल योजनाहरू", "Total Projects"),
      value: `${enriched.length}`,
      sub: `${draftCount} ${L("मस्यौदा", "Draft")} · ${enriched.length - draftCount} ${L("प्रगतिमा", "in progress")}`,
    },
    {
      icon: IndianRupee,
      color: EMERALD,
      bg: "rgba(16,185,129,.12)",
      label: L("कुल विनियोजित बजेट", "Total Allocated Budget"),
      value: `रु. ${shortMoney(totals.budget)}`,
      full: `रु. ${money(totals.budget)}`,
      sub: L("सबै योजनाको बजेट जम्मा", "Sum of allocated budgets"),
    },
    {
      icon: Scale,
      color: VIOLET,
      bg: "rgba(167,139,250,.12)",
      label: L("कुल अनुमानित लागत", "Total Estimated Cost"),
      value: `रु. ${shortMoney(totals.estimate)}`,
      full: `रु. ${money(totals.estimate)}`,
      sub: `${totals.within} ${L("बजेटभित्र", "within budget")} · ${totals.over} ${L("बजेटमाथि", "over budget")}`,
    },
    {
      icon: BadgeCheck,
      color: EMERALD,
      bg: "rgba(16,185,129,.12)",
      label: L("CAO द्वारा स्वीकृत", "Approved by CAO"),
      value: `${approvedCount}`,
      sub: `${approvedPct}% ${L("योजनाहरू", "of projects")}`,
    },
    {
      icon: Clock3,
      color: AMBER,
      bg: "rgba(245,158,11,.12)",
      label: L("कार्यप्रवाहमा", "In Workflow"),
      value: `${inWorkflow}`,
      sub: L("पेश / जाँच चरणमा", "Submitted / Checked stages"),
    },
    {
      icon: FileEdit,
      color: SLATE,
      bg: "rgba(148,163,184,.12)",
      label: L("उपभोक्ता समिति / ठेक्का", "User Committee / Contract"),
      value: `${totals.uc} / ${totals.contract}`,
      sub: L("कार्यान्वयन विधि विभाजन", "Execution-mode split"),
    },
    {
      icon: IndianRupee,
      color: CYAN,
      bg: "rgba(34,211,238,.12)",
      label: L("हालसम्मको भुक्तानी", "Total Paid (Net)"),
      value: `रु. ${shortMoney(totals.paid)}`,
      full: `रु. ${money(totals.paid)}`,
      sub: L("खुद भुक्तानी जम्मा", "Net paid across projects"),
    },
  ];

  const hasFilter = effSearch.trim() !== "" || effFY !== "all" || effWard !== "all" || modeFilter !== "all";
  const clearFilters = () => {
    effSetSearch("");
    setFiscalYear?.("all");
    setWardFilter?.("all");
    setModeFilter("all");
  };

  /** Only the creator may delete, never on an "Approved by CAO" project, and never for the cao role. */
  const canDelete = (p: ProjectRecord): boolean => {
    if (!currentUserId) return false;
    if (currentUserId !== p.createdBy) return false;
    if (p.workflowStatus === "Approved by CAO") return false;
    if (userRole === "cao") return false;
    return true;
  };

  const handleDelete = async (p: ProjectRecord) => {
    if (!onDeleteProject) return;
    const confirmed = window.confirm(
      ne
        ? "यो योजना स्थायी रूपमा मेटिनेछ। के तपाईं निश्चित हुनुहुन्छ?"
        : "This project will be permanently deleted. Are you sure?",
    );
    if (!confirmed) return;
    const ok = await onDeleteProject(p.id);
    if (ok) onNotify?.(ne ? `योजना हटाइयो: ${p.projectName}` : `Project deleted: ${p.projectName}`);
  };

  const handleDuplicate = (p: ProjectRecord) => {
    onDuplicateProject?.(p);
    onNotify?.(ne ? `योजना प्रतिलिपि भयो: ${p.projectName}` : `Project duplicated: ${p.projectName}`);
  };

  /** Download one project's complete state as a shareable .json file. */
  const handleShareProject = (p: ProjectRecord) => {
    downloadJson(buildSingleProjectFile(p, globalData), singleProjectFileName(p));
    onNotify?.(ne ? `साझा फाइल डाउनलोड भयो: ${p.projectName}` : `Project file downloaded: ${p.projectName}`);
  };

  /** Export the (filtered) portfolio summary as an .xlsx workbook. */
  const exportPortfolio = () => {
    const wb = XLSX.utils.book_new();
    const header = [
      L("क्र.सं.", "S.N."),
      L("योजना कोड", "Project Code"),
      L("योजनाको नाम", "Project Name"),
      L("वडा नं.", "Ward No."),
      L("आर्थिक वर्ष", "Fiscal Year"),
      L("कार्यान्वयन विधि", "Execution Mode"),
      L("विनियोजित बजेट (रु.)", "Allocated Budget (NRs.)"),
      L("लागत अनुमान / सम्झौता रकम (रु.)", "Estimated / Contract Amount (NRs.)"),
      L("हालसम्मको भुक्तानी (रु.)", "Total Billed / Paid (NRs.)"),
      L("भुक्तानी प्रगति %", "Financial Progress %"),
      L("बाँकी बजेट (रु.)", "Balance (NRs.)"),
      L("अवस्था", "Status"),
    ];
    const rows: (string | number)[][] = [header];
    let totBudget = 0;
    let totContract = 0;
    let totPaid = 0;
    enriched.forEach(({ project: p, fin }, i) => {
      const contractRef = safeNumber(fin.contractGrand) > 0 ? safeNumber(fin.contractGrand) : safeNumber(fin.estimateGrand);
      totBudget += safeNumber(p.allocatedBudget);
      totContract += contractRef;
      totPaid += safeNumber(fin.netPaid);
      rows.push([
        i + 1,
        formatDisplayProjectCode(p),
        p.projectName || "",
        formatWardLabel(p.wardLocation, globalData.totalWards, language),
        p.fiscalYear || "",
        (EXECUTION_MODE_LABELS[p.workspaceState.executionMode] || EXECUTION_MODE_LABELS.contract).en,
        safeNumber(p.allocatedBudget),
        contractRef,
        safeNumber(fin.netPaid),
        Number(safeNumber(fin.financialProgressPct).toFixed(2)),
        safeNumber(p.allocatedBudget) - contractRef,
        p.status || "",
      ]);
    });
    rows.push(["", "", L("जम्मा", "Total"), "", "", "", totBudget, totContract, totPaid, "", totBudget - totContract, ""]);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [
      { wch: 12 }, { wch: 18 }, { wch: 52 }, { wch: 28 }, { wch: 12 }, { wch: 22 },
      { wch: 22 }, { wch: 24 }, { wch: 22 }, { wch: 18 }, { wch: 20 }, { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Project Portfolio");
    XLSX.writeFile(wb, `${municipalitySlug(normalizeMunicipality(globalData.municipality))}-project-portfolio.xlsx`);
    onNotify?.(ne ? `पोर्टफोलियो एक्सेल डाउनलोड भयो (${enriched.length} योजनाहरू)` : `Portfolio exported (${enriched.length} projects)`);
  };

  return (
    <div className="ec-fade" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Heading */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--ec-cyan)" }}>
            {L("कार्यकारी कन्सोल · समग्र ड्यासबोर्ड", "Executive Console · Overall Dashboard")}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white" style={{ margin: "4px 0 0", color: "var(--ec-text)" }}>
            {L("समग्र अवलोकन", "Overall Overview")}
          </h1>
          <p className="text-sm font-normal text-slate-500 mt-0.5" style={{ margin: "4px 0 0", color: "var(--ec-muted)" }}>
            {L(
              "सबै योजनाको वास्तविक तथ्याङ्क — योजना खोल्न तालिका वा साइडबारबाट छान्नुहोस्।",
              "Live aggregates across every project — open a project from the table or the sidebar.",
            )}
          </p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {onAddProject && (
            <button type="button" onClick={onAddProject} className="btn btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <FolderOpen size={15} /> {L("नयाँ योजना थप्नुहोस्", "Add New Project")}
            </button>
          )}
          {onImportProjects && baseState && (
            <button type="button" onClick={() => importInputRef.current?.click()} className="btn btn-outline" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Upload size={15} /> {L("Excel बाट अपलोड", "Upload from Excel")}
            </button>
          )}
          <button type="button" onClick={exportPortfolio} disabled={!enriched.length} className="btn btn-outline" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <FileDown size={15} /> {L("Excel निर्यात", "Export Excel")}
          </button>
          <button type="button" onClick={() => downloadSampleTemplate(normalizeMunicipality(globalData.municipality))} className="btn btn-outline" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <Download size={15} /> {L("नमूना ढाँचा", "Sample Template")}
          </button>
          {onDownloadBackup && (
            <button type="button" onClick={onDownloadBackup} className="btn btn-outline" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <DatabaseBackup size={15} /> {L("ब्याकअप (.json)", "Backup (.json)")}
            </button>
          )}
          {onRestoreClick && (
            <button type="button" onClick={onRestoreClick} className="btn btn-outline" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <DatabaseZap size={15} /> {L("पुनर्स्थापना (.json)", "Restore (.json)")}
            </button>
          )}
        </div>
      </div>
      {onImportProjects && baseState && (
        <ProjectExcelImport
          baseState={baseState}
          precision={precision}
          language={language}
          onImportProjects={onImportProjects}
          onNotify={(m) => onNotify?.(m)}
          currentUserId={currentUserId}
          triggerRef={importInputRef}
        />
      )}

      {/* Scrollable region: KPI tiles + ward bars + mode split stay
          visible/scrollable while a freeze overlay is open. */}
      <div className="ec-scroll-region" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* KPI row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        {tiles.map((t) => (
          <div key={t.label} className="ec-kpi">
            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <span className="ec-kpi-icon" style={{ background: t.bg, color: t.color }}>
                <t.icon size={17} />
              </span>
              <span className="ec-kpi-label">{t.label}</span>
            </div>
            <div className="ec-kpi-value ec-num" style={{ marginTop: 10 }} title={"full" in t ? (t as { full?: string }).full : t.value}>
              {t.value}
            </div>
            <div className="ec-kpi-sub">{t.sub}</div>
          </div>
        ))}
      </div>

      {/* Row 2: Ward bars / Donut / Mode split */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 14 }}>
        {/* Projects by Ward — same dataset as the Workflow Status card */}
        <section className="ec-panel" aria-label={L("वडा अनुसार योजनाहरू", "Projects by Ward")}>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100" style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, color: "var(--ec-text)" }}>
            <MapPin size={16} style={{ color: "var(--ec-cyan)" }} /> {L("वडा अनुसार योजनाहरू", "Projects by Ward")}
          </h3>
          <p className="text-xs font-medium text-slate-500" style={{ margin: "3px 0 10px", color: "var(--ec-muted)" }}>
            {L("वडा थिच्नुहोस् — सूची र साइडबार फिल्टर हुन्छ।", "Click a ward to filter the project list.")}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, maxHeight: 320, overflowY: "auto" }}>
            {wardData.map((w) => {
              const active = effWardNumber !== "all" && effWardNumber === w.wardNumber;
              const countLabel = ne
                ? `${toDevanagari(w.count)} ${w.count === 1 ? "योजना" : "योजनाहरू"}`
                : `${w.count} ${w.count === 1 ? "Project" : "Projects"}`;
              return (
                <button
                  key={w.ward}
                  type="button"
                  className={`ec-ward-row ${active ? "active" : ""}`}
                  onClick={() => setWardFilter?.(active ? "all" : w.ward)}
                  title={`${formatWardLabel(w.ward, globalData.totalWards, language)} — ${countLabel}`}
                >
                  <span style={{ width: 150, fontSize: 12, fontWeight: 600, color: "var(--ec-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {formatWardLabel(w.ward, globalData.totalWards, language)}
                  </span>
                  <span className="ec-ward-bar">
                    <span className="ec-ward-fill" style={{ display: "block", width: `${Math.round((w.count / maxWardCount) * 100)}%` }} />
                  </span>
                  <span className="ec-num" style={{ fontSize: 12, color: "var(--ec-muted)", whiteSpace: "nowrap" }}>
                    {countLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Workflow donut */}
        <section className="ec-panel" aria-label={L("कार्यप्रवाह अवस्था", "Workflow Status")}>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100" style={{ margin: 0, color: "var(--ec-text)" }}>{L("कार्यप्रवाह अवस्था", "Workflow Status")}</h3>
          <p className="text-xs font-medium text-slate-500" style={{ margin: "3px 0 6px", color: "var(--ec-muted)" }}>
            {L("कतिवटा योजना कुन चरणमा छन्", "How many projects sit in each stage")}
          </p>
          {donut.total > 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <svg width="168" height="168" viewBox="0 0 168 168" role="img" aria-label={`${donut.total} projects`}>
                <circle cx="84" cy="84" r={donut.R} fill="none" stroke="rgba(148,163,184,.18)" strokeWidth="20" />
                {donut.segs.map((s) => (
                  <circle
                    key={s.name}
                    cx="84"
                    cy="84"
                    r={donut.R}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="20"
                    strokeDasharray={`${Math.max(0, s.dash - 2)} ${donut.C}`}
                    strokeDashoffset={s.offset}
                    transform="rotate(-90 84 84)"
                  >
                    <title>{`${s.name}: ${s.value} (${Math.round(s.frac * 100)}%)`}</title>
                  </circle>
                ))}
                <text x="84" y="80" textAnchor="middle" style={{ fill: "var(--ec-text)", fontSize: 24, fontWeight: 700 }}>
                  {donut.total}
                </text>
                <text x="84" y="100" textAnchor="middle" style={{ fill: "var(--ec-muted)", fontSize: 12 }}>
                  {L("योजनाहरू", "projects")}
                </text>
              </svg>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 7, fontSize: 12 }}>
                {WORKFLOW_STATUSES.map((st) => {
                  const v = enriched.filter((e) => e.workflowStatus === st).length;
                  return (
                    <li key={st} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: WORKFLOW_COLORS[st], flexShrink: 0 }} />
                      <span style={{ color: "var(--ec-body)" }}>{workflowStatusLabel(st, language)}</span>
                      <b className="ec-num" style={{ color: "var(--ec-text)", marginLeft: "auto", paddingLeft: 10 }}>
                        {v}
                      </b>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p style={{ padding: "28px 0", textAlign: "center", fontSize: 14, color: "var(--ec-muted)" }}>
              {L("अहिलेसम्म कुनै योजना छैन।", "No projects yet.")}
            </p>
          )}
        </section>

        {/* Execution mode split */}
        <section className="ec-panel" aria-label={L("कार्यान्वयन विधि", "Execution Mode")}>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100" style={{ margin: 0, color: "var(--ec-text)" }}>{L("कार्यान्वयन विधि", "Execution Mode Split")}</h3>
          <p className="text-xs font-medium text-slate-500" style={{ margin: "3px 0 12px", color: "var(--ec-muted)" }}>
            {L("उपभोक्ता समिति बनाम ठेक्का", "User Committee vs Contract")}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="ec-mode-tile">
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 700, color: "var(--ec-text)" }}>
                <Users size={15} style={{ color: EMERALD }} /> {L("उपभोक्ता समिति", "User Committee")}
                <span className="ec-num" style={{ marginLeft: "auto", color: "var(--ec-muted)", fontWeight: 600 }}>
                  {totals.uc} · रु. {shortMoney(totals.ucAmt)}
                </span>
              </div>
              <div className="text-xs font-medium text-slate-500" style={{ color: "var(--ec-muted)", marginTop: 3 }}>
                {L("ओभरहेड ०% · छनौट VAT · जनसहभागिता", "0% overhead · Selective VAT · Public contribution")}
              </div>
            </div>
            <div className="ec-mode-tile">
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 700, color: "var(--ec-text)" }}>
                <FileSignature size={15} style={{ color: VIOLET }} /> {L("ठेक्का", "Contract")}
                <span className="ec-num" style={{ marginLeft: "auto", color: "var(--ec-muted)", fontWeight: 600 }}>
                  {totals.contract} · रु. {shortMoney(totals.contractAmt)}
                </span>
              </div>
              <div className="text-xs font-medium text-slate-500" style={{ color: "var(--ec-muted)", marginTop: 3 }}>
                {L("ओभरहेड १५% · पूर्ण VAT · धरौटी ५% · TDS १.५%", "15% overhead · Full VAT · 5% retention · 1.5% TDS")}
              </div>
            </div>
            <div className="ec-mode-bar" role="img" aria-label={`${totals.uc} user committee, ${totals.contract} contract`}>
              <span style={{ width: `${enriched.length ? (totals.uc / enriched.length) * 100 : 0}%`, background: EMERALD }} title={`User Committee: ${totals.uc}`} />
              <span style={{ width: `${enriched.length ? (totals.contract / enriched.length) * 100 : 0}%`, background: VIOLET }} title={`Contract: ${totals.contract}`} />
            </div>
            <div style={{ fontSize: 12, color: "var(--ec-muted)" }}>
              {L("कुल अनुमानित", "Total estimated")} <b className="ec-num" style={{ color: "var(--ec-text)" }}>रु. {money(totals.estimate)}</b>
            </div>
          </div>
        </section>
      </div>
      </div>

      {/* Row 3: Recent projects table */}
      <section className="ec-panel" aria-label={L("हालका योजनाहरू", "Recent Projects")}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100" style={{ margin: 0, marginRight: "auto", color: "var(--ec-text)" }}>
            {L("हालका योजनाहरू", "Recent Projects")}
            <span className="text-xs font-medium text-slate-500" style={{ color: "var(--ec-muted)", marginLeft: 8 }}>
              {enriched.length} / {safeProjects.length}
            </span>
          </h3>
          <label className="ec-search">
            <Search size={15} />
            <input
              value={effSearch}
              onChange={(e) => effSetSearch(e.target.value)}
              placeholder={L("योजना खोज्नुहोस्...", "Search projects...")}
              aria-label={L("योजना खोज्नुहोस्...", "Search projects...")}
            />
            {effSearch && (
              <button type="button" onClick={() => effSetSearch("")} aria-label={L("खोज हटाउनुहोस्", "Clear search")} style={{ background: "none", border: 0, color: "var(--ec-muted)", cursor: "pointer", display: "inline-flex" }}>
                <X size={14} />
              </button>
            )}
          </label>
          {setFiscalYear && (
            <select className="ec-select" value={effFY} onChange={(e) => setFiscalYear(e.target.value)} aria-label={L("आर्थिक वर्ष", "Fiscal Year")}>
              <option value="all">{L("सबै आ.व.", "All F/Y")}</option>
              {fiscalYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
          {setWardFilter && (
            <select className="ec-select" value={effWard} onChange={(e) => setWardFilter(e.target.value)} aria-label={L("वडा", "Ward")}>
              <option value="all">{L("सबै वडा", "All Wards")}</option>
              {wardOptions.map((w) => (
                <option key={w} value={w}>
                  {formatWardLabel(w, globalData.totalWards, language)}
                </option>
              ))}
            </select>
          )}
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
          {hasFilter && (
            <button type="button" onClick={clearFilters} className="btn btn-outline" style={{ height: 40 }}>
              {L("फिल्टर हटाउनुहोस्", "Clear filters")}
            </button>
          )}
        </div>

        {recent.length ? (
          <div className="ec-table-wrap">
            <table className="ec-table">
              <thead>
                <tr>
                  <th>{L("कोड", "Code")}</th>
                  <th>{L("योजनाको नाम", "Project Name")}</th>
                  <th>{L("वडा", "Ward")}</th>
                  <th>{L("आ.व.", "F/Y")}</th>
                  <th style={{ textAlign: "right" }}>{L("बजेट (रु.)", "Budget")}</th>
                  <th style={{ textAlign: "right" }}>{L("अनुमान (रु.)", "Estimated")}</th>
                  <th>{L("विधि", "Mode")}</th>
                  <th>{L("अवस्था", "Status")}</th>
                  <th>{L("कार्य", "Action")}</th>
                </tr>
              </thead>
              <tbody>
                {recent.map(({ project, fin, workflowStatus, mode }) => {
                  const est = safeNumber(fin.contractGrand) > 0 ? safeNumber(fin.contractGrand) : safeNumber(fin.estimateGrand);
                  return (
                    <tr key={project.id} onClick={() => onOpenProject(project.id)} title={L("यो योजना खोल्नुहोस्", "Open this project")}>
                      <td className="ec-num" style={{ fontFamily: "ui-monospace,monospace", fontSize: 12, color: "var(--ec-cyan)" }}>
                        {formatDisplayProjectCode(project) || "—"}
                      </td>
                      <td className="text-sm font-semibold text-slate-800 dark:text-slate-100" style={{ color: "var(--ec-text)", maxWidth: 280 }} title={project.projectName || undefined}>
                        <span style={{ display: "block", overflowWrap: "anywhere" }}>
                          {project.projectName || L("शीर्षकविहीन योजना", "Untitled Project")}
                        </span>
                      </td>
                      <td className="text-sm font-normal text-slate-800 dark:text-slate-200" style={{ color: "var(--ec-body)", maxWidth: 170 }}>
                        <span style={{ display: "block", overflowWrap: "anywhere" }}>{formatWardLabel(project.wardLocation, globalData.totalWards, language)}</span>
                      </td>
                      <td className="ec-num">{project.fiscalYear || "—"}</td>
                      <td className="ec-num" style={{ textAlign: "right", fontWeight: 600, color: "var(--ec-text)" }}>
                        रु. {money(project.allocatedBudget)}
                      </td>
                      <td className="ec-num" style={{ textAlign: "right" }}>
                        रु. {money(est)}
                      </td>
                      <td>
                        <span className={`ec-pill ${executionModeConfig(mode).isUserCommittee ? "ec-pill-uc" : "ec-pill-contract"}`}>
                          {executionModeConfig(mode).isUserCommittee ? L("उपभोक्ता समिति", "User Committee") : L("ठेक्का", "Contract")}
                        </span>
                      </td>
                      <td>
                        <span className={workflowBadgeClass(workflowStatus)}>{workflowStatusLabel(workflowStatus, language)}</span>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "nowrap" }}>
                          <button
                            type="button"
                            className="ec-open-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenProject(project.id);
                            }}
                          >
                            {L("खोल्नुहोस्", "Open")} <ArrowRight size={13} />
                          </button>
                          {onDuplicateProject && (
                            <button
                              type="button"
                              className="icon-btn"
                              title={L("प्रतिलिपि बनाउनुहोस्", "Duplicate project")}
                              aria-label={`${L("प्रतिलिपि", "Duplicate")} ${project.projectName}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicate(project);
                              }}
                            >
                              <Copy size={15} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            title={L("साझा फाइल (.json) डाउनलोड", "Share / Export File (.json)")}
                            aria-label={`${L("साझा", "Share")} ${project.projectName}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleShareProject(project);
                            }}
                          >
                            <Share2 size={15} />
                          </button>
                          {onDeleteProject && canDelete(project) && (
                            <button
                              type="button"
                              className="icon-btn delete"
                              title={L("योजना मेटाउनुहोस्", "Delete project")}
                              aria-label={`${L("मेटाउनुहोस्", "Delete")} ${project.projectName}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDelete(project);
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
                  <FolderOpen size={15} /> {L("नयाँ योजना थप्नुहोस्", "Add New Project")}
                </button>
              )
            )}
          </div>
        )}
      </section>

    </div>
  );
}
