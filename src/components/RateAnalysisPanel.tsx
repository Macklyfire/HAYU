import { useEffect, useState, type ReactNode } from "react";
import { Printer, Package, Users, Cog, FileSpreadsheet } from "lucide-react";
import type { IpcBoqItem } from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";
import type { Language } from "@/lib/translations";
import { OFFICIAL_OVERHEAD_PCT } from "@/data/rates";
import { OFFICIAL_CODE_BY_REF } from "@/data/norms";

type ResourceRow = { key: string; label: string; unit: string; qty: number; rate: number; amount: number };

type Props = {
  /** Departmental BOQ items (qty × estimate rate). */
  items: IpcBoqItem[];
  /** Per-item resource breakdown (norm resources × qty) for the rate-analysis print. */
  itemResources: Array<{ rowId: string; desc: string; unit: string; qty: number; rate: number; resources: ResourceRow[]; nrmId?: string; dorCode?: string }>;
  materials: ResourceRow[];
  labour: ResourceRow[];
  equipment: ResourceRow[];
  precision: Precision;
  language: Language;
};

type SubTab = "analysis" | "materials";

/** Resource category for the official Golanjor print grouping. */
const categoryOf = (key: string): "material" | "labour" | "equipment" =>
  key.endsWith("_md") ? "labour" : key.endsWith("_hr") ? "equipment" : "material";

/** Split a stored norm description into its reference prefix and work name. */
const splitDesc = (desc: string): { ref: string; name: string } => {
  const s = String(desc ?? "");
  const idx = s.indexOf(" — ");
  if (idx > 0) return { ref: s.slice(0, idx).trim(), name: s.slice(idx + 3).trim() };
  return { ref: "", name: s.trim() };
};

/**
 * Tab 3 — दर विश्लेषण र सामग्री (Rate Analysis & Materials):
 *  (A) Item Rate Analysis — official Golanjor format per item:
 *      सामाग्री / जनशक्ति / मेसिन subtotals, उपकरण खर्च % (15% overhead),
 *      अन्तिम जम्मा, निर्माणकर्ता एकाइ दर (१५.००% ओभरहेड सहित) and
 *      उपभोक्ता समिति एकाइ दर. Single-item and full-rate print buttons.
 *  (B) Consolidated Materials (Tonnes & Bags), Manpower (md), Equipment (Hours).
 */
