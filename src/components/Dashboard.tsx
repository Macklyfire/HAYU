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
  ClipboardList,
  FileSpreadsheet,
  Gauge,
  IndianRupee,
  Layers,
  Package,
  ReceiptText,
  TrendingUp,
  Share2,
  DatabaseBackup,
  DatabaseZap,
} from "lucide-react";
import {
  type IpcBill,
  type IpcBoqItem,
  type ExecutionMode,
  EXECUTION_MODE_LABELS,
  computeCompletionItems,
  computeCompletionTotals,
  computeExecutiveSummary,
  computeIpcItems,
  computeIpcSummary,
} from "@/lib/estimate";
import { formatNum, formatMoney, safeNumber, type Precision } from "@/lib/format";
import { workflowBadgeClass, workflowStatusLabel, type WorkflowStatus } from "@/lib/auth";
import { formatWardLabel } from "@/lib/projects";
import type { Language } from "@/lib/translations";
import { EstimateSignatureBlock, PrintSignatureFooter } from "@/components/SignatureBlocks";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import { pickPrintLabel, printCurrency } from "@/lib/printLabels";

type Props = {
  items: IpcBoqItem[];
  bills: IpcBill[];
  /** Agreement (estimate) grand total incl. statutory additions. */
  agreementGrandTotal: number;
  /** Direct estimate subtotal (materials + labour + equipment). */
  directSubtotal: number;
  vatMode: "selective" | "full";
  vatableShare: number;
  precision: Precision;
  onGoTab: (tab: string) => void;
  /** Execution mode of the active project (badge + public contribution rows). */
  executionMode?: ExecutionMode;
  /** Public Contribution % (जनसहभागिता) — user_committee mode only. */
  publicContributionPct?: number;
  /** Project list (current project first) — rendered with execution-mode badges. */
  projects?: Array<{ id: string; name: string; location: string; year: string; executionMode: ExecutionMode; isActive: boolean; workflowStatus?: WorkflowStatus }>;
  /** Open the "Add New Project" modal. */
  onAddProject?: () => void;
  /** Switch the active project. */
  onSelectProject?: (id: string) => void;
  /** Change a project's execution mode from the row dropdown (Dashboard-level only). */
  onChangeProjectMode?: (id: string, mode: ExecutionMode) => void;
  /** Download the full portfolio backup (.json) — all projects + rates + norms. */
  onBackupAll?: () => void;
  /** Open the shared restore flow (file picker + Merge/Replace dialog). */
  onRestoreClick?: () => void;
  /** Download one project's shareable .json file. */
  onShareProject?: (id: string) => void;
  /** Configured total wards — used to normalize each project's ward label. */
  totalWards?: number;
  /** UI language — drives clean Nepali ward/status display labels. */
  language?: Language;
  /** Staff directory + workflow trail for the print signature block/footer. */
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: {
    prepared: { name: string; designation: string; date?: string };
    checked: { name: string; designation: string; date?: string };
    approved: { name: string; designation: string; date?: string };
  };
};

const TEAL = "#176b63";
const TEAL_LIGHT = "#3aa08f";
const AMBER = "#d97706";
const RED = "#c0392b";
const SLATE = "#64748b";
const PIE_COLORS = [TEAL, TEAL_LIGHT, AMBER, RED, SLATE, "#0f766e", "#f59e0b", "#94a3b8"];

