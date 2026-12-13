import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Printer, Package, Users, Cog, FileSpreadsheet, Search, ListOrdered, BadgeCheck, Calculator, BookOpen } from "lucide-react";
import type { ExecutionMode, IpcBoqItem } from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";
import type { Language } from "@/lib/translations";
import { OFFICIAL_OVERHEAD_PCT, OFFICIAL_CORE_RATES } from "@/data/rates";
import { OFFICIAL_CODE_BY_REF } from "@/data/norms";
import { EstimateSignatureBlock, PrintSignatureFooter } from "@/components/SignatureBlocks";
import { pickPrintLabel } from "@/lib/printLabels";
import { useExecutionMode } from "@/context/ExecutionModeContext";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import type { LetterheadSettings } from "@/lib/letterhead";
import { municipalityNameFor, type MunicipalityProfile } from "@/lib/municipality";
import type { DistrictEquipmentInputs, DorEquipmentNorm } from "@/data/dorEquipment";
import type { NormItem } from "@/lib/norms-types";
import OfficialLetterhead from "@/components/OfficialLetterhead";
import SpecDrawer, { SpecButton, type SpecItemRef } from "@/components/SpecDrawer";
import RateAnalysisNormSelector from "@/components/RateAnalysisNormSelector";
import DecimalInput from "@/components/DecimalInput";
import { setPrintTabClass, consumeFocusRateRow, clearFocusRateRow, requestFocusRateRow, isBundlePrintClass } from "@/lib/printCoordination";

type ResourceRow = { key: string; label: string; unit: string; qty: number; rate: number; amount: number; unmapped?: boolean };

/** One row of the official Approved Rate Summary Schedule (दररेट सारांश सूची). */
export type RateSummaryRow = {
  /** Official NRM ID (e.g. "NRM320") — "" when the norm has no registered code. */
  nrmId: string;
  /** DOR / DUDBC / DWSSM reference code (e.g. "DWSSM 17-2"). */
  code: string;
  /** Work description (English, from the norm description). */
  name: string;
  /** Nepali work name alias (search + display). */
  nameNe?: string;
  unit: string;
  /** Live computed unit rate from resources × Master Rates (NRs.). */
  computedRate: number;
  /** Approved User Committee rate (NRs.) — official schedule value when registered. */
  ucRate?: number;
  /** Approved Contractor rate (NRs.) — official schedule value when registered. */
  contractorRate?: number;
  /** True when the norm carries an official NRM ID (प्रमाणित / Verified). */
  verified: boolean;
};

type Props = {
  /** Departmental BOQ items (qty × estimate rate). */
  items: IpcBoqItem[];
  /** Per-item resource breakdown (norm resources × qty) for the rate-analysis print. */
  itemResources: Array<{ rowId: string; desc: string; unit: string; qty: number; rate: number; resources: ResourceRow[]; nrmId?: string; dorCode?: string }>;
  materials: ResourceRow[];
  labour: ResourceRow[];
  equipment: ResourceRow[];
  precision: Precision;
  language: Language;
  /** Full norms library for the दररेट सारांश तालिका (Rate Summary Schedule) sub-tab. */
  summaryRows?: RateSummaryRow[];
  /** Staff directory for the summary signature block (तयार गर्ने / जाँच गर्ने / स्वीकृत गर्ने). */
  staffDirectory?: StaffDirectory;
  /** Recorded workflow events — preferred signature source. */
  workflow?: WorkflowState;
  /** Legacy editable signature fields (Estimate/Cost Report screen block). */
  signatures?: { prepared: { name: string; designation: string; date?: string }; checked: { name: string; designation: string; date?: string }; approved: { name: string; designation: string; date?: string } };
  /** Official print letterhead shown at the top of the printed summary schedule. */
  letterhead?: LetterheadSettings | null;
  /** Palika profile (Settings) — drives the rate-summary print heading. */
  municipality?: MunicipalityProfile | null;
  /** Fiscal year label for the schedule heading (e.g. "2083/84"). */
  fiscalYear?: string;
  /** Opens the DoR Plant & Machinery Hourly Rate Calculator (Tab 3 button). */
  onOpenDorCalculator?: () => void;
  /** Bilingual driver for the norm selector: pure Nepali (user_committee) / pure English (contract). */
  executionMode?: ExecutionMode;
  /** Full norms library for the DWRI/DOR/DUDBC norm selector. */
  norms?: NormItem[];
  /** Master rates map (for selector unit-rate preview). */
  rates?: Record<string, number>;
  resourceLabel?: (key: string) => string;
  resourceCategory?: (key: string) => "material" | "labour" | "equipment";
  /** True only for engineer_admin — gates saving DoR district inputs. */
  isAdmin?: boolean;
  /** Saved district inputs (master_settings.rates.dor_equipment_inputs). */
  dorEquipmentInputs?: DistrictEquipmentInputs;
  /** Persist district inputs (engineer_admin only) without overwriting existing rates. */
  onSaveDorEquipmentInputs?: (inputs: DistrictEquipmentInputs) => void;
  /** Apply calculated DoR hourly rates into Master Rates (engineer_admin only). */
  onApplyToMasterRates?: (rates: Record<string, number>) => void;
  /** Change the norm of a BOQ row (selector pick). */
  onChangeNorm?: (rowId: string, normId: string) => void;
  /** True when the project workflow is Draft — sub_engineer may select norms only then. */
  isDraft?: boolean;
  /** Append a DoR equipment row to a BOQ item's norm resources. */
  onApplyEquipment?: (rowId: string, norm: DorEquipmentNorm, totalHourlyRate: number) => void;
  /** Per-project Tab 3 rate overrides (rowId → resourceKey → NRs.). */
  rateOverrides?: Record<string, Record<string, number>>;
  /** Edit a resource rate for ONE project item (never writes master_settings). */
  onRateOverride?: (rowId: string, key: string, value: number) => void;
  /** Clear all per-project overrides for an item (back to master rates). */
  onClearRateOverrides?: (rowId: string) => void;
  /** Norm ids that are the current user's own pending proposals (local use,
      badged "Pending Admin Approval" in the selector). */
  pendingNormIds?: string[];
  /** True for sub_engineer — shows "+ Propose New Norm" in the selector. */
  canPropose?: boolean;
  /** Opens the propose-norm form (Settings → Rates & Norms panel). */
  onProposeNorm?: () => void;
  /**
   * Full Estimate Package bundle print: consolidate identical norms
   * (norm_code + description + unit) into ONE analysis at the net
   * accumulated quantity (matching AoC), drop non-positive standalone
   * analyses, and never print the Approved Rate Summary Schedule.
   * Screen behaviour is unchanged when false/undefined.
   */
  bundlePrint?: boolean;
};

