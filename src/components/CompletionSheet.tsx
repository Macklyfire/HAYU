import { useState } from "react";
import { BadgeCheck, FileCheck2, TrendingDown, TrendingUp, Camera } from "lucide-react";
import {
  type CompletionSettings,
  type FinalBillSettings,
  type IpcBill,
  type IpcBoqItem,
  computeCompletionItems,
  computeCompletionTotals,
  computeExecutiveSummary,
  computeFinalBill,
} from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";
import PrintHeader from "@/components/PrintHeader";
import { CompletionSignatureBlock, WorkflowStamp } from "@/components/SignatureBlocks";
import SpecDrawer, { SpecButton, type SpecItemRef } from "@/components/SpecDrawer";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import type { LetterheadSettings } from "@/lib/letterhead";

type Props = {
  items: IpcBoqItem[];
  bills: IpcBill[];
  completion: CompletionSettings;
  onChangeCompletion: (patch: Partial<CompletionSettings>) => void;
  finalBill: FinalBillSettings;
  onChangeFinalBill: (patch: Partial<FinalBillSettings>) => void;
  vatMode: "selective" | "full";
  vatableShare: number;
  precision: Precision;
  amountWords: (n: number) => string;
  /** Execution mode — user_committee shows the public contribution breakdown. */
  executionMode?: "user_committee" | "contract";
  /** Public Contribution % (जनसहभागिता) — user_committee mode only. */
  publicContributionPct?: number;
  /** Print header particulars (office/project) — shown only when printing. */
  printHeader?: {
    officeName?: string;
    officeAddress?: string;
    projectName?: string;
    location?: string;
    fiscalYear?: string;
    letterhead?: LetterheadSettings | null;
  };
  /** Staff directory + workflow trail for the 3-column office signature block. */
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  /** Legacy editable signature fields (fallback names/designations). */
  signatures?: {
    prepared: { name: string; designation: string; date: string };
    checked: { name: string; designation: string; date: string };
    approved: { name: string; designation: string; date: string };
  };
  /** Progress photos from Tab 1 (Pre / Mid / Final) — shown on the certificate. */
  photos?: { pre: string; mid: string; final: string };
};

