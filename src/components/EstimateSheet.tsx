import { useState } from "react";
import { Plus, Trash2, ChevronDown, ChevronRight, Ruler, Link2, Search } from "lucide-react";
import {
  type MeasureRow,
  REBAR_DIAS,
  isRebarNorm,
  rowQty,
  rowQtyAbs,
  measuredTotal,
  hasMeasurements,
  rebarWeight,
} from "@/lib/estimate";
import { formatNum, type Precision } from "@/lib/format";

export type EstimateItem = {
  rowId: string;
  sheet: 1 | 2;
  normId: string;
  normDesc: string;
  unit: string;
  quantity: number;
  measurements: MeasureRow[];
};

type NormOption = { id: string; desc: string; unit: string; sheet: 1 | 2 };

type Props = {
  items: EstimateItem[];
  norms: NormOption[];
  precision: Precision;
  onAddItem: (sheet: 1 | 2, normId: string) => void;
  onRemoveItem: (sheet: 1 | 2, rowId: string) => void;
  onChangeNorm: (sheet: 1 | 2, rowId: string, normId: string) => void;
  onUpdateRow: (sheet: 1 | 2, rowId: string, mId: string, patch: Partial<MeasureRow>) => void;
  onAddRow: (sheet: 1 | 2, rowId: string, rebar: boolean) => void;
  onDeleteRow: (sheet: 1 | 2, rowId: string, mId: string) => void;
  onToggleRebar: (sheet: 1 | 2, rowId: string, mId: string, on: boolean) => void;
  onGoBoq: (sheet: 1 | 2) => void;
};