type SubTab = "analysis" | "materials" | "summary";

type SummaryCategory = "all" | "road" | "building" | "water" | "masonry";

/** Classify a summary row into a schedule category from its code + description. */
const summaryCategoryOf = (row: RateSummaryRow): Exclude<SummaryCategory, "all"> => {
  const code = String(row.code ?? "").toUpperCase();
  const text = `${row.name} ${row.nameNe ?? ""}`.toLowerCase();
  if (/DWSSM|DWSS|DWRI/.test(code) || /hdpe|gi pipe|pipe laying|trench excavation/.test(text)) return "water";
  if (/gabion|masonry|soling|pointing|stone|brick|cseb/.test(text)) return "masonry";
  if (/^DOR\b/.test(code) || /roadway|sub-?base|gsb|wbm|macadam|culvert|embankment|landslide|hill side drain|drain clearance|hand pack|cobble|dismantling/.test(text)) return "road";
  return "building";
};

/** Resource category for the official Demo print grouping. */
const categoryOf = (key: string): "material" | "labour" | "equipment" =>
  key.endsWith("_md") ? "labour" : key.endsWith("_hr") ? "equipment" : "material";

/** Split a stored norm description into its reference prefix and work name. */
const splitDesc = (desc: string): { ref: string; name: string } => {
  const s = String(desc ?? "");
  const idx = s.indexOf(" — ");
  if (idx > 0) return { ref: s.slice(0, idx).trim(), name: s.slice(idx + 3).trim() };
  return { ref: "", name: s.trim() };
};

/**
 * Tab 3 — दर विश्लेषण र सामग्री (Rate Analysis & Materials):
 *  (A) Item Rate Analysis — official Demo format per item:
 *      सामाग्री / जनशक्ति / मेसिन subtotals, उपकरण खर्च % (15% overhead),
 *      अन्तिम जम्मा, निर्माणकर्ता एकाइ दर (१५.००% ओभरहेड सहित) and
 *      उपभोक्ता समिति एकाइ दर. Single-item and full-rate print buttons.
 *  (B) Consolidated Materials (Tonnes & Bags), Manpower (md), Equipment (Hours).
 */
