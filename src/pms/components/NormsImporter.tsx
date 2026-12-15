import { useRef, useState } from "react";
import { Download, FileSpreadsheet, Lock, Upload } from "lucide-react";
import * as XLSX from "xlsx";
import { MASTER_LOCK_TOOLTIP } from "@/pms/lib/auth";

/**
 * Admin-only Import / Update Norms (.xlsx / .json) — Demo F/Y 2083/84.
 *
 * Lives inside NormsManager (Master Rates & Norms tab) rather than the
 * SettingsModal giant-line JSX in Index.tsx. It dispatches a
 * `golanjor-import-norms` window event; Index.tsx listens for it, verifies
 * the Engineer (Admin) role again, merges the rows by description into the
 * standard norms (preserving existing IDs so BOQ rows keep working), runs
 * them through `applyExactCoefficients`, and saves via the normal
 * localStorage + Supabase master-settings sync path.
 *
 * File format (template download below):
 *   Description | Unit | Sheet | NRM ID | Code | Nepali Name |
 *   UC Rate | Contractor Rate | Resources JSON
 * Resources JSON is a JSON object of resourceKey → coefficient per unit,
 * e.g. {"cement_tonne":0.35,"skilled_md":1.2}. Blank cells keep the
 * existing value for matched norms; new descriptions are added.
 */

export type ImportedNormRow = {
  desc: string;
  unit?: string;
  sheet?: 1 | 2;
  nrmId?: string;
  dorCode?: string;
  nameNe?: string;
  ucRate?: number;
  contractorRate?: number;
  resources?: Record<string, number>;
};

export const IMPORT_NORMS_EVENT = "golanjor-import-norms";

const TEMPLATE_HEADERS = [
  "Description",
  "Unit",
  "Sheet",
  "NRM ID",
  "Code",
  "Nepali Name",
  "UC Rate",
  "Contractor Rate",
  "Resources JSON",
];

const TEMPLATE_EXAMPLES: (string | number)[][] = [
  [
    "Norms DWSSM 17-2 — HDPE Pipe Laying & Jointing 20/25mm",
    "Rm",
    1,
    "NRM320",
    "DWSSM 17-2",
    "एच.डी.पी.ई. पाइप बिछ्याउने २०/२५ मि.मि.",
    4.04,
    4.65,
    JSON.stringify({ hdpe_20mm_rm: 1.05, skilled_md: 0.02, unskilled_md: 0.02 }),
  ],
  [
    "Norms DUDBC M9 24-6 — GI Barbed Wire Fencing 12 Gauge",
    "Rm",
    1,
    "NRM489",
    "DUDBC M9 24-6",
    "काँडेतार बार (१२ गेज)",
    82.92,
    92.78,
    JSON.stringify({ barbed_wire_12g_rm: 1.05, skilled_md: 0.03, unskilled_md: 0.03 }),
  ],
];

const clean = (v: unknown): string => String(v ?? "").trim();

const parseNum = (v: unknown): number | undefined => {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  const s = clean(v).replace(/,/g, "");
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};

const parseResources = (v: unknown): Record<string, number> | undefined => {
  const s = clean(v);
  if (!s) return undefined;
  try {
    const parsed = JSON.parse(s) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
    const out: Record<string, number> = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([k, val]) => {
      const n = parseNum(val);
      if (k.trim() && n !== undefined) out[k.trim()] = n;
    });
    return Object.keys(out).length ? out : undefined;
  } catch {
    return undefined;
  }
};

const colIndex = (headers: string[], ...names: string[]): number =>
  headers.findIndex((h) => names.some((n) => h.toLowerCase().includes(n.toLowerCase())));

const rowsFromMatrix = (matrix: unknown[][]): ImportedNormRow[] => {
  if (!matrix.length) return [];
  const headers = matrix[0].map((c) => clean(c));
  const descIdx = colIndex(headers, "description", "particulars", "work");
  const unitIdx = colIndex(headers, "unit");
  const sheetIdx = colIndex(headers, "sheet");
  const nrmIdx = colIndex(headers, "nrm");
  const codeIdx = colIndex(headers, "code");
  const nameNeIdx = colIndex(headers, "nepali", "name ne");
  const ucIdx = colIndex(headers, "uc rate", "user committee");
  const contractorIdx = colIndex(headers, "contractor");
  const resIdx = colIndex(headers, "resources");
  if (descIdx < 0) return [];
  const rows: ImportedNormRow[] = [];
  for (const row of matrix.slice(1)) {
    const desc = clean(row[descIdx]);
    if (!desc) continue;
    const sheetRaw = sheetIdx >= 0 ? clean(row[sheetIdx]) : "";
    const sheet: 1 | 2 | undefined = sheetRaw === "2" || /road/i.test(sheetRaw) ? 2 : sheetRaw === "1" || /building/i.test(sheetRaw) ? 1 : undefined;
    rows.push({
      desc,
      unit: unitIdx >= 0 ? clean(row[unitIdx]) || undefined : undefined,
      sheet,
      nrmId: nrmIdx >= 0 ? clean(row[nrmIdx]) || undefined : undefined,
      dorCode: codeIdx >= 0 ? clean(row[codeIdx]) || undefined : undefined,
      nameNe: nameNeIdx >= 0 ? clean(row[nameNeIdx]) || undefined : undefined,
      ucRate: ucIdx >= 0 ? parseNum(row[ucIdx]) : undefined,
      contractorRate: contractorIdx >= 0 ? parseNum(row[contractorIdx]) : undefined,
      resources: resIdx >= 0 ? parseResources(row[resIdx]) : undefined,
    });
  }
  return rows;
};

