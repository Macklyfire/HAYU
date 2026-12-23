import { L } from "@/lib/translations";
import type { BillingSectionId, BillingSectionSelector } from "@/lib/types";
import BillingDocHead from "./BillingDocHead";
import { formatNum as fmt, formatMoney as money } from "@/lib/format";

type BillingCompletionBundleProps = {
  props: any;
  ctx: any;
};

const BillingCompletionBundle: React.FC<BillingCompletionBundleProps> = (
  { props, ctx }
) => {
  const { bill } = props;
  const cur = "NPR";
  const calcs = ctx?.calcs || [];

  const totalPrevAmt = calcs.reduce((s, c) => s + (c.previousAmount ?? 0), 0);
  const totalCurrAmt = calcs.reduce((s, c) => s + (c.currentAmount ?? 0), 0);
  const totalCumAmt = calcs.reduce((s, c) => s + (c.upToDateAmount ?? 0), 0);
  const extraLine = bill
    ? `${bill.label}${bill.date ? ` — ${bill.date}` : ""}${bill.note ? ` · ${bill.note}` : ""}`
    : undefined;
  return (
    <section
      className="billing-section"
      aria-label={L("रनिङ बिल / IPC नापी र सारांश", "Running Bill / IPC Measurement & Abstract")}
    >
      <BillingDocHead
        props={props}
        ctx={ctx}
        no="06"
        title={
          `${L("रनिङ बिल / IPC नापी र सारांश", "Running Bill / IPC Measurement & Abstract")}${bill ? ` — ${bill.label}` : ""}`
        }
        extraLine={extraLine}
      />
      <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
        <table className="billing-table billing-ipc-table min-w-max">
          <thead>
            <tr>
              <th>{L("क्र.सं.", "S.N.")}</th>
              <th>{L("BOQ आइटम विवरण", "BOQ Item Description")}</th>
              <th>{L("एकाइ", "Unit")}</th>
              <th className="num">{L("BOQ परिमाण", "BoQ Qty")}</th>
              <th className="num">{L("अघिल्लो सम्पन्न परिमाण", "Previous Executed Qty")}</th>
              <th className="num">{L("हालको बिल परिमाण", "Current Bill Qty")}</th>
              <th className="num">{L("हालसम्मको परिमाण", "Cumulative Qty")}</th>
              <th className="num">{L(`दर (${cur})`, `Unit Rate (${cur})`)}</th>
              <th className="num">{L(`अघिल्लो रकम (${cur})`, `Previous Amount (${cur})`)}</th>
              <th className="num">{L(`हालको रकम (${cur})`, `Current Amount (${cur})`)}</th>
              <th className="num">{L(`हालसम्मको रकम (${cur})`, `Cumulative Amount (${cur})`)}</th>
            </tr>
          </thead>
          <tbody>
            {calcs.map((c, i) => (
              <tr key={c.rowId}>
                <td>{i + 1}</td>
                <td>{c.item?.desc || ""}</td>
                <td>{c.item?.unit || ""}</td>
                <td className="num">{fmt(c.agreementQty ?? 0)}</td>
                <td className="num">{fmt(c.previousQty ?? 0)}</td>
                <td className="num">{fmt(c.currentQty ?? 0)}</td>
                <td className="num strong">{fmt(c.upToDateQty ?? 0)}</td>
                <td className="num">{money(c.rate)}</td>
                <td className="num">{money(c.previousAmount ?? 0)}</td>
                <td className="num">{money(c.currentAmount ?? 0)}</td>
                <td className="num strong">{money(c.upToDateAmount ?? 0)}</td>
              </tr>
            ))}
            {!calcs.length && (
              <tr>
                <td colSpan={11} className="billing-empty">
                  {L("BOQ आइटमहरू छैनन्।", "No BOQ items yet.")}
                </td>
              </tr>
            )}
            <tr className="billing-total-row">
              <td colSpan={8}>{L("जम्मा", "TOTAL")}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
};

export { BillingCompletionBundle as default };
export { BillingSectionSelector };
export type { BillingSectionId };