export default function RateAnalysisPanel({ items, itemResources, materials, labour, equipment, precision, language, summaryRows, staffDirectory, workflow, signatures, letterhead, municipality, fiscalYear, onOpenDorCalculator, executionMode, norms, rates, resourceLabel, resourceCategory, isAdmin = false, dorEquipmentInputs, onSaveDorEquipmentInputs, onApplyToMasterRates, onChangeNorm, onApplyEquipment, isDraft = true, rateOverrides, onRateOverride, onClearRateOverrides, pendingNormIds, canPropose, onProposeNorm, bundlePrint = false }: Props) {
  const [subTab, setSubTab] = useState<SubTab>("analysis");
  const [printItemId, setPrintItemId] = useState<string | null>(null);
  /** Technical specification drawer (DUDBC/DOR measurement rules) — item currently shown. */
  const [specItem, setSpecItem] = useState<SpecItemRef | null>(null);
  const [summarySearch, setSummarySearch] = useState("");
  const [summaryCategory, setSummaryCategory] = useState<SummaryCategory>("all");
  /** DWRI/DOR/DUDBC norm selector target row (null = closed). */
  const [selectorRowId, setSelectorRowId] = useState<string | null>(null);
  const ne = language === "ne";
  /* Bundle mode: explicit prop wins; otherwise fall back to the
     `bundle-print` body class stamped by Index.tsx before printing
     (the bundle usage sits on a giant single-line JSX block). */
  const isBundlePrint = bundlePrint || isBundlePrintClass();
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  /* Execution mode from the provider (Index.tsx wraps the workspace);
     the `executionMode` prop is kept only for backward compatibility. */
  const { mode: execMode, isUserCommittee: isUC, currency: cur } = useExecutionMode();
  /* Mode-pure printed labels (Tender = English, UC = Nepali) — print output
     follows the execution mode, not the screen language toggle. */
  const PL = (neText: string, enText: string) => pickPrintLabel(execMode, neText, enText);
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);

  /* Defensive copies — legacy/partial data must never crash the render. */
  const safeItems = (Array.isArray(items) ? items : []).filter((it) => !!it && typeof it === "object");
  const safeItemResources = (Array.isArray(itemResources) ? itemResources : [])
    .filter((it) => !!it && typeof it === "object")
    .map((it) => ({ ...it, resources: (Array.isArray(it.resources) ? it.resources : []).filter((r) => !!r && typeof r === "object") }));
  const safeMaterials = (Array.isArray(materials) ? materials : []).filter((r) => !!r && typeof r === "object");
  const safeLabour = (Array.isArray(labour) ? labour : []).filter((r) => !!r && typeof r === "object");
  const safeEquipment = (Array.isArray(equipment) ? equipment : []).filter((r) => !!r && typeof r === "object");

  /* Bundle print consolidation: identical norms (norm_code + description +
     unit) merge into ONE analysis at the net accumulated quantity
     (matching AoC) — never 3 separate sheets for Norms 9.41-A(i) / 20.9,
     and never a standalone negative-qty analysis with a 0.00 unit rate.
     Resources are summed per key; the unit rate is recomputed from the
     net quantity. Screen rendering keeps the per-row analyses. */
  const displayItemResources = useMemo(() => {
    if (!isBundlePrint) return safeItemResources;
    const normKeyOf = (it: (typeof safeItemResources)[number]): string => {
      const { ref } = splitDesc(it.desc);
      const official = ref ? OFFICIAL_CODE_BY_REF[ref] : undefined;
      const code = String(it.nrmId || official?.nrmId || it.dorCode || official?.dorCode || ref || "").trim().toLowerCase();
      const desc = String(it.desc ?? "").trim().replace(/\s+/g, " ").toLowerCase();
      const unit = String(it.unit ?? "").trim().toLowerCase();
      return `${code}|${desc}|${unit}`;
    };
    const groups = new Map<string, (typeof safeItemResources)[number]>();
    safeItemResources.forEach((it) => {
      const key = normKeyOf(it);
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, {
          ...it,
          qty: Number(it.qty) || 0,
          resources: it.resources.map((r) => ({ ...r })),
        });
        return;
      }
      existing.qty = (Number(existing.qty) || 0) + (Number(it.qty) || 0);
      const byKey = new Map(existing.resources.map((r) => [r.key, r]));
      it.resources.forEach((r) => {
        const cur = byKey.get(r.key);
        if (cur) {
          cur.qty = (Number(cur.qty) || 0) + (Number(r.qty) || 0);
          cur.amount = (Number(cur.amount) || 0) + (Number(r.amount) || 0);
          if (r.rate) cur.rate = r.rate;
          if (r.unmapped === false) cur.unmapped = false;
        } else {
          const copy = { ...r };
          existing.resources.push(copy);
          byKey.set(r.key, copy);
        }
      });
    });
    return Array.from(groups.values()).filter((it) => (Number(it.qty) || 0) > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBundlePrint, JSON.stringify(safeItemResources)]);

  const printFull = () => {
    setPrintItemId(null);
    setPrintTabClass("resources");
    window.setTimeout(() => window.print(), 60);
  };

  const printSingle = (rowId: string) => {
    setPrintItemId(rowId);
    setPrintTabClass("resources");
    window.setTimeout(() => window.print(), 60);
  };

  const printSummary = () => {
    setPrintItemId(null);
    setPrintTabClass("resources");
    window.setTimeout(() => window.print(), 60);
  };

  /* दररेट सारांश तालिका (Approved Rate Summary Schedule) — filtered rows. */
  const safeSummaryRows = useMemo(
    () => (Array.isArray(summaryRows) ? summaryRows.filter((r) => !!r && typeof r === "object") : []),
    [summaryRows],
  );
  const filteredSummaryRows = useMemo(() => {
    const q = summarySearch.trim().toLowerCase();
    return safeSummaryRows.filter((r) => {
      if (summaryCategory !== "all" && summaryCategoryOf(r) !== summaryCategory) return false;
      if (!q) return true;
      return `${r.nrmId} ${r.code} ${r.name} ${r.nameNe ?? ""} ${r.unit}`.toLowerCase().includes(q);
    });
  }, [safeSummaryRows, summarySearch, summaryCategory]);

  /* Reset the single-item print filter after printing so later prints show all items. */
  useEffect(() => {
    const reset = () => setPrintItemId(null);
    window.addEventListener("afterprint", reset);
    return () => window.removeEventListener("afterprint", reset);
  }, []);

  /* Jump-to-item: EstimateSheet's "View Rate Analysis" link requests focus
     on the target rowId via the coordination store and switches to this
     tab — scroll to it and highlight. */
  useEffect(() => {
    const targetId = consumeFocusRateRow();
    if (!targetId) return;
    setSubTab("analysis");
    const timer = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-rowid="${CSS.escape(targetId)}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        el.classList.add("gov-rate-item-focus");
        window.setTimeout(() => el.classList.remove("gov-rate-item-focus"), 2600);
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  const resourceSection = (
    title: string,
    icon: ReactNode,
    rows: ResourceRow[],
    qtyHead: string,
    emptyText: string,
  ) => (
    <div className="report-section print-section">
      <div className="report-title">
        <div>
          <span className="report-letter print:hidden">{icon}</span>
          <div>
            <h3>{title}</h3>
          </div>
        </div>
        <span className="row-count print:hidden">{rows.length} resources</span>
      </div>
      <div className="table-wrap">
        <table className="report-table">
          <thead>
            <tr>
              <th>{PL("स्रोत", "Resource")}</th>
              <th>{PL("एकाइ", "Unit")}</th>
              <th className="num">{qtyHead}</th>
              <th className="num">{PL(`दर (${cur})`, `Rate (${cur})`)}</th>
              <th className="num">{PL(`रकम (${cur})`, `Amount (${cur})`)}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              /* Official core-rate fallback so HYSD Rebar 10–20mm shows
                 100,000.00 in the Rate column instead of a blank. */
              const officialRate = OFFICIAL_CORE_RATES[r.key];
              const resolvedRate = Number(r.rate) > 0 ? Number(r.rate) : officialRate;
              const isUnmapped = r.unmapped === true && resolvedRate === undefined;
              return (
              <tr key={r.key}>
                <td>
                  {r.label}
                  {(r.key === "cement_tonne" || r.key === "cement_ppc_tonne") && <small className="bag-note">{fmt(r.qty * 20)} {L("बोरा (५० के.जी.)", "bags (50 kg)")}</small>}
                </td>
                <td>{r.unit}</td>
                <td className="num">{fmt(r.qty)}</td>
                <td className="num">{isUnmapped ? <span className="no-rate-mapped" title={L("यो स्रोतका लागि कुनै दर म्याप गरिएको छैन — मास्टर दररेटमा थप्नुहोस्।", "No rate is mapped for this resource — add it in Master Rates.")}>{L("दर म्याप छैन", "No rate mapped")}</span> : money(resolvedRate ?? r.rate)}</td>
                <td className="num strong">{money(r.amount)}</td>
              </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="muted-cell">{emptyText}</td>
              </tr>
            )}
            {/* Total in <tbody> (not <tfoot>) so it prints once. */}
            {rows.length > 0 && (
              <tr>
                <td colSpan={4}>{PL("जम्मा", "Total")}</td>
                <td className="num strong">{money(rows.reduce((s, r) => s + (Number(r.amount) || 0), 0))}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="suite-panel print-area" data-print-area="resources">
      <OfficialLetterhead letterhead={letterhead} municipality={municipality} />
      {staffDirectory && (
        <PrintSignatureFooter kind="estimate" directory={staffDirectory} workflow={workflow} signatures={signatures} executionMode={execMode} />
      )}
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{L("४. दर विश्लेषण र सामग्री", "4. Rate Analysis & Materials")}</div>
          <h2>{L("दर विश्लेषण र सामग्री", "Rate Analysis & Materials")}</h2>
          <p>
            {L(
              "प्रत्येक आइटमको दर विश्लेषण (स्रोत गुणांक × दररेट) र एकीकृत सामग्री, जनशक्ति तथा मेसिनरी विवरण।",
              "Per-item rate analysis (resource coefficients × master rates) plus consolidated materials, manpower and equipment.",
            )}
          </p>
        </div>
        <div className="heading-actions print:hidden">
          {onOpenDorCalculator && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                clearFocusRateRow();
                onOpenDorCalculator();
              }}
            >
              <Calculator size={15} /> {L("सडक विभाग मेसिनरी दररेट क्याल्कुलेटर", "DoR Plant & Machinery Calculator")}
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={printFull}>
            <Printer size={15} /> {L("पूर्ण दर विश्लेषण प्रिन्ट", "Print Full Rate Analysis")}
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="gov-subtabs print:hidden" role="tablist" aria-label={L("दर विश्लेषण उप-ट्याब", "Rate analysis sub-tabs")}>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "analysis"}
          className={`gov-subtab ${subTab === "analysis" ? "active" : ""}`}
          onClick={() => setSubTab("analysis")}
        >
          <FileSpreadsheet size={15} /> {L("विस्तृत दर विश्लेषण", "Detailed Rate Analysis")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "materials"}
          className={`gov-subtab ${subTab === "materials" ? "active" : ""}`}
          onClick={() => setSubTab("materials")}
        >
          <Package size={15} /> {L("(ख) योजना सामग्री र जनशक्ति", "(B) Consolidated Materials & Manpower")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "summary"}
          className={`gov-subtab ${subTab === "summary" ? "active" : ""}`}
          onClick={() => setSubTab("summary")}
        >
          <ListOrdered size={15} /> {L("दररेट सारांश तालिका", "Summary Rate Table")}
        </button>
      </div>

      {/* (A) Item Rate Analysis — official Demo format */}
      <div className={subTab === "analysis" ? "" : "gov-subtab-hidden"}>
        {displayItemResources.map((it, idx) => {
          const isPrintTarget = printItemId === it.rowId;
          const hiddenByPrint = printItemId !== null && !isPrintTarget;
          const { ref, name } = splitDesc(it.desc);
          const official = OFFICIAL_CODE_BY_REF[ref];
          const nrmId = it.nrmId || official?.nrmId || "";
          const dorCode = it.dorCode || official?.dorCode || "";
          const perUnit = (r: ResourceRow) => (it.qty > 0 ? r.qty / it.qty : 0);
          const matRows = it.resources.filter((r) => categoryOf(r.key) === "material");
          const labRows = it.resources.filter((r) => categoryOf(r.key) === "labour");
          const eqRows = it.resources.filter((r) => categoryOf(r.key) === "equipment");
          const sumOf = (rows: ResourceRow[]) => rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
          const matTotal = sumOf(matRows);
          const labTotal = sumOf(labRows);
          const eqTotal = sumOf(eqRows);
          const direct = matTotal + labTotal + eqTotal;
          /* Execution-mode overhead: contract = 15% contractor overhead;
             user_committee = 0% (mirrors the workspace engine totals). */
          const overheadPct = isUC ? 0 : OFFICIAL_OVERHEAD_PCT;
          const overheadAmt = (direct * overheadPct) / 100;
          const finalTotal = direct + overheadAmt;
          const contractorRate = it.qty > 0 ? finalTotal / it.qty : 0;
          const ucRate = it.qty > 0 ? direct / it.qty : 0;
          const rowOverrides = rateOverrides?.[it.rowId] ?? {};
          const hasOverrides = Object.keys(rowOverrides).length > 0;
          const groupRows = (rows: ResourceRow[]) =>
            rows.map((r) => {
              const overridden = rowOverrides[r.key] !== undefined;
              const masterRate = rates?.[r.key];
              /* Official core-rate fallback (e.g. HYSD Rebar 10–20mm =
                 100,000.00/tonne) so a mapped resource never prints a
                 blank Rate cell in the bundle. */
              const officialRate = OFFICIAL_CORE_RATES[r.key];
              const resolvedRate = Number(r.rate) > 0 ? Number(r.rate) : officialRate;
              const unmapped =
                !overridden &&
                resolvedRate === undefined &&
                (r.unmapped === true || (r.rate === 0 && masterRate === undefined));
              return (
              <tr key={r.key} className={overridden ? "gov-rate-row-overridden" : ""}>
                <td>{r.label}{overridden && <span className="gov-rate-override-badge" title={L("यो योजनाका लागि मात्र परिवर्तन गरिएको दर", "Rate overridden for this project only")}>{L("योजना दर", "Project rate")}</span>}{unmapped && <span className="no-rate-mapped" title={L("यो स्रोतका लागि कुनै दर म्याप गरिएको छैन — मास्टर दररेटमा थप्नुहोस्।", "No rate is mapped for this resource — add it in Master Rates.")}>{L("दर म्याप छैन", "No rate mapped")}</span>}</td>
                <td>{r.unit}</td>
                <td className="num">{fmt(perUnit(r))}</td>
                <td className="num">{fmt(r.qty)}</td>
                <td className="num">
                  {onRateOverride && !isBundlePrint ? (
                    <span className="rate-inline-wrap gov-rate-edit-wrap">
                      <DecimalInput
                        data-field={`rate-override:${it.rowId}:${r.key}`}
                        value={r.rate || 0}
                        placeholder="—"
                        onChange={(n) => onRateOverride(it.rowId, r.key, n)}
                        aria-label={`${r.label} rate`}
                        title={masterRate !== undefined ? `${L("मुख्य दर", "Master rate")}: ${money(masterRate)}` : undefined}
                      />
                    </span>
                  ) : unmapped ? (
                    <span className="no-rate-mapped">{L("दर म्याप छैन", "No rate mapped")}</span>
                  ) : (
                    money(resolvedRate ?? r.rate)
                  )}
                </td>
                <td className="num strong">{money(r.amount)}</td>
              </tr>
              );
            });
          return (
            <div
              key={it.rowId}
              data-rowid={it.rowId}
              className={`report-section print-section gov-rate-item ${hiddenByPrint ? "gov-rate-item-hidden" : ""} ${isPrintTarget ? "gov-rate-item-print-target" : ""}`}
            >
              <div className="report-title">
                <div>
                  <span className="report-letter print:hidden">{idx + 1}</span>
                  <div>
                    <h3>{it.desc}</h3>
                    <p>
                      {nrmId && <span className="gov-rate-nrm">{nrmId}</span>}
                      {dorCode && <span className="gov-rate-dor">{dorCode}</span>}
                      {PL("परिमाण", "Qty")} {fmt(it.qty)} {it.unit} · {PL("एकाइ दर", "Unit Rate")} {cur} {money(it.rate)}
                    </p>
                  </div>
                </div>
                <div className="gov-rate-item-actions print:hidden">
                  {/* Always shown: when `norms` is not passed inline (the
                      main page renders this panel on a giant single-line
                      JSX block), the click dispatches
                      "rate-analysis-open-selector" and Index.tsx opens the
                      injected selector with the full norms library. */}
                  <button
                    type="button"
                    className="btn btn-outline print:hidden"
                    onClick={() => {
                      requestFocusRateRow(it.rowId);
                      /* When the full norms library is passed inline, this
                         panel's own selector opens; otherwise Index.tsx's
                         injected selector opens via the event. Never both. */
                      if (norms && norms.length > 0) {
                        setSelectorRowId(it.rowId);
                      } else {
                        window.dispatchEvent(new CustomEvent("rate-analysis-open-selector", { detail: { rowId: it.rowId } }));
                      }
                    }}
                    title={L("DWRI / DOR / DUDBC नर्म्स छान्नुहोस्", "Select a DWRI / DOR / DUDBC norm")}
                  >
                    <BookOpen size={14} /> {L("नर्म्स छान्नुहोस्", "Select Norm")}
                  </button>
                  {onOpenDorCalculator && (
                    <button
                      type="button"
                      className="btn btn-outline print:hidden"
                      onClick={() => {
                          requestFocusRateRow(it.rowId);
                          onOpenDorCalculator();
                        }}
                      title={L("यो आइटमका लागि DoR मेसिनरी दर गणना गर्नुहोस्", "Calculate DoR machinery rate for this item")}
                    >
                      <Calculator size={14} /> {L("DoR क्याल्कुलेटर", "DoR Calculator")}
                    </button>
                  )}
                  <SpecButton
                    isUC={ne}
                    onClick={() => setSpecItem({ desc: it.desc, unit: it.unit, ref: ref || undefined })}
                  />
                  <button
                    type="button"
                    className="btn btn-outline print:hidden"
                    onClick={() => printSingle(it.rowId)}
                    title={L("यो आइटम मात्र प्रिन्ट गर्नुहोस्", "Print only this item")}
                  >
                    <Printer size={14} /> {L("यो आइटम प्रिन्ट", "Print Item")}
                  </button>
                </div>
              </div>
              <div className="table-wrap">
                <table className="report-table gov-rate-official">
                  <thead>
                    <tr>
                      <th>{PL("स्रोत", "Resource")}</th>
                      <th>{PL("एकाइ", "Unit")}</th>
                      <th className="num">{PL("प्रति एकाइ परिमाण", "Qty per Unit")}</th>
                      <th className="num">{PL("कुल परिमाण", "Total Qty")}</th>
                      <th className="num">{PL(`दर (${cur})`, `Rate (${cur})`)}</th>
                      <th className="num">{PL(`रकम (${cur})`, `Amount (${cur})`)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matRows.length > 0 && (
                      <>
                        <tr className="gov-rate-group-head"><td colSpan={6}>{PL("सामाग्री", "Materials")}</td></tr>
                        {groupRows(matRows)}
                        <tr className="gov-rate-subtotal">
                          <td colSpan={5}>{PL("सामाग्री जम्मा", "Materials Subtotal")}</td>
                          <td className="num strong">{money(matTotal)}</td>
                        </tr>
                      </>
                    )}
                    {labRows.length > 0 && (
                      <>
                        <tr className="gov-rate-group-head"><td colSpan={6}>{PL("जनशक्ति", "Labour")}</td></tr>
                        {groupRows(labRows)}
                        <tr className="gov-rate-subtotal">
                          <td colSpan={5}>{PL("जनशक्ति जम्मा", "Labour Subtotal")}</td>
                          <td className="num strong">{money(labTotal)}</td>
                        </tr>
                      </>
                    )}
                    {eqRows.length > 0 && (
                      <>
                        <tr className="gov-rate-group-head"><td colSpan={6}>{PL("मेसिन", "Equipment")}</td></tr>
                        {groupRows(eqRows)}
                        <tr className="gov-rate-subtotal">
                          <td colSpan={5}>{PL("मेसिन जम्मा", "Equipment Subtotal")}</td>
                          <td className="num strong">{money(eqTotal)}</td>
                        </tr>
                      </>
                    )}
                    {!it.resources.length && (
                      <tr>
                        <td colSpan={6} className="muted-cell">{L("स्रोत विवरण छैन।", "No resource breakdown.")}</td>
                      </tr>
                    )}
                  {/* Totals in <tbody> (not <tfoot>) so they print exactly
                      ONCE at the very bottom — a <tfoot> repeats on every page. */}
                  <tr>
                    <td colSpan={5}>{PL("उपकरण खर्च (०.००% — उपभोक्ता समिति)", "Equipment / Overhead (15.00%)")}</td>
                    <td className="num strong">{money(overheadAmt)}</td>
                  </tr>
                  <tr className="gov-rate-final">
                    <td colSpan={5}>{PL("अन्तिम जम्मा", "Final Total")}</td>
                    <td className="num strong">{money(finalTotal)}</td>
                  </tr>
                  <tr>
                    <td colSpan={5}>{PL("उपभोक्ता समिति एकाइ दर (०% ओभरहेड)", "Contractor Unit Rate (incl. 15.00% overhead)")}</td>
                    <td className="num strong">{money(isUC ? ucRate : contractorRate)}</td>
                  </tr>
                  {!isUC && (
                    <tr>
                      <td colSpan={5}>{PL("उपभोक्ता समिति एकाइ दर", "User Committee Unit Rate")}</td>
                      <td className="num strong">{money(ucRate)}</td>
                    </tr>
                  )}
                  <tr>
                    <td colSpan={5}>{PL("कुल रकम (परिमाण × एकाइ दर)", "Total Amount (Qty × Unit Rate)")}</td>
                    <td className="num strong">{money(it.qty * (isUC ? ucRate : contractorRate))}</td>
                  </tr>
                  </tbody>
                </table>
              </div>
              <p className="gov-rate-workname print:hidden">{name}</p>
              {hasOverrides && onClearRateOverrides && (
                <div className="gov-rate-override-actions print:hidden">
                  <span>{L("यो आइटमका दरहरू यो योजनाका लागि मात्र परिवर्तन गरिएका छन्।", "Rates for this item were overridden for this project only.")}</span>
                  <button type="button" className="btn btn-outline" onClick={() => onClearRateOverrides(it.rowId)}>
                    {L("मुख्य दरमा फर्काउनुहोस्", "Reset to Master Rates")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {!safeItems.length && (
          <p className="muted-cell">
            {L("BOQ आइटमहरू थप्नुहोस् — दर विश्लेषण यहाँ देखिनेछ।", "Add BOQ items — rate analysis will appear here.")}
          </p>
        )}
      </div>

      {/* (B) Consolidated Materials / Manpower / Equipment */}
      <div className={subTab === "materials" ? "" : "gov-subtab-hidden"}>
        {resourceSection(
          L("एकीकृत सामग्री (टन र बोरामा)", "Consolidated Materials (Tonnes & Bags)"),
          <Package size={14} />,
          safeMaterials,
          L("परिमाण", "Quantity"),
          L("BOQ मा नर्म्स थपेपछि सामग्री देखिन्छ।", "Materials appear as you add norms to the BOQ."),
        )}
        {resourceSection(
          L("जनशक्ति सारांश (श्रम-दिन)", "Manpower Summary (Man-days)"),
          <Users size={14} />,
          safeLabour,
          L("श्रम-दिन (md)", "Man-days (md)"),
          L("BOQ मा नर्म्स थपेपछि जनशक्ति देखिन्छ।", "Labour appears as you add norms to the BOQ."),
        )}
        {resourceSection(
          L("मेसिनरी सारांश (घण्टा)", "Equipment Summary (Hours)"),
          <Cog size={14} />,
          safeEquipment,
          L("घण्टा", "Hours"),
          L("मेसिनरी भाडाको परिमाण यहाँ देखिन्छ।", "Equipment hire quantities will appear here."),
        )}
      </div>

      {/* (C) दररेट सारांश सूची — Approved Rate Summary Schedule (F/Y 2083/84).
          NEVER rendered in the Full Estimate Package bundle (bundlePrint):
          the bundle prints only this project's used-item analyses plus the
          consolidated materials/manpower/equipment summaries above. */}
      {!isBundlePrint && (
      <div className={subTab === "summary" ? "" : "gov-subtab-hidden"}>
        <div className="report-section print-section gov-rate-summary">
          <div className="gov-rate-summary-print-head">
            <OfficialLetterhead letterhead={letterhead} municipality={municipality} />
            <div className="gov-rate-summary-title">
              <h3>{L("दररेट सारांश सूची", "Approved Rate Summary Schedule")}</h3>
              <p>
                {`${municipalityNameFor(municipality, language)} · ${L("स्वीकृत दररेट सारांश", "Approved Rate Summary")}`}
                {fiscalYear ? ` · ${L("आ.व.", "F/Y")} ${fiscalYear}` : ""}
              </p>
            </div>
          </div>
          <div className="report-title">
            <div>
              <span className="report-letter print:hidden"><ListOrdered size={14} /></span>
              <div>
                <h3>{L("दररेट सारांश तालिका", "Summary Rate Table")}</h3>
                <p className="print:hidden">
                  {L(
                    "आधिकारिक स्वीकृत दररेट सूची — खोज र वर्ग फिल्टर प्रयोग गर्नुहोस्।",
                    "Official approved rate schedule — use search and category filters.",
                  )}
                </p>
              </div>
            </div>
            <span className="row-count print:hidden">{filteredSummaryRows.length} / {safeSummaryRows.length} {L("दरहरू", "rates")}</span>
          </div>

          <div className="gov-rate-summary-tools print:hidden">
            <label className="norm-search gov-rate-summary-search">
              <Search size={15} />
              <input
                value={summarySearch}
                onChange={(e) => setSummarySearch(e.target.value)}
                placeholder={L("NRM आईडी, कोड वा काम खोज्नुहोस्…", "Search NRM ID, code or work…")}
                aria-label={L("दररेट सारांश खोज्नुहोस्", "Search rate summary")}
              />
            </label>
            <div className="gov-rate-summary-filters" role="group" aria-label={L("वर्ग फिल्टर", "Category filter")}>
              {([
                ["all", L("सबै", "All")],
                ["road", L("सडक / DOR", "Road / DOR")],
                ["building", L("भवन / DUDBC", "Building / DUDBC")],
                ["water", L("खानेपानी / DWSSM र DWRI", "Water Supply / DWSSM & DWRI")],
                ["masonry", L("गाह्रो र ग्याबियन", "Masonry & Gabion")],
              ] as Array<[SummaryCategory, string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`gov-subtab ${summaryCategory === value ? "active" : ""}`}
                  aria-pressed={summaryCategory === value}
                  onClick={() => setSummaryCategory(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-primary" onClick={printSummary}>
              <Printer size={15} /> {L("सारांश सूची प्रिन्ट गर्नुहोस्", "Print Summary Schedule")}
            </button>
          </div>

          <div className="table-wrap">
            <table className="report-table gov-rate-summary-table">
              <thead>
                <tr>
                  <th>{PL("क्र.सं.", "S.N.")}</th>
                  <th>{PL("नाम (कामको विवरण)", "Work Description")}</th>
                  <th>{PL("आईडी", "NRM ID")}</th>
                  <th>{PL("कोड", "DOR/DUDBC/DWSSM Code")}</th>
                  <th>{PL("प्रति", "Unit")}</th>
                  <th className="num">{PL(`उपभोक्ता समिति दर (${cur})`, `User Committee Rate (${cur})`)}</th>
                  <th className="num">{PL(`निर्माणकर्ता दर (${cur})`, `Contractor Rate (${cur})`)}</th>
                  <th>{PL("प्रमाणिकरण", "Status")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredSummaryRows.map((r, idx) => {
                  const uc = typeof r.ucRate === "number" && Number.isFinite(r.ucRate) ? r.ucRate : r.computedRate;
                  /* UC mode: contractor rate = UC rate (0% overhead) —
                     never apply the 15% contractor fallback. */
                  const contractor =
                    typeof r.contractorRate === "number" && Number.isFinite(r.contractorRate)
                      ? r.contractorRate
                      : isUC
                        ? uc
                        : r.computedRate * (1 + OFFICIAL_OVERHEAD_PCT / 100);
                  return (
                    <tr key={`${r.nrmId || r.code || r.name}-${idx}`}>
                      <td>{idx + 1}</td>
                      <td>
                        {r.name}
                        {r.nameNe && <small className="gov-rate-summary-name-ne">{r.nameNe}</small>}
                      </td>
                      <td>{r.nrmId || "—"}</td>
                      <td>{r.code || "—"}</td>
                      <td>{r.unit}</td>
                      <td className="num strong">{money(uc)}</td>
                      <td className="num strong">{money(contractor)}</td>
                      <td>
                        {r.verified ? (
                          <span className="gov-rate-summary-verified"><BadgeCheck size={13} /> {L("प्रमाणित", "Verified")}</span>
                        ) : (
                          <span className="muted-cell">{L("गणना गरिएको", "Computed")}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!filteredSummaryRows.length && (
                  <tr>
                    <td colSpan={8} className="muted-cell">
                      {L("खोजसँग मिल्ने दररेट भेटिएन।", "No rates match this search/filter.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="gov-rate-summary-note">
            {isUC
              ? L(
                  `टिप्पणी: प्रमाणित दरहरू${fiscalYear ? ` आ.व. ${fiscalYear}` : ""} स्वीकृत दररेट सारांश सूचीबाट लिइएका हुन्। अन्य नर्म्सका दरहरू स्रोत गुणांक × मुख्य दररेटबाट गणना गरिएका हुन् (उपभोक्ता समिति दरमा ०% ओभरहेड; VAT छनौट रूपमा VAT लाग्ने सामग्रीमा मात्र)।`,
                  `Note: Verified rates are taken from the${fiscalYear ? ` F/Y ${fiscalYear}` : ""} Approved Rate Summary Schedule. Other norms are computed from resource coefficients × Master Rates (User Committee rate at 0% overhead; VAT selective on VAT-applicable items only).`,
                )
              : L(
                  `टिप्पणी: प्रमाणित दरहरू${fiscalYear ? ` आ.व. ${fiscalYear}` : ""} स्वीकृत दररेट सारांश सूचीबाट लिइएका हुन्। अन्य नर्म्सका दरहरू स्रोत गुणांक × मुख्य दररेटबाट गणना गरिएका हुन् (निर्माणकर्ता दरमा १५.००% ओभरहेड समावेश)।`,
                  `Note: Verified rates are taken from the${fiscalYear ? ` F/Y ${fiscalYear}` : ""} Approved Rate Summary Schedule. Other norms are computed from resource coefficients × Master Rates (Contractor Rate includes 15.00% overhead).`,
                )}
          </p>

          <EstimateSignatureBlock directory={staffDirectory} workflow={workflow} signatures={signatures} executionMode={execMode} />
        </div>
      </div>
      )}

      {/* Technical specification drawer (DUDBC/DOR measurement rules) */}
      <SpecDrawer item={specItem} isUC={ne} onClose={() => setSpecItem(null)} />

      {/* DWRI 2081 / DOR 2075 / DUDBC norm selector + DoR 48 equipment panel */}
      {norms && norms.length > 0 && (
        <RateAnalysisNormSelector
          open={selectorRowId !== null}
          onClose={() => setSelectorRowId(null)}
          norms={norms}
          rates={rates ?? {}}
          resourceLabel={resourceLabel ?? ((key: string) => key)}
          resourceCategory={resourceCategory}
          precision={precision}
          executionMode={executionMode ?? (ne ? "user_committee" : "contract")}
          isAdmin={isAdmin}
          dorEquipmentInputs={dorEquipmentInputs}
          onSaveDorEquipmentInputs={onSaveDorEquipmentInputs}
          onApplyToMasterRates={onApplyToMasterRates}
          isDraft={isDraft}
          onSelectNorm={(norm) => {
            if (selectorRowId) onChangeNorm?.(selectorRowId, norm.id);
          }}
          onApplyEquipment={(norm, totalHourlyRate) => {
            if (selectorRowId) onApplyEquipment?.(selectorRowId, norm, totalHourlyRate);
          }}
          pendingNormIds={pendingNormIds}
          canPropose={canPropose}
          onProposeNorm={onProposeNorm}
        />
      )}
    </div>
  );
}
