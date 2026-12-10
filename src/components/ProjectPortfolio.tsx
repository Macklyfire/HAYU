import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Building2,
  Wallet,
  FileSpreadsheet,
  Banknote,
  Search,
  Plus,
  Upload,
  Download,
  Trash2,
  FolderOpen,
  Pencil,
  X,
  Check,
  AlertTriangle,
  ArrowLeft,
  Scale,
  Copy,
  FileDown,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Share2,
  DatabaseBackup,
  DatabaseZap,
} from "lucide-react";
import { formatMoney, type Precision } from "@/lib/format";
import {
  computeProjectFinancials,
  deriveStatus,
  emptyWorkspace,
  parseMoney,
  type GlobalData,
  type ProjectRecord,
  type ProjectStatus,
  type State,
} from "@/lib/projects";
import { EXECUTION_MODE_LABELS, detectExecutionMode, ipcDeductionsForMode, type ExecutionMode } from "@/lib/estimate";
import { workflowBadgeClass } from "@/lib/auth";
import { workflowStatusOf } from "@/lib/projects";
import {
  buildFullBackup,
  buildSingleProjectFile,
  downloadJson,
  fullBackupFileName,
  singleProjectFileName,
} from "@/lib/backup";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type ImportRow = {
  projectCode: string;
  projectName: string;
  wardLocation: string;
  fiscalYear: string;
  allocatedBudget: number;
  executionMode: ExecutionMode;
  selected: boolean;
};

const STATUS_OPTIONS: ProjectStatus[] = ["Not Started", "Estimate Ready", "Ongoing (IPC)", "Completed"];

const statusBadgeClass = (s: ProjectStatus): string =>
  s === "Completed"
    ? "pf-status pf-status-completed"
    : s === "Ongoing (IPC)"
      ? "pf-status pf-status-ongoing"
      : s === "Estimate Ready"
        ? "pf-status pf-status-ready"
        : "pf-status pf-status-notstarted";

/* ------------------------------------------------------------------ */
/* Excel helpers                                                       */
/* ------------------------------------------------------------------ */

const cleanCell = (v: unknown): string => String(v ?? "").trim();

/** Find a column index by testing header text against patterns. */
const findColumn = (headers: string[], patterns: RegExp[]): number => {
  for (const p of patterns) {
    const idx = headers.findIndex((h) => p.test(h));
    if (idx >= 0) return idx;
  }
  return -1;
};

/** Parse a project-list worksheet into import rows (auto-detects columns). */
const parseProjectSheet = (matrix: (string | number | null)[][]): ImportRow[] => {
  const headerRows = matrix.slice(0, 25);
  let headerIndex = -1;
  let codeIdx = -1;
  let nameIdx = -1;
  let wardIdx = -1;
  let fyIdx = -1;
  let budgetIdx = -1;
  let modeIdx = -1;

  for (let ri = 0; ri < headerRows.length; ri++) {
    const h = headerRows[ri].map((v) => cleanCell(v).toLowerCase());
    const name = findColumn(h, [/project\s*name/, /योजनाको\s*नाम/, /योजना\s*नाम/, /^name$/, /particulars/]);
    const code = findColumn(h, [/project\s*code/, /code/, /कोड/, /योजना\s*कोड/, /sn\.?|s\.?n\.?/]);
    const ward = findColumn(h, [/ward/, /location/, /स्थान/, /वडा/, /ठेगाना/]);
    const fy = findColumn(h, [/fiscal/, /f\/y/, /fy/, /आ\.व\.|आर्थिक\s*वर्ष/]);
    const budget = findColumn(h, [/allocated/, /budget/, /विनियोजित/, /बजेट/, /amount/]);
    const mode = findColumn(h, [/execution/, /कार्यान्वयन/, /उपभोक्ता/, /ठेक्का/, /user\s*committee/, /contractor/, /tender/]);
    if (name >= 0 && (code >= 0 || ward >= 0 || budget >= 0)) {
      headerIndex = ri;
      nameIdx = name;
      codeIdx = code;
      wardIdx = ward;
      fyIdx = fy;
      budgetIdx = budget;
      modeIdx = mode;
      break;
    }
  }

  if (headerIndex < 0) return [];

  const rows: ImportRow[] = [];
  for (const row of matrix.slice(headerIndex + 1)) {
    const projectName = nameIdx >= 0 ? cleanCell(row[nameIdx]) : "";
    if (!projectName) continue;
    if (/^(total|grand\s*total|sub\s*total|जम्मा)/i.test(projectName)) continue;
    rows.push({
      projectCode: codeIdx >= 0 ? cleanCell(row[codeIdx]) : "",
      projectName,
      wardLocation: wardIdx >= 0 ? cleanCell(row[wardIdx]) : "",
      fiscalYear: fyIdx >= 0 ? cleanCell(row[fyIdx]) : "",
      allocatedBudget: budgetIdx >= 0 ? parseMoney(row[budgetIdx]) : 0,
      executionMode: (modeIdx >= 0 ? detectExecutionMode(cleanCell(row[modeIdx])) : undefined) ?? "contract",
      selected: true,
    });
  }
  return rows;
};

