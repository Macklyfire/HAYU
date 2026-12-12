import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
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
  ChevronDown,
} from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/lib/format";
import {
  buildWardOptions,
  computeProjectFinancials,
  deriveStatus,
  emptyWorkspace,
  normalizeGlobalData,
  normalizeProjectRecord,
  normalizeTotalWards,
  parseMoney,
  type GlobalData,
  type ProjectRecord,
  type ProjectStatus,
  type State,
} from "@/lib/projects";
import type { Language } from "@/lib/translations";
import { EXECUTION_MODE_LABELS, detectExecutionMode, ipcDeductionsForMode, type ExecutionMode } from "@/lib/estimate";
import { workflowBadgeClass, type RoleId } from "@/lib/auth";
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
    const h = (Array.isArray(headerRows[ri]) ? headerRows[ri] : []).map((v) => cleanCell(v).toLowerCase());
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
    ["Project Code", "Project Name", "Ward No.", "Fiscal Year", "Allocated Budget (NRs.)", "Execution Mode"],
    ["GRM-083/84-01", "Golanjor Administrative Building Construction", "Ward No. 3", "2083/084", 4500000, "Contract / Tender"],
    ["GRM-083/84-02", "Gwaltar–Balefi Road Gravelling", "Ward No. 5", "2083/084", 2800000, "User Committee"],
    ["GRM-083/84-03", "Community Drinking Water Pipeline Extension", "Ward No. 2", "2083/084", 1250000, "User Committee"],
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
  language = "ne",
  onOpenProject,
  onAddProject,
  onImportProjects,
  onDeleteProject,
  onUpdateProject,
  onDuplicateProject,
  onNotify,
  portfolio,
  onRestoreClick,
  currentUserId,
  userRole,
}: {
  projects: ProjectRecord[];
  globalData: GlobalData;
  baseState: State;
  precision: Precision;
  /** Interface language — landing labels render crisp Nepali or crisp English (no mixed parentheses). */
  language?: Language;
  onOpenProject: (id: string) => void;
  onAddProject: (p: ProjectRecord) => void;
  onImportProjects: (ps: ProjectRecord[]) => void;
  /** Returns true when the cloud delete succeeded (row actually removed). */
  onDeleteProject: (id: string) => Promise<boolean>;
  onUpdateProject: (id: string, patch: Partial<ProjectRecord>) => void;
  onDuplicateProject: (p: ProjectRecord) => void;
  onNotify: (msg: string) => void;
  /** Current full portfolio (for Backup All / Restore). Optional — toolbar buttons hide without it. */
  portfolio?: import("@/lib/projects").PortfolioData;
  /** Open the shared restore flow (file picker + Merge/Replace dialog) in Index.tsx. */
  onRestoreClick?: () => void;
  /** Authenticated user id (from Supabase auth.uid). Null when signed out. */
  currentUserId?: string | null;
  /** Current app role: "subeng" | "engineer" | "cao" | null. */
  userRole?: RoleId | null;
}) {
  const ne = language === "ne";
  /** Crisp single-language label helper: Nepali in ने mode, English in EN mode. */
  const L = (neText: string, enText: string) => (ne ? neText : enText);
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
  const [backupMenuOpen, setBackupMenuOpen] = useState(false);
  const backupMenuRef = useRef<HTMLDivElement>(null);

  /* Close the Data & Backup dropdown on outside click / Escape. */
  useEffect(() => {
    if (!backupMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (backupMenuRef.current && !backupMenuRef.current.contains(e.target as Node)) setBackupMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBackupMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [backupMenuOpen]);

  const money = (n: number) => formatMoney(safeNumber(n), precision);

  const safeProjects = useMemo(
    () => (Array.isArray(projects) ? projects : []).map((p) => normalizeProjectRecord(p)),
    [projects],
  );
  const safeGlobalData = useMemo(() => normalizeGlobalData(globalData), [globalData]);

  const enriched = useMemo(
    () =>
      safeProjects.map((p) => ({
        project: p,
        fin: computeProjectFinancials(safeGlobalData, p.workspaceState, safeNumber(p.allocatedBudget)),
      })),
    [safeProjects, safeGlobalData],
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

  /* Standardized ward options generated from the Admin-configured total
     (वडा नं. १ … वडा नं. {totalWards} + Municipal Level). Legacy free-text
     ward values already stored on projects are appended so existing
     records stay filterable/editable. */
  const totalWards = normalizeTotalWards(safeGlobalData.totalWards);
  const wardOptions = useMemo(() => {
    const standard = buildWardOptions(totalWards);
    const legacy = Array.from(new Set(safeProjects.map((p) => p.wardLocation).filter(Boolean)))
      .filter((w) => !standard.includes(w))
      .sort();
    return [...standard, ...legacy];
  }, [totalWards, safeProjects]);

  const fiscalYears = useMemo(
    () => Array.from(new Set(safeProjects.map((p) => p.fiscalYear).filter(Boolean))).sort(),
    [safeProjects],
  );

  const approvalStatuses = useMemo(
    () => Array.from(new Set(safeProjects.map((p) => workflowStatusOf(p.workspaceState)))).sort(),
    [safeProjects],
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
      String(project.projectName ?? "").toLowerCase().includes(q) ||
      String(project.projectCode ?? "").toLowerCase().includes(q) ||
      String(project.wardLocation ?? "").toLowerCase().includes(q);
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
        case "budget": return safeNumber(p.allocatedBudget);
        case "contract": return safeNumber(fin.contractGrand) > 0 ? safeNumber(fin.contractGrand) : safeNumber(fin.estimateGrand);
        case "progress": return safeNumber(fin.financialProgressPct);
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
    // Defensive: baseState may be a raw/partial workspace — never read
    // `.project.year` off a possibly-missing `project` object.
    const fallbackYear = baseState?.project?.year || "2083/084";
    const base = emptyWorkspace(baseState, {
      name: row.projectName,
      location: row.wardLocation,
      year: row.fiscalYear || fallbackYear,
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
      fiscalYear: row.fiscalYear || fallbackYear,
      allocatedBudget: row.allocatedBudget || 0,
      status: deriveStatus(workspaceState),
      workspaceState,
      /* The signed-in user creates this project — stamp ownership now so
         the owner-only Delete button shows immediately (the DB trigger
         also stamps created_by on insert as a backstop). */
      createdBy: currentUserId ?? null,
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
    if (file.size > 10 * 1024 * 1024) {
      onNotify("फाइल धेरै ठूलो छ (अधिकतम 10 MB) — File too large (max 10 MB)");
      return;
    }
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

  /** Only the creator may delete, never on an "Approved by CAO" project, and never for the cao role. */
  const canDelete = (p: ProjectRecord): boolean => {
    if (!currentUserId) return false;
    if (currentUserId !== p.createdBy) return false;
    if (p.workflowStatus === "Approved by CAO") return false;
    if (userRole === "cao") return false;
    return true;
  };

  const handleDelete = async (p: ProjectRecord) => {
    const ne = language === "ne";
    const confirmed = window.confirm(
      ne
        ? "यो आयोजना स्थायी रूपमा मेटिनेछ। के तपाईं निश्चित हुनुहुन्छ?"
        : "This project will be permanently deleted. Are you sure?"
    );
    if (!confirmed) return;
    const ok = await onDeleteProject(p.id);
    if (ok) {
      onNotify(ne ? `योजना हटाइयो: ${p.projectName} (Project deleted)` : `Project deleted: ${p.projectName}`);
    }
  };

  const handleDuplicate = (p: ProjectRecord) => {
    onDuplicateProject(p);
    onNotify(`योजना प्रतिलिपि भयो: ${p.projectName} (Copy) (Project duplicated)`);
  };

  /** Download the complete portfolio (all projects + custom rates + custom norms) as one .json. */
  const handleBackupAll = () => {
    if (!portfolio) return;
    downloadJson(buildFullBackup(portfolio), fullBackupFileName());
    onNotify(`ब्याकअप डाउनलोड भयो: ${safeProjects.length} योजना (Backup downloaded — ${safeProjects.length} projects)`);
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
    filtered.forEach(({ project: p, fin }, i) => {
      const contractRef = safeNumber(fin.contractGrand) > 0 ? safeNumber(fin.contractGrand) : safeNumber(fin.estimateGrand);
      totBudget += safeNumber(p.allocatedBudget);
      totContract += contractRef;
      totPaid += safeNumber(fin.netPaid);
      rows.push([
        i + 1,
        p.projectCode || "",
        p.projectName || "",
        p.wardLocation || "",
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
    XLSX.writeFile(wb, "golanjor-project-portfolio.xlsx");
    onNotify(`पोर्टफोलियो एक्सेल डाउनलोड भयो (${filtered.length} योजनाहरू) (Portfolio exported)`);
  };

  const changeRowMode = (p: ProjectRecord, mode: ExecutionMode) => {
    const safeP = normalizeProjectRecord(p);
    if (mode === safeP.workspaceState.executionMode) return;
    const ded = ipcDeductionsForMode(mode);
    const workspaceState = {
      ...safeP.workspaceState,
      executionMode: mode,
      quotedRates: mode === "user_committee" ? {} : safeP.workspaceState.quotedRates,
      ipcBills: (safeP.workspaceState.ipcBills || []).map((b) => ({ ...b, retentionPct: ded.retentionPct, tdsPct: ded.tdsPct })),
    };
    onUpdateProject(safeP.id, { workspaceState, status: deriveStatus(workspaceState) });
    onNotify(ne ? `कार्यान्वयन विधि: ${(EXECUTION_MODE_LABELS[mode] || EXECUTION_MODE_LABELS.contract).ne} — ${safeP.projectName}` : `Execution Mode: ${(EXECUTION_MODE_LABELS[mode] || EXECUTION_MODE_LABELS.contract).en} — ${safeP.projectName}`);
  };

  const openEdit = (p: ProjectRecord) => {
    const safeP = normalizeProjectRecord(p);
    setEditTarget(safeP);
    setEditForm({
      code: safeP.projectCode || "",
      name: safeP.projectName || "",
      ward: safeP.wardLocation || "",
      fy: safeP.fiscalYear || "2083/084",
      budget: safeNumber(safeP.allocatedBudget) ? String(safeNumber(safeP.allocatedBudget)) : "",
      executionMode: safeP.workspaceState.executionMode,
    });
  };

  const submitEdit = () => {
    if (!editTarget) return;
    if (!editForm.name.trim()) {
      onNotify("योजनाको नाम आवश्यक छ (Project name is required)");
      return;
    }
    const ded = ipcDeductionsForMode(editForm.executionMode);
    const ws = normalizeProjectRecord(editTarget).workspaceState;
    onUpdateProject(editTarget.id, {
      projectCode: editForm.code.trim(),
      projectName: editForm.name.trim(),
      wardLocation: editForm.ward.trim(),
      fiscalYear: editForm.fy.trim() || "2083/084",
      allocatedBudget: safeNumber(parseMoney(editForm.budget)),
      workspaceState: {
        ...ws,
        executionMode: editForm.executionMode,
        quotedRates: editForm.executionMode === "user_committee" ? {} : ws.quotedRates,
        ipcBills: (ws.ipcBills || []).map((b) => ({ ...b, retentionPct: ded.retentionPct, tdsPct: ded.tdsPct })),
      },
    });
    setEditTarget(null);
    onNotify(`योजना अद्यावधिक भयो: ${editForm.name.trim()} (Project updated)`);
  };

  return (
    <div className="pf-landing gov-landing">
      {/* ---------- Summary cards (flat, formal) ---------- */}
      <div className="pf-cards gov-kpis">
        <div className="pf-card gov-kpi">
          <span className="gov-kpi-label">{L("कुल दर्ता योजना संख्या", "Total Registered Projects")}</span>
          <b className="gov-kpi-value">{safeProjects.length}</b>
          <small className="gov-kpi-sub">{L("दर्ता भएका योजनाहरू", "Registered projects")}</small>
        </div>
        <div className="pf-card gov-kpi">
          <span className="gov-kpi-label">{L("कुल विनियोजित बजेट (रु.)", "Total Allocated Budget")}</span>
          <b className="gov-kpi-value">रु. {money(totals.budget)}</b>
          <small className="gov-kpi-sub">{L("सबै योजनाको बजेट जम्मा", "Sum of all project budgets")}</small>
        </div>
        <div className="pf-card gov-kpi">
          <span className="gov-kpi-label">{L("कुल लागत अनुमान / सम्झौता रकम (रु.)", "Total Estimated / Contract Amount")}</span>
          <b className="gov-kpi-value">रु. {money(totals.contract)}</b>
          <small className="gov-kpi-sub">{L("ठेक्का BOQ अनुसार", "As per Contract BOQ")}</small>
        </div>
        <div className="pf-card gov-kpi">
          <span className="gov-kpi-label">{L("हालसम्मको कुल भुक्तानी (रु.)", "Total Billed / Paid Amount")}</span>
          <b className="gov-kpi-value">रु. {money(totals.paid)}</b>
          <small className="gov-kpi-sub">{L("खुद भुक्तानी", "Net paid")}</small>
        </div>
      </div>

      {/* ---------- Toolbar: Row 1 primary actions + Data & Backup dropdown ---------- */}
      <div className="pf-toolbar gov-toolbar">
        <div className="gov-toolbar-row1">
          <div className="gov-toolbar-primary">
            <button type="button" className="btn btn-primary gov-btn-primary" onClick={() => setAddOpen(true)}>
              <Plus size={15} /> {L("+ नयाँ योजना थप्नुहोस्", "+ Add New Project")}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => importInputRef.current?.click()}>
              <Upload size={15} /> {L("Excel बाट योजना अपलोड", "Upload Projects from Excel")}
            </button>
          </div>
          <div className="gov-backup-menu" ref={backupMenuRef}>
            <button
              type="button"
              className="btn btn-outline gov-backup-toggle"
              aria-haspopup="menu"
              aria-expanded={backupMenuOpen}
              onClick={() => setBackupMenuOpen((v) => !v)}
            >
              <DatabaseBackup size={15} /> {L("डाटा तथा ब्याकअप", "Data & Backup")} <ChevronDown size={14} className={backupMenuOpen ? "gov-chevron-open" : ""} />
            </button>
            {backupMenuOpen && (
              <div className="gov-backup-dropdown" role="menu">
                <button
                  type="button"
                  className="gov-backup-item"
                  role="menuitem"
                  onClick={() => {
                    setBackupMenuOpen(false);
                    downloadSampleTemplate();
                  }}
                >
                  <Download size={15} /> {L("नमूना Excel ढाँचा", "Sample Excel Template")}
                </button>
                <button
                  type="button"
                  className="gov-backup-item"
                  role="menuitem"
                  disabled={!filtered.length}
                  onClick={() => {
                    setBackupMenuOpen(false);
                    exportPortfolio();
                  }}
                >
                  <FileDown size={15} /> {L("Excel निर्यात", "Export Excel")}
                </button>
                {portfolio && (
                  <button
                    type="button"
                    className="gov-backup-item"
                    role="menuitem"
                    onClick={() => {
                      setBackupMenuOpen(false);
                      handleBackupAll();
                    }}
                  >
                    <DatabaseBackup size={15} /> {L("ब्याकअप डाउनलोड (.json)", "Backup (.json)")}
                  </button>
                )}
                {onRestoreClick && (
                  <button
                    type="button"
                    className="gov-backup-item"
                    role="menuitem"
                    onClick={() => {
                      setBackupMenuOpen(false);
                      onRestoreClick();
                    }}
                  >
                    <DatabaseZap size={15} /> {L("ब्याकअप पुनर्स्थापना (.json)", "Restore (.json)")}
                  </button>
                )}
              </div>
            )}
          </div>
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

        {/* ---------- Toolbar: Row 2 compact filter bar ---------- */}
        <div className="gov-toolbar-row2">
          <label className="pf-search gov-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={L("योजनाको नाम, कोड वा वडा खोज्नुहोस्…", "Search by project name, code or ward…")}
            />
          </label>
          <label className="pf-filter gov-filter">
            <span>{L("वडा नं.", "Ward No.")}</span>
            <select value={wardFilter} onChange={(e) => setWardFilter(e.target.value)}>
              <option value="all">{L("सबै वडा", "All Wards")}</option>
              {wardOptions.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          </label>
          <label className="pf-filter gov-filter">
            <span>{L("कार्यान्वयन विधि", "Execution Mode")}</span>
            <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value as "all" | ExecutionMode)}>
              <option value="all">{L("सबै विधि", "All Modes")}</option>
              <option value="user_committee">{L(EXECUTION_MODE_LABELS.user_committee.ne, EXECUTION_MODE_LABELS.user_committee.en)}</option>
              <option value="contract">{L(EXECUTION_MODE_LABELS.contract.ne, EXECUTION_MODE_LABELS.contract.en)}</option>
            </select>
          </label>
          <label className="pf-filter gov-filter">
            <span>{L("आर्थिक वर्ष", "Fiscal Year")}</span>
            <select value={fyFilter} onChange={(e) => setFyFilter(e.target.value)}>
              <option value="all">{L("सबै आर्थिक वर्ष", "All Fiscal Years")}</option>
              {fiscalYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>
          <label className="pf-filter gov-filter">
            <span>{L("स्वीकृति अवस्था", "Approval Status")}</span>
            <select value={approvalFilter} onChange={(e) => setApprovalFilter(e.target.value)}>
              <option value="all">{L("सबै स्वीकृति", "All Approvals")}</option>
              {approvalStatuses.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="pf-filter gov-filter">
            <span>{L("अवस्था", "Status")}</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "all" | ProjectStatus)}>
              <option value="all">{L("सबै अवस्था", "All Status")}</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          {hasActiveFilters && (
            <button type="button" className="btn btn-outline pf-clear-filters gov-clear-filters" onClick={clearFilters}>
              <X size={14} /> {L("फिल्टर हटाउनुहोस्", "Clear Filters")}
            </button>
          )}
        </div>
      </div>

      {/* ---------- Project register (योजना दर्ता किताब) ---------- */}
      <div className="pf-table-card gov-register-card">
        <div className="gov-register-head">
          <h2>{L("योजना दर्ता किताब", "Project Register")}</h2>
          <span className="gov-register-count">{L("कुल दर्ता योजना", "Total Registered Projects")}: {filtered.length}</span>
        </div>
        <div className="table-wrap">
          <table className="report-table pf-table gov-register">
            <thead>
              <tr>
                <th className="gov-th-center">{L("क्र.सं.", "S.N.")}</th>
                <th className="pf-sortable" onClick={() => toggleSort("code")} title={L("योजना कोड अनुसार क्रमबद्ध", "Sort by project code")}>{L("योजना कोड", "Project Code")} {sortIcon("code")}</th>
                <th className="pf-sortable" onClick={() => toggleSort("name")} title={L("योजनाको नाम अनुसार क्रमबद्ध", "Sort by project name")}>{L("योजनाको नाम", "Project Name")} {sortIcon("name")}</th>
                <th>{L("वडा नं.", "Ward No.")}</th>
                <th>{L("आर्थिक वर्ष", "Fiscal Year")}</th>
                <th>{L("कार्यान्वयन विधि", "Execution Mode")}</th>
                <th className="num pf-sortable" onClick={() => toggleSort("budget")} title={L("विनियोजित बजेट अनुसार क्रमबद्ध", "Sort by allocated budget")}>{L("विनियोजित बजेट (रु.)", "Allocated Budget (NRs.)")} {sortIcon("budget")}</th>
                <th className="num pf-sortable" onClick={() => toggleSort("contract")} title={L("लागत अनुमान / सम्झौता रकम अनुसार क्रमबद्ध", "Sort by estimate / contract amount")}>{L("लागत अनुमान / सम्झौता रकम (रु.)", "Estimated / Contract Amount (NRs.)")} {sortIcon("contract")}</th>
                <th className="pf-sortable" onClick={() => toggleSort("progress")} title={L("भुक्तानी प्रगति अनुसार क्रमबद्ध", "Sort by payment progress")}>{L("भुक्तानी प्रगति", "Payment Progress")} {sortIcon("progress")}</th>
                <th className="pf-sortable" onClick={() => toggleSort("status")} title={L("अवस्था अनुसार क्रमबद्ध", "Sort by status")}>{L("अवस्था", "Status")} {sortIcon("status")}</th>
                <th>{L("स्वीकृति अवस्था", "Approval Status")}</th>
                <th className="print:hidden">{L("कार्य", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map(({ project: p, fin }, i) => {
                const contractRef = fin.contractGrand > 0 ? fin.contractGrand : fin.estimateGrand;
                const pct = Math.min(100, Math.max(0, fin.financialProgressPct));
                return (
                  <tr key={p.id} className="pf-row gov-row" onClick={() => onOpenProject(p.id)} title={L("खोल्न क्लिक गर्नुहोस्", "Click to open")}>
                    <td className="gov-td-center">{i + 1}</td>
                    <td><span className="pf-code gov-code">{p.projectCode || "—"}</span></td>
                    <td>
                      <b className="gov-project-name">{p.projectName}</b>
                    </td>
                    <td>{p.wardLocation || "—"}</td>
                    <td className="gov-fy-cell">{p.fiscalYear || "—"}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        className={`exec-mode-select ${p.workspaceState.executionMode === "user_committee" ? "exec-mode-uc" : "exec-mode-contract"}`}
                        value={p.workspaceState.executionMode}
                        title="Execution Mode — set on the Dashboard (मोड: ड्यासबोर्डबाट परिवर्तन गर्नुहोस्)"
                        aria-label={`Execution mode for ${p.projectName}`}
                        onChange={(e) => changeRowMode(p, e.target.value as ExecutionMode)}
                      >
                        <option value="user_committee">{L(EXECUTION_MODE_LABELS.user_committee.ne, EXECUTION_MODE_LABELS.user_committee.en)}</option>
                        <option value="contract">{L(EXECUTION_MODE_LABELS.contract.ne, EXECUTION_MODE_LABELS.contract.en)}</option>
                      </select>
                    </td>
                    <td className="num gov-num">{money(safeNumber(p.allocatedBudget))}</td>
                    <td className="num strong gov-num">
                      {money(safeNumber(contractRef))}
                      {fin.overBudget && (
                        <span className="pf-over-badge" title={L("विनियोजित बजेटभन्दा बढी", "Over Budget")}>
                          <AlertTriangle size={12} /> {L("बजेटभन्दा बढी", "Over Budget")}
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="pf-progress">
                        <div className="pf-progress-bar">
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <span>{safeNumber(fin.financialProgressPct).toFixed(1)}%</span>
                      </div>
                      <small className="pf-progress-sub">{L("भुक्तानी रु.", "Paid NRs.")} {money(safeNumber(fin.netPaid))}</small>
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
                          className="btn btn-primary pf-open-btn gov-open-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenProject(p.id);
                          }}
                        >
                          <FolderOpen size={14} /> {L("खोल्नुहोस्", "Open")}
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
                        {canDelete(p) && (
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
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={12} className="muted-cell">
                    {safeProjects.length
                      ? hasActiveFilters
                        ? L("मिल्ने योजना भेटिएन। फिल्टर परिवर्तन गर्नुहोस् वा हटाउनुहोस्।", "No projects match these filters — adjust or clear them.")
                        : L("मिल्ने योजना भेटिएन।", "No projects match this filter.")
                      : L("अहिलेसम्म कुनै योजना दर्ता भएको छैन। नयाँ योजना थप्नुहोस् वा Excel बाट अपलोड गर्नुहोस्।", "No projects registered yet — add one or upload from Excel.")}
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
          <div className="modal gov-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head gov-modal-head">
              <div>
                <span className="section-eyebrow gov-eyebrow">{L("नयाँ योजना दर्ता", "New Project Registration")}</span>
                <h3>{L("+ नयाँ योजना थप्नुहोस्", "+ Add New Project")}</h3>
                <p>{L("योजनाको विवरण भर्नुहोस् — खाली लागत अनुमान कार्यक्षेत्र तयार हुनेछ।", "Enter the project details — a blank estimate workspace will be created.")}</p>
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
              <span>{L("वडा नं. (Ward)", "Ward No.")}</span>
              <select value={form.ward} onChange={(e) => setForm({ ...form, ward: e.target.value })}>
                <option value="">{L("वडा छान्नुहोस्…", "Select ward…")}</option>
                {wardOptions.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </label>
            <div className="modal-fields">
              <label className="field">
                <span>आर्थिक वर्ष (Fiscal Year)</span>
                <input value={form.fy} onChange={(e) => setForm({ ...form, fy: e.target.value })} placeholder="2083/084" />
              </label>
              <label className="field">
                <span>विनियोजित बजेट NRs. (Allocated Budget)</span>
                <input type="number" min="0" step="any" value={form.budget} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="—" />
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
              <button type="button" className="btn btn-outline" onClick={() => setAddOpen(false)}>{L("रद्द गर्नुहोस्", "Cancel")}</button>
              <button type="button" className="btn btn-primary" onClick={submitAdd}><Plus size={15} /> योजना थप्नुहोस् (Add Project)</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Edit Project modal ---------- */}
      {editTarget && (
        <div className="modal-backdrop print:hidden" onClick={() => setEditTarget(null)}>
          <div className="modal gov-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head gov-modal-head">
              <div>
                <span className="section-eyebrow gov-eyebrow">{L("योजना विवरण सम्पादन", "Edit Project Details")}</span>
                <h3>{L("योजना सम्पादन", "Edit Project")}</h3>
                <p>{L("योजनाको विवरण र विनियोजित बजेट अद्यावधिक गर्नुहोस्।", "Update the project details and allocated budget.")}</p>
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
              <span>{L("वडा नं. (Ward)", "Ward No.")}</span>
              <select value={editForm.ward} onChange={(e) => setEditForm({ ...editForm, ward: e.target.value })}>
                <option value="">{L("वडा छान्नुहोस्…", "Select ward…")}</option>
                {wardOptions.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </label>
            <div className="modal-fields">
              <label className="field">
                <span>आर्थिक वर्ष (Fiscal Year)</span>
                <input value={editForm.fy} onChange={(e) => setEditForm({ ...editForm, fy: e.target.value })} placeholder="2083/084" />
              </label>
              <label className="field">
                <span>विनियोजित बजेट NRs. (Allocated Budget)</span>
                <input type="number" min="0" step="any" value={editForm.budget} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setEditForm({ ...editForm, budget: e.target.value })} placeholder="—" />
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
              <button type="button" className="btn btn-outline" onClick={() => setEditTarget(null)}>{L("रद्द गर्नुहोस्", "Cancel")}</button>
              <button type="button" className="btn btn-primary" onClick={submitEdit}><Check size={15} /> अद्यावधिक गर्नुहोस् (Update Project)</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Excel import preview modal ---------- */}
      {importOpen && (
        <div className="modal-backdrop print:hidden" onClick={() => setImportOpen(false)}>
          <div className="modal pf-import-modal gov-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head gov-modal-head">
              <div>
                <span className="section-eyebrow gov-eyebrow">{L("Excel आयात पूर्वावलोकन", "Excel Import Preview")}</span>
                <h3>{L("योजना सूची पूर्वावलोकन", "Project List Preview")}</h3>
                <p>{importFileName} — {L("आयात गर्नु अघि विवरण जाँच गर्नुहोस्।", "Please verify the details before importing.")}</p>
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
                    <th>{L("योजना कोड", "Project Code")}</th>
                    <th>{L("योजनाको नाम", "Project Name")}</th>
                    <th>{L("वडा नं.", "Ward No.")}</th>
                    <th>{L("आर्थिक वर्ष", "Fiscal Year")}</th>
                    <th>{L("कार्यान्वयन विधि", "Execution Mode")}</th>
                    <th className="num">{L("विनियोजित बजेट (रु.)", "Allocated Budget (NRs.)")}</th>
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
                          <option value="user_committee">{L(EXECUTION_MODE_LABELS.user_committee.ne, EXECUTION_MODE_LABELS.user_committee.en)}</option>
                          <option value="contract">{L(EXECUTION_MODE_LABELS.contract.ne, EXECUTION_MODE_LABELS.contract.en)}</option>
                        </select>
                      </td>
                      <td className="num">{money(r.allocatedBudget)}</td>
                    </tr>
                  ))}
                  {!importRows.length && (
                    <tr><td colSpan={7} className="muted-cell">{L("यस फाइलमा कुनै योजना पङ्क्ति भेटिएन।", "No project rows found in this file.")}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="upload-footer">
              <span>{importRows.filter((r) => r.selected).length} {L("योजना आयात गर्न तयार", "projects ready to import")}</span>
              <button type="button" className="btn btn-primary gov-btn-primary" onClick={confirmImport}>
                <Check size={15} /> {L("सबै आयात गर्नुहोस्", "Import All")}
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
  const money = (n: number) => formatMoney(safeNumber(n), precision);
  const safeAllocated = safeNumber(allocatedBudget);
  const safeEstimate = safeNumber(estimateGrand);
  const safeContract = safeNumber(contractGrand);
  const reference = safeContract > 0 ? safeContract : safeEstimate;
  const balance = safeAllocated - reference;
  /* Over budget whenever the balance is negative (estimate/contract exceeds
     the allocated budget) — including when no budget has been allocated yet. */
  const over = balance < 0;
  const pct = safeAllocated > 0 ? Math.min(100, (reference / safeAllocated) * 100) : 0;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  // Keep the draft in sync if the budget changes externally (e.g. Edit Project modal).
  useEffect(() => {
    if (!editing) setDraft(safeAllocated ? String(safeAllocated) : "");
  }, [safeAllocated, editing]);

  const startEdit = () => {
    setDraft(safeAllocated ? String(safeAllocated) : "");
    setEditing(true);
  };
  const commitEdit = () => {
    onBudgetChange?.(safeNumber(parseMoney(draft)));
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
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitEdit();
                  if (e.key === "Escape") setEditing(false);
                }}
                placeholder="—"
              />
              <button type="button" className="icon-btn" title="Save (Enter)" onClick={commitEdit}><Check size={13} /></button>
              <button type="button" className="icon-btn" title="Cancel (Esc)" onClick={() => setEditing(false)}><X size={13} /></button>
            </span>
          ) : (
            <b>
              NRs. {money(safeAllocated)}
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
          <b>NRs. {money(safeNumber(reference))}</b>
        </span>
        <span className="pf-budget-compact-item">
          <span className="pf-budget-compact-label">{balance < 0 ? "बजेटभन्दा बढी (Over by)" : "बाँकी / बचत (Remaining)"}</span>
          <b className={balance < 0 ? "pf-neg" : "pf-pos"}>NRs. {money(safeNumber(balance))}</b>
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
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitEdit();
                  if (e.key === "Escape") setEditing(false);
                }}
                placeholder="—"
              />
              <button type="button" className="icon-btn" title="Save (Enter)" onClick={commitEdit}><Check size={14} /></button>
              <button type="button" className="icon-btn" title="Cancel (Esc)" onClick={() => setEditing(false)}><X size={14} /></button>
            </span>
          ) : (
            <b>
              NRs. {money(safeAllocated)}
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
          <b>NRs. {money(safeNumber(reference))}</b>
          <small>इस्टिमेट NRs. {money(safeEstimate)} · ठेक्का NRs. {money(safeContract)}</small>
        </div>
        <div>
          <span>बाँकी / बचत बजेट (Balance)</span>
          <b className={balance < 0 ? "pf-neg" : "pf-pos"}>NRs. {money(safeNumber(balance))}</b>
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
