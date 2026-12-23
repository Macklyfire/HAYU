import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Printer, X, Check } from "lucide-react";
import {
  type ProjectDetail,
  type SummaryOfCost,
  normalizeProjectDetail,
  computeAocTotals,
  DEFAULT_AOC,
} from "@/lib/estimate";
import { STATUTORY } from "@/lib/constants";
import { useExecutionMode } from "@/pms/context/ExecutionModeContext";
import { formatMoney, formatNum, type Precision } from "@/lib/format";
import { formatDisplayProjectCode } from "@/lib/projects";
import { type LetterheadSettings } from "@/lib/letterhead";
import { type MunicipalityProfile } from "@/lib/municipality";
import { specForItemDesc } from "@/lib/specs";
import type { MasterSpecification } from "@/types/masterSpecification";
import { findMasterSpec, fillSpecTemplate } from "@/utils/specLookup";
import { normSpecCitation, stripNormSpecBracket } from "@/lib/data/norms";
import { resolveBoqDisplayDescription } from "@/pms/components/SmartSpecCell";
import type { SmartSpecInput } from "@/lib/smartSpec";
import { PrintSignatureFooter } from "@/pms/components/SignatureBlocks";
import OfficialLetterhead from "@/pms/components/OfficialLetterhead";
import PrintHeaderModeToggle, { type PrintHeaderMode } from "@/pms/components/PrintHeaderModeToggle";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import "./FullEstimateBundle.css";

/* =====================================================================
   Print Full Estimate Package — Complete Estimate / Bid Book Bundle
   ---------------------------------------------------------------------
   Pure presentation layer: it only READS the already-computed workspace
   figures (AoC totals, Summary of Cost, BOQ lines, measurements, rate
   analysis resources, project detail) and renders the selected sections
   sequentially inside #full-estimate-bundle-print for one A4 print job.
   It never writes workspace_state or master_settings, and it strictly
   preserves the execution-mode rules:
     - user_committee → pure Nepali UI, 0% overhead, 13% VAT only on
       isVatable materials (already baked into the passed totals),
       auto-calculated जनसहभागिता % shown on the cover.
     - contract → pure English UI, 15% overhead, 13% full VAT,
       Contractor Quoted Rates (already baked into the passed items).
   ===================================================================== */

export type BundleSectionId =
  | "cover"
  | "detail"
  | "aoc"
  | "boq"
  | "measurement"
  | "rateAnalysis"
  | "specs";

export const BUNDLE_SECTIONS: Array<{
  id: BundleSectionId;
  en: string;
  ne: string;
  hintEn: string;
  hintNe: string;
}> = [
  {
    id: "cover",
    en: "Official Cover Page",
    ne: "आवरण पृष्ठ",
    hintEn: "Government of Nepal A4 cover with project & financial summary",
    hintNe: "योजना र वित्तीय सारांशसहितको आधिकारिक आवरण पृष्ठ",
  },
  {
    id: "detail",
    en: "Project Details & Salient Features",
    ne: "योजनाको विवरण",
    hintEn: "Budget, ward, committee/contractor, dates & scope",
    hintNe: "बजेट, वडा, समिति/व्यवसायी, मिति र कार्य विवरण",
  },
  {
    id: "aoc",
    en: "Abstract & Summary of Cost — AoC",
    ne: "लागत सार-संक्षेप",
    hintEn: "Work-head abstract with statutory additions & grand total",
    hintNe: "कामको शीर्षक अनुसार सारांश र कुल लागत",
  },
  {
    id: "boq",
    en: "Bill of Quantities — BoQ",
    ne: "परिमाण तथा दररेट विवरण",
    hintEn: "Itemized BOQ with quantities, rates & amounts",
    hintNe: "परिमाण, दररेट र रकमसहितको BOQ",
  },
  {
    id: "measurement",
    en: "Detailed Measurement Sheet & Rebar BBS",
    ne: "नापी विवरण",
    hintEn: "No × L × B × H measurements and rebar bar-bending details",
    hintNe: "No × L × B × H नापी र रिबार विवरण",
  },
  {
    id: "rateAnalysis",
    en: "Rate Analysis",
    ne: "दररेट विश्लेषण",
    hintEn: "Per-item resource breakdown (materials / labour / equipment)",
    hintNe: "प्रत्येक आइटमको स्रोत विवरण",
  },
  {
    id: "specs",
    en: "Technical Specifications",
    ne: "प्राविधिक स्पेसिफिकेसन",
    hintEn: "DUDBC / DOR measurement rules & quality standards per item",
    hintNe: "प्रत्येक आइटमको नापी नियम र गुणस्तर मापदण्ड",
  },
];

