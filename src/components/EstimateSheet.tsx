import { useRef, useState } from "react";
import { Plus, Trash2, ChevronDown, ChevronRight, Ruler, Link2, Search, ClipboardPaste, Keyboard } from "lucide-react";
import {
  type MeasureRow,
  REBAR_DIAS,
  isRebarNorm,
  rowQty,
  rowQtyAbs,
  measuredTotal,
  hasMeasurements,
  rebarWeight,
  isExpression,
  evalExpression,
  parseCellNumber,
  formatCellValue,
  parsePastedMeasurements,
  type PastedMeasureRow,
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
  onPasteRows?: (sheet: 1 | 2, rowId: string, rows: PastedMeasureRow[]) => void;
  onGoBoq: (sheet: 1 | 2) => void;
};

/** Grid columns in keyboard-navigation order. */
const GRID_COLS = ["desc", "no", "length", "breadth", "height", "remarks"] as const;
type GridCol = (typeof GRID_COLS)[number];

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
  onPasteRows,
  onGoBoq,
}: Props) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [pickSheet, setPickSheet] = useState<1 | 2>(1);
  const [pickNorm, setPickNorm] = useState("");
  /** Cell currently being edited (shows the raw expression instead of the result). */
  const [editing, setEditing] = useState<string | null>(null);
  /** Raw text being typed in the active numeric cell (kept local so typing "=2*4.5+0.6" stays smooth). */
  const [draft, setDraft] = useState<Record<string, string>>({});
  /** Last pasted block info, shown as a small toast inside the panel. */
  const [pasteMsg, setPasteMsg] = useState("");
  const gridRef = useRef<HTMLDivElement>(null);

  const fmt = (n: number) => formatNum(n, precision);
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !(o[id] ?? true) }));
  const sheetNorms = norms.filter((n) => n.sheet === pickSheet);

  const cellKey = (rowId: string, mId: string, col: GridCol) => `${rowId}:${mId}:${col}`;

  /** Focus the input at (rowId, mId, col) — used by Enter/Tab/Arrow navigation. */
  const focusCell = (rowId: string, mId: string, col: GridCol) => {
    const el = gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${CSS.escape(cellKey(rowId, mId, col))}"]`);
    if (el) {
      el.focus();
      el.select();
    }
  };

  /**
   * Excel-style keyboard navigation inside the grid:
   * Enter → cell below · Tab / Shift+Tab → right / left · ↑ ↓ ← → move between cells.
   */
  const handleGridKeyDown = (e: React.KeyboardEvent, item: EstimateItem, rowIdx: number, col: GridCol) => {
    const rows = item.measurements;
    const colIdx = GRID_COLS.indexOf(col);
    const move = (r: number, c: number) => {
      const targetRow = rows[Math.min(Math.max(r, 0), rows.length - 1)];
      const targetCol = GRID_COLS[Math.min(Math.max(c, 0), GRID_COLS.length - 1)];
      if (targetRow) focusCell(item.rowId, targetRow.id, targetCol);
    };
    if (e.key === "Enter") {
      e.preventDefault();
      if (rowIdx < rows.length - 1) move(rowIdx + 1, colIdx);
      else {
        // At the last row, Enter creates a fresh row below (like Excel).
        onAddRow(item.sheet, item.rowId, false);
        window.setTimeout(() => {
          const fresh = gridRef.current?.querySelectorAll<HTMLInputElement>(`[data-rowid="${CSS.escape(item.rowId)}"]`);
          const last = fresh?.[fresh.length - 1];
          last?.focus();
          last?.select();
        }, 60);
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const dir = e.shiftKey ? -1 : 1;
      let r = rowIdx;
      let c = colIdx + dir;
      if (c > GRID_COLS.length - 1) { c = 0; r += 1; }
      if (c < 0) { c = GRID_COLS.length - 1; r -= 1; }
      if (r >= 0 && r < rows.length) move(r, c);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      move(rowIdx + 1, colIdx);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(rowIdx - 1, colIdx);
    } else if (e.key === "ArrowRight" && (e.target as HTMLInputElement).selectionStart === (e.target as HTMLInputElement).value.length) {
      move(rowIdx, colIdx + 1);
    } else if (e.key === "ArrowLeft" && (e.target as HTMLInputElement).selectionStart === 0) {
      move(rowIdx, colIdx - 1);
    }
  };

  /** Ctrl+V: paste tab-separated rows copied from Excel / Google Sheets. */
  const handlePaste = (e: React.ClipboardEvent, item: EstimateItem) => {
    const text = e.clipboardData?.getData("text") || "";
    if (!text.includes("\t") && !text.includes("\n")) return;
    const parsed = parsePastedMeasurements(text);
    if (!parsed.length) return;
    e.preventDefault();
    if (onPasteRows) {
      onPasteRows(item.sheet, item.rowId, parsed);
    } else {
      // Fallback bridge: Index.tsx listens for this event and applies the rows
      // (the <EstimateSheet> usage lives on a giant single-line JSX block).
      window.dispatchEvent(
        new CustomEvent("estimate-sheet-paste", {
          detail: { sheet: item.sheet, rowId: item.rowId, rows: parsed },
        }),
      );
    }
    setPasteMsg(`Pasted ${parsed.length} row${parsed.length > 1 ? "s" : ""} from Excel into “${item.normDesc.slice(0, 48)}…” — Excel बाट ${parsed.length} लाइन टाँसियो`);
    window.setTimeout(() => setPasteMsg(""), 3200);
  };

  /** Commit a numeric cell: evaluate expressions like =2*4.5+0.6, keep the raw text for hover/edit. */
  const commitNumeric = (item: EstimateItem, r: MeasureRow, field: "no" | "length" | "breadth" | "height", raw: string) => {
    const exprKey = `${field}Expr` as const;
    const trimmed = raw.trim();
    if (isExpression(trimmed)) {
      const ev = evalExpression(trimmed);
      if (ev !== null) {
        onUpdateRow(item.sheet, item.rowId, r.id, { [field]: ev, [exprKey]: trimmed } as Partial<MeasureRow>);
        return;
      }
    }
    onUpdateRow(item.sheet, item.rowId, r.id, { [field]: parseCellNumber(trimmed), [exprKey]: undefined } as Partial<MeasureRow>);
  };

  const numericCell = (item: EstimateItem, r: MeasureRow, rowIdx: number, field: "no" | "length" | "breadth" | "height", col: GridCol) => {
    const expr = r[`${field}Expr` as const];
    const key = cellKey(item.rowId, r.id, col);
    const isEditing = editing === key;
    // While editing, show the local draft (or the stored expression); otherwise show the evaluated result.
    const value = isEditing ? (draft[key] ?? (expr || formatCellValue(r[field] || 0))) : formatCellValue(r[field] || 0);
    return (
      <input
        className="measure-input measure-num xl-cell"
        data-cell={key}
        data-rowid={item.rowId}
        value={value}
        title={expr ? `${expr} = ${formatCellValue(r[field] || 0)}` : "Type a number or expression, e.g. =2*4.5+0.6"}
        disabled={r.rebar}
        onFocus={() => { setEditing(key); setDraft((d) => ({ ...d, [key]: expr || formatCellValue(r[field] || 0) })); }}
        onBlur={(e) => {
          setEditing(null);
          setDraft((d) => { const next = { ...d }; delete next[key]; return next; });
          commitNumeric(item, r, field, e.target.value);
        }}
        onChange={(e) => {
          // Keep raw text local for smooth typing; live-evaluate so Row Qty updates instantly.
          const raw = e.target.value;
          setDraft((d) => ({ ...d, [key]: raw }));
          if (isExpression(raw)) {
            const ev = evalExpression(raw);
            if (ev !== null) onUpdateRow(item.sheet, item.rowId, r.id, { [field]: ev, [`${field}Expr`]: raw.trim() } as Partial<MeasureRow>);
          } else {
            onUpdateRow(item.sheet, item.rowId, r.id, { [field]: parseCellNumber(raw), [`${field}Expr`]: undefined } as Partial<MeasureRow>);
          }
        }}
        onKeyDown={(e) => handleGridKeyDown(e, item, rowIdx, col)}
      />
    );
  };

  return (
    <div className="sheet-panel estimate-panel" ref={gridRef}>
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">०. नापी खाता · DETAILED MEASUREMENT SHEET</div>
          <h2>Estimate / Measurement Sheet (नापी खाता)</h2>
          <p>
            Excel-style grid — type No × L × B × H, use <b>Enter / Tab / Arrow keys</b> to move, type expressions like{" "}
            <code>=2*4.5+0.6</code>, or press <b>Ctrl+V</b> to paste rows straight from Excel. Totals sync to the BOQ quantity.
          </p>
        </div>
        <div className="heading-actions print:hidden">
          <button className="btn btn-outline" onClick={() => onGoBoq(1)}>
            <Link2 size={15} /> View BOQ
          </button>
        </div>
      </div>

      <div className="xl-hints print:hidden">
        <span><Keyboard size={13} /> Enter ↓ · Tab → · Shift+Tab ← · ↑ ↓ arrows move between cells</span>
        <span><ClipboardPaste size={13} /> Ctrl+V paste from Excel (Description | No | L | B | H)</span>
        <span>Expressions: <code>=2*4.5+0.6</code> → <b>9.6</b> · hover a cell to see its formula</span>
      </div>
      {pasteMsg && <div className="xl-paste-toast print:hidden">{pasteMsg}</div>}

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
          <div className="estimate-block xl-block" key={item.rowId} onPaste={(e) => handlePaste(e, item)}>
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
              <div className="estimate-rows-wrap xl-wrap">
                <table className="report-table estimate-table xl-grid">
                  <thead>
                    <tr>
                      <th className="xl-sn">S.N.</th>
                      <th>Description of Work</th>
                      <th className="num">No.</th>
                      <th className="num">Length (L)</th>
                      <th className="num">Breadth (B)</th>
                      <th className="num">Height/Depth (H)</th>
                      <th className="num">Quantity</th>
                      <th>Remarks</th>
                      <th className="print:hidden">Deduction</th>
                      <th className="print:hidden">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.measurements.map((r, rowIdx) => {
                      const q = rowQty(r);
                      const abs = rowQtyAbs(r);
                      return (
                        <tr key={r.id} className={r.deduction ? "row-deduction" : ""}>
                          <td className="xl-sn-cell">{rowIdx + 1}</td>
                          <td>
                            <input
                              className="measure-input measure-desc xl-cell"
                              data-cell={cellKey(item.rowId, r.id, "desc")}
                              data-rowid={item.rowId}
                              value={r.description}
                              placeholder={r.rebar ? "e.g. Column C1–C4 bars" : "e.g. Grid A-1 to A-4 Footing"}
                              onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { description: e.target.value })}
                              onKeyDown={(e) => handleGridKeyDown(e, item, rowIdx, "desc")}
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
                          <td className="num">{numericCell(item, r, rowIdx, "no", "no")}</td>
                          <td className="num">{numericCell(item, r, rowIdx, "length", "length")}</td>
                          <td className="num">{numericCell(item, r, rowIdx, "breadth", "breadth")}</td>
                          <td className="num">{numericCell(item, r, rowIdx, "height", "height")}</td>
                          <td className="num strong xl-qty">
                            {r.deduction ? "−" : ""}{fmt(abs)}
                            {r.rebar && <small className="rebar-tonne"> Tonne</small>}
                          </td>
                          <td>
                            <input
                              className="measure-input xl-cell xl-remarks"
                              data-cell={cellKey(item.rowId, r.id, "remarks")}
                              data-rowid={item.rowId}
                              value={r.remarks || ""}
                              placeholder="Remarks…"
                              onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { remarks: e.target.value })}
                              onKeyDown={(e) => handleGridKeyDown(e, item, rowIdx, "remarks")}
                            />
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
                        <td colSpan={10} className="muted-cell">
                          No measurements yet — quantity is entered manually in the BOQ tab. Add a measurement row, or paste rows from Excel with Ctrl+V.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={6}>Total Measured Qty → BOQ Quantity ({item.unit})</td>
                      <td className="num strong">{fmt(total)}</td>
                      <td colSpan={3} className="print:hidden">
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
                <th>Remarks</th>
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
                  <td>{r.remarks || "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6}>Total Measured Qty</td>
                <td className="num strong">{fmt(measuredTotal(item.measurements))} {item.unit}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ))}
    </div>
  );
}
