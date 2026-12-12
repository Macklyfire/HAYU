import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BadgeCheck,
  Clock3,
  FileEdit,
  FolderOpen,
  IndianRupee,
  Layers,
  MapPin,
} from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/lib/format";
import {
  computeProjectFinancials,
  normalizeProjectRecord,
  workflowStatusOf,
  type GlobalData,
  type ProjectRecord,
} from "@/lib/projects";
import { WORKFLOW_STATUSES, workflowBadgeClass, type WorkflowStatus } from "@/lib/auth";
import type { Language } from "@/lib/translations";

/**
 * Overall (Global) Dashboard — the main landing screen after login.
 *
 * Aggregate widgets across ALL projects:
 *  - Summary tiles: total projects, total allocated budget (sum),
 *    ward-wise project counts, Draft/Approved counts.
 *  - Workflow status donut: how many projects sit in each stage.
 *  - Ward-wise bar chart + table.
 *  - Recent activities: most recently edited projects (derived from the
 *    latest workflow audit event date; projects without any event fall
 *    back to list order).
 *
 * Pure presentation over the existing portfolio data shape — no runtime
 * logic, auth, roles or master_settings merge behaviour is touched.
 */

const TEAL = "#176b63";
const TEAL_LIGHT = "#3aa08f";
const AMBER = "#d97706";
const RED = "#c0392b";
const SLATE = "#64748b";
const PIE_COLORS = [TEAL, TEAL_LIGHT, AMBER, RED, SLATE, "#0f766e", "#f59e0b", "#94a3b8"];

const WORKFLOW_COLORS: Record<WorkflowStatus, string> = {
  "Draft (Sub-Engineer)": SLATE,
  "Submitted to Engineer": AMBER,
  "Checked by Engineer (Sent to CAO)": TEAL_LIGHT,
  "Approved by CAO": TEAL,
};

/** Parse a DD/MM/YYYY workflow-event date into a sortable timestamp (0 when unparseable). */
const parseEventDate = (d?: string): number => {
  if (!d) return 0;
  const m = String(d).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
  const t = Date.parse(d);
  return Number.isFinite(t) ? t : 0;
};

