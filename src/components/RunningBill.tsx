import { useState } from "react";
import { Plus, Trash2, ChevronDown, ChevronRight, ReceiptText, Calculator } from "lucide-react";
import {
  type IpcBill,
  type IpcBoqItem,
  type MeasureRow,
  computeIpcItems,
  computeIpcSummary,
  measuredTotal,
} from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";

type Props = {
  items: IpcBoqItem[];
  bills: IpcBill[];
  activeIndex: number;
  onSelectBill: (index: number) => void;
  onAddBill: () => void;
  onDeleteBill: (index: number) => void;
  onUpdateBill: (index: number, patch: Partial<IpcBill>) => void;
  onUpdateQty: (billIndex: number, rowId: string, qty: number) => void;
  onUpdateSubRow: (billIndex: number, rowId: string, mId: string, patch: Partial<MeasureRow>) => void;
  onAddSubRow: (billIndex: number, rowId: string) => void;
  onDeleteSubRow: (billIndex: number, rowId: string, mId: string) => void;
  vatMode: "selective" | "full";
  vatableShare: number;
  precision: Precision;
  amountWords: (n: number) => string;
};

const num = (v: string): number => {
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export default function RunningBill({
  items,
  bills,
  activeIndex,
  onSelectBill,
  onAddBill,
  onDeleteBill,
  onUpdateBill,
  onUpdateQty,
  onUpdateSubRow,
  onAddSubRow,
  onDeleteSubRow,
  vatMode,
  vatableShare,
  precision,
  amountWords,
}: Props) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);
  const bill = bills[activeIndex];
  const calcs = computeIpcItems(items, bills, activeIndex);
  const summary = computeIpcSummary({ items: calcs, bills, billIndex: activeIndex, vatMode, vatableShare });

  const toggleExpand = (rowId: string) =>
    setExpanded((x) => (x.includes(rowId) ? x.filter((v) => v !== rowId) : [...x, rowId]));

  return (
    <div className="suite-panel print-area" data-print-area="ipc">
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">MODULE 4 · RUNNING & THEKKA BILL (IPC)</div>
          <h2>रनिङ र ठेक्का बिल (Running Bill — IPC)</h2>
          <p>Sequential running bills with up-to-date measurement, VAT, retention, TDS and mobilization advance recovery.</p>
        </div>
        <div className="heading-actions print:hidden">
          <button className="btn btn-primary" onClick={onAddBill}>
            <Plus size={15} /> Add Running Bill
          </button>
        </div>
      </div>

      {/* Bill selector */}
      <div className="ipc-selector print:hidden">
        {bills.map((b, i) => (
          <div key={b.id} className={`ipc-chip ${i === activeIndex ? "active" : ""}`}>
            <button type="button" onClick={() => onSelectBill(i)}>
              {b.label}
              {b.date ? <small>{b.date}</small> : null}
            </button>
            {bills.length > 1 && (
              <button
                type="button"
                className="ipc-chip-delete"
                title="Delete this bill"
                onClick={() => onDeleteBill(i)}
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
        ))}
        <button type="button" className="ipc-chip ipc-chip-add" onClick={onAddBill}>
          <Plus size={13} /> New IPC
        </button>
      </div>

      {bill ? (
        <>
          {/* Bill header */}
          <div className="ipc-header-card">
            <div className="ipc-header-fields">
              <label className="field">
                <span>Bill Label (बिल नं.)</span>
                <input value={bill.label} onChange={(e) => onUpdateBill(activeIndex, { label: e.target.value })} />
              </label>
              <label className="field">
                <span>Bill Date (मिति)</span>
                <input
                  value={bill.date}
                  placeholder="DD/MM/YYYY"
                  onChange={(e) => onUpdateBill(activeIndex, { date: e.target.value })}
                />
              </label>
              <label className="field wide">
                <span>Note / Work Done Up To (टिप्पणी)</span>
                <input
                  value={bill.note || ""}
                  placeholder="e.g. Work done up to chainage 0+120"
                  onChange={(e) => onUpdateBill(activeIndex, { note: e.target.value })}
                />
              </label>
            </div>
            <div className="ipc-deductions print:hidden">
              <label className="field">
                <span>Retention % (धरौटी)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={bill.retentionPct}
                  onChange={(e) => onUpdateBill(activeIndex, { retentionPct: num(e.target.value) })}
                />
              </label>
              <label className="field">
                <span>TDS % (अग्रिम आयकर)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={bill.tdsPct}
                  onChange={(e) => onUpdateBill(activeIndex, { tdsPct: num(e.target.value) })}
                />
              </label>
              <label className="field">
                <span>Mob. Advance Recovery (NRs.)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={bill.mobAdvanceRecovery}
                  onChange={(e) => onUpdateBill(activeIndex, { mobAdvanceRecovery: num(e.target.value) })}
                />
              </label>
            </div>
          </div>

          {/* Measurement Cost Sheet */}
          <div className="report-section print-section">
            <div className="report-title">
              <div>
                <span className="report-letter print:hidden">IPC</span>
                <div>
                  <h3>Measurement Cost Sheet — {bill.label}</h3>
                  <p className="print:hidden">Enter current quantities directly, or expand an item for sub-measurements (No × L × B × H).</p>
                </div>
              </div>
              <span className="row-count print:hidden">{items.length} items</span>
            </div>
            <div className="table-wrap">
              <table className="report-table ipc-table">
                <thead>
                  <tr>
                    <th className="print:hidden"></th>
                    <th>S.N.</th>
                    <th>BOQ Item Description</th>
                    <th>Unit</th>
                    <th className="num">Agreement Qty</th>
                    <th className="num">Previous Bill Qty</th>
                    <th className="num">Current Bill Qty (This IPC)</th>
                    <th className="num">Up-to-Date Qty</th>
                    <th className="num">Remaining Qty</th>
                    <th className="num">Rate (NRs.)</th>
                    <th className="num">Up-to-Date Amount (NRs.)</th>
                  </tr>
                </thead>
                <tbody>
                  {calcs.map((c, i) => {
                    const isOpen = expanded.includes(c.item.rowId);
                    const subRows = bill.measurements?.[c.item.rowId] || [];
                    return (
                      <>
                        <tr key={c.item.rowId} className={c.remainingQty < -1e-9 ? "ipc-over-row" : ""}>
                          <td className="print:hidden">
                            <button type="button" className="icon-btn" title="Sub-measurements" onClick={() => toggleExpand(c.item.rowId)}>
                              {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            </button>
                          </td>
                          <td>{i + 1}</td>
                          <td>
                            {c.item.desc}
                            {c.remainingQty < -1e-9 && <span className="ipc-over-badge">Excess over agreement</span>}
                          </td>
                          <td>{c.item.unit}</td>
                          <td className="num">{fmt(c.agreementQty)}</td>
                          <td className="num">{fmt(c.previousQty)}</td>
                          <td className="num">
                            <input
                              className="ipc-qty-input print:hidden"
                              type="number"
                              min="0"
                              step="any"
                              value={c.currentQty || ""}
                              placeholder="0"
                              onChange={(e) => onUpdateQty(activeIndex, c.item.rowId, num(e.target.value))}
                              aria-label={`Current quantity for ${c.item.desc}`}
                            />
                            <span className="ipc-qty-print">{fmt(c.currentQty)}</span>
                          </td>
                          <td className="num strong">{fmt(c.upToDateQty)}</td>
                          <td className={`num ${c.remainingQty < 0 ? "ipc-negative" : ""}`}>{fmt(c.remainingQty)}</td>
                          <td className="num">{money(c.item.rate)}</td>
                          <td className="num strong">{money(c.upToDateAmount)}</td>
                        </tr>
                        {isOpen && (
                          <tr key={`${c.item.rowId}-sub`} className="ipc-sub-row print:hidden">
                            <td colSpan={11}>
                              <div className="ipc-sub-wrap">
                                <div className="ipc-sub-head">
                                  <b>Sub-measurements for this IPC</b>
                                  <span>
                                    Total: <b>{fmt(measuredTotal(subRows))} {c.item.unit}</b>
                                  </span>
                                  <button type="button" className="btn btn-outline" onClick={() => onAddSubRow(activeIndex, c.item.rowId)}>
                                    <Plus size={13} /> Add row
                                  </button>
                                </div>
                                {subRows.length ? (
                                  <table className="report-table ipc-sub-table">
                                    <thead>
                                      <tr>
                                        <th>Description</th>
                                        <th className="num">No.</th>
                                        <th className="num">L</th>
                                        <th className="num">B</th>
                                        <th className="num">H</th>
                                        <th className="num">Qty</th>
                                        <th></th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {subRows.map((m) => (
                                        <tr key={m.id}>
                                          <td>
                                            <input
                                              value={m.description}
                                              placeholder="Location / chainage…"
                                              onChange={(e) => onUpdateSubRow(activeIndex, c.item.rowId, m.id, { description: e.target.value })}
                                            />
                                          </td>
                                          <td className="num">
                                            <input type="number" step="any" value={m.no || ""} onChange={(e) => onUpdateSubRow(activeIndex, c.item.rowId, m.id, { no: num(e.target.value) })} />
                                          </td>
                                          <td className="num">
                                            <input type="number" step="any" value={m.length || ""} onChange={(e) => onUpdateSubRow(activeIndex, c.item.rowId, m.id, { length: num(e.target.value) })} />
                                          </td>
                                          <td className="num">
                                            <input type="number" step="any" value={m.breadth || ""} onChange={(e) => onUpdateSubRow(activeIndex, c.item.rowId, m.id, { breadth: num(e.target.value) })} />
                                          </td>
                                          <td className="num">
                                            <input type="number" step="any" value={m.height || ""} onChange={(e) => onUpdateSubRow(activeIndex, c.item.rowId, m.id, { height: num(e.target.value) })} />
                                          </td>
                                          <td className="num strong">{fmt(Math.abs(measuredTotal([m])))}</td>
                                          <td>
                                            <button type="button" className="icon-btn delete" onClick={() => onDeleteSubRow(activeIndex, c.item.rowId, m.id)}>
                                              <Trash2 size={13} />
                                            </button>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                ) : (
                                  <p className="muted-cell">No sub-measurement rows yet — add rows or type the current quantity directly above.</p>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}
                  {!items.length && (
                    <tr>
                      <td colSpan={11} className="muted-cell">
                        Add BOQ items in Module 1 / 2 first — they appear here automatically.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={10} className="num">Total Up-to-Date Work Done Value (NRs.)</td>
                    <td className="num strong">{money(summary.upToDateGross)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Thekka Bill Summary */}
          <div className="report-section print-section">
            <div className="report-title">
              <div>
                <span className="report-letter print:hidden">
                  <ReceiptText size={14} />
                </span>
                <div>
                  <h3>Thekka Bill — Contractor Payment Certificate (ठेक्का बिल)</h3>
                  <p className="print:hidden">Auto-calculated from up-to-date quantities with VAT ({vatMode === "full" ? "Full Contract" : "Selective"}), retention, TDS & advance recovery.</p>
                </div>
              </div>
            </div>
            <div className="thekka-card">
              <div className="thekka-line">
                <span>Gross Work Done Value (Up-to-Date)</span>
                <b>NRs. {money(summary.upToDateGross)}</b>
              </div>
              <div className="thekka-line">
                <span>Less: Previous Certified Amount</span>
                <b>NRs. {money(summary.previousCertified)}</b>
              </div>
              <div className="thekka-line thekka-subtotal">
                <span>Current Gross Bill Amount (This IPC)</span>
                <b>NRs. {money(summary.currentGross)}</b>
              </div>
              <div className="thekka-line">
                <span>Add: VAT 13% ({vatMode === "full" ? "Full Contract VAT" : "Selective VAT"})</span>
                <b>NRs. {money(summary.vat)}</b>
              </div>
              <div className="thekka-line">
                <span>Less: Retention Money {fmt(bill.retentionPct)}% (धरौटी कट्टी)</span>
                <b>NRs. {money(summary.retention)}</b>
              </div>
              <div className="thekka-line">
                <span>Less: Advance Income Tax / TDS {fmt(bill.tdsPct)}% (अग्रिम आयकर कट्टी)</span>
                <b>NRs. {money(summary.tds)}</b>
              </div>
              <div className="thekka-line">
                <span>Less: Mobilization Advance Recovery (पेश्की फर्छ्यौट)</span>
                <b>NRs. {money(summary.mobAdvanceRecovery)}</b>
              </div>
              <div className="thekka-net">
                <span>Net Payable Amount to Contractor (खुद भुक्तानी योग्य रकम)</span>
                <b>NRs. {money(summary.netPayable)}</b>
              </div>
              <div className="thekka-words">
                <span>Amount in words</span>
                <b>{amountWords(summary.netPayable)}</b>
              </div>
              <div className="thekka-note print:hidden">
                <Calculator size={13} /> Retention, TDS % and advance recovery are editable above and saved with this bill.
              </div>
            </div>
          </div>
          <div className="print-signatures-suite">
            <div className="sig-col"><span>Prepared by</span><div className="sig-line" /><small>Sub-Engineer / Overseer</small></div>
            <div className="sig-col"><span>Checked by</span><div className="sig-line" /><small>Engineer</small></div>
            <div className="sig-col"><span>Approved by</span><div className="sig-line" /><small>Chief Administrative Officer</small></div>
          </div>
        </>
      ) : (
        <div className="empty-state">
          <div className="empty-icon">
            <ReceiptText size={26} />
          </div>
          <b>No running bill yet</b>
          <span>Create IPC-1 to start billing executed work against the agreement BOQ.</span>
          <button className="btn btn-primary" onClick={onAddBill}>
            <Plus size={15} /> Create IPC-1
          </button>
        </div>
      )}
    </div>
  );
}
