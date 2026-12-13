import { useState } from "react";
import { Copy, Percent, FileSignature, Link2, RotateCcw, Eraser, FileText } from "lucide-react";
import {
  type ContractBoqItem,
  type ContractBoqCalc,
  type CompletionSettings,
  type ExecutionMode,
  computeContractBoq,
  applyTenderAdjustment,
  boqSourceIds,
} from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";
import OfficialLetterhead from "@/components/OfficialLetterhead";
import { PrintSignatureFooter } from "@/components/SignatureBlocks";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import { pickPrintLabel, printCurrency } from "@/lib/printLabels";
import SpecDrawer, { SpecButton, type SpecItemRef } from "@/components/SpecDrawer";
import { specForItemDesc } from "@/lib/specs";
import { normSpecCitation, stripNormSpecBracket } from "@/data/norms";
import type { LetterheadSettings } from "@/lib/letterhead";
import { agreementPlaceholderFor, type MunicipalityProfile } from "@/lib/municipality";
import DecimalInput from "@/components/DecimalInput";

type Props = {
  /** Departmental estimate items (qty/unit/desc auto-pulled from Estimate/AOC). */
  deptItems: ContractBoqItem[];
  /** Persisted Contractor Quoted Rates keyed by BOQ row id. */
  quotedRates: Record<string, number>;
  onChangeQuotedRates: (rates: Record<string, number>) => void;
  /** Shared contract details (contractor, agreement no./date) — same fields as Module 8. */
  completion: CompletionSettings;
  onChangeCompletion: (patch: Partial<CompletionSettings>) => void;
  precision: Precision;
  amountWords: (n: number) => string;
  /** Execution mode — user_committee auto-syncs rates to the estimate and locks quoted-rate entry. */
  executionMode?: ExecutionMode;
  /** Public Contribution % (जनसहभागिता) — user_committee mode only. */
  publicContributionPct?: number;
  /** Share of the estimate that is VAT-applicable — drives Selective VAT in user_committee mode. */
  vatableShare?: number;
  /** Official print letterhead (आधिकारिक लेटरप्याड) — shown at the top of the A4 printout. */
  letterhead?: LetterheadSettings | null;
  /** Palika profile (Settings) — drives the agreement-number example placeholder. */
  municipality?: MunicipalityProfile | null;
  /** Staff directory + workflow trail for the repeating per-page signature footer. */
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: {
    prepared: { name: string; designation: string; date: string };
    checked: { name: string; designation: string; date: string };
    approved: { name: string; designation: string; date: string };
  };
};

