import { BadgeCheck, TrendingDown, TrendingUp } from "lucide-react";
import {
  type CompletionSettings,
  type IpcBill,
  type IpcBoqItem,
  computeCompletionItems,
  computeCompletionTotals,
  computeExecutiveSummary,
} from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";

type Props = {
  items: IpcBoqItem[];
  bills: IpcBill[];
  completion: CompletionSettings;
  onChangeCompletion: (patch: Partial<CompletionSettings>) => void;
  vatMode: "selective" | "full";
  vatableShare: number;
  precision: Precision;
  amountWords: (n: number) => string;
};

export default function CompletionSheet({
  items,
  bills,
  completion,
  onChangeCompletion,
  vatMode,
  vatableShare,
  precision,
  amountWords,
}: Props) {
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);
  const rows = computeCompletionItems(items, bills);
  const totals = computeCompletionTotals(rows);
  const exec = computeExecutiveSummary({ items, bills, vatMode, vatableShare });
  const signed = (n: number) => `${n > 0 ? "+" : ""}${fmt(n)}`;
  const signedMoney = (n: number) => `${n > 0 ? "+" : ""}${money(n)}`;

  return (
    <div className="suite-panel print-area" data-print-area="completion">
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">MODULE 5 · COMPLETION & SUMMARY</div>
          <h2>कार्य सम्पन्न र सारांश (Work Completion & Summary)</h2>
          <p>Agreement vs as-executed variation statement, completion certificate header and the master executive summary.</p>
        </div>
      </div>

      {/* Completion certificate header */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <BadgeCheck size={14} />
            </span>
            <div>
              <h3>
                <input
                  className="completion-title-input"
                  value={completion.certificateTitle}
                  onChange={(e) => onChangeCompletion({ certificateTitle: e.target.value })}
                  aria-label="Work completion certificate title"
                />
              </h3>
              <p className="print:hidden">Editable certificate header — printed at the top of the completion sheet.</p>
            </div>
          </div>
        </div>
        <div className="completion-fields">
          <label className="field wide">
            <span>Contractor Name (ठेकेदारको नाम)</span>
            <input value={completion.contractorName} onChange={(e) => onChangeCompletion({ contractorName: e.target.value })} placeholder="Contractor / firm name" />
          </label>
          <label className="field">
            <span>Agreement No. (सम्झौता नं.)</span>
            <input value={completion.agreementNo} onChange={(e) => onChangeCompletion({ agreementNo: e.target.value })} placeholder="e.g. GRM/2083/084/12" />
          </label>
          <label className="field">
            <span>Agreement Date (सम्झौता मिति)</span>
            <input value={completion.agreementDate} onChange={(e) => onChangeCompletion({ agreementDate: e.target.value })} placeholder="DD/MM/YYYY" />
          </label>
          <label className="field">
            <span>Work Order No. (कार्य आदेश नं.)</span>
            <input value={completion.workOrderNo} onChange={(e) => onChangeCompletion({ workOrderNo: e.target.value })} placeholder="Work order reference" />
          </label>
          <label className="field">
            <span>Completion Date (सम्पन्न मिति)</span>
            <input value={completion.completionDate} onChange={(e) => onChangeCompletion({ completionDate: e.target.value })} placeholder="DD/MM/YYYY" />
          </label>
          <label className="field wide">
            <span>Remarks (कैफियत)</span>
            <input value={completion.remarks} onChange={(e) => onChangeCompletion({ remarks: e.target.value })} placeholder="Completion remarks…" />
          </label>
        </div>
      </div>

      {/* Variation comparison */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">VAR</span>
            <div>
              <h3>Work Completion / Variation Comparison Sheet</h3>
              <p className="print:hidden">As per Agreement vs As Executed (up-to-date billed quantities). Excess (+) and Saving (−) highlighted automatically.</p>
            </div>
          </div>
          <span className="row-count print:hidden">{rows.length} items</span>
        </div>
        <div className="table-wrap">
          <table className="report-table completion-table">
            <thead>
              <tr>
                <th>S.N.</th>
                <th>BOQ Item Description</th>
                <th>Unit</th>
                <th className="num">Agreement Qty</th>
                <th className="num">Executed Qty</th>
                <th className="num">Variation Qty</th>
                <th className="num">Agreement Amount (NRs.)</th>
                <th className="num">Executed Amount (NRs.)</th>
                <th className="num">Variation Amount (NRs.)</th>
                <th className="num">% Variation</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const excess = r.variationQty > 1e-9;
                const saving = r.variationQty < -1e-9;
                return (
                  <tr key={r.item.rowId} className={excess ? "var-excess-row" : saving ? "var-saving-row" : ""}>
                    <td>{i + 1}</td>
                    <td>
                      {r.item.desc}
                      {excess && (
                        <span className="var-badge var-excess">
                          <TrendingUp size={11} /> Excess (+)
                        </span>
                      )}
                      {saving && (
                        <span className="var-badge var-saving">
                          <TrendingDown size={11} /> Saving (−)
                        </span>
                      )}
                    </td>
                    <td>{r.item.unit}</td>
                    <td className="num">{fmt(r.agreementQty)}</td>
                    <td className="num strong">{fmt(r.executedQty)}</td>
                    <td className={`num strong ${excess ? "var-excess-text" : saving ? "var-saving-text" : ""}`}>{signed(r.variationQty)}</td>
                    <td className="num">{money(r.agreementAmount)}</td>
                    <td className="num strong">{money(r.executedAmount)}</td>
                    <td className={`num strong ${r.variationAmount > 0 ? "var-excess-text" : r.variationAmount < 0 ? "var-saving-text" : ""}`}>
                      {signedMoney(r.variationAmount)}
                    </td>
                    <td className={`num ${r.variationPct > 0 ? "var-excess-text" : r.variationPct < 0 ? "var-saving-text" : ""}`}>
                      {r.agreementQty !== 0 ? `${signed(r.variationPct)}%` : "—"}
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={10} className="muted-cell">
                    Add BOQ items and running bills to generate the variation statement.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6}>TOTAL</td>
                <td className="num strong">{money(totals.agreementTotal)}</td>
                <td className="num strong">{money(totals.executedTotal)}</td>
                <td className={`num strong ${totals.variationTotal > 0 ? "var-excess-text" : totals.variationTotal < 0 ? "var-saving-text" : ""}`}>
                  {signedMoney(totals.variationTotal)}
                </td>
                <td className="num strong">{signed(totals.variationPct)}%</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="variation-legend print:hidden">
          <span className="var-badge var-excess">
            <TrendingUp size={11} /> Excess (+) — executed more than agreement
          </span>
          <span className="var-badge var-saving">
            <TrendingDown size={11} /> Saving (−) — executed less than agreement
          </span>
          <span>
            Total excess: <b>{money(totals.excessTotal)}</b> · Total saving: <b>{money(Math.abs(totals.savingTotal))}</b>
          </span>
        </div>
      </div>

      {/* Master Executive Summary */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">SUM</span>
            <div>
              <h3>Master Executive Summary Sheet</h3>
              <p className="print:hidden">Single-page overview of the whole contract — agreement, billing, deductions, net paid and progress.</p>
            </div>
          </div>
        </div>
        <div className="exec-grid">
          <div className="exec-card">
            <span>Agreement Amount</span>
            <b>NRs. {money(exec.agreementAmount)}</b>
            <small>As per agreement BOQ</small>
          </div>
          <div className="exec-card">
            <span>Total Billed (Gross Work Done)</span>
            <b>NRs. {money(exec.totalBilledGross)}</b>
            <small>Across {bills.length} running bill{bills.length === 1 ? "" : "s"}</small>
          </div>
          <div className="exec-card">
            <span>Total VAT Paid</span>
            <b>NRs. {money(exec.totalVat)}</b>
            <small>13% · {vatMode === "full" ? "Full Contract" : "Selective"}</small>
          </div>
          <div className="exec-card">
            <span>Total Deductions</span>
            <b>NRs. {money(exec.totalRetention + exec.totalTds + exec.totalMobRecovery)}</b>
            <small>
              Retention {money(exec.totalRetention)} · TDS {money(exec.totalTds)} · Mob. Adv. {money(exec.totalMobRecovery)}
            </small>
          </div>
          <div className="exec-card highlight">
            <span>Net Paid to Contractor</span>
            <b>NRs. {money(exec.netPaid)}</b>
            <small>{amountWords(exec.netPaid)}</small>
          </div>
          <div className="exec-card">
            <span>Physical Progress</span>
            <b>{fmt(exec.physicalProgressPct)}%</b>
            <small>Executed qty ÷ agreement qty</small>
            <div className="exec-progress">
              <i style={{ width: `${Math.min(100, Math.max(0, exec.physicalProgressPct))}%` }} />
            </div>
          </div>
          <div className="exec-card">
            <span>Financial Progress</span>
            <b>{fmt(exec.financialProgressPct)}%</b>
            <small>Executed amount ÷ agreement amount</small>
            <div className="exec-progress">
              <i style={{ width: `${Math.min(100, Math.max(0, exec.financialProgressPct))}%` }} />
            </div>
          </div>
        </div>
      </div>
      <div className="print-signatures-suite">
        <div className="sig-col"><span>Prepared by</span><div className="sig-line" /><small>Sub-Engineer / Overseer</small></div>
        <div className="sig-col"><span>Checked by</span><div className="sig-line" /><small>Engineer</small></div>
        <div className="sig-col"><span>Approved by</span><div className="sig-line" /><small>Chief Administrative Officer</small></div>
      </div>
    </div>
  );
}