export default function RateAnalysisPanel({ items, itemResources, materials, labour, equipment, precision, language }: Props) {
  const [subTab, setSubTab] = useState<SubTab>("analysis");
  const [printItemId, setPrintItemId] = useState<string | null>(null);
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);

  /* Defensive copies — legacy/partial data must never crash the render. */
  const safeItems = (Array.isArray(items) ? items : []).filter((it) => !!it && typeof it === "object");
  const safeItemResources = (Array.isArray(itemResources) ? itemResources : [])
    .filter((it) => !!it && typeof it === "object")
    .map((it) => ({ ...it, resources: (Array.isArray(it.resources) ? it.resources : []).filter((r) => !!r && typeof r === "object") }));
  const safeMaterials = (Array.isArray(materials) ? materials : []).filter((r) => !!r && typeof r === "object");
  const safeLabour = (Array.isArray(labour) ? labour : []).filter((r) => !!r && typeof r === "object");
  const safeEquipment = (Array.isArray(equipment) ? equipment : []).filter((r) => !!r && typeof r === "object");

  const printFull = () => {
    setPrintItemId(null);
    document.body.dataset.printTab = "resources";
    window.setTimeout(() => window.print(), 60);
  };

  const printSingle = (rowId: string) => {
    setPrintItemId(rowId);
    document.body.dataset.printTab = "resources";
    window.setTimeout(() => window.print(), 60);
  };

  /* Reset the single-item print filter after printing so later prints show all items. */
  useEffect(() => {
    const reset = () => setPrintItemId(null);
    window.addEventListener("afterprint", reset);
    return () => window.removeEventListener("afterprint", reset);
  }, []);

  /* Jump-to-item: EstimateSheet's "View Rate Analysis" link stamps the target
     rowId on <body> and switches to this tab — scroll to it and highlight. */
  useEffect(() => {
    const targetId = document.body.dataset.focusRateRow;
    if (!targetId) return;
    setSubTab("analysis");
    const timer = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-rowid="${CSS.escape(targetId)}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        el.classList.add("gov-rate-item-focus");
        window.setTimeout(() => el.classList.remove("gov-rate-item-focus"), 2600);
      }
      delete document.body.dataset.focusRateRow;
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  const resourceSection = (
    title: string,
    icon: ReactNode,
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
          </div>
        </div>
        <span className="row-count print:hidden">{rows.length} resources</span>
      </div>
      <div className="table-wrap">
        <table className="report-table">
          <thead>
            <tr>
              <th>{L("स्रोत", "Resource")}</th>
              <th>{L("एकाइ", "Unit")}</th>
              <th className="num">{qtyHead}</th>
              <th className="num">{L("दर (रु.)", "Rate (NRs.)")}</th>
              <th className="num">{L("रकम (रु.)", "Amount (NRs.)")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  {r.label}
                  {(r.key === "cement_tonne" || r.key === "cement_ppc_tonne") && <small className="bag-note">{fmt(r.qty * 20)} {L("बोरा (५० के.जी.)", "bags (50 kg)")}</small>}
                </td>
                <td>{r.unit}</td>
                <td className="num">{fmt(r.qty)}</td>
                <td className="num">{money(r.rate)}</td>
                <td className="num strong">{money(r.amount)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="muted-cell">{emptyText}</td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={4}>{L("जम्मा", "Total")}</td>
                <td className="num strong">{money(rows.reduce((s, r) => s + (Number(r.amount) || 0), 0))}</td>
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
          <div className="section-eyebrow">{L("४. दर विश्लेषण र सामग्री", "4. Rate Analysis & Materials")}</div>
          <h2>{L("दर विश्लेषण र सामग्री", "Rate Analysis & Materials")}</h2>
          <p>
            {L(
              "प्रत्येक आइटमको दर विश्लेषण (स्रोत गुणांक × दररेट) र एकीकृत सामग्री, जनशक्ति तथा मेसिनरी विवरण।",
              "Per-item rate analysis (resource coefficients × master rates) plus consolidated materials, manpower and equipment.",
            )}
          </p>
        </div>
        <div className="heading-actions print:hidden">
          <button type="button" className="btn btn-outline" onClick={printFull}>
            <Printer size={15} /> {L("पूर्ण दर विश्लेषण प्रिन्ट", "Print Full Rate Analysis")}
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="gov-subtabs print:hidden" role="tablist" aria-label={L("दर विश्लेषण उप-ट्याब", "Rate analysis sub-tabs")}>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "analysis"}
          className={`gov-subtab ${subTab === "analysis" ? "active" : ""}`}
          onClick={() => setSubTab("analysis")}
        >
          <FileSpreadsheet size={15} /> {L("(क) आइटम दर विश्लेषण", "(A) Item Rate Analysis")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "materials"}
          className={`gov-subtab ${subTab === "materials" ? "active" : ""}`}
          onClick={() => setSubTab("materials")}
        >
          <Package size={15} /> {L("(ख) योजना सामग्री र जनशक्ति", "(B) Consolidated Materials & Manpower")}
        </button>
      </div>

      {/* (A) Item Rate Analysis — official Golanjor format */}
      <div className={subTab === "analysis" ? "" : "gov-subtab-hidden"}>
        {safeItemResources.map((it, idx) => {
          const isPrintTarget = printItemId === it.rowId;
          const hiddenByPrint = printItemId !== null && !isPrintTarget;
          const { ref, name } = splitDesc(it.desc);
          const official = OFFICIAL_CODE_BY_REF[ref];
          const nrmId = it.nrmId || official?.nrmId || "";
          const dorCode = it.dorCode || official?.dorCode || "";
          const perUnit = (r: ResourceRow) => (it.qty > 0 ? r.qty / it.qty : 0);
          const matRows = it.resources.filter((r) => categoryOf(r.key) === "material");
          const labRows = it.resources.filter((r) => categoryOf(r.key) === "labour");
          const eqRows = it.resources.filter((r) => categoryOf(r.key) === "equipment");
          const sumOf = (rows: ResourceRow[]) => rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
          const matTotal = sumOf(matRows);
          const labTotal = sumOf(labRows);
          const eqTotal = sumOf(eqRows);
          const direct = matTotal + labTotal + eqTotal;
          const overheadAmt = (direct * OFFICIAL_OVERHEAD_PCT) / 100;
          const finalTotal = direct + overheadAmt;
          const contractorRate = it.qty > 0 ? finalTotal / it.qty : 0;
          const ucRate = it.qty > 0 ? direct / it.qty : 0;
          const groupRows = (rows: ResourceRow[]) =>
            rows.map((r) => (
              <tr key={r.key}>
                <td>{r.label}</td>
                <td>{r.unit}</td>
                <td className="num">{fmt(perUnit(r))}</td>
                <td className="num">{fmt(r.qty)}</td>
                <td className="num">{money(r.rate)}</td>
                <td className="num strong">{money(r.amount)}</td>
              </tr>
            ));
          return (
            <div
              key={it.rowId}
              data-rowid={it.rowId}
              className={`report-section print-section gov-rate-item ${hiddenByPrint ? "gov-rate-item-hidden" : ""} ${isPrintTarget ? "gov-rate-item-print-target" : ""}`}
            >
              <div className="report-title">
                <div>
                  <span className="report-letter print:hidden">{idx + 1}</span>
                  <div>
                    <h3>{it.desc}</h3>
                    <p>
                      {nrmId && <span className="gov-rate-nrm">{nrmId}</span>}
                      {dorCode && <span className="gov-rate-dor">{dorCode}</span>}
                      {L("परिमाण", "Qty")} {fmt(it.qty)} {it.unit} · {L("एकाइ दर", "Unit Rate")} NRs. {money(it.rate)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-outline print:hidden"
                  onClick={() => printSingle(it.rowId)}
                  title={L("यो आइटम मात्र प्रिन्ट गर्नुहोस्", "Print only this item")}
                >
                  <Printer size={14} /> {L("यो आइटम प्रिन्ट", "Print Item")}
                </button>
              </div>
              <div className="table-wrap">
                <table className="report-table gov-rate-official">
                  <thead>
                    <tr>
                      <th>{L("स्रोत", "Resource")}</th>
                      <th>{L("एकाइ", "Unit")}</th>
                      <th className="num">{L("प्रति एकाइ परिमाण", "Qty per Unit")}</th>
                      <th className="num">{L("कुल परिमाण", "Total Qty")}</th>
                      <th className="num">{L("दर (रु.)", "Rate (NRs.)")}</th>
                      <th className="num">{L("रकम (रु.)", "Amount (NRs.)")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matRows.length > 0 && (
                      <>
                        <tr className="gov-rate-group-head"><td colSpan={6}>{L("सामाग्री", "Materials")}</td></tr>
                        {groupRows(matRows)}
                        <tr className="gov-rate-subtotal">
                          <td colSpan={5}>{L("सामाग्री जम्मा", "Materials Subtotal")}</td>
                          <td className="num strong">{money(matTotal)}</td>
                        </tr>
                      </>
                    )}
                    {labRows.length > 0 && (
                      <>
                        <tr className="gov-rate-group-head"><td colSpan={6}>{L("जनशक्ति", "Labour")}</td></tr>
                        {groupRows(labRows)}
                        <tr className="gov-rate-subtotal">
                          <td colSpan={5}>{L("जनशक्ति जम्मा", "Labour Subtotal")}</td>
                          <td className="num strong">{money(labTotal)}</td>
                        </tr>
                      </>
                    )}
                    {eqRows.length > 0 && (
                      <>
                        <tr className="gov-rate-group-head"><td colSpan={6}>{L("मेसिन", "Equipment")}</td></tr>
                        {groupRows(eqRows)}
                        <tr className="gov-rate-subtotal">
                          <td colSpan={5}>{L("मेसिन जम्मा", "Equipment Subtotal")}</td>
                          <td className="num strong">{money(eqTotal)}</td>
                        </tr>
                      </>
                    )}
                    {!it.resources.length && (
                      <tr>
                        <td colSpan={6} className="muted-cell">{L("स्रोत विवरण छैन।", "No resource breakdown.")}</td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={5}>{L("उपकरण खर्च (१५.००%)", "Equipment / Overhead (15.00%)")}</td>
                      <td className="num strong">{money(overheadAmt)}</td>
                    </tr>
                    <tr className="gov-rate-final">
                      <td colSpan={5}>{L("अन्तिम जम्मा", "Final Total")}</td>
                      <td className="num strong">{money(finalTotal)}</td>
                    </tr>
                    <tr>
                      <td colSpan={5}>{L("निर्माणकर्ता एकाइ दर (१५.००% ओभरहेड सहित)", "Contractor Unit Rate (incl. 15.00% overhead)")}</td>
                      <td className="num strong">{money(contractorRate)}</td>
                    </tr>
                    <tr>
                      <td colSpan={5}>{L("उपभोक्ता समिति एकाइ दर", "User Committee Unit Rate")}</td>
                      <td className="num strong">{money(ucRate)}</td>
                    </tr>
                    <tr>
                      <td colSpan={5}>{L("कुल रकम (परिमाण × निर्माणकर्ता दर)", "Total Amount (Qty × Contractor Rate)")}</td>
                      <td className="num strong">{money(it.qty * contractorRate)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className="gov-rate-workname print:hidden">{name}</p>
            </div>
          );
        })}
        {!safeItems.length && (
          <p className="muted-cell">
            {L("BOQ आइटमहरू थप्नुहोस् — दर विश्लेषण यहाँ देखिनेछ।", "Add BOQ items — rate analysis will appear here.")}
          </p>
        )}
      </div>

      {/* (B) Consolidated Materials / Manpower / Equipment */}
      <div className={subTab === "materials" ? "" : "gov-subtab-hidden"}>
        {resourceSection(
          L("एकीकृत सामग्री (टन र बोरामा)", "Consolidated Materials (Tonnes & Bags)"),
          <Package size={14} />,
          safeMaterials,
          L("परिमाण", "Quantity"),
          L("BOQ मा नर्म्स थपेपछि सामग्री देखिन्छ।", "Materials appear as you add norms to the BOQ."),
        )}
        {resourceSection(
          L("जनशक्ति सारांश (श्रम-दिन)", "Manpower Summary (Man-days)"),
          <Users size={14} />,
          safeLabour,
          L("श्रम-दिन (md)", "Man-days (md)"),
          L("BOQ मा नर्म्स थपेपछि जनशक्ति देखिन्छ।", "Labour appears as you add norms to the BOQ."),
        )}
        {resourceSection(
          L("मेसिनरी सारांश (घण्टा)", "Equipment Summary (Hours)"),
          <Cog size={14} />,
          safeEquipment,
          L("घण्टा", "Hours"),
          L("मेसिनरी भाडाको परिमाण यहाँ देखिन्छ।", "Equipment hire quantities will appear here."),
        )}
      </div>
    </div>
  );
}
