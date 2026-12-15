import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight, FileSpreadsheet, Package, Printer, RefreshCw, Users } from "lucide-react";
import SmartSpecCell, { regenerateAllSmartSpecs } from "@/pms/components/SmartSpecCell";
import {
  type AocSettings,
  type AocTotals,
  type BreakdownSource,
  EXECUTION_MODE_LABELS,
  clampPublicContributionPct,
} from "@/pms/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/pms/lib/format";
import { EstimateSignatureBlock, PrintSignatureFooter, WorkflowStamp } from "@/pms/components/SignatureBlocks";
import OfficialLetterhead from "@/pms/components/OfficialLetterhead";
import type { StaffDirectory, WorkflowState } from "@/pms/lib/auth";
import type { LetterheadSettings } from "@/pms/lib/letterhead";
import type { MunicipalityProfile } from "@/pms/lib/municipality";
import { pickPrintLabel } from "@/pms/lib/printLabels";
import { useExecutionMode } from "@/pms/context/ExecutionModeContext";
import type { Language } from "@/pms/lib/translations";
import { withNormSpecBracket } from "@/pms/data/norms";
import DecimalInput from "@/pms/components/DecimalInput";
import type { SmartSpecInput } from "@/pms/lib/smartSpec";

export type CostEstimateItem = {
  rowId: string;
  desc: string;
  unit: string;
  qty: number;
  /** Departmental estimate rate (NRs.). */
  rate: number;
  /** Contractor quoted rate (NRs.) — contract mode only. */
  quotedRate?: number;
  amount: number;
  /**
   * Individual Tab 2 measurement entries merged into this consolidated
   * line — shown as expandable verification sub-rows on screen ONLY.
   * Never printed (print:hidden + @media print isolation).
   */
  breakdownSources?: BreakdownSource[];
};

type Props = {
  items: CostEstimateItem[];
  totals: AocTotals;
  aoc: AocSettings;
  onChange: (patch: Partial<AocSettings>) => void;
  amountWordsEn: string;
  amountWordsNe: string;
  precision: Precision;
  /** Allocated budget (NRs.) for the funding breakdown. */
  allocatedBudget: number;
  language: Language;
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: {
    prepared: { name: string; designation: string; date: string };
    checked: { name: string; designation: string; date: string };
    approved: { name: string; designation: string; date: string };
  };
  letterhead?: LetterheadSettings | null;
  /** Palika profile — drives the dynamic 3-column letterhead (banner fallback). */
  municipality?: MunicipalityProfile | null;
  /** Jump to the Resource Breakdown (सामग्री परिमाण) module. */
  onGenerateMaterialEstimate?: () => void;
  /** Print this report (सिंगल / फुल प्रिन्ट). */
  onPrintReport?: () => void;
  /** Admin (engineer) — description field is editable; otherwise plain text. */
  isAdmin?: boolean;
  /** Engineer-edited AoC/BoQ descriptions (workspace_state.customDescriptions). */
  customDescriptions?: Record<string, string>;
  /** Item keys manually edited by the engineer (preserved by Regenerate). */
  manualDescriptions?: Record<string, boolean>;
  /** Persist one edited description (itemKey → text; manual = engineer edit). */
  onDescriptionChange?: (key: string, text: string, manual?: boolean) => void;
  /** Rate Analysis inputs per rowId — feeds the smart-spec generator. */
  specInputs?: Record<string, SmartSpecInput>;
  /** Shared Master Specifications library (attached to generated specs). */
  masterSpecifications?: import("@/pms/types/masterSpecification").MasterSpecification[];
};