/** Download a sample project-list template (.xlsx). */
const downloadSampleTemplate = () => {
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    ["Project Code", "Project Name (योजनाको नाम)", "Ward / Location (वडा / स्थान)", "Fiscal Year", "Allocated Budget (विनियोजित बजेट NRs.)", "Execution Mode (कार्यान्वयन विधि)"],
    ["GRM-083/84-01", "Golanjor Administrative Building Construction", "Ward No. 3, Gwaltar", "2083/084", 4500000, "ठेक्का (Contract / Tender)"],
    ["GRM-083/84-02", "Gwaltar–Balefi Road Gravelling", "Ward No. 5, Balefi", "2083/084", 2800000, "उपभोक्ता समिति (User Committee)"],
    ["GRM-083/84-03", "Community Drinking Water Pipeline Extension", "Ward No. 2, Golanjor", "2083/084", 1250000, "उपभोक्ता समिति (User Committee)"],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [{ wch: 18 }, { wch: 52 }, { wch: 30 }, { wch: 14 }, { wch: 30 }, { wch: 34 }];
  XLSX.utils.book_append_sheet(wb, ws, "Project List");
  XLSX.writeFile(wb, "sample-project-list.xlsx");
};

/* ------------------------------------------------------------------ */
/* Landing dashboard                                                   */
/* ------------------------------------------------------------------ */