const num = (v: string): number => {
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export default function ContractBoq({
  deptItems,
  quotedRates,
  onChangeQuotedRates,
  completion,
  onChangeCompletion,
  precision,
  amountWords,
  executionMode,
  publicContributionPct,
  vatableShare,
  letterhead,
  municipality,
  staffDirectory,
  workflow,
  signatures,
}: Props) {
  const [tenderPct, setTenderPct] = useState<string>("");
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);
  const isUserCommittee = executionMode === "user_committee";
  /** Technical specification drawer (DUDBC/DOR measurement rules) — item currently shown. */
  const [specItem, setSpecItem] = useState<SpecItemRef | null>(null);
  /** Print-only technical specification summary for tender/contract documentation. */
  const [printSpecSummary, setPrintSpecSummary] = useState(false);

  const safeDeptItems = Array.isArray(deptItems) ? deptItems.filter((it) => !!it && typeof it === "object") : [];
  const safeQuotedRates = quotedRates && typeof quotedRates === "object" ? quotedRates : {};
  const safeCompletion = completion && typeof completion === "object" ? completion : ({} as CompletionSettings);
  const calc: ContractBoqCalc = computeContractBoq(safeDeptItems, safeQuotedRates, { executionMode, publicContributionPct, vatableShare });
  const items = Array.isArray(calc.items) ? calc.items : [];

  /* Consolidated lines: quoted rates stay keyed by the original Tab 2 source
     ids in saved state. Editing/resetting a merged line writes/clears every
     source id behind it, so the merged rate applies to the whole quantity. */
  const setRate = (item: ContractBoqItem, value: number) => {
    const next = { ...safeQuotedRates };
    boqSourceIds(item).forEach((id) => {
      next[id] = value;
    });
    onChangeQuotedRates(next);
  };

  /** Remove one item's quoted rate — it falls back to the departmental rate. */
  const resetRate = (item: ContractBoqItem) => {
    const next = { ...safeQuotedRates };
    boqSourceIds(item).forEach((id) => {
      delete next[id];
    });
    onChangeQuotedRates(next);
  };

  /** Clear every quoted rate — all items bill at departmental rates again. */
  const clearAllRates = () => onChangeQuotedRates({});

  const enteredCount = items.filter((it) =>
    boqSourceIds(it).some((id) => {
      const q = safeQuotedRates[id];
      return Number.isFinite(Number(q)) && Number(q) > 0;
    }),
  ).length;

  const copyEstimateRates = () => {
    const next: Record<string, number> = {};
    safeDeptItems.forEach((it) => {
      boqSourceIds(it).forEach((id) => {
        next[id] = Number(it.deptRate) || 0;
      });
    });
    onChangeQuotedRates(next);
  };

  const applyTender = () => {
    const pct = num(tenderPct);
    if (!tenderPct.trim() || !Number.isFinite(pct)) return;
    onChangeQuotedRates(applyTenderAdjustment(safeDeptItems, pct));
  };

  const variance = (it: ContractBoqItem): number => {
    const dept = Number(it?.deptRate) || 0;
    const rate = Number(it?.rate) || 0;
    return dept !== 0 ? ((rate - dept) / dept) * 100 : 0;
  };

  const cur = printCurrency(executionMode);
  return (
    <div className="suite-panel print-area" data-print-area="contractboq">
      <OfficialLetterhead letterhead={letterhead} municipality={municipality} />
      {staffDirectory && (
        <PrintSignatureFooter kind="estimate" directory={staffDirectory} workflow={workflow} signatures={signatures} executionMode={executionMode} />
      )}
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{isUserCommittee ? "मोड्युल ३ · ठेक्का BOQ (बिल अघि)" : "MODULE 3 · CONTRACT BOQ (PRE-BILLING)"}</div>
          <h2>{isUserCommittee ? "ठेक्का BOQ (बिल अघि)" : "Contract BOQ — Pre-Billing"}</h2>
          <p>
            {isUserCommittee ? (
              <>
                <b>उपभोक्ता समिति</b> — दरहरू विभागीय अनुमान दरहरूसँग स्वतः सिङ्क हुन्छन् (ठेकेदार बोली छैन)। प्रत्येक रनिङ बिल (IPC), कार्य सम्पन्न विवरण र Excel निर्यात यी दरहरूमा मूल्याङ्कन हुन्छ।
              </>
            ) : (
              <>
                Agreement quantities auto-pull from the Estimate / AOC. Enter the Contractor Quoted Rates here — every
                Running Bill (IPC), the Work Completion statement and the Excel export value work at these rates.
              </>
            )}
          </p>
        </div>
        <div className="heading-actions print:hidden">
          <button className="btn btn-outline" onClick={copyEstimateRates} title={isUserCommittee ? "सबै विभागीय अनुमान दरहरू निर्माण व्यवसायीको दरमा प्रतिलिपि गर्नुहोस्" : "Copy all Departmental Estimate Rates into Contractor Quoted Rates"}>
            <Copy size={15} /> {isUserCommittee ? "अनुमान दरहरू प्रतिलिपि गर्नुहोस्" : "Copy Estimate Rates"}
          </button>
          <button className="btn btn-outline" onClick={clearAllRates} disabled={!enteredCount} title={isUserCommittee ? "सबै निर्माण व्यवसायी दरहरू खाली गर्नुहोस् — प्रत्येक आइटम विभागीय दरमा फर्कन्छ" : "Clear all Contractor Quoted Rates — every item falls back to its Departmental Rate"}>
            <Eraser size={15} /> {isUserCommittee ? "दरहरू खाली गर्नुहोस्" : "Clear Quoted Rates"}
          </button>
          <button className="btn btn-primary" onClick={() => setPrintSpecSummary(true)} title={isUserCommittee ? "टेन्डर/सम्झौता कागजातको लागि प्राविधिक स्पेसिफिकेसन सारांश छाप्नुहोस्" : "Print Technical Specification Summary for tender/contract documentation"}>
            <FileText size={15} /> {isUserCommittee ? "प्राविधिक स्पेसिफिकेसन सारांश छाप्नुहोस्" : "Print Technical Specification Summary"}
          </button>
        </div>
      </div>

      {/* Contract details — shared with Module 8 (Completion) */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <FileText size={14} />
            </span>
            <div>
              <h3>{pickPrintLabel(executionMode, "ठेक्का विवरण", "Contract Details")}</h3>
              <p className="print:hidden">{isUserCommittee ? "कार्य सम्पन्न प्रमाणपत्र (मोड्युल ८) मा प्रयोग हुने उही निर्माण व्यवसायी / सम्झौता विवरणहरू।" : "Same contractor / agreement details used in the Work Completion certificate (Module 8)."}</p>
            </div>
          </div>
        </div>
        <div className="completion-fields">
          <label className="field wide">
            <span>{pickPrintLabel(executionMode, "निर्माण व्यवसायीको नाम", "Contractor Name")}</span>
            <input className="print:hidden" value={safeCompletion.contractorName ?? ""} onChange={(e) => onChangeCompletion({ contractorName: e.target.value })} placeholder={isUserCommittee ? "निर्माण व्यवसायी / फर्मको नाम" : "Contractor / firm name"} />
            <span className="contractboq-detail-print">{safeCompletion.contractorName || "—"}</span>
          </label>
          <label className="field">
            <span>{pickPrintLabel(executionMode, "सम्झौता नं.", "Agreement No.")}</span>
            <input className="print:hidden" value={safeCompletion.agreementNo ?? ""} onChange={(e) => onChangeCompletion({ agreementNo: e.target.value })} placeholder={agreementPlaceholderFor(municipality)} />
            <span className="contractboq-detail-print">{safeCompletion.agreementNo || "—"}</span>
          </label>
          <label className="field">
            <span>{pickPrintLabel(executionMode, "सम्झौता मिति", "Agreement Date")}</span>
            <input className="print:hidden" value={safeCompletion.agreementDate ?? ""} onChange={(e) => onChangeCompletion({ agreementDate: e.target.value })} placeholder="DD/MM/YYYY" />
            <span className="contractboq-detail-print">{safeCompletion.agreementDate || "—"}</span>
          </label>
          <label className="field">
            <span>{pickPrintLabel(executionMode, "कार्य आदेश नं.", "Work Order No.")}</span>
            <input className="print:hidden" value={safeCompletion.workOrderNo ?? ""} onChange={(e) => onChangeCompletion({ workOrderNo: e.target.value })} placeholder={isUserCommittee ? "कार्य आदेश सन्दर्भ" : "Work order reference"} />
            <span className="contractboq-detail-print">{safeCompletion.workOrderNo || "—"}</span>
          </label>
        </div>
      </div>

      {/* Tender % helper — contract mode only */}
      {!isUserCommittee && (
      <div className="contractboq-tools print:hidden">
        <div className="contractboq-tender">
          <Percent size={16} />
          <label>
            <span>Apply Tender % Adjustment</span>
            <input
              type="text"
              inputMode="decimal"
              value={tenderPct}
              onChange={(e) => setTenderPct(e.target.value)}
              placeholder="-12.5 or +5"
              aria-label="Tender percentage adjustment"
            />
          </label>
          <button className="btn btn-primary" onClick={applyTender} disabled={!tenderPct.trim()}>
            Apply to All Items
          </button>
        </div>
        <p className="contractboq-hint">
          Enter <b>-12.5</b> for 12.5% below estimate or <b>+5</b> for 5% above — Quoted Rates are recalculated from the
          Departmental Estimate Rates across all items. Individual rates can still be fine-tuned in the table below.
        </p>
      </div>
      )}

      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">
              <FileSignature size={14} />
            </span>
            <div>
              <h3>{pickPrintLabel(executionMode, "ठेक्का BOQ — सम्झौता परिमाण र दरहरू", "Contract BOQ — Agreement Quantities & Contractor Quoted Rates")}</h3>
              <p className="print:hidden">
                <Link2 size={12} /> {isUserCommittee ? "क्र.सं., विवरण, एकाइ र परिमाण नापी खाता / AoC बाट स्वतः लिङ्क हुन्छन्।" : "S.N., description, unit and quantity auto-link from the Estimate / AOC."}{" "}
                {isUserCommittee
                  ? "उपभोक्ता समिति मोड: दरहरू विभागीय अनुमान दरहरूसँग स्वतः सिङ्क हुन्छन्।"
                  : "The Departmental Rate is a read-only reference; edit the Quoted Rate column."}
              </p>
            </div>
          </div>
          <span className="row-count print:hidden">
            {isUserCommittee
              ? `${items.length} आइटमहरू · ${enteredCount} दरहरू प्रविष्ट${enteredCount < items.length ? ` · ${items.length - enteredCount} अनुमान दरमा` : ""}`
              : `${items.length} items · ${enteredCount} quoted rate${enteredCount === 1 ? "" : "s"} entered${enteredCount < items.length ? ` · ${items.length - enteredCount} at estimate rate` : ""}`}
          </span>
        </div>
        <div className="table-wrap">
          <table className="report-table contractboq-table">
            <thead>
              <tr>
                <th>{pickPrintLabel(executionMode, "क्र.सं.", "S.N.")}</th>
                <th>{pickPrintLabel(executionMode, "नर्म्स नं. र कार्य विवरण", "Norms No. & Work Description")}</th>
                <th>{pickPrintLabel(executionMode, "एकाइ", "Unit")}</th>
                <th className="num">{pickPrintLabel(executionMode, "सम्झौता परिमाण", "Agreement Qty")}</th>
                <th className="num">{pickPrintLabel(executionMode, `विभागीय अनुमान दर (${cur})`, `Departmental Estimate Rate (${cur})`)}</th>
                <th className="num">{pickPrintLabel(executionMode, `निर्माण व्यवसायीको दर (${cur})`, `Contractor Quoted Rate (${cur})`)}</th>
                <th className="num">{pickPrintLabel(executionMode, "भिन्नता %", "Variance %")}</th>
                <th className="num">{pickPrintLabel(executionMode, `सम्झौता रकम (${cur})`, `Agreement Amount (${cur})`)}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => {
                const v = variance(it);
                return (
                  <tr key={it.rowId}>
                    <td>{i + 1}</td>
                    <td>
                      {it.desc}
                      <SpecButton
                        isUC={isUserCommittee}
                        onClick={() => setSpecItem({ desc: it.desc, unit: it.unit, ref: undefined })}
                      />
                    </td>
                    <td>{it.unit}</td>
                    <td className="num">{fmt(it.qty)}</td>
                    <td className="num muted-cell">{money(it.deptRate)}</td>
                    <td className="num">
                      {!isUserCommittee && (
                        <DecimalInput
                          className="contractboq-rate-input print:hidden"
                          value={it.rate || 0}
                          placeholder={money(it.deptRate)}
                          aria-label={`Contractor quoted rate for ${it.desc}`}
                          onChange={(n) => setRate(it, n)}
                        />
                      )}
                      <span className="contractboq-rate-print">{money(it.rate)}</span>
                      {isUserCommittee ? (
                        <span className="contractboq-fallback print:hidden" title="उपभोक्ता समिति मोड — दर विभागीय अनुमान दरसँग स्वतः सिङ्क गरिएको">
                          स्वतः
                        </span>
                      ) : (() => {
                        const entered = boqSourceIds(it).some((id) => {
                          const q = safeQuotedRates[id];
                          return Number.isFinite(q) && (q as number) > 0;
                        });
                        return entered ? (
                          <button
                            type="button"
                            className="contractboq-reset print:hidden"
                            onClick={() => resetRate(it)}
                            title="विभागीय अनुमान दरमा फर्काउनुहोस्"
                            aria-label={`Reset quoted rate for ${it.desc} to departmental rate`}
                          >
                            <RotateCcw size={13} />
                          </button>
                        ) : (
                          <span className="contractboq-fallback print:hidden" title="दर प्रविष्ट गरिएको छैन — विभागीय अनुमान दरमा बिल हुन्छ">
                            अनुमान
                          </span>
                        );
                      })()}
                    </td>
                    <td className={`num ${v < 0 ? "var-neg" : v > 0 ? "var-pos" : ""}`}>
                      {it.deptRate === 0 ? "—" : `${v > 0 ? "+" : ""}${fmt(v)}%`}
                    </td>
                    <td className="num strong">{money(it.qty * it.rate)}</td>
                  </tr>
                );
              })}
              {!items.length && (
                <tr>
                  <td colSpan={8} className="muted-cell">
                    No BOQ items yet — add items in the Estimate Measurement sheet (Module 3). Quantities, units and
                    descriptions will appear here automatically.
                  </td>
                </tr>
              )}
            {/* Totals in <tbody> (not <tfoot>) so they print exactly ONCE
                at the very bottom — a <tfoot> repeats on every page. */}
            {items.length > 0 && (
              <>
                <tr>
                  <td colSpan={7}>{pickPrintLabel(executionMode, "सम्झौता उपजम्मा (परिमाण × दर)", "Agreement Subtotal (Qty × Quoted Rate)")}</td>
                  <td className="num strong">{money(calc.subtotal)}</td>
                </tr>
                <tr>
                  <td colSpan={7}>{pickPrintLabel(executionMode, "थप्नुहोस्: VAT १३% (छनोट विधि — VAT लाग्ने आइटमहरूमा मात्र)", "Add: VAT 13% — Full Contract")}</td>
                  <td className="num">{money(calc.vat)}</td>
                </tr>
                <tr className="contractboq-grand">
                  <td colSpan={7}>{pickPrintLabel(executionMode, "कुल लागत अनुमान (किन्ने सामानमा मात्र १३% VAT सहित)", "Total Contract Agreement Amount")}</td>
                  <td className="num strong">{money(calc.grandTotal)}</td>
                </tr>
                {isUserCommittee && (
                  <>
                    <tr>
                      <td colSpan={7}>
                        घटाउनुहोस्: जनसहभागिता — {fmt(publicContributionPct ?? 10)}%
                      </td>
                      <td className="num">{money(calc.publicContribution)}</td>
                    </tr>
                    <tr className="contractboq-grand">
                      <td colSpan={7}>गाउँपालिकाले भुक्तानी गर्ने खुद रकम</td>
                      <td className="num strong">{money(calc.netPayable)}</td>
                    </tr>
                  </>
                )}
              </>
            )}
            </tbody>
          </table>
        </div>

        {items.length > 0 && (
          <div className="contractboq-summary print:hidden">
            <div>
              <span>{isUserCommittee ? "विभागीय अनुमान (प्रत्यक्ष)" : "Departmental Estimate (Direct)"}</span>
              <b>{isUserCommittee ? "रु." : "NRs."} {money(calc.deptSubtotal)}</b>
            </div>
            <div>
              <span>{isUserCommittee ? "सम्झौता रकम (प्रत्यक्ष)" : "Contract Agreement (Direct)"}</span>
              <b>{isUserCommittee ? "रु." : "NRs."} {money(calc.subtotal)}</b>
            </div>
            <div>
              <span>{isUserCommittee ? "अनुमान विरुद्ध भिन्नता" : "Variance vs Estimate"}</span>
              <b className={calc.variancePct < 0 ? "var-neg" : calc.variancePct > 0 ? "var-pos" : ""}>
                {calc.variancePct > 0 ? "+" : ""}
                {fmt(calc.variancePct)}%
              </b>
            </div>
            <div className="contractboq-summary-grand">
              <span>{pickPrintLabel(executionMode, "कुल लागत अनुमान (किन्ने सामानमा मात्र १३% VAT सहित)", "Total Contract Agreement Amount (incl. 13% VAT)")}</span>
              <b>{cur} {money(calc.grandTotal)}</b>
            </div>
            {isUserCommittee && (
              <>
                <div>
                  <span>घटाउनुहोस्: जनसहभागिता — {fmt(publicContributionPct ?? 10)}%</span>
                  <b>रु. {money(calc.publicContribution)}</b>
                </div>
                <div className="contractboq-summary-grand">
                  <span>गाउँपालिकाले भुक्तानी गर्ने खुद रकम</span>
                  <b>रु. {money(calc.netPayable)}</b>
                </div>
              </>
            )}
            <p className="contractboq-words">
              <span>{pickPrintLabel(executionMode, "शब्दमा रकम", "Amount in words")}</span>
              <b>{amountWords(isUserCommittee ? calc.netPayable : calc.grandTotal)}</b>
            </p>
          </div>
        )}

        {/* Print-only Technical Specification Summary (tender/contract documentation) */}
        {printSpecSummary && items.length > 0 && (
          <div className="contractboq-spec-summary print-section">
            <h3>{pickPrintLabel(executionMode, "प्राविधिक स्पेसिफिकेसन र नापी नियम सारांश", "Technical Specification & Measurement Rule Summary")}</h3>
            <p className="print:hidden">
              {isUserCommittee
                ? "प्रत्येक BOQ आइटमको लागि आधिकारिक DUDBC भवन नर्म्स / DoR सडक तथा पुल नर्म्स २०७५ नापी नियमहरू र गुणस्तर नियन्त्रण मापदण्डहरू। टेन्डर/सम्झौता कागजातको लागि यो पृष्ठ छाप्नुहोस्।"
                : "Official DUDBC Building Norms / DOR Road & Bridge Norms 2075 measurement rules and quality-control standards for each BOQ item. Print this page for tender/contract documentation."}
            </p>
            <table className="report-table contractboq-spec-table">
              <thead>
                <tr>
                  <th>{pickPrintLabel(executionMode, "क्र.सं.", "S.N.")}</th>
                  <th>{pickPrintLabel(executionMode, "कार्य विवरण", "Work Description")}</th>
                  <th>{pickPrintLabel(executionMode, "सन्दर्भ कोड र खण्ड", "Ref Code & Section")}</th>
                  <th>{pickPrintLabel(executionMode, "आधिकारिक नापी नियम", "Official Measurement Rule")}</th>
                  <th>{pickPrintLabel(executionMode, "गुणस्तर नियन्त्रण र सामग्री मापदण्ड", "Quality Control & Material Standards")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, i) => {
                  const spec = specForItemDesc(it.desc, it.unit);
                  const qc = isUserCommittee ? spec.qcNe : spec.qcEn;
                  /* Exact bracket citation — `[Norms: <code>, Spec: <clause>]`
                     (contract) / `[नर्म्स: <code>, स्पेसिफिकेसन: <clause>]`
                     (user committee) — shown ONLY in the Ref Code column;
                     the Work Description is stripped of its bracket. */
                  const bracket = normSpecCitation(it, isUserCommittee ? "ne" : "en");
                  const cleanDesc = stripNormSpecBracket(it.desc);
                  return (
                    <tr key={it.rowId}>
                      <td>{i + 1}</td>
                      <td>{cleanDesc}</td>
                      <td>
                        {spec.refCode}
                        {bracket ? (
                          <>
                            <br />
                            <span className="spec-citation">{bracket}</span>
                          </>
                        ) : null}
                      </td>
                      <td>{isUserCommittee ? spec.measureNe : spec.measureEn}</td>
                      <td>
                        <ul className="spec-qc-list">
                          {qc.map((line, j) => (
                            <li key={j}>{line}</li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Technical specification drawer (DUDBC/DOR measurement rules) */}
      <SpecDrawer item={specItem} isUC={isUserCommittee} onClose={() => setSpecItem(null)} />
    </div>
  );
}
