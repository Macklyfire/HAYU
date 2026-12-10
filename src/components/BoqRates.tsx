import { Upload } from "lucide-react";
import type { IpcBoqItem } from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";

type Props = {
  items: IpcBoqItem[];
  precision: Precision;
  onOpenUpload: () => void;
  /** Execution mode — drives pure-language headings. */
  executionMode?: "user_committee" | "contract";
};

export default function BoqRates({ items, precision, onOpenUpload, executionMode }: Props) {
  const isUC = executionMode === "user_committee";
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);
  const safeItems = Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : [];
  const total = safeItems.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);

  return (
    <div className="suite-panel print-area" data-print-area="boq">
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{isUC ? "२. BOQ र दररेट" : "2. BOQ & RATES"}</div>
          <h2>{isUC ? "BOQ र दररेट" : "BOQ & Rates"}</h2>
          <p>{isUC ? "विभागीय लागत अनुमान परिमाण (नापी खाताबाट लिङ्क), अनुमान दर र अनुमानित रकम।" : "Departmental estimate quantities (linked from the measurement sheet), estimate rates and estimated amounts."}</p>
        </div>
        <div className="heading-actions print:hidden">
          <button className="btn btn-outline" onClick={onOpenUpload}>
            <Upload size={15} /> Upload BOQ (Excel)
          </button>
        </div>
      </div>

      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">BOQ</span>
            <div>
              <h3>Itemized BOQ & Unit Rate Analysis</h3>
              <p className="print:hidden">Quantities auto-link from Module 3 (नापी खाता). Edit quantities in the measurement sheet or the building/road sheets.</p>
            </div>
          </div>
          <span className="row-count print:hidden">{safeItems.length} items</span>
        </div>
        <div className="table-wrap">
          <table className="report-table">
            <thead>
              <tr>
                <th>S.N.</th>
                <th>Norms No. & Work Description</th>
                <th>Unit</th>
                <th className="num">Estimated Qty</th>
                <th className="num">Unit Rate (NRs.)</th>
                <th className="num">Estimated Amount (NRs.)</th>
              </tr>
            </thead>
            <tbody>
              {safeItems.map((it, i) => (
                <tr key={it.rowId}>
                  <td>{i + 1}</td>
                  <td>{it.desc}</td>
                  <td>{it.unit}</td>
                  <td className="num">{fmt(it.qty)}</td>
                  <td className="num">{money(it.rate)}</td>
                  <td className="num strong">{money((Number(it.qty) || 0) * (Number(it.rate) || 0))}</td>
                </tr>
              ))}
              {!safeItems.length && (
                <tr>
                  <td colSpan={6} className="muted-cell">
                    No BOQ items yet — add items in the Estimate Measurement sheet (Module 3) or upload an Excel BOQ.
                  </td>
                </tr>
              )}
            </tbody>
            {safeItems.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={5}>Total Estimated Amount (Direct Cost)</td>
                  <td className="num strong">{money(total)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