export default function CompletionSheet({
  items,
  bills,
  completion,
  onChangeCompletion,
  finalBill,
  onChangeFinalBill,
  vatMode,
  vatableShare,
  precision,
  amountWords,
  executionMode,
  publicContributionPct,
  printHeader,
  staffDirectory,
  workflow,
  signatures,
  photos,
}: Props) {
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);
  const isUserCommittee = executionMode === "user_committee";
  const safeItems = Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : [];
  const safeBills = (Array.isArray(bills) ? bills : []).filter((b) => !!b && typeof b === "object");
  const safeCompletion = completion && typeof completion === "object" ? completion : ({} as CompletionSettings);
  const safeFinalBill = finalBill && typeof finalBill === "object" ? finalBill : ({} as FinalBillSettings);
  const rows = computeCompletionItems(safeItems, safeBills);
  const totals = computeCompletionTotals(rows);
  const exec = computeExecutiveSummary({ items: safeItems, bills: safeBills, vatMode, vatableShare, executionMode, publicContributionPct });
  const fb = computeFinalBill({ items: safeItems, bills: safeBills, vatMode, vatableShare, settings: safeFinalBill, executionMode, publicContributionPct });
  const num = (v: string): number => {
    const n = Number(String(v).replace(/,/g, ""));
    return Number.isFinite(n) ? n : 0;
  };
  const signed = (n: number) => `${n > 0 ? "+" : ""}${fmt(n)}`;
  const signedMoney = (n: number) => `${n > 0 ? "+" : ""}${money(n)}`;
  const [specItem, setSpecItem] = useState<SpecItemRef | null>(null);

  return (
    <div className="suite-panel print-area" data-print-area="completion">
      {printHeader && (
        <PrintHeader
          officeName={printHeader.officeName}
          projectName={printHeader.projectName}
          location={printHeader.location}
          fiscalYear={printHeader.fiscalYear}
          executionMode={executionMode}
          completion={completion}
          letterhead={printHeader.letterhead}
        />
      )}
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{isUserCommittee ? "मोड्युल ८ · कार्य सम्पन्न र सारांश" : "MODULE 8 · COMPLETION & SUMMARY"}</div>
          <h2>{isUserCommittee ? "कार्य सम्पन्न र सारांश" : "Work Completion & Summary"}</h2>
          <p>{isUserCommittee ? "सम्झौता र कार्यान्वयन बीचको भिन्नता विवरण, कार्य सम्पन्न प्रमाणपत्र शीर्षक र मुख्य कार्यकारी सारांश।" : "Agreement vs as-executed variation statement, completion certificate header and the master executive summary. All amounts value at the Contractor Quoted Rates."}</p>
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
                  value={safeCompletion.certificateTitle ?? ""}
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
            <span>{isUserCommittee ? "उपभोक्ता समितिको नाम" : "Name of Contractor / Construction Firm"}</span>
            <input value={safeCompletion.contractorName ?? ""} onChange={(e) => onChangeCompletion({ contractorName: e.target.value })} placeholder={isUserCommittee ? "उपभोक्ता समितिको नाम" : "Contractor / firm name"} />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "सम्झौता नं." : "Contract / Agreement No."}</span>
            <input value={safeCompletion.agreementNo ?? ""} onChange={(e) => onChangeCompletion({ agreementNo: e.target.value })} placeholder="e.g. GRM/2083/084/12" />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "सम्झौता मिति" : "Agreement Date"}</span>
            <input value={safeCompletion.agreementDate ?? ""} onChange={(e) => onChangeCompletion({ agreementDate: e.target.value })} placeholder="DD/MM/YYYY" />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "कार्य आदेश नं." : "Work Order No."}</span>
            <input value={safeCompletion.workOrderNo ?? ""} onChange={(e) => onChangeCompletion({ workOrderNo: e.target.value })} placeholder={isUserCommittee ? "कार्य आदेश सन्दर्भ" : "Work order reference"} />
          </label>
          <label className="field">
            <span>{isUserCommittee ? "सम्पन्न मिति" : "Completion Date"}</span>
            <input value={safeCompletion.completionDate ?? ""} onChange={(e) => onChangeCompletion({ completionDate: e.target.value })} placeholder="DD/MM/YYYY" />
          </label>
          <label className="field wide">
            <span>{isUserCommittee ? "कैफियत" : "Remarks"}</span>
            <input value={safeCompletion.remarks ?? ""} onChange={(e) => onChangeCompletion({ remarks: e.target.value })} placeholder={isUserCommittee ? "सम्पन्न कैफियत…" : "Completion remarks…"} />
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
                      <SpecButton
                        isUC={isUserCommittee}
                        onClick={() => setSpecItem({ desc: r.item.desc, unit: r.item.unit })}
                      />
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
            <small>Across {safeBills.length} running bill{safeBills.length === 1 ? "" : "s"}</small>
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
            <span>{isUserCommittee ? "Net Municipality Payable" : "Net Paid to Contractor"}</span>
            <b>NRs. {money(isUserCommittee ? exec.netMunicipalityPayable : exec.netPaid)}</b>
            <small>{amountWords(isUserCommittee ? exec.netMunicipalityPayable : exec.netPaid)}</small>
          </div>
          {isUserCommittee && (
            <div className="exec-card">
              <span>जनसहभागिता</span>
              <b>रु. {money(exec.totalPublicContribution)}</b>
              <small>बिल गरिएको रकमको {fmt(publicContributionPct ?? 10)}% — उपभोक्ता समितिले व्यहोर्ने</small>
            </div>
          )}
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
      {/* Final Bill Statement */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <FileCheck2 size={14} />
            </span>
            <div>
              <h3>{isUserCommittee ? "अन्तिम बिल विवरण" : "Final Bill Statement"}</h3>
              <p className="print:hidden">
                {isUserCommittee
                  ? "सम्पूर्ण कार्यको अन्तिम मिलान — अन्तिम बिलसँग फिर्ता धरौटी, रोक्का रकम र अन्तिम भुक्तानी।"
                  : "Settles the whole contract — retention released with the final bill, amounts still held, and the final payable to the contractor."}
              </p>
            </div>
          </div>
        </div>
        <div className="final-bill-card">
          <div className="thekka-line">
            <span>Total Gross Work Done Value (all running bills)</span>
            <b>NRs. {money(fb.totalGross)}</b>
          </div>
          <div className="thekka-line">
            <span>Add: Total VAT Paid (13%)</span>
            <b>NRs. {money(fb.totalVat)}</b>
          </div>
          <div className="thekka-line">
            <span>{isUserCommittee ? "घटाउनुहोस्: कुल धरौटी कट्टी" : "Less: Total Retention Deducted"}</span>
            <b>NRs. {money(fb.totalRetention)}</b>
          </div>
          <div className="thekka-line">
            <span>{isUserCommittee ? "घटाउनुहोस्: कुल अग्रिम आयकर (TDS) कट्टी" : "Less: Total TDS Deducted"}</span>
            <b>NRs. {money(fb.totalTds)}</b>
          </div>
          <div className="thekka-line">
            <span>{isUserCommittee ? "घटाउनुहोस्: कुल पेश्की फर्छ्यौट" : "Less: Total Mobilization Advance Recovered"}</span>
            <b>NRs. {money(fb.totalMobRecovery)}</b>
          </div>
          <div className="thekka-line thekka-subtotal">
            <span>Net Paid through Running Bills</span>
            <b>NRs. {money(fb.netPaidRunning)}</b>
          </div>
          {isUserCommittee && (
            <>
              <div className="thekka-line">
                <span>घटाउनुहोस्: कुल जनसहभागिता {fmt(publicContributionPct ?? 10)}%</span>
                <b>NRs. {money(fb.totalPublicContribution)}</b>
              </div>
              <div className="thekka-line thekka-subtotal">
                <span>गाउँपालिकाले भुक्तानी गर्ने खुद रकम</span>
                <b>NRs. {money(fb.netMunicipalityPayable)}</b>
              </div>
            </>
          )}
          <div className="thekka-line">
            <span>{isUserCommittee ? "थप्नुहोस्: अन्तिम बिलसँग फिर्ता धरौटी रकम" : "Add: Retention Money Released with Final Bill"}</span>
            <b>NRs. {money(fb.retentionRelease)}</b>
          </div>
          <div className="thekka-line">
            <span>{isUserCommittee ? "थप्नुहोस् / घटाउनुहोस्: अन्य अन्तिम समायोजन" : "Add / Less: Other Final Adjustments"}</span>
            <b>NRs. {money(fb.otherAdjustments)}</b>
          </div>
          <div className="thekka-net">
            <span>{isUserCommittee ? "अन्तिम भुक्तानी योग्य रकम" : "Final Payable Amount"}</span>
            <b>NRs. {money(fb.finalPayable)}</b>
          </div>
          <div className="thekka-words">
            <span>Amount in words</span>
            <b>{amountWords(fb.finalPayable)}</b>
          </div>
          <div className="thekka-line">
            <span>Total Contract Value Settled (Net Paid + Final Payable)</span>
            <b>NRs. {money(fb.totalSettled)}</b>
          </div>
          <div className="thekka-line">
            <span>{isUserCommittee ? "रोक्का धरौटी (DLP सम्म)" : "Retention Still Held"}</span>
            <b>NRs. {money(fb.retentionHeld)}</b>
          </div>
          <div className="thekka-line">
            <span>{isUserCommittee ? "त्रुटि दायित्व अवधि" : "Defect Liability Period"}</span>
            <b>{fb.dlpMonths} {isUserCommittee ? "महिना" : "months"}</b>
          </div>
        </div>
        <div className="final-bill-fields print:hidden">
          <label className="field">
            <span>Retention Release (NRs.)</span>
            <input type="number" min="0" step="any" value={safeFinalBill.retentionRelease || ""} placeholder="—" onFocus={(e) => e.currentTarget.select()} onChange={(e) => onChangeFinalBill({ retentionRelease: num(e.target.value) })} />
          </label>
          <label className="field">
            <span>Retention Held (NRs.)</span>
            <input type="number" min="0" step="any" value={safeFinalBill.retentionHeld || ""} placeholder="—" onFocus={(e) => e.currentTarget.select()} onChange={(e) => onChangeFinalBill({ retentionHeld: num(e.target.value) })} />
          </label>
          <label className="field">
            <span>Other Adjustments (NRs., +/−)</span>
            <input type="number" step="any" value={safeFinalBill.otherAdjustments || ""} placeholder="—" onFocus={(e) => e.currentTarget.select()} onChange={(e) => onChangeFinalBill({ otherAdjustments: num(e.target.value) })} />
          </label>
          <label className="field">
            <span>DLP (months)</span>
            <input type="number" min="0" step="any" value={safeFinalBill.dlpMonths || ""} placeholder="—" onFocus={(e) => e.currentTarget.select()} onChange={(e) => onChangeFinalBill({ dlpMonths: num(e.target.value) })} />
          </label>
          <label className="field">
            <span>Final Bill Date</span>
            <input value={safeFinalBill.finalBillDate ?? ""} placeholder="DD/MM/YYYY" onChange={(e) => onChangeFinalBill({ finalBillDate: e.target.value })} />
          </label>
          <label className="field wide">
            <span>Final Bill Remarks</span>
            <input value={safeFinalBill.finalBillRemarks ?? ""} placeholder="e.g. Retention released after satisfactory completion" onChange={(e) => onChangeFinalBill({ finalBillRemarks: e.target.value })} />
          </label>
        </div>
        {safeFinalBill.finalBillRemarks && (
          <p className="final-bill-remarks">
            <b>Remarks:</b> {safeFinalBill.finalBillRemarks}
            {safeFinalBill.finalBillDate ? ` · Date: ${safeFinalBill.finalBillDate}` : ""}
          </p>
        )}
      </div>
      {/* Progress photos (from Tab 1) — printed with the certificate */}
      {photos && (photos.pre || photos.mid || photos.final) && (
        <div className="report-section print-section">
          <div className="report-title">
            <div>
              <span className="report-letter print:hidden">
                <Camera size={14} />
              </span>
              <div>
                <h3>{isUserCommittee ? "प्रगति फोटोहरू" : "Progress Photos"}</h3>
              </div>
            </div>
          </div>
          <div className="gov-photo-grid gov-photo-grid-print">
            {(
              [
                ["pre", "काम सुरु हुनु अघि (Pre-Project)"],
                ["mid", "काम चलिरहेको (Mid-Project)"],
                ["final", "सम्पन्न पछि (Final)"],
              ] as const
            ).map(([key, label]) =>
              photos[key] ? (
                <figure className="gov-photo-figure" key={key}>
                  <img src={photos[key]} alt={label} />
                  <figcaption>{label}</figcaption>
                </figure>
              ) : null,
            )}
          </div>
        </div>
      )}

      {/* Completion sign-off: NO contractor signature — 3-column office staff
          block (Checked / Reviewed / Approved) + official office stamp.
          Shown on screen as a preview and in print. */}
      <WorkflowStamp workflow={workflow} />
      {staffDirectory && (
        <CompletionSignatureBlock
          directory={staffDirectory}
          workflow={workflow}
          signatures={signatures}
          officeName={printHeader?.officeName}
          officeAddress={printHeader?.officeAddress}
          approvalDate={workflow?.approvedBy?.date}
        />
      )}
      <SpecDrawer item={specItem} isUC={isUserCommittee} onClose={() => setSpecItem(null)} />
    </div>
  );
}