const rowsFromJson = (parsed: unknown): ImportedNormRow[] => {
  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { norms?: unknown }).norms)
      ? ((parsed as { norms: unknown[] }).norms)
      : [];
  const rows: ImportedNormRow[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const desc = clean(o.desc ?? o.description ?? o.name);
    if (!desc) continue;
    const sheetRaw = clean(o.sheet);
    rows.push({
      desc,
      unit: clean(o.unit) || undefined,
      sheet: sheetRaw === "2" ? 2 : sheetRaw === "1" ? 1 : undefined,
      nrmId: clean(o.nrmId) || undefined,
      dorCode: clean(o.dorCode ?? o.code) || undefined,
      nameNe: clean(o.nameNe) || undefined,
      ucRate: parseNum(o.ucRate),
      contractorRate: parseNum(o.contractorRate),
      resources: parseResources(o.resources) ?? (o.resources && typeof o.resources === "object" && !Array.isArray(o.resources) ? (o.resources as Record<string, number>) : undefined),
    });
  }
  return rows;
};

type Props = { isAdmin?: boolean; language?: "ne" | "en" };

export default function NormsImporter({ isAdmin = false, language = "ne" }: Props) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const downloadTemplate = () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...TEMPLATE_EXAMPLES]);
    ws["!cols"] = [
      { wch: 52 }, { wch: 10 }, { wch: 8 }, { wch: 12 }, { wch: 18 },
      { wch: 34 }, { wch: 12 }, { wch: 16 }, { wch: 60 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Norms Import");
    XLSX.writeFile(wb, "norms-import-template.xlsx");
  };

  const handleFile = async (file: File) => {
    if (!isAdmin) return;
    if (file.size > 10 * 1024 * 1024) {
      setMessage(L("फाइल धेरै ठूलो छ (अधिकतम 10 MB)।", "File too large (max 10 MB)."));
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      let rows: ImportedNormRow[] = [];
      if (/\.json$/i.test(file.name) || file.type === "application/json") {
        rows = rowsFromJson(JSON.parse(await file.text()));
      } else {
        const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const first = book.SheetNames[0];
        if (!first) throw new Error("empty");
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[first], { header: 1, defval: "", raw: true });
        rows = rowsFromMatrix(matrix as unknown[][]);
      }
      if (!rows.length) {
        setMessage(L("कुनै नर्म्स भेटिएन — Description स्तम्भ भएको टेम्पलेट प्रयोग गर्नुहोस्।", "No norms found — use the template with a Description column."));
        return;
      }
      window.dispatchEvent(new CustomEvent(IMPORT_NORMS_EVENT, { detail: { rows } }));
      setMessage(L(`${rows.length} नर्म्स पठाइयो — लागू हुँदैछ…`, `${rows.length} norms sent — applying…`));
    } catch {
      setMessage(L("फाइल पढ्न सकिएन — मान्य .xlsx / .json फाइल छान्नुहोस्।", "Could not read the file — choose a valid .xlsx / .json file."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="norms-importer print:hidden">
      <div className="norms-importer-head">
        <div>
          <h4>{L("नर्म्स आयात / अद्यावधिक", "Import / Update Norms")}</h4>
          <p>
            {L(
              ".xlsx वा .json फाइल अपलोड गर्नुहोस् — Description मिल्ने नर्म्स अद्यावधिक हुन्छन्, नयाँहरू थपिन्छन्। खाली सेलहरूमा पुरानो मान कायम रहन्छ।",
              "Upload .xlsx/.json — matching descriptions update, new ones are added. Blank cells keep existing values.",
            )}
          </p>
        </div>
        {!isAdmin && (
          <span className="norms-locked-badge" title={MASTER_LOCK_TOOLTIP}>
            <Lock size={13} /> Read-Only
          </span>
        )}
      </div>
      <div className="norms-importer-actions">
        <button type="button" className="btn btn-outline" onClick={downloadTemplate}>
          <Download size={15} /> {L("टेम्पलेट डाउनलोड (.xlsx)", "Download Template (.xlsx)")}
        </button>
        <label className={`btn btn-primary norms-import-btn ${!isAdmin || busy ? "disabled" : ""}`} title={!isAdmin ? MASTER_LOCK_TOOLTIP : undefined}>
          <Upload size={15} /> {busy ? L("पढ्दैछ…", "Reading…") : L("नर्म्स फाइल छान्नुहोस् (.xlsx / .json)", "Choose Norms File (.xlsx / .json)")}
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.json,application/json"
            disabled={!isAdmin || busy}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.currentTarget.value = "";
              if (f) void handleFile(f);
            }}
          />
        </label>
      </div>
      <p className="form-hint">
        <FileSpreadsheet size={13} /> {L("स्तम्भहरू", "Columns")}: Description · Unit · Sheet (1/2) · NRM ID · Code · Nepali Name ·
        UC Rate · Contractor Rate · Resources JSON — {L("उदा.", "e.g.")} {"{ \"cement_tonne\": 0.35, \"skilled_md\": 1.2 }"}
      </p>
      {message && <p className="norms-importer-msg" role="status">{message}</p>}
      {!isAdmin && <p className="form-hint">{MASTER_LOCK_TOOLTIP}</p>}
    </div>
  );
}