const num = (v: string): number => {
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export default function EstimateSheet({
  items,
  norms,
  precision,
  onAddItem,
  onRemoveItem,
  onChangeNorm,
  onUpdateRow,
  onAddRow,
  onDeleteRow,
  onToggleRebar,
  onGoBoq,
}: Props) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [pickSheet, setPickSheet] = useState<1 | 2>(1);
  const [pickNorm, setPickNorm] = useState("");
  const fmt = (n: number) => formatNum(n, precision);
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !(o[id] ?? true) }));

  const sheetNorms = norms.filter((n) => n.sheet === pickSheet);

  return (
    <div className="sheet-panel estimate-panel">
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">०. नापी खाता · DETAILED MEASUREMENT SHEET</div>
          <h2>Estimate / Measurement Sheet (नापी खाता)</h2>
          <p>
            Enter No × L × B × H measurements for each BOQ item — totals automatically sync to the BOQ quantity.
            नापी खातामा परिमाण राख्नुहोस्, BOQ मा स्वतः जान्छ।
          </p>
        </div>
        <div className="heading-actions print:hidden">
          <button className="btn btn-outline" onClick={() => onGoBoq(1)}>
            <Link2 size={15} /> View BOQ
          </button>
        </div>
      </div>

      {/* Pick any norm directly here to create a BOQ item */}
      <div className="estimate-add print:hidden">
        <div className="estimate-add-title">
          <Ruler size={15} />
          <span>Add item from any norm — थप्नुहोस्</span>
        </div>
        <div className="estimate-add-controls">
          <select value={pickSheet} onChange={(e) => { setPickSheet(Number(e.target.value) as 1 | 2); setPickNorm(""); }} aria-label="Sheet">
            <option value={1}>Building (भवन)</option>
            <option value={2}>Road (सडक)</option>
          </select>
          <div className="norm-picker estimate-norm-picker">
            <Search size={14} />
            <select value={pickNorm} onChange={(e) => setPickNorm(e.target.value)} aria-label="Norm">
              <option value="">Select a norm… (नर्म्स छान्नुहोस्)</option>
              {sheetNorms.map((n) => (
                <option value={n.id} key={n.id}>{n.desc}</option>
              ))}
            </select>
          </div>
          <button
            className="btn btn-primary"
            disabled={!pickNorm}
            onClick={() => { if (pickNorm) { onAddItem(pickSheet, pickNorm); setPickNorm(""); } }}
          >
            <Plus size={15} /> Add to Estimate & BOQ
          </button>
        </div>
      </div>

      {!items.length && (
        <div className="empty-state">
          <div className="empty-icon"><Ruler size={26} /></div>
          <b>No BOQ items yet — नापी खाता खाली छ</b>
          <span>Add a norm above, or add items in the Building / Road BOQ tabs — they will appear here automatically.</span>
        </div>
      )}

      {items.map((item, idx) => {
        const isOpen = open[item.rowId] ?? true;
        const total = measuredTotal(item.measurements);
        const linked = hasMeasurements(item.measurements);
        const rebarItem = isRebarNorm(item.normDesc);
        return (
          <div className="estimate-block" key={item.rowId}>
            <div className="estimate-block-head">
              <button type="button" className="icon-btn estimate-toggle print:hidden" onClick={() => toggle(item.rowId)} title={isOpen ? "Collapse" : "Expand"}>
                {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </button>
              <span className="estimate-sn">{String(idx + 1).padStart(2, "0")}</span>
              <div className="estimate-block-title">
                <div className="norm-picker estimate-norm-picker print:hidden">
                  <Search size={14} />
                  <select value={item.normId} onChange={(e) => onChangeNorm(item.sheet, item.rowId, e.target.value)} aria-label="Norm">
                    <option value="">Select a norm…</option>
                    {norms.filter((n) => n.sheet === item.sheet).map((n) => (
                      <option value={n.id} key={n.id}>{n.desc}</option>
                    ))}
                  </select>
                </div>
                <span className="estimate-desc-print">{item.normDesc || "— Select a norm —"}</span>
                <span className={`category ${item.sheet === 1 ? "building" : "road"}`}>{item.sheet === 1 ? "Building" : "Road"}</span>
                {linked && <span className="linked-badge"><Link2 size={11} /> Linked from Estimate Sheet</span>}
              </div>
              <div className="estimate-block-meta">
                <span className="estimate-unit">{item.unit || "—"}</span>
                <span className="estimate-total">
                  Total Measured Qty: <b>{fmt(total)}</b> {item.unit}
                </span>
                <button type="button" className="icon-btn delete print:hidden" title="Remove item from BOQ" onClick={() => onRemoveItem(item.sheet, item.rowId)}>
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {isOpen && (
              <div className="estimate-rows-wrap">
                <table className="report-table estimate-table">
                  <thead>
                    <tr>
                      <th>Sub-Description / Location</th>
                      <th className="num">No.</th>
                      <th className="num">Length (L)</th>
                      <th className="num">Breadth (B)</th>
                      <th className="num">Height / Depth (H)</th>
                      <th className="num">Row Qty</th>
                      <th className="print:hidden">Deduction</th>
                      <th className="print:hidden">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.measurements.map((r) => {
                      const q = rowQty(r);
                      const abs = rowQtyAbs(r);
                      return (
                        <tr key={r.id} className={r.deduction ? "row-deduction" : ""}>
                          <td>
                            <input
                              className="measure-input measure-desc"
                              value={r.description}
                              placeholder={r.rebar ? "e.g. Column C1–C4 bars" : "e.g. Grid A-1 to A-4 Footing"}
                              onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { description: e.target.value })}
                            />
                            {rebarItem && (
                              <label className="rebar-toggle print:hidden">
                                <input
                                  type="checkbox"
                                  checked={!!r.rebar}
                                  onChange={(e) => onToggleRebar(item.sheet, item.rowId, r.id, e.target.checked)}
                                />
                                Bar-bending helper (Rebar)
                              </label>
                            )}
                            {r.rebar && (
                              <div className="rebar-fields print:hidden">
                                <label>
                                  <span>Bar Dia (mm)</span>
                                  <select value={r.dia || 12} onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { dia: Number(e.target.value) })}>
                                    {REBAR_DIAS.map((d) => <option key={d} value={d}>{d} mm</option>)}
                                  </select>
                                </label>
                                <label>
                                  <span>No. of Bars</span>
                                  <input type="number" min="0" step="any" value={r.bars ?? 0} onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { bars: num(e.target.value) })} />
                                </label>
                                <label>
                                  <span>Cutting Length (m)</span>
                                  <input type="number" min="0" step="any" value={r.cutLength ?? 0} onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { cutLength: num(e.target.value) })} />
                                </label>
                                <span className="rebar-weight">
                                  = {fmt(rebarWeight(r.dia || 0, r.bars || 0, r.cutLength || 0))} Tonne
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="num">
                            <input className="measure-input measure-num" type="number" min="0" step="any" value={r.no} disabled={r.rebar} onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { no: num(e.target.value) })} />
                          </td>
                          <td className="num">
                            <input className="measure-input measure-num" type="number" min="0" step="any" value={r.length} disabled={r.rebar} onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { length: num(e.target.value) })} />
                          </td>
                          <td className="num">
                            <input className="measure-input measure-num" type="number" min="0" step="any" value={r.breadth} disabled={r.rebar} onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { breadth: num(e.target.value) })} />
                          </td>
                          <td className="num">
                            <input className="measure-input measure-num" type="number" min="0" step="any" value={r.height} disabled={r.rebar} onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { height: num(e.target.value) })} />
                          </td>
                          <td className="num strong">
                            {r.deduction ? "−" : ""}{fmt(abs)}
                            {r.rebar && <small className="rebar-tonne"> Tonne</small>}
                          </td>
                          <td className="print:hidden">
                            <input
                              type="checkbox"
                              checked={r.deduction}
                              title="Deduction — subtract from total"
                              onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { deduction: e.target.checked })}
                            />
                          </td>
                          <td className="print:hidden">
                            <button type="button" className="icon-btn delete" title="Delete measurement row" onClick={() => onDeleteRow(item.sheet, item.rowId, r.id)}>
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {!item.measurements.length && (
                      <tr>
                        <td colSpan={8} className="muted-cell">
                          No measurements yet — quantity is entered manually in the BOQ tab. Add a measurement row to link it.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={5}>Total Measured Qty → BOQ Quantity ({item.unit})</td>
                      <td className="num strong">{fmt(total)}</td>
                      <td className="print:hidden" colSpan={2}>
                        {linked ? <span className="linked-badge"><Link2 size={11} /> Synced to BOQ</span> : <span className="muted-cell">Manual in BOQ</span>}
                      </td>
                    </tr>
                  </tfoot>
                </table>
                <div className="estimate-row-actions print:hidden">
                  <button type="button" className="btn btn-outline" onClick={() => onAddRow(item.sheet, item.rowId, false)}>
                    <Plus size={14} /> Add measurement row
                  </button>
                  {rebarItem && (
                    <button type="button" className="btn btn-outline" onClick={() => onAddRow(item.sheet, item.rowId, true)}>
                      <Plus size={14} /> Add rebar row
                    </button>
                  )}
                  <button type="button" className="text-action" onClick={() => onGoBoq(item.sheet)}>
                    Open in BOQ <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Read-only measurement sheet used inside the printable Cost Report. */
export function PrintMeasurementSheet({
  items,
  precision,
}: {
  items: EstimateItem[];
  precision: Precision;
}) {
  const fmt = (n: number) => formatNum(n, precision);
  const withRows = items.filter((i) => i.measurements.length > 0);
  if (!withRows.length) return null;
  return (
    <div className="report-section print-section print-measurement">
      <div className="report-title">
        <div>
          <span className="report-letter print:hidden">M</span>
          <div>
            <h3>Detailed Measurement Sheet (नापी खाता)</h3>
            <p className="print:hidden">No × L × B × H measurements linked to BOQ quantities</p>
          </div>
        </div>
      </div>
      {withRows.map((item, idx) => (
        <div className="print-measure-block" key={item.rowId}>
          <div className="print-measure-head">
            <b>{idx + 1}. {item.normDesc}</b>
            <span>{item.sheet === 1 ? "Building" : "Road"} · {item.unit}</span>
          </div>
          <table className="report-table">
            <thead>
              <tr>
                <th>Sub-Description / Location</th>
                <th className="num">No.</th>
                <th className="num">L</th>
                <th className="num">B</th>
                <th className="num">H</th>
                <th className="num">Row Qty</th>
              </tr>
            </thead>
            <tbody>
              {item.measurements.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.description || "—"}
                    {r.rebar && <small className="rebar-note"> · Ø{r.dia || 12}mm × {r.bars || 0} bars × {r.cutLength || 0} m</small>}
                    {r.deduction && <small className="deduction-note"> (Deduction)</small>}
                  </td>
                  <td className="num">{r.rebar ? "—" : fmt(r.no)}</td>
                  <td className="num">{r.rebar ? "—" : fmt(r.length)}</td>
                  <td className="num">{r.rebar ? "—" : fmt(r.breadth)}</td>
                  <td className="num">{r.rebar ? "—" : fmt(r.height)}</td>
                  <td className="num">{r.deduction ? "−" : ""}{fmt(rowQtyAbs(r))}{r.rebar ? " T" : ""}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>Total Measured Qty</td>
                <td className="num strong">{fmt(measuredTotal(item.measurements))} {item.unit}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ))}
    </div>
  );
}
