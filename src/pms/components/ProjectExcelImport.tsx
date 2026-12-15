import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { Check, Upload, X } from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/pms/lib/format";
import {
  buildWardOptions,
  deriveStatus,
  emptyWorkspace,
  formatDisplayProjectCode,
  generateSequentialProjectCode,
  normalizeTotalWards,
  normalizeWardLocation,
  parseMoney,
  UNASSIGNED_WARD_VALUE,
  wardOptionValue,
  type ProjectRecord,
  type State,
} from "@/pms/lib/projects";
import { EXECUTION_MODE_LABELS, detectExecutionMode, ipcDeductionsForMode, type ExecutionMode } from "@/pms/lib/estimate";
import { executionModeConfig } from "@/pms/lib/constants";
import type { Language } from "@/pms/lib/translations";
import { DEFAULT_MUNICIPALITY, fiscalYearLongFor, municipalitySlug, normalizeMunicipality, type MunicipalityProfile } from "@/pms/lib/municipality";

/**
 * Excel project-list import (moved verbatim from the legacy ProjectPortfolio
 * register so the Executive Console landing keeps the feature without the
 * duplicate table). Parses .xlsx/.xls/.csv, shows a preview with per-row
 * execution-mode selects, and hands confirmed records to Index.tsx.
 */

type ImportRow = {
  /** Stable row identity (never derived from editable text) — used as the React key. */
  id: string;
  projectCode: string;
  projectName: string;
  wardLocation: string;
  fiscalYear: string;
  allocatedBudget: number;
  executionMode: ExecutionMode;
  selected: boolean;
};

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
      id: `import-${rows.length}`,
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

/** Download a sample project-list template (.xlsx) — sample rows use the active palika profile. */
export const downloadSampleTemplate = (profile?: MunicipalityProfile | null) => {
  const p = normalizeMunicipality(profile ?? DEFAULT_MUNICIPALITY);
  const slug = municipalitySlug(p).toUpperCase();
  const fy = fiscalYearLongFor(p);
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    ["Project Code", "Project Name", "Ward No.", "Fiscal Year", "Allocated Budget (NRs.)", "Execution Mode"],
    [`${slug}-${fy}-01`, `${p.nameEn} Administrative Building Construction`, wardOptionValue(3), fy, 4500000, "Contract / Tender"],
    [`${slug}-${fy}-02`, `${p.address} Road Gravelling`, wardOptionValue(5), fy, 2800000, "User Committee"],
    [`${slug}-${fy}-03`, "Community Drinking Water Pipeline Extension", wardOptionValue(2), fy, 1250000, "User Committee"],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [{ wch: 18 }, { wch: 52 }, { wch: 30 }, { wch: 14 }, { wch: 30 }, { wch: 34 }];
  XLSX.utils.book_append_sheet(wb, ws, "Project List");
  XLSX.writeFile(wb, "sample-project-list.xlsx");
};

