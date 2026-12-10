import { FileSpreadsheet, Package, Printer, Users } from "lucide-react";
import { type AocSettings, type AocTotals, type SummaryOfCost, AOC_HEADS, type ExecutionMode, EXECUTION_MODE_LABELS, clampPublicContributionPct } from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";
import { EstimateSignatureBlock, WorkflowStamp } from "@/components/SignatureBlocks";
import OfficialLetterhead from "@/components/OfficialLetterhead";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import type { LetterheadSettings } from "@/lib/letterhead";

type Props = {
  lines: Array<{ head: (typeof AOC_HEADS)[number]; amount: number; pct: number }>;
  totals: AocTotals;
  aoc: AocSettings;
  onChange: (patch: Partial<AocSettings>) => void;
  vatMode: "selective" | "full";
  amountWordsEn: string;
  amountWordsNe: string;
  precision: Precision;
  /** Execution mode — public contribution block shows only for user_committee. */
  executionMode?: ExecutionMode;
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
  vatMode,
  amountWordsEn,
  amountWordsNe,
  precision,
  executionMode,
  staffDirectory,
  workflow,
  signatures,
  letterhead,
  summaryOfCost,
  onGenerateMaterialEstimate,
  onPrintReport,
}: Props) {
  const money = (n: number) => formatMoney(n, precision);
  const pct = (n: number) => `${formatNum(n, 2)}%`;
  const safeLines = (Array.isArray(lines) ? lines : []).filter(
    (l) => !!l && typeof l === "object" && !!l.head && typeof l.head === "object",
  );
  const safeTotals = totals && typeof totals === "object" ? totals : ({} as AocTotals);
  const safeAoc = aoc && typeof aoc === "object" ? aoc : ({} as AocSettings);

  return (
    <div className="report-section print-section aoc-section">
      <OfficialLetterhead letterhead={letterhead} />
      <div className="report-title">
        <div>
          <span className="report-letter print:hidden">AOC</span>
          <div>
            <h3>Abstract of Cost (AOC) — लागत सारांश</h3>
            <p className="print:hidden">BOQ grouped by work head with statutory additions</p>
          </div>
        </div>
        <span className="row-count print:hidden"><FileSpreadsheet size={13} /> AOC</span>
        <WorkflowStamp workflow={workflow} />
      </div>

      <div className="table-wrap">
        <table className="report-table aoc-table">
          <thead>
            <tr>
              <th>Sub-Head No.</th>
              <th>Description of Work Head</th>
              <th className="num">Amount (NRs.)</th>
              <th className="num">% of Total Cost</th>
            </tr>
          </thead>
          <tbody>
            {safeLines.map((l) => (
              <tr key={l.head.id}>
                <td>{l.head.no}</td>
                <td>
                  {l.head.titleEn}
                  <small className="aoc-head-ne"> · {l.head.titleNe}</small>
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
          <span>Total Civil / Direct Cost (A)</span>
          <b>NRs. {money(safeTotals.direct)}</b>
        </div>
        <div className="aoc-line">
          <span>Tools &amp; Plants (T&amp;P — 3% on Labour)</span>
          <b>NRs. {money(safeTotals.tp)}</b>
        </div>
        <div className="aoc-line">
          <span>
            Contractor Overhead &amp; Profit ({executionMode === "user_committee" ? "0% — User Committee" : "15%"})
          </span>
          <b>NRs. {money(safeTotals.overhead)}</b>
        </div>
        <div className="aoc-line">
          <span>
            Physical Contingency (
            <input
              className="aoc-inline-input print:hidden"
              type="number"
              min="0"
              step="any"
              value={safeAoc.contingencyPct || ""}
              placeholder="—"
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onChange({ contingencyPct: num(e.target.value) })}
              aria-label="Physical contingency percent"
            />
            <span className="aoc-inline-print">{formatNum(safeAoc.contingencyPct, 2)}%</span>
            )
          </span>
          <b>NRs. {money(safeTotals.contingency)}</b>
        </div>
        <div className="aoc-line">
          <span>
            Provisional Sum (PS)
            <input
              className="aoc-ps-note print:hidden"
              value={safeAoc.provisionalNote ?? ""}
              placeholder="Insurance / Lab Test / Signboard…"
              onChange={(e) => onChange({ provisionalNote: e.target.value })}
              aria-label="Provisional sum note"
            />
            <span className="aoc-inline-print">{safeAoc.provisionalNote ? ` — ${safeAoc.provisionalNote}` : ""}</span>
          </span>
          <span className="aoc-ps-amount">
            <span className="print:hidden">NRs. </span>
            <input
              className="aoc-inline-input aoc-ps-input print:hidden"
              type="number"
              min="0"
              step="any"
              value={safeAoc.provisionalSum || ""}
              placeholder="—"
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onChange({ provisionalSum: num(e.target.value) })}
              aria-label="Provisional sum amount"
            />
            <b className="aoc-inline-print">{money(safeAoc.provisionalSum)}</b>
          </span>
        </div>
        <div className="aoc-line">
          <span>
            Value Added Tax (VAT — 13%{vatMode === "full" ? ", Full Contract" : ", Selective"})
          </span>
          <b>NRs. {money(safeTotals.vat)}</b>
        </div>
        <div className="aoc-grand">
          <span>GRAND TOTAL COST AS PER AOC (NRs.)</span>
          <b>NRs. {money(safeTotals.grand)}</b>
        </div>
        {executionMode === "user_committee" && (
          <>
            <div className="aoc-line aoc-mode-line">
              <span>
                <Users size={13} /> Execution Mode (कार्यान्वयन विधि): <b>{EXECUTION_MODE_LABELS.user_committee.full}</b>
              </span>
              <b>—</b>
            </div>
            <div className="aoc-line">
              <span>
                Total Cost incl. Material VAT (कुल लागत — सामग्री VAT सहित)
              </span>
              <b>NRs. {money(safeTotals.grand)}</b>
            </div>
            <div className="aoc-line">
              <span>
                Less: User Committee Public Contribution (जनसहभागिता) (
                <input
                  className="aoc-inline-input print:hidden"
                  type="number"
                  min="0"
                  max="30"
                  step="any"
                  value={safeAoc.publicContributionPct || ""}
                  placeholder="—"
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => onChange({ publicContributionPct: clampPublicContributionPct(num(e.target.value)) })}
                  aria-label="Public contribution percent (जनसहभागिता प्रतिशत)"
                />
                <span className="aoc-inline-print">{formatNum(safeAoc.publicContributionPct, 2)}%</span>
                )
              </span>
              <b>NRs. {money(safeTotals.publicContribution)}</b>
            </div>
            <div className="aoc-net">
              <span>Net Municipality Payable Amount (गाउँपालिकाले भुक्तानी गर्ने खुद रकम)</span>
              <b>NRs. {money(safeTotals.netPayable)}</b>
            </div>
          </>
        )}
        <div className="aoc-words">
          <div><span>Amount in words (English)</span><b>{amountWordsEn}</b></div>
          <div><span>शब्दमा रकम (नेपाली)</span><b>{amountWordsNe}</b></div>
        </div>
      </div>

      {summaryOfCost && (
        <div className="aoc-summary-wrap">
          <div className="summary-of-cost">
            <div className="summary-of-cost-head">
              <h4>Summary of Cost (लागत सारांश)</h4>
              <small>Grant vs Public Participation — अनुदान र जनसहभागिता विभाजन</small>
            </div>
            <table>
              <thead>
                <tr>
                  <th>विवरण (Particulars)</th>
                  <th className="num">रकम (NRs.)</th>
                  <th className="num">%</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Total Direct Estimate Cost (Sub-Total)</td>
                  <td className="num">{money(summaryOfCost.directSubtotal)}</td>
                  <td className="num">—</td>
                </tr>
                <tr>
                  <td>
                    Contingencies (
                    <input
                      className="soc-inline-input print:hidden"
                      type="number"
                      min="0"
                      max="20"
                      step="any"
                      value={safeAoc.contingencyPct || ""}
                      placeholder="—"
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => onChange({ contingencyPct: num(e.target.value) })}
                      aria-label="Contingency percent"
                    />
                    <span className="aoc-inline-print">{formatNum(summaryOfCost.contingencyPct, 2)}%</span>
                    )
                  </td>
                  <td className="num">{money(summaryOfCost.contingencyAmount)}</td>
                  <td className="num">—</td>
                </tr>
                <tr className="soc-total">
                  <td>Total Project Abstract of Cost</td>
                  <td className="num">{money(summaryOfCost.totalProjectCost)}</td>
                  <td className="num">100.00%</td>
                </tr>
                <tr className="soc-section">
                  <td colSpan={3}>Funding Split Breakdown (कोष विभाजन)</td>
                </tr>
                <tr>
                  <td>Allocated Budget (विनियोजित बजेट)</td>
                  <td className="num">{money(summaryOfCost.allocatedBudget)}</td>
                  <td className="num">—</td>
                </tr>
                <tr>
                  <td>Less: Contingencies</td>
                  <td className="num">({money(summaryOfCost.contingencyAmount)})</td>
                  <td className="num">—</td>
                </tr>
                <tr className="soc-net">
                  <td>Net Rural Municipality Grant (गाउँपालिका अनुदान)</td>
                  <td className="num">{money(summaryOfCost.netGrant)}</td>
                  <td className="num soc-pct">{pct(summaryOfCost.netGrantPct)}</td>
                </tr>
                <tr className="soc-public">
                  <td>Public Participation / UCP (जनसहभागिता व्यहोर्ने रकम)</td>
                  <td className="num">{money(summaryOfCost.publicParticipation)}</td>
                  <td className="num soc-pct">{pct(summaryOfCost.publicParticipationPct)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {(onGenerateMaterialEstimate || onPrintReport) && (
            <div className="aoc-quick-actions print:hidden">
              {onGenerateMaterialEstimate && (
                <button type="button" className="btn btn-primary" onClick={onGenerateMaterialEstimate}>
                  <Package size={15} /> सामग्री परिमाण निकाल्नुहोस् (Generate Material Estimate)
                </button>
              )}
              {onPrintReport && (
                <button type="button" className="btn btn-outline" onClick={onPrintReport}>
                  <Printer size={15} /> सिंगल / फुल प्रिन्ट (Print Report)
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {staffDirectory && (
        <EstimateSignatureBlock directory={staffDirectory} workflow={workflow} signatures={signatures} />
      )}
    </div>
  );
}
