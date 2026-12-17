import { FileSpreadsheet, Package, Printer, Users } from "lucide-react";
import { type AocSettings, type AocTotals, type SummaryOfCost, AOC_HEADS, EXECUTION_MODE_LABELS, clampPublicContributionPct } from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";
import { EstimateSignatureBlock, PrintSignatureFooter, WorkflowStamp } from "@/pms/components/SignatureBlocks";
import OfficialLetterhead from "@/pms/components/OfficialLetterhead";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import type { LetterheadSettings } from "@/lib/letterhead";
import type { MunicipalityProfile } from "@/lib/municipality";
import { pickPrintLabel } from "@/lib/printLabels";
import { useExecutionMode } from "@/pms/context/ExecutionModeContext";
import DecimalInput from "@/pms/components/DecimalInput";

type Props = {
  lines: Array<{ head: (typeof AOC_HEADS)[number]; amount: number; pct: number }>;
  totals: AocTotals;
  aoc: AocSettings;
  onChange: (patch: Partial<AocSettings>) => void;
  amountWordsEn: string;
  amountWordsNe: string;
  precision: Precision;
  /** Staff directory + workflow trail for the 3-column Estimate/AOC print signatures. */
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: {
    prepared: { name: string; designation: string; date: string };
    checked: { name: string; designation: string; date: string };
    approved: { name: string; designation: string; date: string };
  };
  /** Official print letterhead (आधिकारिक लेटरप्याड) — shown at the top of the A4 printout. */
  letterhead?: LetterheadSettings | null;
  /** Palika profile — drives the dynamic 3-column letterhead (banner fallback). */
  municipality?: MunicipalityProfile | null;
  /** Summary of Cost funding split (Grant vs Public Participation) — rendered bottom-right. */
  summaryOfCost?: SummaryOfCost;
  /** Jump to the Resource Breakdown (सामग्री परिमाण) module. */
  onGenerateMaterialEstimate?: () => void;
  /** Print this report (सिंगल / फुल प्रिन्ट). */
  onPrintReport?: () => void;
};