export default function ProjectExcelImport({
  baseState,
  precision,
  language = "ne",
  onImportProjects,
  onNotify,
  currentUserId,
  triggerRef,
}: {
  baseState: State;
  precision: Precision;
  language?: Language;
  onImportProjects: (ps: ProjectRecord[]) => void;
  onNotify: (msg: string) => void;
  currentUserId?: string | null;
  /** Optional external ref — when provided, the parent renders its own trigger button and clicks this hidden input. */
  triggerRef?: React.RefObject<HTMLInputElement | null>;
}) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(safeNumber(n), precision);

  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importFileName, setImportFileName] = useState("");
  const ownInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = triggerRef ?? ownInputRef;

  const totalWards = normalizeTotalWards(
    (baseState as { totalWards?: number } | undefined)?.totalWards ??
      (baseState as { municipality?: MunicipalityProfile } | undefined)?.municipality?.totalWards,
  );

  /* Running pool of codes already taken (imported rows + generated ones)
     so sequential generation never collides within one import batch. */
  const takenCodesRef = useRef<Array<{ projectCode: string }>>([]);
  const nextImportCode = (fiscalYear: string): string => {
    const code = generateSequentialProjectCode(takenCodesRef.current, fiscalYear);
    takenCodesRef.current = [...takenCodesRef.current, { projectCode: code }];
    return code;
  };

  const makeRecord = (row: ImportRow): ProjectRecord => {
    // Defensive: baseState may be a raw/partial workspace — never read
    // `.project.year` off a possibly-missing `project` object.
    const fallbackYear = baseState?.project?.year || fiscalYearLongFor(normalizeMunicipality((baseState as { municipality?: MunicipalityProfile } | undefined)?.municipality));
    /* Standardize the imported ward: bare numbers ("3") become their
       official label; free-text addresses become Unassigned so they never
       surface as separate wards on the dashboard. */
    const wardLocation = normalizeWardLocation(row.wardLocation, totalWards);
    const base = emptyWorkspace(baseState, {
      name: row.projectName,
      location: wardLocation,
      year: row.fiscalYear || fallbackYear,
    });
    const ded = ipcDeductionsForMode(row.executionMode);
    const workspaceState = {
      ...base,
      executionMode: row.executionMode,
      quotedRates: executionModeConfig(row.executionMode).showContractorFields ? base.quotedRates : {},
      ipcBills: base.ipcBills.map((b) => ({ ...b, retentionPct: ded.retentionPct, tdsPct: ded.tdsPct })),
    };
    const fiscalYear = row.fiscalYear || fallbackYear;
    /* Keep a clean human-readable code from the sheet; when it is blank
       or an internal timestamp/UUID value, generate the next sequential
       municipal code instead (the internal DB id below is unchanged). */
    const cleanCode = formatDisplayProjectCode(row.projectCode);
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      projectCode: cleanCode || nextImportCode(fiscalYear),
      projectName: row.projectName,
      wardLocation,
      fiscalYear,
      allocatedBudget: row.allocatedBudget || 0,
      status: deriveStatus(workspaceState),
      workspaceState,
      /* The signed-in user creates this project — stamp ownership now so
         the owner-only Delete button shows immediately (the DB trigger
         also stamps created_by on insert as a backstop). */
      createdBy: currentUserId ?? null,
    };
  };

  const handleImportFile = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      onNotify(L("फाइल धेरै ठूलो छ (अधिकतम 10 MB)", "File too large (max 10 MB)"));
      return;
    }
    try {
      const bytes = await file.arrayBuffer();
      const book = XLSX.read(bytes, { type: "array" });
      if (!book.SheetNames.length) {
        onNotify(L("पढ्न सकिने सिट भेटिएन", "No readable worksheets found"));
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
        onNotify(L("कृपया नमुना टेम्प्लेट प्रयोग गर्नुहोस् — योजना स्तम्भहरू भेटिएनन्", "Project columns not found — please use the Sample Template"));
        return;
      }
      /* Seed the taken-code pool with the sheet's clean codes so generated
         sequential codes continue after them instead of colliding. */
      takenCodesRef.current = parsed
        .map((r) => formatDisplayProjectCode(r.projectCode))
        .filter(Boolean)
        .map((projectCode) => ({ projectCode }));
      setImportRows(parsed);
      setImportFileName(file.name);
      setImportOpen(true);
    } catch {
      onNotify(L("फाइल पढ्न सकिएन", "Unable to read this file"));
    }
  };

  const confirmImport = () => {
    const selected = importRows.filter((r) => r.selected && r.projectName.trim());
    if (!selected.length) {
      onNotify(L("कम्तीमा एउटा योजना छान्नुहोस्", "Select at least one project"));
      return;
    }
    onImportProjects(selected.map(makeRecord));
    setImportOpen(false);
    setImportRows([]);
    onNotify(L(`${selected.length} योजना आयात भयो`, `${selected.length} projects imported`));
  };

  return (
    <>
      {!triggerRef && (
        <button type="button" className="btn btn-outline" onClick={() => importInputRef.current?.click()}>
          <Upload size={15} /> {L("Excel बाट योजना अपलोड", "Upload Projects from Excel")}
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
                    <tr key={r.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) =>
                            setImportRows((rows) => rows.map((x, xi) => (xi === i ? { ...x, selected: e.target.checked } : x)))
                          }
                        />
                      </td>
                      <td>{formatDisplayProjectCode(r.projectCode) || "—"}</td>
                      <td>{r.projectName}</td>
                      <td>
                        <select
                          className="exec-mode-select"
                          value={normalizeWardLocation(r.wardLocation, totalWards)}
                          aria-label={`Ward for ${r.projectName}`}
                          onChange={(e) =>
                            setImportRows((rows) =>
                              rows.map((x, xi) => (xi === i ? { ...x, wardLocation: e.target.value } : x)),
                            )
                          }
                        >
                          {buildWardOptions(totalWards).map((w) => (
                            <option key={w} value={w}>{w}</option>
                          ))}
                          <option value={UNASSIGNED_WARD_VALUE}>{UNASSIGNED_WARD_VALUE}</option>
                        </select>
                      </td>
                      <td>{r.fiscalYear || "—"}</td>
                      <td>
                        <select
                          className={`exec-mode-select ${executionModeConfig(r.executionMode).isUserCommittee ? "exec-mode-uc" : "exec-mode-contract"}`}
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
    </>
  );
}
