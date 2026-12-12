import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Clock3,
  FileEdit,
  FolderOpen,
  IndianRupee,
  Layers,
  MapPin,
  Scale,
  Search,
  Users,
  FileSignature,
  ArrowRight,
  X,
} from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/lib/format";
import {
  buildWardOptions,
  computeProjectFinancials,
  normalizeProjectRecord,
  normalizeTotalWards,
  workflowStatusOf,
  type GlobalData,
  type ProjectRecord,
} from "@/lib/projects";
import { WORKFLOW_STATUSES, workflowBadgeClass, type WorkflowStatus } from "@/lib/auth";
import type { Language } from "@/lib/translations";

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
  precision,
  language = "ne",
  onOpenProject,
  onAddProject,
  search,
  setSearch,
  fiscalYear,
  setFiscalYear,
  wardFilter,
  setWardFilter,
}: {
  projects: ProjectRecord[];
  globalData: GlobalData;
  precision: Precision;
  language?: Language;
  onOpenProject: (id: string) => void;
  onAddProject?: () => void;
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
      safeProjects.map((p) => ({
        project: p,
        fin: computeProjectFinancials(globalData, p.workspaceState, safeNumber(p.allocatedBudget)),
        workflowStatus: workflowStatusOf(p.workspaceState),
        mode: p.workspaceState.executionMode === "user_committee" ? ("user_committee" as const) : ("contract" as const),
        ts: (() => {
          const ev = p.workspaceState.workflow?.events ?? [];
          return ev.length ? parseEventDate(ev[ev.length - 1]?.date) : 0;
        })(),
      })),
    [safeProjects, globalData],
  );

  const fiscalYears = useMemo(
    () => Array.from(new Set(safeProjects.map((p) => p.fiscalYear).filter(Boolean))).sort(),
    [safeProjects],
  );
  const wardOptions = useMemo(() => {
    const standard = buildWardOptions(normalizeTotalWards(globalData.totalWards));
    const legacy = Array.from(new Set(safeProjects.map((p) => p.wardLocation).filter(Boolean)))
      .filter((w) => !standard.includes(w))
      .sort();
    return [...standard, ...legacy];
  }, [globalData.totalWards, safeProjects]);

  const enriched = useMemo(() => {
    const q = effSearch.trim().toLowerCase();
    return enrichedAll.filter((e) => {
      const p = e.project;
      const okQ =
        !q ||
        String(p.projectName ?? "").toLowerCase().includes(q) ||
        String(p.projectCode ?? "").toLowerCase().includes(q) ||
        String(p.wardLocation ?? "").toLowerCase().includes(q);
      const okFY = effFY === "all" || p.fiscalYear === effFY;
      const okWard = effWard === "all" || p.wardLocation === effWard;
      return okQ && okFY && okWard;
    });
  }, [enrichedAll, effSearch, effFY, effWard]);

  const totals = useMemo(() => {
    let budget = 0;
    let estimate = 0;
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
      if (safeNumber(project.allocatedBudget) > 0) {
        if (est <= safeNumber(project.allocatedBudget)) within += 1;
        else over += 1;
      }
      if (mode === "user_committee") {
        uc += 1;
        ucAmt += est;
      } else {
        contract += 1;
        contractAmt += est;
      }
    });
    return { budget, estimate, within, over, uc, contract, ucAmt, contractAmt };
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

  const wardData = useMemo(() => {
    const map = new Map<string, { ward: string; count: number; budget: number; estimate: number }>();
    enrichedAll.forEach(({ project, fin }) => {
      const ward = project.wardLocation?.trim() || (ne ? "वडा उल्लेख नभएको" : "Ward not specified");
      const row = map.get(ward) ?? { ward, count: 0, budget: 0, estimate: 0 };
      row.count += 1;
      row.budget += safeNumber(project.allocatedBudget);
      row.estimate += safeNumber(fin.contractGrand) > 0 ? safeNumber(fin.contractGrand) : safeNumber(fin.estimateGrand);
      map.set(ward, row);
    });
    /* Always show every configured ward (totalWards) even at zero */
    buildWardOptions(normalizeTotalWards(globalData.totalWards)).forEach((w) => {
      if (!map.has(w)) map.set(w, { ward: w, count: 0, budget: 0, estimate: 0 });
    });
    return Array.from(map.values()).sort((a, b) => b.budget - a.budget || b.count - a.count);
  }, [enrichedAll, globalData.totalWards, ne]);

  const maxWardBudget = Math.max(1, ...wardData.map((w) => w.budget));

  const recent = useMemo(
    () => [...enriched].sort((a, b) => b.ts - a.ts).slice(0, 12),
    [enriched],
  );

  const tiles = [
    {
      icon: Layers,
      color: CYAN,
      bg: "rgba(34,211,238,.12)",
      label: L("कुल आयोजना", "Total Projects"),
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
      sub: L("सबै आयोजनाको बजेट जम्मा", "Sum of allocated budgets"),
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
      sub: `${approvedPct}% ${L("आयोजनाहरू", "of projects")}`,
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
  ];

  const hasFilter = effSearch.trim() !== "" || effFY !== "all" || effWard !== "all";
  const clearFilters = () => {
    effSetSearch("");
    setFiscalYear?.("all");
    setWardFilter?.("all");
  };

  return (
    <div className="ec-fade" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Heading */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--ec-cyan)" }}>
            {L("Executive Console · समग्र ड्यासबोर्ड", "Executive Console · Overall Dashboard")}
          </div>
          <h1 style={{ margin: "4px 0 0", fontSize: 26, fontWeight: 700, letterSpacing: "-.02em", color: "var(--ec-text)" }}>
            {L("समग्र अवलोकन", "Overall Overview")}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--ec-muted)" }}>
            {L(
              "सबै आयोजनाको वास्तविक तथ्याङ्क — आयोजना खोल्न तालिका वा साइडबारबाट छान्नुहोस्।",
              "Live aggregates across every project — open a project from the table or the sidebar.",
            )}
          </p>
        </div>
        {onAddProject && (
          <button type="button" onClick={onAddProject} className="btn btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <FolderOpen size={15} /> {L("नयाँ आयोजना थप्नुहोस्", "Add Project")}
          </button>
        )}
      </div>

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
        {/* Budget by Ward */}
        <section className="ec-panel" aria-label={L("वडा अनुसार बजेट", "Budget by Ward")}>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
            <MapPin size={16} style={{ color: "var(--ec-cyan)" }} /> {L("वडा अनुसार बजेट", "Budget by Ward")}
          </h3>
          <p style={{ margin: "3px 0 10px", fontSize: 12, color: "var(--ec-muted)" }}>
            {L("वडा थिच्नुहोस् — सूची र साइडबार फिल्टर हुन्छ।", "Click a ward to filter the list and sidebar.")}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, maxHeight: 320, overflowY: "auto" }}>
            {wardData.map((w) => {
              const active = effWard === w.ward;
              return (
                <button
                  key={w.ward}
                  type="button"
                  className={`ec-ward-row ${active ? "active" : ""}`}
                  onClick={() => setWardFilter?.(active ? "all" : w.ward)}
                  title={`${w.ward} — रु. ${money(w.budget)} · ${w.count} ${L("आयोजना", "projects")}`}
                >
                  <span style={{ width: 150, fontSize: 12, fontWeight: 600, color: "var(--ec-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {w.ward}
                  </span>
                  <span className="ec-ward-bar">
                    <span className="ec-ward-fill" style={{ display: "block", width: `${Math.round((w.budget / maxWardBudget) * 100)}%` }} />
                  </span>
                  <span className="ec-num" style={{ fontSize: 12, color: "var(--ec-muted)", whiteSpace: "nowrap" }}>
                    रु. {shortMoney(w.budget)} · {w.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Workflow donut */}
        <section className="ec-panel" aria-label={L("कार्यप्रवाह अवस्था", "Workflow Status")}>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{L("कार्यप्रवाह अवस्था", "Workflow Status")}</h3>
          <p style={{ margin: "3px 0 6px", fontSize: 12, color: "var(--ec-muted)" }}>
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
                <text x="84" y="80" textAnchor="middle" style={{ fill: "var(--ec-text)", fontSize: 26, fontWeight: 700 }}>
                  {donut.total}
                </text>
                <text x="84" y="100" textAnchor="middle" style={{ fill: "var(--ec-muted)", fontSize: 11 }}>
                  {L("आयोजनाहरू", "projects")}
                </text>
              </svg>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 7, fontSize: 12.5 }}>
                {WORKFLOW_STATUSES.map((st) => {
                  const v = enriched.filter((e) => e.workflowStatus === st).length;
                  return (
                    <li key={st} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: WORKFLOW_COLORS[st], flexShrink: 0 }} />
                      <span style={{ color: "var(--ec-body)" }}>{st}</span>
                      <b className="ec-num" style={{ color: "var(--ec-text)", marginLeft: "auto", paddingLeft: 10 }}>
                        {v}
                      </b>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: "var(--ec-muted)" }}>
              {L("अहिलेसम्म कुनै आयोजना छैन।", "No projects yet.")}
            </p>
          )}
        </section>

        {/* Execution mode split */}
        <section className="ec-panel" aria-label={L("कार्यान्वयन विधि", "Execution Mode")}>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{L("कार्यान्वयन विधि", "Execution Mode Split")}</h3>
          <p style={{ margin: "3px 0 12px", fontSize: 12, color: "var(--ec-muted)" }}>
            {L("उपभोक्ता समिति बनाम ठेक्का", "User Committee vs Contract")}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="ec-mode-tile">
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: "var(--ec-text)" }}>
                <Users size={15} style={{ color: EMERALD }} /> {L("उपभोक्ता समिति", "User Committee")}
                <span className="ec-num" style={{ marginLeft: "auto", color: "var(--ec-muted)", fontWeight: 600 }}>
                  {totals.uc} · रु. {shortMoney(totals.ucAmt)}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: "var(--ec-muted)", marginTop: 3 }}>
                {L("ओभरहेड ०% · छनौट VAT · जनसहभागिता", "0% overhead · Selective VAT · Public contribution")}
              </div>
            </div>
            <div className="ec-mode-tile">
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: "var(--ec-text)" }}>
                <FileSignature size={15} style={{ color: VIOLET }} /> {L("ठेक्का", "Contract")}
                <span className="ec-num" style={{ marginLeft: "auto", color: "var(--ec-muted)", fontWeight: 600 }}>
                  {totals.contract} · रु. {shortMoney(totals.contractAmt)}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: "var(--ec-muted)", marginTop: 3 }}>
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

      {/* Row 3: Recent projects table */}
      <section className="ec-panel" aria-label={L("हालका आयोजनाहरू", "Recent Projects")}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, marginRight: "auto" }}>
            {L("हालका आयोजनाहरू", "Recent Projects")}
            <span style={{ fontSize: 12, color: "var(--ec-muted)", fontWeight: 500, marginLeft: 8 }}>
              {enriched.length} / {safeProjects.length}
            </span>
          </h3>
          <label className="ec-search">
            <Search size={15} />
            <input
              value={effSearch}
              onChange={(e) => effSetSearch(e.target.value)}
              placeholder={L("आयोजना खोज्नुहोस्…", "Search projects…")}
              aria-label={L("आयोजना खोज्नुहोस्", "Search projects")}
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
                  {w}
                </option>
              ))}
            </select>
          )}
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
                  <th>{L("आयोजनाको नाम", "Project Name")}</th>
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
                    <tr key={project.id} onClick={() => onOpenProject(project.id)} title={L("यो आयोजना खोल्नुहोस्", "Open this project")}>
                      <td className="ec-num" style={{ fontFamily: "ui-monospace,monospace", fontSize: 12, color: "var(--ec-cyan)" }}>
                        {project.projectCode || "—"}
                      </td>
                      <td style={{ fontWeight: 600, color: "var(--ec-text)", maxWidth: 280 }}>
                        <span style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {project.projectName || L("शीर्षकविहीन आयोजना", "Untitled Project")}
                        </span>
                      </td>
                      <td style={{ maxWidth: 170 }}>
                        <span style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{project.wardLocation || "—"}</span>
                      </td>
                      <td className="ec-num">{project.fiscalYear || "—"}</td>
                      <td className="ec-num" style={{ textAlign: "right", fontWeight: 600, color: "var(--ec-text)" }}>
                        रु. {money(project.allocatedBudget)}
                      </td>
                      <td className="ec-num" style={{ textAlign: "right" }}>
                        रु. {money(est)}
                      </td>
                      <td>
                        <span className={`ec-pill ${mode === "user_committee" ? "ec-pill-uc" : "ec-pill-contract"}`}>
                          {mode === "user_committee" ? L("उपभोक्ता समिति", "User Committee") : L("ठेक्का", "Contract")}
                        </span>
                      </td>
                      <td>
                        <span className={workflowBadgeClass(workflowStatus)}>{workflowStatus}</span>
                      </td>
                      <td>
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
              {safeProjects.length ? L("मिल्ने आयोजना भेटिएन", "No projects match these filters") : L("अहिलेसम्म कुनै आयोजना छैन", "No projects yet")}
            </div>
            <p style={{ margin: "6px 0 12px", fontSize: 12.5 }}>
              {safeProjects.length
                ? L("खोज वा फिल्टर परिवर्तन गरेर पुनः प्रयास गर्नुहोस्।", "Try a different search or clear the filters.")
                : L("पहिलो आयोजना थप्नुहोस् — अनुमान कार्यक्षेत्र त्यहीँबाट खुल्छ।", "Add your first project — its estimation workspace opens from here.")}
            </p>
            {safeProjects.length ? (
              <button type="button" onClick={clearFilters} className="btn btn-outline">
                {L("फिल्टर हटाउनुहोस्", "Clear filters")}
              </button>
            ) : (
              onAddProject && (
                <button type="button" onClick={onAddProject} className="btn btn-primary">
                  <FolderOpen size={15} /> {L("नयाँ आयोजना थप्नुहोस्", "Add Project")}
                </button>
              )
            )}
          </div>
        )}
      </section>

      <footer className="ec-footer print:hidden">
        <b>Proudly Developed by Sudip</b> · Golanjor Rural Municipality • Executive Console
      </footer>
    </div>
  );
}