const num = (v: string): number => {
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export default function AbstractOfCost({
  lines,
  totals,
  aoc,
  onChange,
  amountWordsEn,
  amountWordsNe,
  precision,
  staffDirectory,
  workflow,
  signatures,
  letterhead,
  municipality,
  summaryOfCost,
  onGenerateMaterialEstimate,
  onPrintReport,
}: Props) {
  const money = (n: number) => formatMoney(n, precision);
  const pct = (n: number) => `${formatNum(n, 2)}%`;
  /* Execution mode from the provider (Index.tsx wraps the workspace). */
  const { mode: execMode, isContract, showPublicContribution, currency: cur, vatMode: hookVatMode } = useExecutionMode();
  const effectiveVatMode = hookVatMode;
  /* Mode-pure printed label bound to the hook mode (Tender = English, UC = Nepali). */
  const PL = (neText: string, enText: string) => pickPrintLabel(execMode, neText, enText);
  const safeLines = (Array.isArray(lines) ? lines : []).filter(
    (l) => !!l && typeof l === "object" && !!l.head && typeof l.head === "object",
  );
  const safeTotals = totals && typeof totals === "object" ? totals : ({} as AocTotals);
  const safeAoc = aoc && typeof aoc === "object" ? aoc : ({} as AocSettings);

  return (
    <div className="report-section print-section aoc-section">
      <OfficialLetterhead letterhead={letterhead} municipality={municipality} />
      {staffDirectory && (
        <PrintSignatureFooter kind="estimate" directory={staffDirectory} workflow={workflow} signatures={signatures} executionMode={execMode} />
      )}
      <div className="report-title">
        <div>
          <span className="report-letter print:hidden">AOC</span>
          <div>
            <h3>{isContract ? "AoC — Abstract of Cost" : "लागत सारांश"}</h3>
            <p className="print:hidden">{isContract ? "BOQ grouped by work head with statutory additions" : "कामको शीर्षक अनुसार BOQ र लागू थप खर्च"}</p>
          </div>
        </div>
        <span className="row-count print:hidden"><FileSpreadsheet size={13} /> AOC</span>
        <WorkflowStamp workflow={workflow} executionMode={execMode} />
      </div>

      <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
        <table className="report-table aoc-table min-w-max">
          <thead>
            <tr>
              <th>{PL("उप-शीर्षक नं.", "Sub-Head No.")}</th>
              <th>{PL("कार्य शीर्षकको विवरण", "Description of Work Head")}</th>
              <th className="num">{PL("रकम (रु.)", "Amount (NRs.)")}</th>
              <th className="num">{PL("% कुल लागतको", "% of Total Cost")}</th>
            </tr>
          </thead>
          <tbody>
            {safeLines.map((l) => (
              <tr key={l.head.id}>
                <td>{l.head.no}</td>
                <td>
                  {isContract ? l.head.titleEn : l.head.titleNe}
                </td>
                <td className="num">{money(l.amount)}</td>
                <td className="num">{pct(l.pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="aoc-summary">
        <div className="aoc-line aoc-total-line">
          <span>{isContract ? "Total Civil Works Cost (Inclusive of 15% Overhead)" : "कुल प्रत्यक्ष लागत"}</span>
          <b>{cur} {money(safeTotals.direct)}</b>
        </div>
        {/* Contract mode: T&P (3%) and Contractor Overhead (15%) are already
            embedded in each item's Final Unit Rate — never shown or added
            again here. UC mode keeps its summary-level T&P line. */}
        {!isContract && (
          <>
            <div className="aoc-line">
              <span>औजार तथा प्लान्ट (T&P — ज्यालाको ३%)</span>
              <b>{cur} {money(safeTotals.tp)}</b>
            </div>
            <div className="aoc-line">
              <span>निर्माण व्यवसायी ओभरहेड तथा नाफा (०%)</span>
              <b>{cur} {money(safeTotals.overhead)}</b>
            </div>
          </>
        )}
        <div className="aoc-line">
          <span>
            {PL("भौतिक कन्टिन्जेन्सी", "Physical Contingency")} (
            <DecimalInput
              className="aoc-inline-input print:hidden"
              value={safeAoc.contingencyPct || 0}
              placeholder="—"
              onChange={(n) => onChange({ contingencyPct: n })}
              aria-label={isContract ? "Physical contingency percent" : "भौतिक कन्टिन्जेन्सी प्रतिशत"}
            />
            <span className="aoc-inline-print">{formatNum(safeAoc.contingencyPct, 2)}%</span>
            )
          </span>
          <b>{cur} {money(safeTotals.contingency)}</b>
        </div>
        <div className="aoc-line">
          <span>
            {PL("प्रोभिजनल रकम (PS)", "Provisional Sum (PS)")}
            <input
              className="aoc-ps-note print:hidden"
              value={safeAoc.provisionalNote ?? ""}
              placeholder={isContract ? "Insurance / Lab Test / Signboard…" : "बीमा / प्रयोगशाला परीक्षण / साइनबोर्ड…"}
              onChange={(e) => onChange({ provisionalNote: e.target.value })}
              aria-label={isContract ? "Provisional sum note" : "प्रोभिजनल रकम टिप्पणी"}
            />
            <span className="aoc-inline-print">{safeAoc.provisionalNote ? ` — ${safeAoc.provisionalNote}` : ""}</span>
          </span>
          <span className="aoc-ps-amount">
            <span className="print:hidden">{cur} </span>
            <DecimalInput
              className="aoc-inline-input aoc-ps-input print:hidden"
              value={safeAoc.provisionalSum || 0}
              placeholder="—"
              onChange={(n) => onChange({ provisionalSum: n })}
              aria-label={isContract ? "Provisional sum amount" : "प्रोभिजनल रकम"}
            />
            <b className="aoc-inline-print">{money(safeAoc.provisionalSum)}</b>
          </span>
        </div>
        {isContract && (
          <div className="aoc-line aoc-total-line">
            <span>Sub-Total (Exclusive of VAT)</span>
            <b>{cur} {money(safeTotals.subTotal)}</b>
          </div>
        )}
        <div className="aoc-line">
          <span>
            {isContract
              ? `VAT (13%)${effectiveVatMode === "full" ? "" : " — Selective"}`
              : "मूल्य अभिवृद्धि कर (VAT — १३%, छनौट)"}
          </span>
          <b>{cur} {money(safeTotals.vat)}</b>
        </div>
        <div className="aoc-grand">
          <span>{isContract ? "Total Estimated Cost (Inclusive of VAT)" : "कुल लागत अनुमान (किन्ने सामानमा मात्र १३% VAT सहित)"}</span>
          <b>{cur} {money(safeTotals.grand)}</b>
        </div>
        {showPublicContribution && (
          <>
            <div className="aoc-line aoc-mode-line">
              <span>
                <Users size={13} /> कार्यान्वयन विधि: <b>{EXECUTION_MODE_LABELS.user_committee.ne}</b>
              </span>
              <b>—</b>
            </div>
            <div className="aoc-line">
              <span>
                कुल लागत अनुमान (किन्ने सामानमा मात्र १३% VAT सहित)
              </span>
              <b>{cur} {money(safeTotals.grand)}</b>
            </div>
            <div className="aoc-line">
              <span>
                घटाउनुहोस्: जनसहभागिता व्यहोर्ने रकम (
                <DecimalInput
                  className="aoc-inline-input print:hidden"
                  value={safeAoc.publicContributionPct || 0}
                  placeholder="—"
                  onChange={(n) => onChange({ publicContributionPct: clampPublicContributionPct(n) })}
                  aria-label="जनसहभागिता प्रतिशत"
                />
                <span className="aoc-inline-print">{formatNum(safeAoc.publicContributionPct, 2)}%</span>
                )
              </span>
              <b>{cur} {money(safeTotals.publicContribution)}</b>
            </div>
            <div className="aoc-net">
              <span>गाउँपालिकाले भुक्तानी गर्ने खुद रकम</span>
              <b>{cur} {money(safeTotals.netPayable)}</b>
            </div>
          </>
        )}
        <div className="aoc-words">
          {isContract ? (
            <div><span>Amount in words</span><b>{amountWordsEn}</b></div>
          ) : (
            <div><span>शब्दमा रकम</span><b>{amountWordsNe}</b></div>
          )}
        </div>
      </div>

      {summaryOfCost && (
        <div className="aoc-summary-wrap">
          <div className="summary-of-cost">
            <div className="summary-of-cost-head">
              <h4>{isContract ? "Summary of Cost" : "लागत सारांश"}</h4>
              <small>{isContract ? "Contract cost summary" : "अनुदान र जनसहभागिता विभाजन"}</small>
            </div>
            <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
              <table className="min-w-max">
                <thead>
                  <tr>
                    <th>{isContract ? "Particulars" : "विवरण"}</th>
                    <th className="num">{isContract ? "Amount (NRs.)" : "रकम (रु.)"}</th>
                    <th className="num">%</th>
                  </tr>
                </thead>
                <tbody>
                <tr>
                  <td>{isContract ? "Total Civil Works Cost (Inclusive of 15% Overhead)" : PL("कुल प्रत्यक्ष लागत अनुमान (उप-जम्मा)", "Total Direct Estimate Cost (Sub-Total)")}</td>
                  <td className="num">{money(summaryOfCost.directSubtotal)}</td>
                  <td className="num">—</td>
                </tr>
                <tr>
                  <td>
                    {PL("कन्टिन्जेन्सी", "Contingencies")} (
                    <DecimalInput
                      className="soc-inline-input print:hidden"
                      value={safeAoc.contingencyPct || 0}
                      placeholder="—"
                      onChange={(n) => onChange({ contingencyPct: n })}
                      aria-label={isContract ? "Contingency percent" : "कन्टिन्जेन्सी प्रतिशत"}
                    />
                    <span className="aoc-inline-print">{formatNum(summaryOfCost.contingencyPct, 2)}%</span>
                    )
                  </td>
                  <td className="num">{money(summaryOfCost.contingencyAmount)}</td>
                  <td className="num">—</td>
                </tr>
                {isContract && (
                  <>
                    <tr>
                      <td>Provisional Sum</td>
                      <td className="num">{money(safeTotals.provisionalSum)}</td>
                      <td className="num">—</td>
                    </tr>
                    <tr className="soc-total">
                      <td>Sub-Total (Exclusive of VAT)</td>
                      <td className="num">{money(safeTotals.subTotal)}</td>
                      <td className="num">—</td>
                    </tr>
                    <tr>
                      <td>VAT (13%)</td>
                      <td className="num">{money(safeTotals.vat)}</td>
                      <td className="num">—</td>
                    </tr>
                  </>
                )}
                <tr className="soc-total">
                  <td>{isContract ? "Total Estimated Cost (Inclusive of VAT)" : PL("कुल योजना लागत सारांश", "Total Project Abstract of Cost")}</td>
                  <td className="num">{money(summaryOfCost.totalProjectCost)}</td>
                  <td className="num">100.00%</td>
                </tr>
                {!isContract && (
                  <>
                    <tr className="soc-section">
                      <td colSpan={3}>कोष विभाजन</td>
                    </tr>
                    <tr>
                      <td>विनियोजित बजेट</td>
                      <td className="num">{money(summaryOfCost.allocatedBudget)}</td>
                      <td className="num">—</td>
                    </tr>
                    <tr>
                      <td>घटाउनुहोस्: कन्टिन्जेन्सी</td>
                      <td className="num">({money(summaryOfCost.contingencyAmount)})</td>
                      <td className="num">—</td>
                    </tr>
                    <tr className="soc-net">
                      <td>खुद गाउँपालिका अनुदान</td>
                      <td className="num">{money(summaryOfCost.netGrant)}</td>
                      <td className="num soc-pct">{pct(summaryOfCost.netGrantPct)}</td>
                    </tr>
                    <tr className="soc-public">
                      <td>जनसहभागिता व्यहोर्ने रकम</td>
                      <td className="num">{money(summaryOfCost.publicParticipation)}</td>
                      <td className="num soc-pct">{pct(summaryOfCost.publicParticipationPct)}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
            </div>
          </div>
          {(onGenerateMaterialEstimate || onPrintReport) && (
            <div className="aoc-quick-actions print:hidden">
              {onGenerateMaterialEstimate && (
                <button type="button" className="btn btn-primary" onClick={onGenerateMaterialEstimate}>
                  <Package size={15} /> {isContract ? "Generate Material Estimate" : "सामग्री परिमाण निकाल्नुहोस्"}
                </button>
              )}
              {onPrintReport && (
                <button type="button" className="btn btn-outline" onClick={onPrintReport}>
                  <Printer size={15} /> {isContract ? "Print Report" : "सिंगल / फुल प्रिन्ट"}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {staffDirectory && (
        <EstimateSignatureBlock directory={staffDirectory} workflow={workflow} signatures={signatures} executionMode={execMode} />
      )}
    </div>
  );
}
