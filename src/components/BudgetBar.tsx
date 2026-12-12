import { useEffect, useState } from "react";
import { AlertTriangle, Check, Pencil, Scale, X } from "lucide-react";
import { formatMoney, safeNumber, type Precision } from "@/lib/format";
import { parseMoney } from "@/lib/projects";

/* ------------------------------------------------------------------ */
/* Budget vs Estimate comparison bar (workspace header)                */
/* ------------------------------------------------------------------ */

export function BudgetBar({
  allocatedBudget,
  estimateGrand,
  contractGrand,
  precision,
  onBudgetChange,
  compact = false,
}: {
  allocatedBudget: number;
  estimateGrand: number;
  contractGrand: number;
  precision: Precision;
  onBudgetChange?: (value: number) => void;
  /** Slim single-row live tracker for the sticky header (same data + edit flow). */
  compact?: boolean;
}) {
  const money = (n: number) => formatMoney(safeNumber(n), precision);
  const safeAllocated = safeNumber(allocatedBudget);
  const safeEstimate = safeNumber(estimateGrand);
  const safeContract = safeNumber(contractGrand);
  const reference = safeContract > 0 ? safeContract : safeEstimate;
  const balance = safeAllocated - reference;
  /* Over budget whenever the balance is negative (estimate/contract exceeds
     the allocated budget) — including when no budget has been allocated yet. */
  const over = balance < 0;
  const pct = safeAllocated > 0 ? Math.min(100, (reference / safeAllocated) * 100) : 0;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  // Keep the draft in sync if the budget changes externally (e.g. Edit Project modal).
  useEffect(() => {
    if (!editing) setDraft(safeAllocated ? String(safeAllocated) : "");
  }, [safeAllocated, editing]);

  const startEdit = () => {
    setDraft(safeAllocated ? String(safeAllocated) : "");
    setEditing(true);
  };
  const commitEdit = () => {
    onBudgetChange?.(safeNumber(parseMoney(draft)));
    setEditing(false);
  };

  if (compact) {
    return (
      <div className={`pf-budget-compact ${over ? "pf-budget-over" : "pf-budget-ok"}`} role="status" aria-label="Live budget tracker">
        <span className="pf-budget-compact-title"><Scale size={13} /> बजेट (Budget)</span>
        <span className="pf-budget-compact-item">
          <span className="pf-budget-compact-label">विनियोजित (Allocated)</span>
          {editing ? (
            <span className="pf-budget-edit pf-budget-compact-edit">
              <input
                autoFocus
                type="number"
                min="0"
                step="any"
                value={draft}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitEdit();
                  if (e.key === "Escape") setEditing(false);
                }}
                placeholder="—"
              />
              <button type="button" className="icon-btn" title="Save (Enter)" onClick={commitEdit}><Check size={13} /></button>
              <button type="button" className="icon-btn" title="Cancel (Esc)" onClick={() => setEditing(false)}><X size={13} /></button>
            </span>
          ) : (
            <b>
              NRs. {money(safeAllocated)}
              {onBudgetChange && (
                <button type="button" className="icon-btn pf-budget-pencil" title="विनियोजित बजेट सम्पादन (Edit allocated budget)" onClick={startEdit}>
                  <Pencil size={12} />
                </button>
              )}
            </b>
          )}
        </span>
        <span className="pf-budget-compact-item">
          <span className="pf-budget-compact-label">हालको इस्टिमेट / ठेक्का (Estimate / Contract)</span>
          <b>NRs. {money(safeNumber(reference))}</b>
        </span>
        <span className="pf-budget-compact-item">
          <span className="pf-budget-compact-label">{balance < 0 ? "बजेटभन्दा बढी (Over by)" : "बाँकी / बचत (Remaining)"}</span>
          <b className={balance < 0 ? "pf-neg" : "pf-pos"}>NRs. {money(safeNumber(balance))}</b>
        </span>
        {over ? (
          <span className="pf-over-warning pf-budget-compact-badge"><AlertTriangle size={12} /> ⚠️ बजेटभन्दा बढी (Over Budget)</span>
        ) : (
          <span className="pf-ok-badge pf-budget-compact-badge"><Check size={12} /> बजेटभित्र (Within Budget)</span>
        )}
        <span className="pf-budget-compact-track" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
      </div>
    );
  }

  return (
    <div className={`pf-budget-bar ${over ? "pf-budget-over" : "pf-budget-ok"}`}>
      <div className="pf-budget-head">
        <span className="pf-budget-title"><Scale size={15} /> बजेट तुलना (Budget vs Estimate / Bill)</span>
        {over ? (
          <span className="pf-over-warning"><AlertTriangle size={14} /> ⚠️ विनियोजित बजेटभन्दा बढी (Over Budget)</span>
        ) : (
          <span className="pf-ok-badge"><Check size={14} /> बजेटभित्र (Within Budget)</span>
        )}
      </div>
      <div className="pf-budget-grid">
        <div>
          <span>विनियोजित बजेट (Allocated Budget)</span>
          {editing ? (
            <span className="pf-budget-edit">
              <input
                autoFocus
                type="number"
                min="0"
                step="any"
                value={draft}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitEdit();
                  if (e.key === "Escape") setEditing(false);
                }}
                placeholder="—"
              />
              <button type="button" className="icon-btn" title="Save (Enter)" onClick={commitEdit}><Check size={14} /></button>
              <button type="button" className="icon-btn" title="Cancel (Esc)" onClick={() => setEditing(false)}><X size={14} /></button>
            </span>
          ) : (
            <b>
              NRs. {money(safeAllocated)}
              {onBudgetChange && (
                <button type="button" className="icon-btn pf-budget-pencil" title="विनियोजित बजेट सम्पादन (Edit allocated budget)" onClick={startEdit}>
                  <Pencil size={13} />
                </button>
              )}
            </b>
          )}
        </div>
        <div>
          <span>हालको इस्टिमेट / सम्झौता रकम</span>
          <b>NRs. {money(safeNumber(reference))}</b>
          <small>इस्टिमेट NRs. {money(safeEstimate)} · ठेक्का NRs. {money(safeContract)}</small>
        </div>
        <div>
          <span>बाँकी / बचत बजेट (Balance)</span>
          <b className={balance < 0 ? "pf-neg" : "pf-pos"}>NRs. {money(safeNumber(balance))}</b>
          <small>{balance < 0 ? "बजेटभन्दा बढी (Over by)" : "बचत (Remaining)"}</small>
        </div>
      </div>
      <div className="pf-budget-track">
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