export const ALL_BUNDLE_SECTIONS: BundleSectionId[] = BUNDLE_SECTIONS.map((s) => s.id);

/** Strip leading list hyphens/bullets from a project name for print headers
 *  (e.g. "- Kalodhunga Haibar Nakajoli Sadak Staronnati" → "Kalodhunga …"). */
export const cleanPrintProjectName = (name: string | null | undefined): string =>
  String(name ?? "")
    .trim()
    .replace(/^[-–—•·*]+\s*/, "")
    .trim();

type SigPerson = { name: string; designation: string; date?: string };

export type BundleProps = {
  /** Selected sections, in bundle order (rendered sequentially). */
  sections: BundleSectionId[];
  precision: Precision;
  municipality: MunicipalityProfile;
  letterhead?: LetterheadSettings | null;
  projectName: string;
  projectCode: string;
  wardLocation: string;
  fiscalYear: string;
  allocatedBudget: number;
  /** Direct estimate cost (NRs.) — AoC direct subtotal. */
  directCost: number;
  /** T&P + Overhead + Contingency + PS + VAT breakdown (NRs.). */
  tp: number;
  overhead: number;
  contingency: number;
  /** Physical contingency % applied — feeds computeAocTotals (AUDIT-010). */
  contingencyPct?: number;
  provisionalSum: number;
  vat: number;
  /** Total Estimated Cost (NRs.) — AoC grand total. */
  totalCost: number;
  /** User Committee ONLY: municipality grant vs public contribution. */
  summaryOfCost?: SummaryOfCost;
  publicContributionPct: number;
  detail: ProjectDetail;
  /** AoC section node (already mode-aware, print-clean). */
  aocNode: ReactNode;
  /** BoQ section node (already mode-aware, print-clean). */
  boqNode: ReactNode;
  /** Measurement sheet node (read-only print sheet). */
  measurementNode: ReactNode;
  /** Rate Analysis section node (already mode-aware, print-clean). */
  rateAnalysisNode: ReactNode;
  /** BOQ lines for the Technical Specifications section. */
  specItems: Array<{
    rowId: string;
    desc: string;
    unit: string;
    spec_id?: string;
    sourceRowIds?: string[];
    normRefCode?: string;
    dorCode?: string;
    nrmId?: string;
  }>;
  /** Rate Analysis inputs per source rowId — lets Section 07 resolve the
      EXACT Section 04 BoQ description (SmartSpecCell mirror). Optional:
      absent → raw norm descriptions are used. */
  specInputs?: Record<string, SmartSpecInput>;
  /** Engineer-edited BoQ descriptions (workspace_state.customDescriptions). */
  customDescriptions?: Record<string, string>;
  /** Item keys manually edited by the engineer (preserved verbatim). */
  manualDescriptions?: Record<string, boolean>;
  /** Master Specifications library (master_settings.specifications) — when a
      spec resolves for an item, its measurement rule / quality standards /
      clause drive this section. Optional: absent → existing specs unchanged. */
  masterSpecifications?: MasterSpecification[];
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: { prepared: SigPerson; checked: SigPerson; approved: SigPerson };
  amountWords: string;
};

/* ------------------------------------------------------------------ */
/* Section selector modal (screen UI)                                  */
/* ------------------------------------------------------------------ */