export default function OverallDashboard({
  projects,
  globalData,
  precision,
  language = "ne",
  onOpenProject,
}: {
  projects: ProjectRecord[];
  globalData: GlobalData;
  precision: Precision;
  language?: Language;
  onOpenProject: (id: string) => void;
}) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(safeNumber(n), precision);

  const safeProjects = useMemo(
    () => (Array.isArray(projects) ? projects : []).map((p) => normalizeProjectRecord(p)),
    [projects],
  );

  const enriched = useMemo(
    () =>
      safeProjects.map((p) => ({
        project: p,
        fin: computeProjectFinancials(globalData, p.workspaceState, safeNumber(p.allocatedBudget)),
        workflowStatus: workflowStatusOf(p.workspaceState),
      })),
    [safeProjects, globalData],
  );

  const totals = useMemo(() => {
    let budget = 0;
    let contract = 0;
    let paid = 0;
    enriched.forEach(({ project, fin }) => {
      budget += safeNumber(project.allocatedBudget);
      contract += safeNumber(fin.contractGrand) > 0 ? safeNumber(fin.contractGrand) : safeNumber(fin.estimateGrand);
      paid += safeNumber(fin.netPaid);
    });
    return { budget, contract, paid };
  }, [enriched]);

  /* Workflow stage counts (all four stages always present for a stable legend). */
  const workflowData = useMemo(
    () =>
      WORKFLOW_STATUSES.map((status) => ({
        name: status,
        value: enriched.filter((e) => e.workflowStatus === status).length,
      })).filter((d) => d.value > 0),
    [enriched],
  );

  const draftCount = enriched.filter((e) => e.workflowStatus === "Draft (Sub-Engineer)").length;
  const approvedCount = enriched.filter((e) => e.workflowStatus === "Approved by CAO").length;

  /* Ward-wise project counts + budget. */
  const wardData = useMemo(() => {
    const map = new Map<string, { ward: string; count: number; budget: number }>();
    enriched.forEach(({ project }) => {
      const ward = project.wardLocation?.trim() || (ne ? "वडा उल्लेख नभएको" : "Ward not specified");
      const row = map.get(ward) ?? { ward, count: 0, budget: 0 };
      row.count += 1;
      row.budget += safeNumber(project.allocatedBudget);
      map.set(ward, row);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.ward.localeCompare(b.ward));
  }, [enriched, ne]);

  /* Recent activities: latest workflow event date desc; ties keep list order. */
  const recent = useMemo(() => {
    const withTs = enriched.map((e, idx) => {
      const events = e.project.workspaceState.workflow?.events ?? [];
      const last = events.length ? events[events.length - 1] : undefined;
      return { ...e, idx, ts: parseEventDate(last?.date), lastAction: last?.action };
    });
    return withTs
      .sort((a, b) => b.ts - a.ts || a.idx - b.idx)
      .slice(0, 8);
  }, [enriched]);

  const tooltipStyle = {
    background: "#fff",
    border: "1px solid #dbe4e0",
    borderRadius: 10,
    fontSize: 12,
    boxShadow: "0 8px 24px rgba(15,40,35,.12)",
  } as const;

  const tiles = [
    {
      icon: Layers,
      label: L("कुल आयोजना संख्या", "Total Projects"),
      value: `${safeProjects.length}`,
      sub: L("दर्ता भएका सबै आयोजनाहरू", "All registered projects"),
    },
    {
      icon: IndianRupee,
      label: L("कुल विनियोजित बजेट (रु.)", "Total Allocated Budget"),
      value: `रु. ${money(totals.budget)}`,
      sub: L("सबै आयोजनाको बजेट जम्मा", "Sum of all project budgets"),
    },
    {
      icon: FileEdit,
      label: L("मस्यौदा (Draft)", "Draft"),
      value: `${draftCount}`,
      sub: L("सब-इन्जिनियर तहमा रहेका", "At Sub-Engineer stage"),
    },
    {
      icon: BadgeCheck,
      label: L("स्वीकृत (Approved)", "Approved"),
      value: `${approvedCount}`,
      sub: L("CAO द्वारा स्वीकृत", "Approved by CAO"),
    },
    {
      icon: FolderOpen,
      label: L("कुल सम्झौता / अनुमान (रु.)", "Total Contract / Estimate"),
      value: `रु. ${money(totals.contract)}`,
      sub: L("ठेक्का BOQ अनुसार", "As per Contract BOQ"),
    },
    {
      icon: IndianRupee,
      label: L("हालसम्मको भुक्तानी (रु.)", "Paid So Far"),
      value: `रु. ${money(totals.paid)}`,
      sub: L("खुद भुक्तानी जम्मा", "Total net paid"),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Heading */}
      <div>
        <div className="text-[11px] font-bold uppercase tracking-widest text-teal-700">
          {L("समग्र ड्यासबोर्ड · सबै आयोजनाहरू", "Overall Dashboard · All Projects")}
        </div>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
          {L("समग्र अवलोकन", "Overall Overview")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {L(
            "सबै आयोजनाको समग्र तथ्याङ्क — कुनै आयोजना खोल्न बायाँ साइडबारबाट छान्नुहोस्।",
            "Aggregate statistics across all projects — pick a project from the left sidebar to open it.",
          )}
        </p>
      </div>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center gap-2 text-teal-700">
              <tile.icon size={16} />
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                {tile.label}
              </span>
            </div>
            <div className="mt-2 truncate text-lg font-extrabold text-slate-900" title={tile.value}>
              {tile.value}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">{tile.sub}</div>
          </div>
        ))}
      </div>

      {/* Workflow donut + Ward chart */}
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800">
            {L("कार्यप्रवाह अवस्था", "Workflow Status")}
          </h3>
          <p className="text-xs text-slate-400">
            {L("कतिवटा योजना कुन चरणमा छन्", "How many projects are in each stage")}
          </p>
          {workflowData.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={workflowData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  innerRadius={55}
                  paddingAngle={2}
                  label={({ name, percent }: { name?: string; percent?: number }) =>
                    `${name ?? ""} ${percent ? `${(safeNumber(percent) * 100).toFixed(1)}%` : ""}`
                  }
                >
                  {workflowData.map((d) => (
                    <Cell key={d.name} fill={WORKFLOW_COLORS[d.name as WorkflowStatus] ?? TEAL} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v} ${L("आयोजनाहरू", "projects")}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">
              {L("अहिलेसम्म कुनै आयोजना छैन।", "No projects yet.")}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800">
            {L("वडा-गत आयोजना संख्या", "Projects by Ward")}
          </h3>
          <p className="text-xs text-slate-400">
            {L("प्रत्येक वडामा कतिवटा आयोजना छन्", "Number of projects in each ward")}
          </p>
          {wardData.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={wardData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="ward" tick={{ fontSize: 11 }} interval={0} angle={-18} textAnchor="end" height={56} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number, name: string) =>
                    name === "budget" ? `रु. ${money(v)}` : `${v} ${L("आयोजनाहरू", "projects")}`
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="count" name={L("आयोजना संख्या", "Project count")} fill={TEAL} radius={[6, 6, 0, 0]} />
                <Bar dataKey="budget" name={L("विनियोजित बजेट (रु.)", "Allocated budget (NRs.)")} fill={TEAL_LIGHT} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">
              {L("अहिलेसम्म कुनै आयोजना छैन।", "No projects yet.")}
            </p>
          )}
        </div>
      </div>

      {/* Ward table + Recent activities */}
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <MapPin size={15} className="text-teal-700" />
            {L("वडा-गत विवरण", "Ward-wise Breakdown")}
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="py-2 pr-3 font-semibold">{L("वडा", "Ward")}</th>
                  <th className="py-2 pr-3 text-right font-semibold">{L("आयोजना संख्या", "Projects")}</th>
                  <th className="py-2 text-right font-semibold">{L("विनियोजित बजेट (रु.)", "Allocated Budget (NRs.)")}</th>
                </tr>
              </thead>
              <tbody>
                {wardData.map((w) => (
                  <tr key={w.ward} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3 font-medium text-slate-700">{w.ward}</td>
                    <td className="py-2 pr-3 text-right text-slate-700">{w.count}</td>
                    <td className="py-2 text-right font-semibold text-slate-800">रु. {money(w.budget)}</td>
                  </tr>
                ))}
                {!wardData.length && (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-400">
                      {L("अहिलेसम्म कुनै आयोजना छैन।", "No projects yet.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Clock3 size={15} className="text-teal-700" />
            {L("हालका गतिविधिहरू", "Recent Activities")}
          </h3>
          <p className="text-xs text-slate-400">
            {L("पछिल्लो पटक सम्पादन/कार्य भएका आयोजनाहरू", "Most recently edited projects")}
          </p>
          <ul className="mt-3 divide-y divide-slate-100">
            {recent.map(({ project, workflowStatus, lastAction }) => (
              <li key={project.id}>
                <button
                  type="button"
                  onClick={() => onOpenProject(project.id)}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:bg-teal-50/60"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-800">
                      {project.projectName || L("शीर्षकविहीन आयोजना", "Untitled Project")}
                    </span>
                    <span className="block truncate text-[11px] text-slate-400">
                      {project.wardLocation || "—"}
                      {lastAction ? ` · ${lastAction}` : ""}
                    </span>
                  </span>
                  <span className={workflowBadgeClass(workflowStatus)}>{workflowStatus}</span>
                </button>
              </li>
            ))}
            {!recent.length && (
              <li className="py-6 text-center text-sm text-slate-400">
                {L("अहिलेसम्म कुनै आयोजना छैन।", "No projects yet.")}
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