export default function Dashboard({
  items,
  bills,
  agreementGrandTotal,
  directSubtotal,
  vatMode,
  vatableShare,
  precision,
  onGoTab,
  executionMode,
  publicContributionPct,
  projects,
  onAddProject,
  onSelectProject,
  onChangeProjectMode,
  onBackupAll,
  onRestoreClick,
  onShareProject,
  totalWards,
  language = "ne",
  staffDirectory,
  workflow,
  signatures,
}: Props) {
  const money = (n: number) => formatMoney(safeNumber(n), precision);
  const fmt = (n: number) => formatNum(safeNumber(n), precision);
  const safeItems = (Array.isArray(items) ? items : []).filter((it) => !!it && typeof it === "object").map((it) => ({ ...it, qty: safeNumber(it.qty), rate: safeNumber(it.rate) }));
  const safeBills = Array.isArray(bills) ? bills : [];
  const safeProjects = (Array.isArray(projects) ? projects : []).filter((p) => !!p && typeof p === "object");
  const safeAgreement = safeNumber(agreementGrandTotal);
  const safeDirect = safeNumber(directSubtotal);
  const safeVatableShare = Math.min(1, Math.max(0, safeNumber(vatableShare) || 1));
  const safePublicPct = publicContributionPct !== undefined ? safeNumber(publicContributionPct) : undefined;
  const isUserCommittee = executionMode === "user_committee";
  const exec = computeExecutiveSummary({ items: safeItems, bills: safeBills, vatMode, vatableShare: safeVatableShare, executionMode, publicContributionPct: safePublicPct });
  const completionRows = computeCompletionItems(safeItems, safeBills);
  const completionTotals = computeCompletionTotals(completionRows);

  /* Per-bill chart series: current gross + net payable per IPC */
  const billSeries = safeBills.map((b, i) => {
    const calcs = computeIpcItems(safeItems, safeBills, i);
    const sum = computeIpcSummary({ items: calcs, bills: safeBills, billIndex: i, vatMode, vatableShare: safeVatableShare, executionMode, publicContributionPct: safePublicPct });
    return {
      name: b?.label || `IPC-${i + 1}`,
      gross: Math.round(safeNumber(sum.currentGross)),
      net: Math.round(safeNumber(sum.netPayable)),
      vat: Math.round(safeNumber(sum.vat)),
      retention: Math.round(safeNumber(sum.retention)),
      tds: Math.round(safeNumber(sum.tds)),
    };
  });

  /* Top executed items by amount */
  const topItems = [...completionRows]
    .sort((a, b) => safeNumber(b.executedAmount) - safeNumber(a.executedAmount))
    .slice(0, 8)
    .map((r) => ({
      name: String(r.item?.desc ?? "").length > 34 ? `${String(r.item?.desc ?? "").slice(0, 34)}…` : String(r.item?.desc ?? ""),
      executed: Math.round(safeNumber(r.executedAmount)),
      agreement: Math.round(safeNumber(r.agreementAmount)),
    }));

  /* Cost composition pie (agreement side) */
  const composition = [
    { name: "Direct Cost", value: Math.round(safeDirect) },
    { name: "Statutory Additions", value: Math.round(Math.max(0, safeAgreement - safeDirect)) },
  ].filter((d) => d.value > 0);

  const kpis = [
    {
      icon: FileSpreadsheet,
      label: "Agreement Amount",
      value: `NRs. ${money(exec.agreementAmount)}`,
      sub: "As per Contract BOQ (quoted rates)",
      tab: "contractboq",
    },
    {
      icon: ReceiptText,
      label: "Total Billed (Gross)",
      value: `NRs. ${money(exec.totalBilledGross)}`,
      sub: `Across ${safeBills.length} running bill${safeBills.length === 1 ? "" : "s"}`,
      tab: "runningbill",
    },
    {
      icon: IndianRupee,
      label: isUserCommittee ? "Net Municipality Payable" : "Net Paid to Contractor",
      value: `NRs. ${money(isUserCommittee ? exec.netMunicipalityPayable : exec.netPaid)}`,
      sub: isUserCommittee
        ? `VAT ${money(exec.totalVat)} · Public Contribution ${money(exec.totalPublicContribution)}`
        : `VAT ${money(exec.totalVat)} · Retention ${money(exec.totalRetention)} · TDS ${money(exec.totalTds)}`,
      tab: "completion",
    },
    {
      icon: Gauge,
      label: "Financial Progress",
      value: `${fmt(exec.financialProgressPct)}%`,
      sub: `Physical ${fmt(exec.physicalProgressPct)}%`,
      tab: "completion",
    },
    {
      icon: TrendingUp,
      label: "Variation",
      value: `NRs. ${money(completionTotals.variationTotal)}`,
      sub: `Excess ${money(completionTotals.excessTotal)} · Saving ${money(Math.abs(completionTotals.savingTotal))}`,
      tab: "completion",
    },
    {
      icon: ClipboardList,
      label: "BOQ Items",
      value: `${safeItems.length}`,
      sub: "Contract BOQ line items",
      tab: "contractboq",
    },
  ];

  const tooltipStyle = {
    background: "#fff",
    border: "1px solid #dbe4e0",
    borderRadius: 10,
    fontSize: 12,
    boxShadow: "0 8px 24px rgba(15,40,35,.12)",
  } as const;

  return (
    <div className="suite-panel print-area" data-print-area="dashboard">
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{language === "ne" ? "ड्यासबोर्ड · योजना अवलोकन" : "DASHBOARD · PROJECT OVERVIEW"}</div>
          <h2>{language === "ne" ? "योजना ड्यासबोर्ड" : "Project Dashboard"}</h2>
          <p>{language === "ne" ? "सम्झौता, बिलिङ, कट्टी, प्रगति र भेरिएसनसहित सम्पूर्ण ठेक्काको प्रत्यक्ष अवलोकन। कुनै पनि कार्ड थिच्नुहोस् — सम्बन्धित मोड्युल खुल्छ।" : "Live overview of the whole contract — agreement, billing, deductions, progress and variation. Click any card to open its module."}</p>
        </div>
        <div className="heading-actions print:hidden">
          {onBackupAll && (
            <button type="button" className="btn btn-outline" onClick={onBackupAll} title={language === "ne" ? "सबै योजना, दररेट र नर्म्सको ब्याकअप डाउनलोड गर्नुहोस्" : "Download backup of all projects, rates & norms"}>
              <DatabaseBackup size={15} /> {language === "ne" ? "ब्याकअप डाउनलोड (.json)" : "Backup All (.json)"}
            </button>
          )}
          {onRestoreClick && (
            <button type="button" className="btn btn-outline" onClick={onRestoreClick} title={language === "ne" ? "ब्याकअप फाइल (.json) बाट पुनर्स्थापना गर्नुहोस्" : "Restore from a backup .json file"}>
              <DatabaseZap size={15} /> {language === "ne" ? "ब्याकअप पुनर्स्थापना (.json)" : "Restore (.json)"}
            </button>
          )}
          <button className="btn btn-outline" onClick={() => onGoTab("estimate")}>
            <Layers size={15} /> Estimate Sheet
          </button>
          <button className="btn btn-primary" onClick={() => onGoTab("completion")}>
            <BadgeCheck size={15} /> Completion & Final Bill
          </button>
        </div>
      </div>

      {/* Project list with execution-mode badges */}
      {safeProjects.length > 0 && (
        <div className="report-section print-section dash-projects">
          <div className="report-title">
            <div>
              <span className="report-letter print:hidden">
                <ClipboardList size={14} />
              </span>
              <div>
                <h3>{language === "ne" ? "योजना सूची" : "Project List"}</h3>
                <p className="print:hidden">{language === "ne" ? "योजना खोल्न त्यसमा थिच्नुहोस्। कार्यान्वयन विधि यही ड्यासबोर्डबाट सेट हुन्छ — खोल्नुअघि कुनै पनि पङ्क्तिको ड्रपडाउनबाट परिवर्तन गर्नुहोस्।" : "Click a project to open it. Execution Mode is set here on the Dashboard — use the dropdown on any row to change it before opening."}</p>
              </div>
            </div>
            {onAddProject && (
              <button type="button" className="btn btn-primary print:hidden" onClick={onAddProject}>
                {language === "ne" ? "+ नयाँ योजना थप्नुहोस्" : "+ Add New Project"}
              </button>
            )}
          </div>
          <div className="table-wrap">
            <table className="report-table dash-project-table">
              <thead>
                <tr>
                  <th>{language === "ne" ? "योजनाको नाम" : "Project Name"}</th>
                  <th>{language === "ne" ? "वडा नं." : "Ward No."}</th>
                  <th>{isUserCommittee ? "आ.व." : "F/Y"}</th>
                  <th>{isUserCommittee ? "कार्यान्वयन विधि" : "Execution Mode"}</th>
                  <th>{isUserCommittee ? "स्वीकृति अवस्था" : "Approval Status"}</th>
                  {onShareProject && <th className="print:hidden">{isUserCommittee ? "साझा" : "Share"}</th>}
                </tr>
              </thead>
              <tbody>
                {safeProjects.map((p) => (
                  <tr key={p.id} className={p.isActive ? "dash-project-active" : ""}>
                    <td>
                      <button
                        type="button"
                        className="dash-project-name print:hidden"
                        onClick={() => onSelectProject?.(p.id)}
                        disabled={p.isActive}
                        title={p.isActive ? (language === "ne" ? "हाल खुला छ" : "Currently open") : (language === "ne" ? "यो योजना खोल्नुहोस्" : "Open this project")}
                      >
                        {p.name || (language === "ne" ? "शीर्षकविहीन योजना" : "Untitled Project")}
                      </button>
                      <span className="dash-project-name-print">{p.name || (language === "ne" ? "शीर्षकविहीन योजना" : "Untitled Project")}</span>
                      {p.isActive && <span className="dash-project-current">{language === "ne" ? "सक्रिय" : "Active"}</span>}
                    </td>
                    <td>{formatWardLabel(p.location, totalWards ?? 7, language)}</td>
                    <td>{p.year || "—"}</td>
                    <td>
                      {onChangeProjectMode ? (
                        <select
                          className={`exec-mode-select print:hidden ${p.executionMode === "user_committee" ? "exec-mode-uc" : "exec-mode-contract"}`}
                          value={p.executionMode}
                          title={language === "ne" ? "कार्यान्वयन विधि — ड्यासबोर्डबाट परिवर्तन गर्नुहोस्" : "Execution Mode — set on the Dashboard"}
                          aria-label={language === "ne" ? `${p.name || "योजना"} को कार्यान्वयन विधि` : `Execution mode for ${p.name || "project"}`}
                          onChange={(e) => onChangeProjectMode(p.id, e.target.value as ExecutionMode)}
                        >
                          <option value="user_committee">{isUserCommittee ? EXECUTION_MODE_LABELS.user_committee.ne : EXECUTION_MODE_LABELS.user_committee.en}</option>
                          <option value="contract">{isUserCommittee ? EXECUTION_MODE_LABELS.contract.ne : EXECUTION_MODE_LABELS.contract.en}</option>
                        </select>
                      ) : null}
                      <span className={`exec-mode-badge ${p.executionMode === "user_committee" ? "exec-mode-uc" : "exec-mode-contract"}`}>
                        {(EXECUTION_MODE_LABELS[p.executionMode] || EXECUTION_MODE_LABELS.contract).ne}
                      </span>
                    </td>
                    <td>
                      <span className={workflowBadgeClass(p.workflowStatus ?? "Draft (Sub-Engineer)")}>
                        {workflowStatusLabel(p.workflowStatus ?? "Draft (Sub-Engineer)", language)}
                      </span>
                    </td>
                    {onShareProject && (
                      <td className="print:hidden">
                        <button
                          type="button"
                          className="icon-btn"
                          title={language === "ne" ? "साझा / निर्यात फाइल (.json) — यो योजनाको पूर्ण फाइल डाउनलोड गर्नुहोस्" : "Share / Export File (.json)"}
                          aria-label={language === "ne" ? `साझा / निर्यात ${p.name || "योजना"} (.json)` : `Share / Export ${p.name || "project"} (.json)`}
                          onClick={() => onShareProject(p.id)}
                        >
                          <Share2 size={15} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KPI cards */}
      <div className="dash-kpis print:hidden">
        {kpis.map((k) => (
          <button key={k.label} type="button" className="dash-kpi" onClick={() => onGoTab(k.tab)}>
            <span className="dash-kpi-icon">
              <k.icon size={18} />
            </span>
            <span className="dash-kpi-label">{k.label}</span>
            <b className="dash-kpi-value">{k.value}</b>
            <small className="dash-kpi-sub">{k.sub}</small>
          </button>
        ))}
      </div>

      {/* Progress bars */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <Gauge size={14} />
            </span>
            <div>
              <h3>Contract Progress (प्रगति)</h3>
              <p className="print:hidden">Executed vs agreement — quantities and amounts.</p>
            </div>
          </div>
        </div>
        <div className="dash-progress-grid">
          <div className="dash-progress">
            <div className="dash-progress-head">
              <span>Financial Progress</span>
              <b>{fmt(exec.financialProgressPct)}%</b>
            </div>
            <div className="exec-progress dash-progress-bar">
              <i style={{ width: `${Math.min(100, Math.max(0, exec.financialProgressPct))}%` }} />
            </div>
            <small>
              Executed NRs. {money(completionTotals.executedTotal)} of NRs. {money(completionTotals.agreementTotal)}
            </small>
          </div>
          <div className="dash-progress">
            <div className="dash-progress-head">
              <span>Physical Progress</span>
              <b>{fmt(exec.physicalProgressPct)}%</b>
            </div>
            <div className="exec-progress dash-progress-bar">
              <i style={{ width: `${Math.min(100, Math.max(0, exec.physicalProgressPct))}%` }} />
            </div>
            <small>Executed quantities ÷ agreement quantities (all units combined)</small>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="dash-charts print:hidden">
        <div className="report-section dash-chart-card">
          <div className="report-title">
            <div>
              <span className="report-letter">
                <ReceiptText size={14} />
              </span>
              <div>
                <h3>Running Bills — Gross vs Net Payable</h3>
                <p>Current gross and net payable per IPC (NRs.)</p>
              </div>
            </div>
          </div>
          {billSeries.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={billSeries} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v: number) => (v >= 100000 ? `${Math.round(v / 100000)}L` : `${v}`)} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `NRs. ${money(v)}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="gross" name="Current Gross" fill={TEAL} radius={[6, 6, 0, 0]} />
                <Bar dataKey="net" name="Net Payable" fill={TEAL_LIGHT} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="muted-cell">Create a running bill in Module 6 to see the billing chart.</p>
          )}
        </div>

        <div className="report-section dash-chart-card">
          <div className="report-title">
            <div>
              <span className="report-letter">
                <Package size={14} />
              </span>
              <div>
                <h3>Top Executed Items</h3>
                <p>Executed vs agreement amount (NRs.)</p>
              </div>
            </div>
          </div>
          {topItems.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={topItems} layout="vertical" margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 12 }} tickFormatter={(v: number) => (v >= 100000 ? `${Math.round(v / 100000)}L` : `${v}`)} />
                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `NRs. ${money(v)}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="executed" name="Executed" fill={TEAL} radius={[0, 6, 6, 0]} />
                <Bar dataKey="agreement" name="Agreement" fill={SLATE} radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="muted-cell">Add BOQ items and running bills to see executed amounts.</p>
          )}
        </div>

        <div className="report-section dash-chart-card">
          <div className="report-title">
            <div>
              <span className="report-letter">
                <FileSpreadsheet size={14} />
              </span>
              <div>
                <h3>Estimate Composition</h3>
                <p>Direct cost vs statutory additions (NRs.)</p>
              </div>
            </div>
          </div>
          {composition.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={composition}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  innerRadius={55}
                  paddingAngle={2}
                  label={({ name, percent }: { name?: string; percent?: number }) => `${name ?? ""} ${percent ? `${(safeNumber(percent) * 100).toFixed(1)}%` : ""}`}
                >
                  {composition.map((d, i) => (
                    <Cell key={d.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `NRs. ${money(v)}`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="muted-cell">Add BOQ items to see the estimate composition.</p>
          )}
          <div className="dash-composition-note">
            <span>Grand Total (incl. additions)</span>
            <b>NRs. {money(safeAgreement)}</b>
          </div>
        </div>
      </div>

      {/* Print-friendly summary table */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">SUM</span>
            <div>
              <h3>{pickPrintLabel(executionMode, "ठेक्का सारांश", "Contract Summary")}</h3>
              <p className="print:hidden">Print-ready one-page summary of the whole contract.</p>
            </div>
          </div>
        </div>
        <div className="table-wrap">
          <table className="report-table dash-summary-table">
            <tbody>
              <tr>
                <td>{pickPrintLabel(executionMode, "सम्झौता रकम (BOQ)", "Agreement Amount (BOQ)")}</td>
                <td className="num strong">{printCurrency(executionMode)} {money(exec.agreementAmount)}</td>
              </tr>
              <tr>
                <td>{pickPrintLabel(executionMode, "अनुमान कुल जम्मा (T&P, ओभरहेड, VAT सहित)", "Estimate Grand Total (incl. T&P, Overhead, VAT)")}</td>
                <td className="num">{printCurrency(executionMode)} {money(safeAgreement)}</td>
              </tr>
              <tr>
                <td>{pickPrintLabel(executionMode, "कुल बिल गरिएको — सम्पन्न कार्य (कुल)", "Total Billed — Gross Work Done")}</td>
                <td className="num strong">{printCurrency(executionMode)} {money(exec.totalBilledGross)}</td>
              </tr>
              <tr>
                <td>{pickPrintLabel(executionMode, `कुल VAT भुक्तानी (१३% · ${vatMode === "full" ? "पूर्ण ठेक्का" : "छनौट"})`, `Total VAT Paid (13% · ${vatMode === "full" ? "Full Contract" : "Selective"})`)}</td>
                <td className="num">{printCurrency(executionMode)} {money(exec.totalVat)}</td>
              </tr>
              <tr>
                <td>{pickPrintLabel(executionMode, "घटाउनुहोस्: धरौटी कट्टी", "Less: Retention Deducted")}</td>
                <td className="num">{printCurrency(executionMode)} {money(exec.totalRetention)}</td>
              </tr>
              <tr>
                <td>{pickPrintLabel(executionMode, "घटाउनुहोस्: अग्रिम आयकर (TDS) कट्टी", "Less: TDS Deducted")}</td>
                <td className="num">{printCurrency(executionMode)} {money(exec.totalTds)}</td>
              </tr>
              <tr>
                <td>{pickPrintLabel(executionMode, "घटाउनुहोस्: पेश्की फर्छ्यौट", "Less: Mobilization Advance Recovered")}</td>
                <td className="num">{printCurrency(executionMode)} {money(exec.totalMobRecovery)}</td>
              </tr>
              {isUserCommittee && (
                <>
                  <tr>
                    <td>घटाउनुहोस्: जनसहभागिता {fmt(safePublicPct ?? 10)}%</td>
                    <td className="num">रु. {money(exec.totalPublicContribution)}</td>
                  </tr>
                  <tr>
                    <td>
                      <b>गाउँपालिकाले भुक्तानी गर्ने खुद रकम</b>
                    </td>
                    <td className="num strong">रु. {money(exec.netMunicipalityPayable)}</td>
                  </tr>
                </>
              )}
              <tr>
                <td>
                  <b>{pickPrintLabel(executionMode, "जनसहभागिता कट्टी हुनु अघिको खुद भुक्तानी", "Net Paid to Contractor")}</b>
                </td>
                <td className="num strong">{printCurrency(executionMode)} {money(exec.netPaid)}</td>
              </tr>
              <tr>
                <td>{pickPrintLabel(executionMode, "फरक (सम्पन्न − सम्झौता)", "Variation (Executed − Agreement)")}</td>
                <td className={`num strong ${completionTotals.variationTotal > 0 ? "var-excess-text" : completionTotals.variationTotal < 0 ? "var-saving-text" : ""}`}>
                  {printCurrency(executionMode)} {money(completionTotals.variationTotal)}
                </td>
              </tr>
              <tr>
                <td>{pickPrintLabel(executionMode, "वित्तीय प्रगति", "Financial Progress")}</td>
                <td className="num">{fmt(exec.financialProgressPct)}%</td>
              </tr>
              <tr>
                <td>{pickPrintLabel(executionMode, "भौतिक प्रगति", "Physical Progress")}</td>
                <td className="num">{fmt(exec.physicalProgressPct)}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      {/* Shared mode-pure signature block (names + designations once).
          Directory/workflow/signatures come from props, falling back to the
          body stamp Index.tsx maintains for the print hosts. */}
      {(() => {
        let stamp: { directory?: StaffDirectory; workflow?: WorkflowState; signatures?: Props["signatures"] } | undefined;
        try {
          const raw = typeof document !== "undefined" ? document.body?.dataset?.techspecSignatures : undefined;
          stamp = raw ? JSON.parse(raw) : undefined;
        } catch {
          stamp = undefined;
        }
        const dir = staffDirectory ?? stamp?.directory ?? ({} as StaffDirectory);
        const wf = workflow ?? stamp?.workflow;
        const sigs = signatures ?? stamp?.signatures;
        return (
          <>
            <PrintSignatureFooter kind="estimate" directory={dir} workflow={wf} signatures={sigs} executionMode={executionMode} />
            <EstimateSignatureBlock directory={dir} workflow={wf} signatures={sigs} executionMode={executionMode} />
          </>
        );
      })()}
    </div>
  );
}