export function BundleSectionSelector({
  open,
  printHeaderMode,
  onPrintHeaderModeChange,
  onClose,
  onGenerate,
}: {
  open: boolean;
  /** Print Header Mode — shared with the top-bar toggle (Index.tsx). */
  printHeaderMode?: PrintHeaderMode;
  onPrintHeaderModeChange?: (mode: PrintHeaderMode) => void;
  onClose: () => void;
  onGenerate: (sections: BundleSectionId[]) => void;
}) {
  /* Execution mode from the provider (Index.tsx wraps the workspace). */
  const { isUserCommittee: isUC, mode: execMode } = useExecutionMode();
  const [selected, setSelected] = useState<Record<BundleSectionId, boolean>>({
    cover: true,
    detail: true,
    aoc: true,
    boq: true,
    measurement: true,
    rateAnalysis: true,
    specs: true,
  });
  if (!open) return null;
  const toggle = (id: BundleSectionId) =>
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
  const setAll = (on: boolean) =>
    setSelected({
      cover: on,
      detail: on,
      aoc: on,
      boq: on,
      measurement: on,
      rateAnalysis: on,
      specs: on,
    });
  const chosen = BUNDLE_SECTIONS.filter((s) => selected[s.id]).map((s) => s.id);
  return (
    <div className="modal-backdrop print:hidden" onClick={onClose}>
      <div className="modal gov-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={isUC ? "सम्पूर्ण इस्टिमेट बन्डल" : "Print Full Estimate Package"}>
        <div className="modal-head gov-modal-head">
          <div>
            <span className="section-eyebrow gov-eyebrow">
              {isUC ? "सम्पूर्ण इस्टिमेट बन्डल · A4" : "COMPLETE ESTIMATE / BID BOOK · A4"}
            </span>
            <h3>{isUC ? "सम्पूर्ण इस्टिमेट बन्डल प्रिन्ट" : "Print Full Estimate Package"}</h3>
            <p>
              {isUC
                ? "बन्डलमा समावेश गर्ने खण्डहरू छान्नुहोस् — सबै खण्डहरू क्रमशः A4 पृष्ठहरूमा एकै क्लिकमा प्रिन्ट हुन्छन्।"
                : "Choose which sections to include — they print sequentially on A4 pages in a single click."}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={isUC ? "बन्द गर्नुहोस्" : "Close"}>
            <X size={18} />
          </button>
        </div>

        {printHeaderMode && onPrintHeaderModeChange && (
          <PrintHeaderModeToggle
            value={printHeaderMode}
            onChange={onPrintHeaderModeChange}
            variant="modal"
          />
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <span style={{ fontSize: 12, color: "#73817c" }}>
            {isUC ? `${chosen.length} / ${BUNDLE_SECTIONS.length} खण्ड छानियो` : `${chosen.length} of ${BUNDLE_SECTIONS.length} sections selected`}
          </span>
          <button type="button" className="bundle-select-all" onClick={() => setAll(chosen.length < BUNDLE_SECTIONS.length)}>
            <Check size={13} /> {isUC ? "सबै छान्नुहोस् / हटाउनुहोस्" : "Select / clear all"}
          </button>
        </div>

        <div className="bundle-section-list">
          {BUNDLE_SECTIONS.map((s, i) => (
            <label key={s.id} className={`bundle-section-row ${selected[s.id] ? "" : "is-off"}`}>
              <input
                type="checkbox"
                checked={selected[s.id]}
                onChange={() => toggle(s.id)}
                aria-label={isUC ? s.ne : s.en}
              />
              <span>
                <b>
                  {i + 1}. {isUC ? s.ne : s.en}
                </b>
                <small>{isUC ? s.hintNe : s.hintEn}</small>
              </span>
            </label>
          ))}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>
            {isUC ? "रद्द गर्नुहोस्" : "Cancel"}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!chosen.length}
            onClick={() => onGenerate(chosen)}
          >
            <Printer size={15} /> {isUC ? "A4 बन्डल तयार गरी प्रिन्ट गर्नुहोस्" : "Generate & Print A4 Bundle"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Official Cover Page (Page 1 of the bundle)                          */
/* ------------------------------------------------------------------ */

function BundleCoverPage(props: BundleProps) {
  /* Execution mode from the provider. */
  const { isUserCommittee: isUC, mode: execMode } = useExecutionMode();
  const m = props.municipality;
  const money = (n: number) => formatMoney(n, props.precision);
  const pct = (n: number) => `${formatNum(n, 2)}%`;
  /* Strict mode purity: UC cover is pure Nepali, Contract cover pure English. */
  const modeLabel = isUC ? "उपभोक्ता समिति" : "Contract / Tender";
  /* Financial Summary breakdown — single source of truth: computeAocTotals
     (lib/estimate). AUDIT-010: the cover previously re-added
     overhead + contingency locally; it now reads the engine's totals.
     Contract mode: the 15% overhead + 3% T&P are already embedded in
     props.directCost (Total Civil Works Cost), so the cover shows
     Civil → Contingency → PS → Sub-Total → VAT and never adds overhead
     again. UC mode has 0% overhead, so the contingency (when present)
     is shown on its own line instead. */
  /* contingencyPct: callers may pass it explicitly; otherwise recover it
     from the engine-computed contingency amount (exact inverse of
     computeAocTotals' base × pct / 100) so the engine reproduces the
     passed contingency to the paisa. The base differs by mode: contract
     contingency is on the Civil Works Cost alone; UC is on
     Direct + T&P + Overhead. */
  const contingencyBase = isUC ? props.directCost + props.tp + props.overhead : props.directCost;
  const contingencyPct =
    props.contingencyPct ??
    (contingencyBase > 0 ? (props.contingency / contingencyBase) * 100 : DEFAULT_AOC.contingencyPct);
  const aocTotals = computeAocTotals({
    direct: props.directCost,
    tp: props.tp,
    overhead: props.overhead,
    vatBase: 0,
    vat: props.vat,
    aoc: {
      ...DEFAULT_AOC,
      contingencyPct,
      provisionalSum: props.provisionalSum,
    },
    executionMode: execMode,
  });
  const vatLabel = isUC
    ? `भ्याट (१३% — भ्याट लाग्ने सामग्रीमा मात्र)`
    : `Value Added Tax (VAT — ${STATUTORY.VAT_PCT}%)`;
  const soc = props.summaryOfCost;
  const grantAmt = soc ? soc.netGrant : 0;
  const grantPct = soc ? soc.netGrantPct : 0;
  const publicAmt = soc ? soc.publicParticipation : 0;
  const publicPct = soc ? soc.publicParticipationPct : 0;
  const cleanProjectName = cleanPrintProjectName(props.projectName);
  return (
    <section className="bundle-section bundle-cover" aria-label={isUC ? "आवरण पृष्ठ" : "Official Cover Page"}>
      {/* Official 3-column municipal letterhead (with_letterhead mode):
          the SAME crisp grid as every other bundle page — emblem left,
          5 centered crimson lines, logo + province caption right.
          In blank_pad mode PrintSignatureFooter.css hides it and the
          38mm spacer at the bundle top takes its place. */}
      <OfficialLetterhead letterhead={props.letterhead} municipality={m} />
      <div className="bundle-cover-gov">{isUC ? "नेपाल सरकार" : "Government of Nepal"}</div>
      <div className="bundle-cover-rule" />
      <h1 className="bundle-cover-title">
        {isUC ? "विस्तृत लागत अनुमान तथा प्राविधिक प्रतिवेदन" : "Detailed Project Estimate & Technical Report"}
      </h1>
      <div className="bundle-cover-subtitle">
        {isUC ? "सम्पूर्ण इस्टिमेट बन्डल" : "Complete Estimate / Bid Book Bundle"}
      </div>

      <div className="bundle-cover-box">
        <div className="bundle-cover-box-title">{isUC ? "योजनाको विवरण" : "Project Particulars"}</div>
        <div className="bundle-cover-row">
          <span className="bundle-cover-label">{isUC ? "योजनाको नाम" : "Project Name"}</span>
          <span className="bundle-cover-value">{cleanProjectName || "—"}</span>
        </div>
        <div className="bundle-cover-row">
          <span className="bundle-cover-label">{isUC ? "योजना कोड" : "Project Code"}</span>
          <span className="bundle-cover-value">{formatDisplayProjectCode(props.projectCode) || "—"}</span>
        </div>
        <div className="bundle-cover-row">
          <span className="bundle-cover-label">{isUC ? "वडा नं." : "Ward No."}</span>
          <span className="bundle-cover-value">{props.wardLocation || "—"}</span>
        </div>
        <div className="bundle-cover-row">
          <span className="bundle-cover-label">{isUC ? "आर्थिक वर्ष" : "Fiscal Year"}</span>
          <span className="bundle-cover-value">{props.fiscalYear || "—"}</span>
        </div>
        <div className="bundle-cover-row">
          <span className="bundle-cover-label">{isUC ? "कार्यान्वयन विधि" : "Execution Mode"}</span>
          <span className="bundle-cover-value">{modeLabel}</span>
        </div>
      </div>

      <div className="bundle-cover-box">
        <div className="bundle-cover-box-title">{isUC ? "वित्तीय सारांश" : "Financial Summary"}</div>
        <div className="bundle-cover-row">
          <span className="bundle-cover-label">{isUC ? "विनियोजित बजेट" : "Allocated Budget"}</span>
          <span className="bundle-cover-value">{isUC ? "रु." : "NRs."} {money(props.allocatedBudget)}</span>
        </div>
        <div className="bundle-cover-row">
          <span className="bundle-cover-label">{isUC ? "प्रत्यक्ष लागत अनुमान" : "Total Civil Works Cost (Inclusive of 15% Overhead)"}</span>
          <span className="bundle-cover-value">{isUC ? "रु." : "NRs."} {money(props.directCost)}</span>
        </div>
        {!isUC && (
          <>
            <div className="bundle-cover-row">
              <span className="bundle-cover-label">Contingencies ({pct(contingencyPct)})</span>
              <span className="bundle-cover-value">NRs. {money(aocTotals.contingency)}</span>
            </div>
            <div className="bundle-cover-row">
              <span className="bundle-cover-label">Provisional Sum</span>
              <span className="bundle-cover-value">NRs. {money(aocTotals.provisionalSum)}</span>
            </div>
            <div className="bundle-cover-row">
              <span className="bundle-cover-label">Sub-Total (Exclusive of VAT)</span>
              <span className="bundle-cover-value">NRs. {money(aocTotals.subTotal)}</span>
            </div>
          </>
        )}
        {isUC && props.contingency > 0 && (
          <div className="bundle-cover-row">
            <span className="bundle-cover-label">आकस्मिक खर्च</span>
            <span className="bundle-cover-value">रु. {money(props.contingency)}</span>
          </div>
        )}
        <div className="bundle-cover-row">
          <span className="bundle-cover-label">{vatLabel}</span>
          <span className="bundle-cover-value">{isUC ? "रु." : "NRs."} {money(props.vat)}</span>
        </div>
        <div className="bundle-cover-row bundle-cover-total">
          <span className="bundle-cover-label">{isUC ? "कुल लागत अनुमान" : "Total Estimated Cost (Inclusive of VAT)"}</span>
          <span className="bundle-cover-value">{isUC ? "रु." : "NRs."} {money(props.totalCost)}</span>
        </div>
        {isUC && (
          <>
            <div className="bundle-cover-row">
              <span className="bundle-cover-label">गाउँपालिका अनुदान</span>
              <span className="bundle-cover-value">
                रु. {money(grantAmt)} ({pct(grantPct)})
              </span>
            </div>
            <div className="bundle-cover-row">
              <span className="bundle-cover-label">जनसहभागिता रकम ({pct(publicPct)})</span>
              <span className="bundle-cover-value">रु. {money(publicAmt)}</span>
            </div>
          </>
        )}
        {props.amountWords && (
          <div className="bundle-cover-row">
            <span className="bundle-cover-label">{isUC ? "शब्दमा रकम" : "Amount in Words"}</span>
            <span className="bundle-cover-value">{props.amountWords}</span>
          </div>
        )}
      </div>

      <div className="bundle-cover-footer">
        <div>{m.appTitleNp?.trim() || "योजना व्यवस्थापन प्रणाली"}</div>
        <div>{m.appTitleEn?.trim() || "Project Management System"}</div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Project Details & Salient Features (print-clean table)              */
/* ------------------------------------------------------------------ */

function BundleDetailSection(props: BundleProps) {
  /* Execution mode from the provider. */
  const { isUserCommittee: isUC } = useExecutionMode();
  const d = normalizeProjectDetail(props.detail);
  const money = (n: number) => formatMoney(n, props.precision);
  const soc = props.summaryOfCost;
  const cleanProjectName = cleanPrintProjectName(props.projectName);
  const rows: Array<[string, string]> = isUC
    ? [
        ["योजनाको नाम", cleanProjectName || "—"],
        ["योजना कोड", formatDisplayProjectCode(props.projectCode) || "—"],
        ["वडा नं.", props.wardLocation || "—"],
        ["आर्थिक वर्ष", props.fiscalYear || "—"],
        ["कार्यान्वयन विधि", "उपभोक्ता समिति"],
        ["बजेट शीर्षक / खर्च कोड", d.budgetHead || "—"],
        ["टोल / बस्ती", d.tole || "—"],
        ["उपभोक्ता समितिको नाम", d.ucName || d.committeeOrContractor || "—"],
        ["अध्यक्ष / कोषाध्यक्ष", d.ucChairTreasurer || "—"],
        ["सम्झौता मिति", d.agreementDate || "—"],
        ["सुरु मिति", d.startDate || "—"],
        ["सम्पन्न मिति", d.completionDate || "—"],
        ["विनियोजित बजेट", `रु. ${money(props.allocatedBudget)}`],
        ["कुल लागत अनुमान", `रु. ${money(props.totalCost)}`],
        ...(soc
          ? [
              ["खुद गाउँपालिका अनुदान", `रु. ${money(soc.netGrant)} (${formatNum(soc.netGrantPct, 2)}%)`] as [string, string],
              ["जनसहभागिता रकम", `रु. ${money(soc.publicParticipation)} (${formatNum(soc.publicParticipationPct, 2)}%)`] as [string, string],
            ]
          : []),
      ]
    : [
        ["Project Name", cleanProjectName || "—"],
        ["Project Code", formatDisplayProjectCode(props.projectCode) || "—"],
        ["Ward No.", props.wardLocation || "—"],
        ["Fiscal Year", props.fiscalYear || "—"],
        ["Execution Mode", "Contract / Tender"],
        ["Budget Head & Expense Code", d.budgetHead || "—"],
        ["Tole / Settlement", d.tole || "—"],
        ["Contractor / Construction Firm", d.contractorName || d.committeeOrContractor || "—"],
        ["Contract / Agreement No.", d.contractAgreementNo || "—"],
        ["Agreement Amount", d.agreementAmount ? `NRs. ${money(d.agreementAmount)}` : "—"],
        ["Agreement Date", d.agreementDate || "—"],
        ["Start Date", d.startDate || "—"],
        ["Intended Completion Date", d.intendedCompletionDate || "—"],
        ["Completion Date", d.completionDate || "—"],
        ["Performance Bond / Insurance", d.performanceBondInfo || "—"],
        ["Allocated Budget", `NRs. ${money(props.allocatedBudget)}`],
        ["Total Estimated Cost", `NRs. ${money(props.totalCost)}`],
      ];
  const photos = [
      { src: d.photos?.pre || "", label: isUC ? "काम सुरु हुनु अघि" : "Pre-Project" },
      { src: d.photos?.mid || "", label: isUC ? "काम चलिरहेको" : "Mid-Project" },
      { src: d.photos?.final || "", label: isUC ? "सम्पन्न पछि" : "Final" },
    ].filter((p) => !!p.src);
  return (
    <section className="bundle-section" aria-label={isUC ? "योजनाको विवरण" : "Project Details"}>
      <div className="bundle-section-head">
        <span className="bundle-section-no">02</span>
        <h2>{isUC ? "योजनाको विवरण तथा मुख्य विशेषताहरू" : "Project Details & Salient Features"}</h2>
        <small>{cleanProjectName}</small>
      </div>
      <table className="bundle-detail-table">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th>{label}</th>
              <td>{value}</td>
            </tr>
          ))}
          <tr>
            <th>{isUC ? "कार्य विवरण" : "Project Scope / Work Description"}</th>
            <td className="bundle-detail-scope">{d.scope || "—"}</td>
          </tr>
        </tbody>
      </table>
      {photos.length > 0 && (
        <div className="bundle-detail-photos">
          {photos.map((p) => (
            <div className="bundle-detail-photo" key={p.label}>
              <img src={p.src} alt={p.label} />
              <span>{p.label}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Technical Specifications (print-clean table)                        */
/* ------------------------------------------------------------------ */

function BundleSpecsSection(props: BundleProps) {
  /* Execution mode from the provider. */
  const { isUserCommittee: isUC, mode: execMode } = useExecutionMode();
  const items = Array.isArray(props.specItems) ? props.specItems : [];
  return (
    <section className="bundle-section" aria-label={isUC ? "प्राविधिक स्पेसिफिकेसन" : "Technical Specifications"}>
      <div className="bundle-section-head">
        <span className="bundle-section-no">07</span>
        <h2>{isUC ? "प्राविधिक स्पेसिफिकेसन" : "Technical Specifications"}</h2>
        <small>DUDBC / DOR 2075</small>
      </div>
      <table className="bundle-spec-table">
        <thead>
          <tr>
            <th>{isUC ? "क्र.सं." : "S.N."}</th>
            <th>{isUC ? "कार्य विवरण" : "Work Description"}</th>
            <th>{isUC ? "एकाइ" : "Unit"}</th>
            <th>{isUC ? "सन्दर्भ कोड" : "Ref Code & Section"}</th>
            <th>{isUC ? "आधिकारिक नापी नियम" : "Official Measurement Rule"}</th>
            <th>{isUC ? "गुणस्तर नियन्त्रण र सामग्री मापदण्ड" : "Quality Control & Material Standards"}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, i) => {
            const spec = specForItemDesc(it.desc, it.unit);
            const qc = isUC ? spec.qcNe : spec.qcEn;
            /* Section 07 Work Description = the EXACT Section 04 BoQ
               description (SmartSpecCell mirror: manual edits verbatim,
               else generated spec / raw norm text), stripped of its
               trailing [Norms: …] bracket — so BoQ and Technical
               Specifications can never contradict each other. The master
               spec template text is NEVER substituted here. */
            const boqDesc = stripNormSpecBracket(
              resolveBoqDisplayDescription(it, execMode, {
                specInputs: props.specInputs,
                customDescriptions: props.customDescriptions,
                manualDescriptions: props.manualDescriptions,
                masterSpecifications: props.masterSpecifications,
              }),
            );
            /* Master Specification: when a spec resolves for this item, its
               measurement rule / quality standards / clause_ref drive the
               row (clause only — no duplicated [Norms: …] suffix). The
               norm code + unit are passed so strict authority precedence
               (DUDBC 13.01 grill → DWRI-2000-GATES, DUDBC 8.06 tile →
               DUDBC-11, Sqm PCC flooring → DUDBC-11) always applies. */
            const master = Array.isArray(props.masterSpecifications) && props.masterSpecifications.length
              ? findMasterSpec(props.masterSpecifications, {
                  itemName: it.desc,
                  category: it.desc,
                  linkedSpecId: it.spec_id,
                  normCode: it.dorCode || it.normRefCode || it.desc,
                  unit: it.unit,
                })
              : null;
            const filled = master
              ? fillSpecTemplate(master, {
                  executionMode: execMode,
                  itemName: it.desc,
                  category: it.desc,
                  unit: it.unit,
                })
              : null;
            /* Exact bracket citation — `[Norms: <code>, Spec: <clause>]`
               (contract) / `[नर्म्स: <code>, स्पेसिफिकेसन: <clause>]`
               (user committee) — shown ONLY in the Ref Code column.
               The Work Description is stripped of its trailing bracket
               so the citation never duplicates. */
            const bracket = normSpecCitation(it, isUC ? "ne" : "en");
            return (
              <tr key={it.rowId}>
                <td>{i + 1}</td>
                <td className="bundle-spec-desc">{boqDesc}</td>
                <td className="whitespace-nowrap" style={{ width: "7%" }}>{it.unit}</td>
                <td>{filled?.clause_ref || spec.refCode}</td>
                <td>{filled?.measurement_rule || (isUC ? spec.measureNe : spec.measureEn)}</td>
                <td>
                  {filled?.quality_standards ? (
                    filled.quality_standards
                  ) : (
                    <ul className="bundle-spec-qc">
                      {qc.map((line, j) => (
                        <li key={j}>{line}</li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            );
          })}
          {!items.length && (
            <tr>
              <td colSpan={6} style={{ textAlign: "center" }}>
                {isUC ? "BOQ आइटमहरू छैनन्।" : "No BOQ items yet."}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Measurement section — self-hiding when the sheet renders empty      */
/* (PrintMeasurementSheet returns null when no item has measurements;  */
/*  without this guard the bundle would print a headed blank page.)    */
/* ------------------------------------------------------------------ */

function BundleMeasurementSection({
  node,
  isUC,
  projectName,
}: {
  node: ReactNode;
  isUC: boolean;
  projectName: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.childElementCount === 0) setEmpty(true);
  }, [node]);
  if (!node || empty) return null;
  return (
    <section className="bundle-section" aria-label={isUC ? "नापी विवरण" : "Detailed Measurement Sheet & Rebar BBS"}>
      <div className="bundle-section-head">
        <span className="bundle-section-no">05</span>
        <h2>{isUC ? "नापी विवरण" : "Detailed Measurement Sheet & Rebar BBS"}</h2>
        <small>{projectName}</small>
      </div>
      <div className="bundle-embedded" ref={ref}>
        {node}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Bundle root — renders the selected sections sequentially            */
/* ------------------------------------------------------------------ */

export default function FullEstimateBundle(props: BundleProps) {
  /* Execution mode from the provider. */
  const { isUserCommittee: isUC, mode: execMode } = useExecutionMode();
  const cleanProjectName = cleanPrintProjectName(props.projectName);
  const has = (id: BundleSectionId) => props.sections.includes(id);
  const sectionNo: Record<BundleSectionId, string> = {
    cover: "01",
    detail: "02",
    aoc: "03",
    boq: "04",
    measurement: "05",
    rateAnalysis: "06",
    specs: "07",
  };
  const wrap = (id: BundleSectionId, titleEn: string, titleNe: string, node: ReactNode) =>
    node ? (
      <section className="bundle-section" key={id} aria-label={isUC ? titleNe : titleEn}>
        <div className="bundle-section-head">
          <span className="bundle-section-no">{sectionNo[id]}</span>
          <h2>{isUC ? titleNe : titleEn}</h2>
          <small>{cleanProjectName}</small>
        </div>
        {/* bundle-embedded: print CSS suppresses the embedded components'
            own letterheads + signature blocks (the bundle supplies the
            cover letterhead and the fixed per-page signature footer). */}
        <div className="bundle-embedded">{node}</div>
      </section>
    ) : null;

  return (
    <div id="full-estimate-bundle-print" className="print:block print:w-full print:m-0">
      {/* Blank-pad top spacer (print-only, blank_pad mode): reserves the
          38mm band occupied by the physical pre-printed letterhead so
          the first bundle page starts cleanly below it. Screen-hidden;
          in with_letterhead mode it collapses to nothing. */}
      <div className="print-blank-pad-spacer" aria-hidden="true" />
      {/* ONE unified repeating signature footer (every A4 page):
          PREPARED BY : + line + Name & Designation once | CHECKED BY : +
          line + Name & Designation once | APPROVED BY : + line + Name &
          Designation once — fixed at the bottom of every page.
          Embedded sections' own footers are suppressed by bundle CSS. */}
      {props.staffDirectory && (
        <PrintSignatureFooter
          kind="estimate"
          directory={props.staffDirectory}
          workflow={props.workflow}
          signatures={props.signatures}
          executionMode={execMode}
        />
      )}
      {has("cover") && <BundleCoverPage {...props} />}
      {has("detail") && <BundleDetailSection {...props} />}
      {has("aoc") &&
        wrap(
          "aoc",
          "Abstract & Summary of Cost — AoC",
          "लागत सार-संक्षेप",
          props.aocNode,
        )}
      {has("boq") &&
        wrap(
          "boq",
          "Bill of Quantities — BoQ",
          "परिमाण तथा दररेट विवरण",
          props.boqNode,
        )}
      {has("measurement") && (
        <BundleMeasurementSection node={props.measurementNode} isUC={isUC} projectName={cleanProjectName} />
      )}
      {has("rateAnalysis") &&
        wrap(
          "rateAnalysis",
          "Rate Analysis",
          "दररेट विश्लेषण",
          props.rateAnalysisNode,
        )}
      {has("specs") && <BundleSpecsSection {...props} />}

      {/* NO trailing in-flow signature block: the complete unified
          signature block lives ONLY in the fixed bottom footer above
          (PrintSignatureFooter, repeated on every page). A trailing
          block here would spill onto an empty signature-only Page 18. */}
    </div>
  );
}