export function ProjectPortfolio({
  projects,
  globalData,
  baseState,
  precision,
  onOpenProject,
  onAddProject,
  onImportProjects,
  onDeleteProject,
  onUpdateProject,
  onDuplicateProject,
  onNotify,
  portfolio,
  onRestoreClick,
}: {
  projects: ProjectRecord[];
  globalData: GlobalData;
  baseState: State;
  precision: Precision;
  onOpenProject: (id: string) => void;
  onAddProject: (p: ProjectRecord) => void;
  onImportProjects: (ps: ProjectRecord[]) => void;
  onDeleteProject: (id: string) => void;
  onUpdateProject: (id: string, patch: Partial<ProjectRecord>) => void;
  onDuplicateProject: (p: ProjectRecord) => void;
  onNotify: (msg: string) => void;
  /** Current full portfolio (for Backup All / Restore). Optional — toolbar buttons hide without it. */
  portfolio?: import("@/lib/projects").PortfolioData;
  /** Open the shared restore flow (file picker + Merge/Replace dialog) in Index.tsx. */
  onRestoreClick?: () => void;
}) {
  const [search, setSearch] = useState("");
  const [wardFilter, setWardFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ProjectStatus>("all");
  const [modeFilter, setModeFilter] = useState<"all" | ExecutionMode>("all");
  const [fyFilter, setFyFilter] = useState("all");
  const [approvalFilter, setApprovalFilter] = useState("all");
  const [sortKey, setSortKey] = useState<"code" | "name" | "budget" | "contract" | "progress" | "status" | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", ward: "", fy: "2083/084", budget: "", executionMode: "user_committee" as ExecutionMode });
  const [editTarget, setEditTarget] = useState<ProjectRecord | null>(null);
  const [editForm, setEditForm] = useState({ code: "", name: "", ward: "", fy: "2083/084", budget: "", executionMode: "user_committee" as ExecutionMode });
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importFileName, setImportFileName] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);

  const money = (n: number) => formatMoney(n, precision);

  const enriched = useMemo(
    () =>
      projects.map((p) => ({
        project: p,
        fin: computeProjectFinancials(globalData, p.workspaceState, p.allocatedBudget),
      })),
    [projects, globalData],
  );

  const totals = useMemo(() => {
    let budget = 0;
    let contract = 0;
    let paid = 0;
    enriched.forEach(({ project, fin }) => {
      budget += project.allocatedBudget || 0;
      contract += fin.contractGrand > 0 ? fin.contractGrand : fin.estimateGrand;
      paid += fin.netPaid;
    });
    return { budget, contract, paid };
  }, [enriched]);

  const wards = useMemo(
    () => Array.from(new Set(projects.map((p) => p.wardLocation).filter(Boolean))).sort(),
    [projects],
  );

  const fiscalYears = useMemo(
    () => Array.from(new Set(projects.map((p) => p.fiscalYear).filter(Boolean))).sort(),
    [projects],
  );

  const approvalStatuses = useMemo(
    () => Array.from(new Set(projects.map((p) => workflowStatusOf(p.workspaceState)))).sort(),
    [projects],
  );

  const hasActiveFilters =
    search.trim() !== "" ||
    wardFilter !== "all" ||
    statusFilter !== "all" ||
    modeFilter !== "all" ||
    fyFilter !== "all" ||
    approvalFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setWardFilter("all");
    setStatusFilter("all");
    setModeFilter("all");
    setFyFilter("all");
    setApprovalFilter("all");
  };

  const filtered = enriched.filter(({ project }) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      project.projectName.toLowerCase().includes(q) ||
      project.projectCode.toLowerCase().includes(q) ||
      project.wardLocation.toLowerCase().includes(q);
    const matchesWard = wardFilter === "all" || project.wardLocation === wardFilter;
    const matchesStatus = statusFilter === "all" || project.status === statusFilter;
    const matchesMode = modeFilter === "all" || project.workspaceState.executionMode === modeFilter;
    const matchesFy = fyFilter === "all" || project.fiscalYear === fyFilter;
    const matchesApproval = approvalFilter === "all" || workflowStatusOf(project.workspaceState) === approvalFilter;
    return matchesSearch && matchesWard && matchesStatus && matchesMode && matchesFy && matchesApproval;
  });

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const dir = sortDir === "asc" ? 1 : -1;
    const val = (row: (typeof filtered)[number]): string | number => {
      const { project: p, fin } = row;
      switch (sortKey) {
        case "code": return p.projectCode || "";
        case "name": return p.projectName || "";
        case "budget": return p.allocatedBudget || 0;
        case "contract": return fin.contractGrand > 0 ? fin.contractGrand : fin.estimateGrand;
        case "progress": return fin.financialProgressPct;
        case "status": return p.status || "";
        default: return "";
      }
    };
    return [...filtered].sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb));
      return cmp * dir;
    });
  }, [filtered, sortKey, sortDir]);

  const toggleSort = (key: "code" | "name" | "budget" | "contract" | "progress" | "status") => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const sortIcon = (key: "code" | "name" | "budget" | "contract" | "progress" | "status") =>
    sortKey !== key ? (
      <ArrowUpDown size={12} className="pf-sort-icon" />
    ) : sortDir === "asc" ? (
      <ArrowUp size={12} className="pf-sort-icon pf-sort-active" />
    ) : (
      <ArrowDown size={12} className="pf-sort-icon pf-sort-active" />
    );

  const makeRecord = (row: ImportRow): ProjectRecord => {
    const base = emptyWorkspace(baseState, {
      name: row.projectName,
      location: row.wardLocation,
      year: row.fiscalYear || baseState.project.year,
    });
    const ded = ipcDeductionsForMode(row.executionMode);
    const workspaceState = {
      ...base,
      executionMode: row.executionMode,
      quotedRates: row.executionMode === "user_committee" ? {} : base.quotedRates,
      ipcBills: base.ipcBills.map((b) => ({ ...b, retentionPct: ded.retentionPct, tdsPct: ded.tdsPct })),
    };
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      projectCode: row.projectCode,
      projectName: row.projectName,
      wardLocation: row.wardLocation,
      fiscalYear: row.fiscalYear || baseState.project.year,
      allocatedBudget: row.allocatedBudget || 0,
      status: deriveStatus(workspaceState),
      workspaceState,
    };
  };

  const submitAdd = () => {
    if (!form.name.trim()) {
      onNotify("योजनाको नाम आवश्यक छ (Project name is required)");
      return;
    }
    const record = makeRecord({
      projectCode: form.code.trim(),
      projectName: form.name.trim(),
      wardLocation: form.ward.trim(),
      fiscalYear: form.fy.trim() || "2083/084",
      allocatedBudget: parseMoney(form.budget),
      executionMode: form.executionMode,
      selected: true,
    });
    onAddProject(record);
    setAddOpen(false);
    setForm({ code: "", name: "", ward: "", fy: "2083/084", budget: "", executionMode: "user_committee" });
    onNotify(`योजना थपियो: ${record.projectName} (Project added)`);
  };

  const handleImportFile = async (file: File) => {
    try {
      const bytes = await file.arrayBuffer();
      const book = XLSX.read(bytes, { type: "array" });
      if (!book.SheetNames.length) {
        onNotify("No readable worksheets found — पढ्न सकिने सिट भेटिएन");
        return;
      }
      // Try every sheet; use the first one that yields project rows.
      let parsed: ImportRow[] = [];
      for (const sheetName of book.SheetNames) {
        const matrix = XLSX.utils.sheet_to_json<(string | number | null)[]>(book.Sheets[sheetName], {
          header: 1,
          defval: "",
          raw: true,
        });
        parsed = parseProjectSheet(matrix);
        if (parsed.length) break;
      }
      if (!parsed.length) {
        onNotify("Project columns not found — कृपया Sample Template प्रयोग गर्नुहोस्");
        return;
      }
      setImportRows(parsed);
      setImportFileName(file.name);
      setImportOpen(true);
    } catch {
      onNotify("Unable to read this file — फाइल पढ्न सकिएन");
    }
  };

  const confirmImport = () => {
    const selected = importRows.filter((r) => r.selected && r.projectName.trim());
    if (!selected.length) {
      onNotify("कम्तीमा एउटा योजना छान्नुहोस् (Select at least one project)");
      return;
    }
    onImportProjects(selected.map(makeRecord));
    setImportOpen(false);
    setImportRows([]);
    onNotify(`${selected.length} योजना आयात भयो (${selected.length} projects imported)`);
  };

  const handleDelete = (p: ProjectRecord) => {
    if (!confirm(`"${p.projectName}" हटाउनुहोस्? यो योजनाको सम्पूर्ण डाटा मेटिनेछ। (Delete this project and all its data?)`)) return;
    onDeleteProject(p.id);
    onNotify(`योजना हटाइयो: ${p.projectName} (Project deleted)`);
  };

  const handleDuplicate = (p: ProjectRecord) => {
    onDuplicateProject(p);
    onNotify(`योजना प्रतिलिपि भयो: ${p.projectName} (Copy) (Project duplicated)`);
  };

  /** Download the complete portfolio (all projects + custom rates + custom norms) as one .json. */
  const handleBackupAll = () => {
    if (!portfolio) return;
    downloadJson(buildFullBackup(portfolio), fullBackupFileName());
    onNotify(`ब्याकअप डाउनलोड भयो: ${projects.length} योजना (Backup downloaded — ${projects.length} projects)`);
  };

  /** Download one project's complete state as a shareable .json file. */
  const handleShareProject = (p: ProjectRecord) => {
    downloadJson(buildSingleProjectFile(p, globalData), singleProjectFileName(p));
    onNotify(`साझा फाइल डाउनलोड भयो: ${p.projectName} (Project file downloaded)`);
  };

  /** Export the (filtered) portfolio summary as an .xlsx workbook. */
  const exportPortfolio = () => {
    const wb = XLSX.utils.book_new();
    const header = [
      "क्र.सं. (S.N.)",
      "योजना कोड (Project Code)",
      "योजनाको नाम (Project Name)",
      "वडा / स्थान (Ward / Location)",
      "आ.व. (F/Y)",
      "कार्यान्वयन विधि (Execution Mode)",
      "विनियोजित बजेट NRs. (Allocated Budget)",
      "इस्टिमेट / ठेक्का रकम NRs. (Estimate / Contract)",
      "हालसम्मको भुक्तानी NRs. (Net Paid)",
      "भुक्तानी प्रगति % (Financial Progress)",
      "बाँकी बजेट NRs. (Balance)",
      "अवस्था (Status)",
    ];
    const rows: (string | number)[][] = [header];
    let totBudget = 0;
    let totContract = 0;
    let totPaid = 0;
    filtered.forEach(({ project: p, fin }, i) => {
      const contractRef = fin.contractGrand > 0 ? fin.contractGrand : fin.estimateGrand;
      totBudget += p.allocatedBudget || 0;
      totContract += contractRef;
      totPaid += fin.netPaid;
      rows.push([
        i + 1,
        p.projectCode || "",
        p.projectName,
        p.wardLocation || "",
        p.fiscalYear || "",
        EXECUTION_MODE_LABELS[p.workspaceState.executionMode].en,
        p.allocatedBudget || 0,
        contractRef,
        fin.netPaid,
        Number(fin.financialProgressPct.toFixed(2)),
        (p.allocatedBudget || 0) - contractRef,
        p.status,
      ]);
    });
    rows.push(["", "", "जम्मा (Total)", "", "", "", totBudget, totContract, totPaid, "", totBudget - totContract, ""]);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [
      { wch: 12 }, { wch: 18 }, { wch: 52 }, { wch: 28 }, { wch: 12 }, { wch: 22 },
      { wch: 22 }, { wch: 24 }, { wch: 22 }, { wch: 18 }, { wch: 20 }, { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Project Portfolio");
    XLSX.writeFile(wb, "golanjor-project-portfolio.xlsx");
    onNotify(`पोर्टफोलियो एक्सेल डाउनलोड भयो (${filtered.length} योजनाहरू) (Portfolio exported)`);
  };

  const changeRowMode = (p: ProjectRecord, mode: ExecutionMode) => {
    if (mode === p.workspaceState.executionMode) return;
    const ded = ipcDeductionsForMode(mode);
    const workspaceState = {
      ...p.workspaceState,
      executionMode: mode,
      quotedRates: mode === "user_committee" ? {} : p.workspaceState.quotedRates,
      ipcBills: p.workspaceState.ipcBills.map((b) => ({ ...b, retentionPct: ded.retentionPct, tdsPct: ded.tdsPct })),
    };
    onUpdateProject(p.id, { workspaceState, status: deriveStatus(workspaceState) });
    onNotify(`Execution Mode: ${EXECUTION_MODE_LABELS[mode].full} — ${p.projectName}`);
  };

  const openEdit = (p: ProjectRecord) => {
    setEditTarget(p);
    setEditForm({
      code: p.projectCode || "",
      name: p.projectName || "",
      ward: p.wardLocation || "",
      fy: p.fiscalYear || "2083/084",
      budget: p.allocatedBudget ? String(p.allocatedBudget) : "",
      executionMode: p.workspaceState.executionMode,
    });
  };

  const submitEdit = () => {
    if (!editTarget) return;
    if (!editForm.name.trim()) {
      onNotify("योजनाको नाम आवश्यक छ (Project name is required)");
      return;
    }
    const ded = ipcDeductionsForMode(editForm.executionMode);
    const ws = editTarget.workspaceState;
    onUpdateProject(editTarget.id, {
      projectCode: editForm.code.trim(),
      projectName: editForm.name.trim(),
      wardLocation: editForm.ward.trim(),
      fiscalYear: editForm.fy.trim() || "2083/084",
      allocatedBudget: parseMoney(editForm.budget),
      workspaceState: {
        ...ws,
        executionMode: editForm.executionMode,
        quotedRates: editForm.executionMode === "user_committee" ? {} : ws.quotedRates,
        ipcBills: ws.ipcBills.map((b) => ({ ...b, retentionPct: ded.retentionPct, tdsPct: ded.tdsPct })),
      },
    });
    setEditTarget(null);
    onNotify(`योजना अद्यावधिक भयो: ${editForm.name.trim()} (Project updated)`);
  };

  return (
    <div className="pf-landing">
      {/* ---------- Summary cards ---------- */}
      <div className="pf-cards">
        <div className="pf-card">
          <div className="pf-card-icon pf-icon-teal"><Building2 size={22} /></div>
          <div>
            <span>जम्मा योजना संख्या (Total Projects)</span>
            <b>{projects.length}</b>
            <small>सक्रिय योजनाहरू (Active projects)</small>
          </div>
        </div>
        <div className="pf-card">
          <div className="pf-card-icon pf-icon-amber"><Wallet size={22} /></div>
          <div>
            <span>कुल विनियोजित बजेट (Total Allocated Budget NRs.)</span>
            <b>NRs. {money(totals.budget)}</b>
            <small>सबै योजनाको बजेट जम्मा</small>
          </div>
        </div>
        <div className="pf-card">
          <div className="pf-card-icon pf-icon-blue"><FileSpreadsheet size={22} /></div>
          <div>
            <span>कुल इस्टिमेट / सम्झौता रकम (Total Estimated / Contract Amount)</span>
            <b>NRs. {money(totals.contract)}</b>
            <small>ठेक्का BOQ अनुसार (As per Contract BOQ)</small>
          </div>
        </div>
        <div className="pf-card">
          <div className="pf-card-icon pf-icon-green"><Banknote size={22} /></div>
          <div>
            <span>हालसम्मको कुल भुक्तानी (Total Billed / Paid Amount)</span>
            <b>NRs. {money(totals.paid)}</b>
            <small>खुद भुक्तानी (Net paid to contractors)</small>
          </div>
        </div>
      </div>

      {/* ---------- Toolbar ---------- */}
      <div className="pf-toolbar">
        <label className="pf-search">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Project Name, Code, or Ward..."
          />
        </label>
        <label className="pf-filter">
          <span>वडा / स्थान (Ward)</span>
          <select value={wardFilter} onChange={(e) => setWardFilter(e.target.value)}>
            <option value="all">सबै वडा (All Wards)</option>
            {wards.map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
        </label>
        <label className="pf-filter">
          <span>अवस्था (Status)</span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "all" | ProjectStatus)}>
            <option value="all">सबै अवस्था (All Status)</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="pf-filter">
          <span>कार्यान्वयन विधि (Execution Mode)</span>
          <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value as "all" | ExecutionMode)}>
            <option value="all">सबै विधि (All Modes)</option>
            <option value="user_committee">{EXECUTION_MODE_LABELS.user_committee.full}</option>
            <option value="contract">{EXECUTION_MODE_LABELS.contract.full}</option>
          </select>
        </label>
        <label className="pf-filter">
          <span>आ.व. (Fiscal Year)</span>
          <select value={fyFilter} onChange={(e) => setFyFilter(e.target.value)}>
            <option value="all">सबै आ.व. (All Years)</option>
            {fiscalYears.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </label>
        <label className="pf-filter">
          <span>स्वीकृति अवस्था (Approval)</span>
          <select value={approvalFilter} onChange={(e) => setApprovalFilter(e.target.value)}>
            <option value="all">सबै स्वीकृति (All Approvals)</option>
            {approvalStatuses.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        {hasActiveFilters && (
          <button type="button" className="btn btn-outline pf-clear-filters" onClick={clearFilters}>
            <X size={14} /> फिल्टर हटाउनुहोस् (Clear Filters)
          </button>
        )}
        <div className="pf-toolbar-actions">
          <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <Plus size={15} /> नयाँ योजना थप्नुहोस् (Add New Project)
          </button>
          <button type="button" className="btn btn-outline" onClick={() => importInputRef.current?.click()}>
            <Upload size={15} /> Excel बाट योजना अपलोड (Upload Project List .xlsx / .csv)
          </button>
          <button type="button" className="btn btn-outline" onClick={downloadSampleTemplate}>
            <Download size={15} /> Download Sample Project List (.xlsx)
          </button>
          <button type="button" className="btn btn-outline" onClick={exportPortfolio} disabled={!filtered.length}>
            <FileDown size={15} /> पोर्टफोलियो निर्यात (Export Portfolio .xlsx)
          </button>
          {portfolio && (
            <button type="button" className="btn btn-outline" onClick={handleBackupAll} title="सबै योजना, दररेट र नर्म्सको ब्याकअप डाउनलोड गर्नुहोस् (Download backup of all projects, rates & norms)">
              <DatabaseBackup size={15} /> ब्याकअप डाउनलोड (Backup All .json)
            </button>
          )}
          {onRestoreClick && (
            <button type="button" className="btn btn-outline" onClick={onRestoreClick} title="ब्याकअप फाइल (.json) बाट पुनर्स्थापना गर्नुहोस् (Restore from a backup .json file)">
              <DatabaseZap size={15} /> ब्याकअप रिस्टोर (Restore .json)
            </button>
          )}
          <input
            ref={importInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="file-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile(f);
              e.currentTarget.value = "";
            }}
          />
        </div>
      </div>

      {/* ---------- Project table ---------- */}
      <div className="pf-table-card">
        <div className="table-wrap">
          <table className="report-table pf-table">
            <thead>
              <tr>
                <th>क्र.सं.</th>
                <th className="pf-sortable" onClick={() => toggleSort("code")} title="Sort by project code">योजना कोड {sortIcon("code")}</th>
                <th className="pf-sortable" onClick={() => toggleSort("name")} title="Sort by project name">योजनाको नाम (Project Name) {sortIcon("name")}</th>
                <th>वडा / स्थान</th>
                <th>कार्यान्वयन विधि (Execution Mode)</th>
                <th className="num pf-sortable" onClick={() => toggleSort("budget")} title="Sort by allocated budget">विनियोजित बजेट (Allocated Budget) {sortIcon("budget")}</th>
                <th className="num pf-sortable" onClick={() => toggleSort("contract")} title="Sort by estimate / contract amount">इस्टिमेट / ठेक्का रकम {sortIcon("contract")}</th>
                <th className="pf-sortable" onClick={() => toggleSort("progress")} title="Sort by payment progress">भुक्तानी प्रगति (Progress) {sortIcon("progress")}</th>
                <th className="pf-sortable" onClick={() => toggleSort("status")} title="Sort by status">अवस्था (Status) {sortIcon("status")}</th>
                <th>स्वीकृति अवस्था (Approval)</th>
                <th className="print:hidden">कार्य (Open / Delete)</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map(({ project: p, fin }, i) => {
                const contractRef = fin.contractGrand > 0 ? fin.contractGrand : fin.estimateGrand;
                const pct = Math.min(100, Math.max(0, fin.financialProgressPct));
                return (
                  <tr key={p.id} className="pf-row" onClick={() => onOpenProject(p.id)} title="Click to open workspace">
                    <td>{i + 1}</td>
                    <td><span className="pf-code">{p.projectCode || "—"}</span></td>
                    <td>
                      <b>{p.projectName}</b>
                      {p.fiscalYear && <small className="pf-fy">आ.व. {p.fiscalYear}</small>}
                    </td>
                    <td>{p.wardLocation || "—"}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        className={`exec-mode-select ${p.workspaceState.executionMode === "user_committee" ? "exec-mode-uc" : "exec-mode-contract"}`}
                        value={p.workspaceState.executionMode}
                        title="Execution Mode — set on the Dashboard (मोड: ड्यासबोर्डबाट परिवर्तन गर्नुहोस्)"
                        aria-label={`Execution mode for ${p.projectName}`}
                        onChange={(e) => changeRowMode(p, e.target.value as ExecutionMode)}
                      >
                        <option value="user_committee">{EXECUTION_MODE_LABELS.user_committee.full}</option>
                        <option value="contract">{EXECUTION_MODE_LABELS.contract.full}</option>
                      </select>
                    </td>
                    <td className="num">{money(p.allocatedBudget)}</td>
                    <td className="num strong">
                      {money(contractRef)}
                      {fin.overBudget && (
                        <span className="pf-over-badge" title="विनियोजित बजेटभन्दा बढी (Over Budget)">
                          <AlertTriangle size={12} /> Over Budget
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="pf-progress">
                        <div className="pf-progress-bar">
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <span>{fin.financialProgressPct.toFixed(1)}%</span>
                      </div>
                      <small className="pf-progress-sub">भुक्तानी NRs. {money(fin.netPaid)}</small>
                    </td>
                    <td><span className={statusBadgeClass(p.status)}>{p.status}</span></td>
                    <td>
                      <span className={workflowBadgeClass(workflowStatusOf(p.workspaceState))}>
                        {workflowStatusOf(p.workspaceState)}
                      </span>
                    </td>
                    <td className="print:hidden">
                      <div className="pf-row-actions">
                        <button
                          type="button"
                          className="btn btn-primary pf-open-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenProject(p.id);
                          }}
                        >
                          <FolderOpen size={14} /> खोल्नुहोस् / Open
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit project (सम्पादन)"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(p);
                          }}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Duplicate project (प्रतिलिपि)"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicate(p);
                          }}
                        >
                          <Copy size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Share / Export File (.json) — यो योजनाको पूर्ण फाइल डाउनलोड गर्नुहोस्"
                          aria-label={`Share / Export ${p.projectName} (.json)`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleShareProject(p);
                          }}
                        >
                          <Share2 size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn delete"
                          title="Delete project"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(p);
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={11} className="muted-cell">
                    {projects.length
                      ? hasActiveFilters
                        ? "मिल्ने योजना भेटिएन। फिल्टर परिवर्तन गर्नुहोस् वा हटाउनुहोस्। (No projects match these filters — adjust or clear them.)"
                        : "मिल्ने योजना भेटिएन। (No projects match this filter.)"
                      : "अहिलेसम्म कुनै योजना छैन। नयाँ योजना थप्नुहोस् वा Excel बाट अपलोड गर्नुहोस्। (No projects yet — add one or upload from Excel.)"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---------- Add Project modal ---------- */}
      {addOpen && (
        <div className="modal-backdrop print:hidden" onClick={() => setAddOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="section-eyebrow">NEW PROJECT</span>
                <h3>+ नयाँ योजना थप्नुहोस् (Add New Project)</h3>
                <p>योजनाको विवरण भर्नुहोस् — खाली इस्टिमेट वर्कस्पेस तयार हुनेछ।</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setAddOpen(false)}><X size={18} /></button>
            </div>
            <label className="field modal-field">
              <span>योजना कोड (Project Code)</span>
              <input autoFocus value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="GRM-083/84-01" />
            </label>
            <label className="field modal-field">
              <span>योजनाको नाम (Project Name)</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Golanjor Administrative Building Construction" />
            </label>
            <label className="field modal-field">
              <span>वडा / स्थान (Ward / Location)</span>
              <input value={form.ward} onChange={(e) => setForm({ ...form, ward: e.target.value })} placeholder="Ward No. 3, Gwaltar" />
            </label>
            <div className="modal-fields">
              <label className="field">
                <span>आर्थिक वर्ष (Fiscal Year)</span>
                <input value={form.fy} onChange={(e) => setForm({ ...form, fy: e.target.value })} placeholder="2083/084" />
              </label>
              <label className="field">
                <span>विनियोजित बजेट NRs. (Allocated Budget)</span>
                <input type="number" min="0" step="any" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="0" />
              </label>
            </div>
            <span className="field modal-field"><span>कार्यान्वयन विधि (Execution Mode)</span></span>
            <div className="new-project-mode">
              <button type="button" className={`new-project-mode-btn ${form.executionMode === "user_committee" ? "active-uc" : ""}`} onClick={() => setForm({ ...form, executionMode: "user_committee" })}>
                <b>उपभोक्ता समिति (User Committee)</b>
                <small>Overhead 0% · Selective VAT on purchased materials · जनसहभागिता 10% · Retention/TDS 0%</small>
              </button>
              <button type="button" className={`new-project-mode-btn ${form.executionMode === "contract" ? "active-contract" : ""}`} onClick={() => setForm({ ...form, executionMode: "contract" })}>
                <b>ठेक्का (Contract / Tender)</b>
                <small>Overhead 15% · Full 13% VAT · Contractor Quoted Rates · Retention 5% · TDS 1.5%</small>
              </button>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setAddOpen(false)}>रद्द गर्नुहोस् (Cancel)</button>
              <button type="button" className="btn btn-primary" onClick={submitAdd}><Plus size={15} /> योजना थप्नुहोस् (Add Project)</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Edit Project modal ---------- */}
      {editTarget && (
        <div className="modal-backdrop print:hidden" onClick={() => setEditTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="section-eyebrow">EDIT PROJECT</span>
                <h3>योजना सम्पादन (Edit Project)</h3>
                <p>योजनाको विवरण र विनियोजित बजेट अद्यावधिक गर्नुहोस्।</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setEditTarget(null)}><X size={18} /></button>
            </div>
            <label className="field modal-field">
              <span>योजना कोड (Project Code)</span>
              <input autoFocus value={editForm.code} onChange={(e) => setEditForm({ ...editForm, code: e.target.value })} placeholder="GRM-083/84-01" />
            </label>
            <label className="field modal-field">
              <span>योजनाको नाम (Project Name)</span>
              <input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} placeholder="Golanjor Administrative Building Construction" />
            </label>
            <label className="field modal-field">
              <span>वडा / स्थान (Ward / Location)</span>
              <input value={editForm.ward} onChange={(e) => setEditForm({ ...editForm, ward: e.target.value })} placeholder="Ward No. 3, Gwaltar" />
            </label>
            <div className="modal-fields">
              <label className="field">
                <span>आर्थिक वर्ष (Fiscal Year)</span>
                <input value={editForm.fy} onChange={(e) => setEditForm({ ...editForm, fy: e.target.value })} placeholder="2083/084" />
              </label>
              <label className="field">
                <span>विनियोजित बजेट NRs. (Allocated Budget)</span>
                <input type="number" min="0" step="any" value={editForm.budget} onChange={(e) => setEditForm({ ...editForm, budget: e.target.value })} placeholder="0" />
              </label>
            </div>
            <span className="field modal-field"><span>कार्यान्वयन विधि (Execution Mode)</span></span>
            <div className="new-project-mode">
              <button type="button" className={`new-project-mode-btn ${editForm.executionMode === "user_committee" ? "active-uc" : ""}`} onClick={() => setEditForm({ ...editForm, executionMode: "user_committee" })}>
                <b>उपभोक्ता समिति (User Committee)</b>
                <small>Overhead 0% · Selective VAT on purchased materials · जनसहभागिता 10% · Retention/TDS 0%</small>
              </button>
              <button type="button" className={`new-project-mode-btn ${editForm.executionMode === "contract" ? "active-contract" : ""}`} onClick={() => setEditForm({ ...editForm, executionMode: "contract" })}>
                <b>ठेक्का (Contract / Tender)</b>
                <small>Overhead 15% · Full 13% VAT · Contractor Quoted Rates · Retention 5% · TDS 1.5%</small>
              </button>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setEditTarget(null)}>रद्द गर्नुहोस् (Cancel)</button>
              <button type="button" className="btn btn-primary" onClick={submitEdit}><Check size={15} /> अद्यावधिक गर्नुहोस् (Update Project)</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Excel import preview modal ---------- */}
      {importOpen && (
        <div className="modal-backdrop print:hidden" onClick={() => setImportOpen(false)}>
          <div className="modal pf-import-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="section-eyebrow">EXCEL IMPORT PREVIEW</span>
                <h3>योजना सूची पूर्वावलोकन (Project List Preview)</h3>
                <p>{importFileName} — आयात गर्नु अघि विवरण जाँच गर्नुहोस्।</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setImportOpen(false)}><X size={18} /></button>
            </div>
            <div className="upload-preview">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={importRows.length > 0 && importRows.every((r) => r.selected)}
                        onChange={(e) => setImportRows((rows) => rows.map((r) => ({ ...r, selected: e.target.checked })))}
                      />
                    </th>
                    <th>योजना कोड</th>
                    <th>योजनाको नाम (Project Name)</th>
                    <th>वडा / स्थान</th>
                    <th>आ.व.</th>
                    <th>कार्यान्वयन विधि</th>
                    <th className="num">विनियोजित बजेट (NRs.)</th>
                  </tr>
                </thead>
                <tbody>
                  {importRows.map((r, i) => (
                    <tr key={`${i}-${r.projectName}`}>
                      <td>
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) =>
                            setImportRows((rows) => rows.map((x, xi) => (xi === i ? { ...x, selected: e.target.checked } : x)))
                          }
                        />
                      </td>
                      <td>{r.projectCode || "—"}</td>
                      <td>{r.projectName}</td>
                      <td>{r.wardLocation || "—"}</td>
                      <td>{r.fiscalYear || "—"}</td>
                      <td>
                        <select
                          className={`exec-mode-select ${r.executionMode === "user_committee" ? "exec-mode-uc" : "exec-mode-contract"}`}
                          value={r.executionMode}
                          aria-label={`Execution mode for ${r.projectName}`}
                          onChange={(e) =>
                            setImportRows((rows) =>
                              rows.map((x, xi) => (xi === i ? { ...x, executionMode: e.target.value as ExecutionMode } : x)),
                            )
                          }
                        >
                          <option value="user_committee">{EXECUTION_MODE_LABELS.user_committee.full}</option>
                          <option value="contract">{EXECUTION_MODE_LABELS.contract.full}</option>
                        </select>
                      </td>
                      <td className="num">{money(r.allocatedBudget)}</td>
                    </tr>
                  ))}
                  {!importRows.length && (
                    <tr><td colSpan={7} className="muted-cell">No project rows found in this file.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="upload-footer">
              <span>{importRows.filter((r) => r.selected).length} योजना आयात गर्न तयार (projects ready to import)</span>
              <button type="button" className="btn btn-primary" onClick={confirmImport}>
                <Check size={15} /> सबै आयात गर्नुहोस् (Import All)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Budget vs Estimate comparison bar (workspace header)                */
/* ------------------------------------------------------------------ */

export function BudgetBar({
  allocatedBudget,
  estimateGrand,
  contractGrand,
  precision,
  onBudgetChange,
  compact = false,
}: {
  allocatedBudget: number;
  estimateGrand: number;
  contractGrand: number;
  precision: Precision;
  onBudgetChange?: (value: number) => void;
  /** Slim single-row live tracker for the sticky header (same data + edit flow). */
  compact?: boolean;
}) {
  const money = (n: number) => formatMoney(n, precision);
  const reference = contractGrand > 0 ? contractGrand : estimateGrand;
  const balance = allocatedBudget - reference;
  /* Over budget whenever the balance is negative (estimate/contract exceeds
     the allocated budget) — including when no budget has been allocated yet. */
  const over = balance < 0;
  const pct = allocatedBudget > 0 ? Math.min(100, (reference / allocatedBudget) * 100) : 0;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  // Keep the draft in sync if the budget changes externally (e.g. Edit Project modal).
  useEffect(() => {
    if (!editing) setDraft(allocatedBudget ? String(allocatedBudget) : "");
  }, [allocatedBudget, editing]);

  const startEdit = () => {
    setDraft(allocatedBudget ? String(allocatedBudget) : "");
    setEditing(true);
  };
  const commitEdit = () => {
    onBudgetChange?.(parseMoney(draft));
    setEditing(false);
  };

  if (compact) {
    return (
      <div className={`pf-budget-compact ${over ? "pf-budget-over" : "pf-budget-ok"}`} role="status" aria-label="Live budget tracker">
        <span className="pf-budget-compact-title"><Scale size={13} /> बजेट (Budget)</span>
        <span className="pf-budget-compact-item">
          <span className="pf-budget-compact-label">विनियोजित (Allocated)</span>
          {editing ? (
            <span className="pf-budget-edit pf-budget-compact-edit">
              <input
                autoFocus
                type="number"
                min="0"
                step="any"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitEdit();
                  if (e.key === "Escape") setEditing(false);
                }}
                placeholder="0"
              />
              <button type="button" className="icon-btn" title="Save (Enter)" onClick={commitEdit}><Check size={13} /></button>
              <button type="button" className="icon-btn" title="Cancel (Esc)" onClick={() => setEditing(false)}><X size={13} /></button>
            </span>
          ) : (
            <b>
              NRs. {money(allocatedBudget)}
              {onBudgetChange && (
                <button type="button" className="icon-btn pf-budget-pencil" title="विनियोजित बजेट सम्पादन (Edit allocated budget)" onClick={startEdit}>
                  <Pencil size={12} />
                </button>
              )}
            </b>
          )}
        </span>
        <span className="pf-budget-compact-item">
          <span className="pf-budget-compact-label">हालको इस्टिमेट / ठेक्का (Estimate / Contract)</span>
          <b>NRs. {money(reference)}</b>
        </span>
        <span className="pf-budget-compact-item">
          <span className="pf-budget-compact-label">{balance < 0 ? "बजेटभन्दा बढी (Over by)" : "बाँकी / बचत (Remaining)"}</span>
          <b className={balance < 0 ? "pf-neg" : "pf-pos"}>NRs. {money(balance)}</b>
        </span>
        {over ? (
          <span className="pf-over-warning pf-budget-compact-badge"><AlertTriangle size={12} /> ⚠️ बजेटभन्दा बढी (Over Budget)</span>
        ) : (
          <span className="pf-ok-badge pf-budget-compact-badge"><Check size={12} /> बजेटभित्र (Within Budget)</span>
        )}
        <span className="pf-budget-compact-track" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
      </div>
    );
  }

  return (
    <div className={`pf-budget-bar ${over ? "pf-budget-over" : "pf-budget-ok"}`}>
      <div className="pf-budget-head">
        <span className="pf-budget-title"><Scale size={15} /> बजेट तुलना (Budget vs Estimate / Bill)</span>
        {over ? (
          <span className="pf-over-warning"><AlertTriangle size={14} /> ⚠️ विनियोजित बजेटभन्दा बढी (Over Budget)</span>
        ) : (
          <span className="pf-ok-badge"><Check size={14} /> बजेटभित्र (Within Budget)</span>
        )}
      </div>
      <div className="pf-budget-grid">
        <div>
          <span>विनियोजित बजेट (Allocated Budget)</span>
          {editing ? (
            <span className="pf-budget-edit">
              <input
                autoFocus
                type="number"
                min="0"
                step="any"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitEdit();
                  if (e.key === "Escape") setEditing(false);
                }}
                placeholder="0"
              />
              <button type="button" className="icon-btn" title="Save (Enter)" onClick={commitEdit}><Check size={14} /></button>
              <button type="button" className="icon-btn" title="Cancel (Esc)" onClick={() => setEditing(false)}><X size={14} /></button>
            </span>
          ) : (
            <b>
              NRs. {money(allocatedBudget)}
              {onBudgetChange && (
                <button type="button" className="icon-btn pf-budget-pencil" title="विनियोजित बजेट सम्पादन (Edit allocated budget)" onClick={startEdit}>
                  <Pencil size={13} />
                </button>
              )}
            </b>
          )}
        </div>
        <div>
          <span>हालको इस्टिमेट / सम्झौता रकम</span>
          <b>NRs. {money(reference)}</b>
          <small>इस्टिमेट NRs. {money(estimateGrand)} · ठेक्का NRs. {money(contractGrand)}</small>
        </div>
        <div>
          <span>बाँकी / बचत बजेट (Balance)</span>
          <b className={balance < 0 ? "pf-neg" : "pf-pos"}>NRs. {money(balance)}</b>
          <small>{balance < 0 ? "बजेटभन्दा बढी (Over by)" : "बचत (Remaining)"}</small>
        </div>
      </div>
      <div className="pf-budget-track">
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Back button (workspace header, top-left)                            */
/* ------------------------------------------------------------------ */

export function BackToListButton({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" className="btn btn-outline pf-back-btn print:hidden" onClick={onBack}>
      <ArrowLeft size={15} /> ← सबै योजना सूचीमा फर्कनुहोस् (Back to Project List)
    </button>
  );
}
