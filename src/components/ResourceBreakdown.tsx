import { Package, Users, Cog } from "lucide-react";
import { formatNum, formatMoney, type Precision } from "@/lib/format";

type ResourceRow = { key: string; label: string; unit: string; qty: number; rate: number; amount: number };

type Props = {
  materials: ResourceRow[];
  labour: ResourceRow[];
  equipment: ResourceRow[];
  precision: Precision;
};

export default function ResourceBreakdown({ materials, labour, equipment, precision }: Props) {
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);
  const totalOf = (rows: ResourceRow[]) => rows.reduce((s, r) => s + r.amount, 0);

  const section = (
    title: string,
    subtitle: string,
    icon: React.ReactNode,
    rows: ResourceRow[],
    qtyHead: string,
    emptyText: string,
  ) => (
    <div className="report-section print-section">
      <div className="report-title">
        <div>
          <span className="report-letter print:hidden">{icon}</span>
          <div>
            <h3>{title}</h3>
            <p className="print:hidden">{subtitle}</p>
          </div>
        </div>
        <span className="row-count print:hidden">{rows.length} resources</span>
      </div>
      <div className="table-wrap">
        <table className="report-table">
          <thead>
            <tr>
              <th>Resource</th>
              <th>Unit</th>
              <th className="num">{qtyHead}</th>
              <th className="num">Rate (NRs.)</th>
              <th className="num">Amount (NRs.)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  {r.label}
                  {r.key === "cement_tonne" && <small className="bag-note">{fmt(r.qty * 20)} bags (50 kg)</small>}
                </td>
                <td>{r.unit}</td>
                <td className="num">{fmt(r.qty)}</td>
                <td className="num">{money(r.rate)}</td>
                <td className="num strong">{money(r.amount)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="muted-cell">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={4}>Total</td>
                <td className="num strong">{money(totalOf(rows))}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );

  return (
    <div className="suite-panel print-area" data-print-area="resources">
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">MODULE 2 · RESOURCE BREAKDOWN</div>
          <h2>सामग्री र जनशक्ति (Materials, Manpower & Equipment)</h2>
          <p>Consolidated resource quantities from every BOQ item — cement in tonnes & bags, labour in man-days, equipment in hours.</p>
        </div>
      </div>
      {section("Consolidated Materials (सामग्री)", "Total physical quantities × master rates", <Package size={14} />, materials, "Quantity", "Materials appear as you add norms to the BOQ.")}
      {section("Manpower Summary (जनशक्ति)", "Man-days × daily wage rates", <Users size={14} />, labour, "Man-days (md)", "Labour appears as you add norms to the BOQ.")}
      {section("Equipment Summary (मेसिनरी)", "Operating hours × hourly hire rates", <Cog size={14} />, equipment, "Hours", "Equipment hire quantities will appear here.")}
    </div>
  );
}