const num = (v: string): number => {
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/**
 * Tab 4 — लागत अनुमान (Cost Estimate & AOC):
 * itemized cost-estimate table (with Contract Quoted Rate column in ठेक्का
 * mode) + the official "Summary of Cost" box (bottom-right) including the
 * funding breakdown with a % column.
 */
export default function CostEstimatePanel({
  items,
  totals,
  aoc,
  onChange,
  amountWordsEn,
  amountWordsNe,
  precision,
  allocatedBudget,
  language,
  staffDirectory,
  workflow,
  signatures,
  letterhead,
  municipality,
  onGenerateMaterialEstimate,
  onPrintReport,
  isAdmin,
  customDescriptions,
  manualDescriptions,
  onDescriptionChange,
  specInputs,
  masterSpecifications,
}: Props) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  /* Execution mode from the provider (Index.tsx wraps the workspace). */
  const { mode: execMode, isContract, showPublicContribution, currency: cur } = useExecutionMode();
  /* Pure-language labels: contract = clean English, UC = clean Nepali (no mixed bilingual). */
  const PL = (neText: string, enText: string) => pickPrintLabel(execMode, neText, enText);
  const money = (n: number) => formatMoney(n, precision);
  /* Auto-fill the Norm + Specification bracket reference at the end of every
     description: `${desc} [Norms ${normRefCode || splitNormRef(desc).ref} · Spec: ${dorCode}]`
     (dorCode/nrmId from OFFICIAL_CODE_BY_REF when missing). Idempotent —
     items already stamped in Index.tsx (deptItems) are not double-suffixed.
     Only the description text changes; qty × rate is untouched. */
  const safeItems = (Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : []).map((it) => ({
    ...it,
    desc: withNormSpecBracket(it.desc, it),
  }));
  /* Admin gate: explicit prop wins (Index.tsx passes isAdmin inline). */
  const adminEditable = isAdmin ?? false;
  const safeTotals = totals && typeof totals === "object" ? totals : ({} as AocTotals);
  const safeAoc = aoc && typeof aoc === "object" ? aoc : ({} as AocSettings);
  const pctOf = (n: number) => (Number(safeTotals.grand) > 0 ? `${formatNum(((Number(n) || 0) / Number(safeTotals.grand)) * 100, 2)}%` : "—");

  /* Funding breakdown (with % column):
     Allocated Budget → Less: Contingencies → Net Rural Municipality Grant →
     Public Participation / UCP (= Total Cost − Net Grant).
     Contract (ठेक्का) mode: the municipality bears the full cost, so the
     Net Grant equals the Total Project Cost and UCP is 0 (mirrors
     computeSummaryOfCost in lib/estimate). */
  const contingencyAmt = Number(safeTotals.contingency) || 0;
  /* Allocated Budget falls back to the Total Project Cost when unset (0),
     matching computeSummaryOfCost — so UCP = Contingency in that case. */
  const effectiveAllocated = Number(allocatedBudget) > 0 ? Number(allocatedBudget) : Number(safeTotals.grand) || 0;
  const netGrant = isContract ? Number(safeTotals.grand) || 0 : Math.max(0, effectiveAllocated - contingencyAmt);
  const ucpAmt = isContract ? 0 : Math.max(0, (Number(safeTotals.grand) || 0) - netGrant);
  const ucpPct = Number(safeTotals.grand) > 0 ? (ucpAmt / Number(safeTotals.grand)) * 100 : 0;

  /* Screen-only verification: expanded consolidated lines (rowId → open).
     Purely local UI state — never persisted, never printed. */
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const toggleExpanded = (rowId: string) =>
    setExpanded((prev) => ({ ...prev, [rowId]: !prev[rowId] }));
  /* Bulk spec regeneration epoch — bumped after "Generate Detailed Specs
     for All Items" so every visible cell re-resolves its description. */
  const [specEpoch, setSpecEpoch] = useState(0);
  const handleRegenerateAllSpecs = () => {
    const count = regenerateAllSmartSpecs(safeItems, execMode, manualDescriptions, masterSpecifications, specInputs);
    if (count > 0) setSpecEpoch((n) => n + 1);
  };
  const colSpan = isContract ? 7 : 6;

  return (
    <div className="suite-panel print-area" data-print-area="aoc">
      <OfficialLetterhead letterhead={letterhead} municipality={municipality} />
      {staffDirectory && (
        <PrintSignatureFooter kind="estimate" directory={staffDirectory} workflow={workflow} signatures={signatures} executionMode={execMode} />
      )}
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{PL("५. लागत सारांश", "5. AoC")}</div>
          <h2>{PL("लागत सारांश", "AoC — Abstract of Cost")}</h2>
          <p>
            {PL(
              "आइटम अनुसार लागत अनुमान तालिका र आधिकारिक लागत सारांश।",
              "Itemized cost estimate table and the official Summary of Cost.",
            )}
          </p>
        </div>
        <WorkflowStamp workflow={workflow} executionMode={execMode} />
      </div>

      {/* Itemized Cost Estimate Table */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <FileSpreadsheet size={14} />
            </span>
            <div>
              <h3>{PL("आइटम अनुसार लागत अनुमान", "Itemized Cost Estimate")}</h3>
            </div>
          </div>
          <span className="row-count print:hidden">{safeItems.length} items</span>
          <button
            type="button"
            className="btn btn-outline print:hidden"
            onClick={handleRegenerateAllSpecs}
            title={PL("दर विश्लेषणबाट सबै आइटमका विस्तृत स्पेसिफिकेसन पुनः तयार गर्नुहोस्", "Regenerate detailed specs for all items from the current Rate Analysis")}
          >
            <RefreshCw size={14} /> {PL("सबै आइटमका विस्तृत स्पेसिफिकेसन तयार गर्नुहोस्", "Regenerate All Specs")}
          </button>
        </div>
        <div className="table-wrap">
          <table className="report-table">
            <thead>
              <tr>
                <th>{PL("क्र.सं.", "S.N.")}</th>
                <th>{PL("विवरण", "Description")}</th>
                <th>{PL("एकाइ", "Unit")}</th>
                <th className="num">{PL("परिमाण", "Quantity")}</th>
                <th className="num">{PL("दर (रु.)", "Rate (NRs.)")}</th>
                {isContract && <th className="num">{PL("सम्झौता दर (रु.)", "Contract Quoted Rate (NRs.)")}</th>}
                <th className="num">{PL("जम्मा (रु.)", "Total (NRs.)")}</th>
              </tr>
            </thead>
            <tbody>
              {safeItems.map((it, i) => {
                const sources = Array.isArray(it.breakdownSources) ? it.breakdownSources : [];
                const expandable = sources.length > 1;
                const isOpen = expandable && !!expanded[it.rowId];
                return (
                  <Fragment key={it.rowId}>
                    <tr
                      className={expandable ? "aoc-breakdown-parent" : undefined}
                      onClick={expandable ? () => toggleExpanded(it.rowId) : undefined}
                      title={expandable ? L("विवरण हेर्न क्लिक गर्नुहोस्", "Click to verify Tab 2 entries") : undefined}
                      style={expandable ? { cursor: "pointer" } : undefined}
                    >
                      <td>{i + 1}</td>
                      <td>
                        {expandable && (
                          <span className="aoc-breakdown-toggle print:hidden" aria-hidden="true">
                            {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          </span>
                        )}
                        <SmartSpecCell
                          item={it}
                          epoch={specEpoch}
                          isAdmin={adminEditable}
                          customDescriptions={customDescriptions}
                          manualDescriptions={manualDescriptions}
                          specInputs={specInputs}
                          onDescriptionChange={onDescriptionChange}
                        />
                        {expandable && (
                          <span className="aoc-breakdown-badge print:hidden">
                            {sources.length} {L("इन्ट्री", "entries")}
                          </span>
                        )}
                      </td>
                      <td>{it.unit}</td>
                      <td className="num">{formatNum(it.qty, precision)}</td>
                      <td className="num">{money(it.rate)}</td>
                      {isContract && <td className="num">{money(it.quotedRate ?? it.rate)}</td>}
                      <td className="num strong">{money(it.amount)}</td>
                    </tr>
                    {isOpen &&
                      sources.map((src, si) => (
                        <tr
                          key={`${it.rowId}-src-${si}`}
                          className="aoc-breakdown-row print:hidden bg-slate-50/80 text-xs text-slate-600"
                        >
                          <td className="aoc-breakdown-sn print:hidden">{si + 1}</td>
                          <td colSpan={colSpan - 1} className="aoc-breakdown-label">
                            ↳ {src.label}
                            {src.deduction ? ` — ${L("कटौती", "Deduction")}` : ""}
                            {": "}
                            <b>
                              {formatNum(src.quantity, precision)} {src.unit || it.unit}
                            </b>
                          </td>
                          <td className="num aoc-breakdown-amount">{money(src.amount)}</td>
                        </tr>
                      ))}
                  </Fragment>
                );
              })}
              {!safeItems.length && (
                <tr>
                  <td colSpan={isContract ? 7 : 6} className="muted-cell">
                    {L("BOQ आइटमहरू थप्नुहोस् — लागत अनुमान यहाँ देखिनेछ।", "Add BOQ items — the cost estimate will appear here.")}
                  </td>
                </tr>
              )}
            {/* Total in <tbody> (not <tfoot>) so it prints exactly ONCE
                at the very bottom — a <tfoot> repeats on every page. */}
            <tr>
              <td colSpan={isContract ? 6 : 5}>{PL("प्रत्यक्ष लागत जम्मा (उप-जम्मा)", "Total Direct Estimate Cost (Sub-Total)")}</td>
              <td className="num strong">{money(safeTotals.direct)}</td>
            </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Official Summary of Cost — bottom right */}
      <div className="gov-summary-wrap">
        <div className="gov-summary-box">
          <h3 className="gov-summary-title">{PL("लागत सारांश", "Summary of Cost")}</h3>

          <div className="aoc-line aoc-total-line">
            <span>{PL("कुल प्रत्यक्ष लागत अनुमान", isContract ? "Total Civil Works Cost (Inclusive of 15% Overhead)" : "Total Direct Estimate Cost (Sub-Total)")}</span>
            <b>{cur} {money(safeTotals.direct)}</b>
            <span className="gov-summary-pct">{pctOf(safeTotals.direct)}</span>
          </div>
          <div className="aoc-line">
            <span>
              {PL("कन्टिन्जेन्सी", "Contingencies")} (
              <DecimalInput
                className="aoc-inline-input print:hidden"
                value={safeAoc.contingencyPct || 0}
                placeholder="—"
                onChange={(n) => onChange({ contingencyPct: n })}
                aria-label={L("कन्टिन्जेन्सी प्रतिशत", "Contingency percent")}
              />
              <span className="aoc-inline-print">{formatNum(safeAoc.contingencyPct, 2)}%</span>)
            </span>
            <b>{cur} {money(safeTotals.contingency)}</b>
            <span className="gov-summary-pct">{pctOf(safeTotals.contingency)}</span>
          </div>
          {/* Contract mode: 15% overhead + 3% T&P are already embedded in
              each item's Final Unit Rate — never shown or added again. */}
          {!isContract && (
            <div className="aoc-line">
              <span>
                {PL("निर्माण व्यवसायी ओभरहेड तथा नाफा", "Contractor Overhead & Profit")} (
                {PL("०%", "0%")})
              </span>
              <b>{cur} {money(safeTotals.overhead)}</b>
              <span className="gov-summary-pct">{pctOf(safeTotals.overhead)}</span>
            </div>
          )}
          {!isContract && Number(safeTotals.tp) > 0 && (
            <div className="aoc-line">
              <span>{PL("औजार तथा प्लान्ट (T&P)", "Tools & Plants (T&P)")} — 3%</span>
              <b>{cur} {money(safeTotals.tp)}</b>
              <span className="gov-summary-pct">{pctOf(safeTotals.tp)}</span>
            </div>
          )}
          <div className="aoc-line">
            <span>{PL("प्रोभिजनल रकम", "Provisional Sum")}</span>
            <b>{cur} {money(safeTotals.provisionalSum)}</b>
            <span className="gov-summary-pct">{pctOf(safeTotals.provisionalSum)}</span>
          </div>
          {isContract && (
            <div className="aoc-line aoc-total-line">
              <span>{PL("उप-जम्मा (VAT बाहेक)", "Sub-Total (Exclusive of VAT)")}</span>
              <b>{cur} {money(safeTotals.subTotal)}</b>
              <span className="gov-summary-pct">{pctOf(safeTotals.subTotal)}</span>
            </div>
          )}
          <div className="aoc-line">
            <span>
              {PL("मूल्य अभिवृद्धि कर (VAT)", "VAT")} — 13%{" "}
              {isContract
                ? PL("(पूर्ण)", "(Full)")
                : PL("(खरिद गरिएका सामग्रीमा मात्र)", "(Selective on purchased materials)")}
            </span>
            <b>{cur} {money(safeTotals.vat)}</b>
            <span className="gov-summary-pct">{pctOf(safeTotals.vat)}</span>
          </div>
          <div className="aoc-grand">
            <span>{PL("कुल लागत अनुमान (किन्ने सामानमा मात्र १३% VAT सहित)", isContract ? "Total Estimated Cost (Inclusive of VAT)" : "Total Project Abstract of Cost")}</span>
            <b>{cur} {money(safeTotals.grand)}</b>
            <span className="gov-summary-pct">100.00%</span>
          </div>

          {/* Funding Breakdown — User Committee mode ONLY. In Contract mode
              People's Participation is completely hidden (municipality bears
              the full contract cost). */}
          {!isContract && (
            <>
              <h4 className="gov-funding-title">{PL("कोष विभाजन", "Funding Breakdown")}</h4>
              <div className="aoc-line">
                <span>{PL("विनियोजित बजेट", "Allocated Budget")}</span>
                <b>{cur} {money(effectiveAllocated)}</b>
                <span className="gov-summary-pct">{pctOf(effectiveAllocated)}</span>
              </div>
              <div className="aoc-line">
                <span>
                  {PL("घटाउनुहोस्: कन्टिन्जेन्सी", "Less: Contingencies")} ({formatNum(safeAoc.contingencyPct, 2)}%)
                </span>
                <b>{cur} {money(contingencyAmt)}</b>
                <span className="gov-summary-pct">{pctOf(contingencyAmt)}</span>
              </div>
              <div className="aoc-line aoc-total-line">
                <span>{PL("खुद गाउँपालिका अनुदान", "Net Rural Municipality Grant")}</span>
                <b>{cur} {money(netGrant)}</b>
                <span className="gov-summary-pct">{pctOf(netGrant)}</span>
              </div>
              <div className="aoc-line">
                <span>
                  <Users size={13} /> {PL("जनसहभागिता व्यहोर्ने रकम", "Public Participation")} ({formatNum(ucpPct, 2)}%)
                </span>
                <b>{cur} {money(ucpAmt)}</b>
                <span className="gov-summary-pct">{formatNum(ucpPct, 2)}%</span>
              </div>
              <p className="gov-funding-note">
                {PL(
                  "जनसहभागिता = कुल लागत − खुद गाउँपालिका अनुदान।",
                  "Public Participation = Total Cost − Net Rural Municipality Grant.",
                )}
              </p>
            </>
          )}

          {(onGenerateMaterialEstimate || onPrintReport) && (
            <div className="aoc-quick-actions print:hidden">
              {onGenerateMaterialEstimate && (
                <button type="button" className="btn btn-primary" onClick={onGenerateMaterialEstimate}>
                  <Package size={15} /> {L("सामग्री परिमाण निकाल्नुहोस्", "Generate Material Estimate")}
                </button>
              )}
              {onPrintReport && (
                <button type="button" className="btn btn-outline" onClick={onPrintReport}>
                  <Printer size={15} /> {L("सिंगल / फुल प्रिन्ट", "Print Report")}
                </button>
              )}
            </div>
          )}

          {showPublicContribution && (
            <div className="aoc-line aoc-mode-line">
              <span>
                {PL("कार्यान्वयन विधि", "Execution Mode")}: <b>{EXECUTION_MODE_LABELS.user_committee.ne}</b>
                {" · "}
                {PL("जनसहभागिता", "Public Contribution")} (
                {/* Auto-derived (Total Cost − Net Grant) — read-only display,
                    never an editable percentage. */}
                <span className="aoc-inline-print">{formatNum(safeTotals.grand > 0 ? (safeTotals.publicContribution / safeTotals.grand) * 100 : 0, 2)}%</span>)
              </span>
              <b>{cur} {money(safeTotals.publicContribution)}</b>
              <span className="gov-summary-pct">{pctOf(safeTotals.publicContribution)}</span>
            </div>
          )}

          <div className="aoc-words">
            {isContract ? (
              <div>
                <span>Amount in words</span>
                <b>{amountWordsEn}</b>
              </div>
            ) : (
              <div>
                <span>शब्दमा रकम</span>
                <b>{amountWordsNe}</b>
              </div>
            )}
          </div>
        </div>
      </div>

      {staffDirectory && (
        <EstimateSignatureBlock directory={staffDirectory} workflow={workflow} signatures={signatures} executionMode={execMode} />
      )}
    </div>
  );
}
