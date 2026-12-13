import { useEffect, useState } from "react";
import { BookOpen, Printer, RefreshCw, Upload } from "lucide-react";
import { type IpcBoqItem, consolidateBoqItems } from "@/lib/estimate";
import { formatNum, formatMoney, type Precision } from "@/lib/format";
import SmartSpecCell, { regenerateAllSmartSpecs } from "@/components/SmartSpecCell";
import type { SmartSpecInput } from "@/lib/smartSpec";
import type { MasterSpecification } from "@/types/masterSpecification";
import TechnicalSpecification, { TECHSPEC_FLUSH_EVENT } from "@/components/TechnicalSpecification";
import type { TechnicalSpecifications } from "@/lib/techSpec";
import type { LetterheadSettings } from "@/lib/letterhead";
import type { MunicipalityProfile } from "@/lib/municipality";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import { withNormSpecBracket } from "@/data/norms";
import { formatDisplayProjectCode } from "@/lib/projects";
import { PrintSignatureFooter } from "@/components/SignatureBlocks";
import { pickPrintLabel } from "@/lib/printLabels";

type Props = {
  items: IpcBoqItem[];
  precision: Precision;
  onOpenUpload: () => void;
  /** Execution mode — drives pure-language headings. */
  executionMode?: "user_committee" | "contract";
  /** Admin (engineer) — description field is editable; otherwise plain text. */
  isAdmin?: boolean;
  /** Engineer-edited AoC/BoQ descriptions (workspace_state.customDescriptions). */
  customDescriptions?: Record<string, string>;
  /** Item keys manually edited by the engineer (preserved by Regenerate). */
  manualDescriptions?: Record<string, boolean>;
  /** Rate Analysis inputs per source rowId (synthesizer source). */
  specInputs?: Record<string, SmartSpecInput>;
  /** Shared Master Specifications library — resolves master-spec text for
      BoQ descriptions and the Technical Specification sub-view. */
  masterSpecifications?: MasterSpecification[];
  /** Persist one edited description (itemKey → text; manual = engineer edit). */
  onDescriptionChange?: (key: string, text: string, manual?: boolean) => void;
  /** Persisted Technical Specification overrides (workspace_state.technicalSpecifications). */
  technicalSpecifications?: TechnicalSpecifications;
  /** Persist the full Technical Specification overrides object. */
  onChangeTechnicalSpecifications?: (next: TechnicalSpecifications | null) => void;
  /** Project particulars for the Technical Specification document header. */
  projectName?: string;
  projectCode?: string;
  wardLocation?: string;
  fiscalYear?: string;
  municipality?: MunicipalityProfile | null;
  letterhead?: LetterheadSettings | null;
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: {
    prepared: { name: string; designation: string; date: string };
    checked: { name: string; designation: string; date: string };
    approved: { name: string; designation: string; date: string };
  };
  /** Print the Technical Specification document only. */
  onPrintTechnicalSpecification?: () => void;
};

export default function BoqRates({
  items,
  precision,
  onOpenUpload,
  executionMode,
  isAdmin,
  customDescriptions,
  manualDescriptions,
  specInputs,
  masterSpecifications,
  onDescriptionChange,
  technicalSpecifications,
  onChangeTechnicalSpecifications,
  projectName,
  projectCode,
  wardLocation,
  fiscalYear,
  municipality,
  letterhead,
  staffDirectory,
  workflow,
  signatures,
  onPrintTechnicalSpecification,
}: Props) {
  /* Fallback: Index.tsx stamps the active mode on <body> (same pattern as
     printTab) because this component's usage sits on a giant single-line
     JSX block where the prop cannot be passed. */
  const mode: "user_committee" | "contract" =
    executionMode ??
    (typeof document !== "undefined" && document.body.dataset.executionMode === "user_committee"
      ? "user_committee"
      : "contract");
  const isUC = mode === "user_committee";
  const money = (n: number) => formatMoney(n, precision);
  const fmt = (n: number) => formatNum(n, precision);
  /* Tab 5 consolidation: identical norm + unit + rate lines merge into one
     accumulated row (deductions net in). Tab 2 measurement rows stay separate;
     Σ qty × rate is identical before and after. */
  /* Auto-fill the Norm + Specification bracket reference at the end of every
     description: `${desc} [Norms ${normRefCode || splitNormRef(desc).ref} · Spec: ${dorCode}]`
     (dorCode/nrmId from OFFICIAL_CODE_BY_REF when missing). Idempotent —
     items already stamped in Index.tsx (deptItems) are not double-suffixed.
     Only the description text changes; qty × rate is untouched. */
  const safeItems = consolidateBoqItems(
    (Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : []).map((it) => ({
      ...it,
      desc: withNormSpecBracket(it.desc, it),
    })),
  );
  /* Admin gate: explicit prop wins; Index.tsx also stamps body[data-is-admin]
     (same bridge pattern as executionMode above). */
  const adminEditable =
    isAdmin ??
    (typeof document !== "undefined" && document.body.dataset.isAdmin === "1");
  const total = safeItems.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);

  /* Bulk spec regeneration epoch — bumped after "Generate Detailed Specs
     for All Items" so every visible cell re-resolves its description. */
  const [specEpoch, setSpecEpoch] = useState(0);
  const handleRegenerateAllSpecs = () => {
    const count = regenerateAllSmartSpecs(safeItems, mode, manualDescriptions, masterSpecifications);
    if (count > 0) setSpecEpoch((n) => n + 1);
  };

  /* Tab 5 sub-view: "boq" table | "techspec" Bid Document Section VI.
     The 9-tab workspace navigation is untouched — this is an in-tab
     switcher next to the existing actions. */
  const [subView, setSubView] = useState<"boq" | "techspec">("boq");

  /* Header "View / Edit in BoQ" menu stamps body[data-open-techspec="1"]
     (Index.tsx) before switching to this tab — open the spec sub-view. */
  useEffect(() => {
    if (typeof document !== "undefined" && document.body.dataset.openTechspec === "1") {
      delete document.body.dataset.openTechspec;
      setSubView("techspec");
    }
  }, []);

  /* Stamp body[data-techspec-open] while the spec sub-view is open so the
     print CSS can hide the shared sheet letterhead when Ctrl+P (which
     stamps data-print-tab="boq") prints the spec panel — the in-panel
     OfficialLetterhead is then the single letterhead source. */
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (subView === "techspec") document.body.dataset.techspecOpen = "1";
    else delete document.body.dataset.techspecOpen;
    return () => {
      delete document.body.dataset.techspecOpen;
    };
  }, [subView]);

  const handlePrintTechSpec = () => {
    if (onPrintTechnicalSpecification) {
      onPrintTechnicalSpecification();
      return;
    }
    /* Flush any pending debounced edits in the spec sub-view copy, then
       defer one tick so the print-host copy re-renders before printing. */
    try {
      window.dispatchEvent(new Event(TECHSPEC_FLUSH_EVENT));
    } catch {
      /* flush unavailable — print current state */
    }
    window.setTimeout(() => {
      document.body.dataset.printTab = "techspec";
      try {
        window.print();
      } catch {
        /* print dialog unavailable */
      } finally {
        delete document.body.dataset.printTab;
      }
    }, 0);
  };

  return (
    <div className="suite-panel print-area" data-print-area="boq">
      {staffDirectory && (
        <PrintSignatureFooter kind="estimate" directory={staffDirectory} workflow={workflow} signatures={signatures} executionMode={mode} />
      )}
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{isUC ? "२. BOQ र दररेट" : "2. BOQ & RATES"}</div>
          <h2>{isUC ? "BOQ र दररेट" : "BOQ & Rates"}</h2>
          <p>{isUC ? "विभागीय लागत अनुमान परिमाण (नापी खाताबाट लिङ्क), अनुमान दर र अनुमानित रकम।" : "Departmental estimate quantities (linked from the measurement sheet), estimate rates and estimated amounts."}</p>
        </div>
        <div className="heading-actions print:hidden">
          <button className="btn btn-outline" onClick={handleRegenerateAllSpecs} title={isUC ? "दर विश्लेषणबाट सबै आइटमका विस्तृत स्पेसिफिकेसन पुनः तयार गर्नुहोस्" : "Regenerate detailed specs for all items from the current Rate Analysis"}>
            <RefreshCw size={15} /> {isUC ? "सबै आइटमका विस्तृत स्पेसिफिकेसन तयार गर्नुहोस्" : "Regenerate All Specs"}
          </button>
          <button className="btn btn-outline" onClick={onOpenUpload}>
            <Upload size={15} /> Upload BOQ (Excel)
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setSubView("techspec")}
            title={isUC ? "प्राविधिक स्पेसिफिकेसन (खण्ड ६) हेर्नुहोस्, सम्पादन गर्नुहोस् र प्रिन्ट गर्नुहोस्" : "View, edit and print the Technical Specification (Section VI)"}
          >
            <BookOpen size={15} /> {isUC ? "प्राविधिक स्पेसिफिकेसन" : "Technical Specification"}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={handlePrintTechSpec}
            title={isUC ? "प्राविधिक स्पेसिफिकेसन मात्र प्रिन्ट गर्नुहोस्" : "Print the Technical Specification only"}
          >
            <Printer size={15} /> {isUC ? "स्पेसिफिकेसन प्रिन्ट" : "Print Technical Specification"}
          </button>
        </div>
      </div>

      {/* Tab 5 sub-view switcher (9-tab navigation untouched) */}
      <div className="boq-subview-toggle print:hidden" role="tablist" aria-label={isUC ? "BOQ दृश्य" : "BoQ views"}>
        <button
          type="button"
          role="tab"
          aria-selected={subView === "boq"}
          className={`boq-subview-btn ${subView === "boq" ? "active" : ""}`}
          onClick={() => setSubView("boq")}
        >
          {isUC ? "BOQ तालिका" : "BoQ Table"}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === "techspec"}
          className={`boq-subview-btn ${subView === "techspec" ? "active" : ""}`}
          onClick={() => setSubView("techspec")}
        >
          <BookOpen size={14} /> {isUC ? "प्राविधिक स्पेसिफिकेसन (खण्ड ६)" : "Technical Specification (Section VI)"}
        </button>
      </div>

      {subView === "techspec" && (
        <TechnicalSpecification
          items={safeItems}
          specInputs={specInputs}
          masterSpecifications={masterSpecifications}
          executionMode={mode}
          technicalSpecifications={technicalSpecifications}
          onChangeTechnicalSpecifications={onChangeTechnicalSpecifications}
          projectName={projectName}
          projectCode={formatDisplayProjectCode(projectCode)}
          wardLocation={wardLocation}
          fiscalYear={fiscalYear}
          municipality={municipality}
          letterhead={letterhead}
          staffDirectory={staffDirectory}
          workflow={workflow}
          signatures={signatures}
          onPrint={handlePrintTechSpec}
          onClose={() => setSubView("boq")}
        />
      )}

      {subView === "boq" && (
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">BOQ</span>
            <div>
              <h3>{isUC ? "विस्तृत BOQ र एकाइ दर विश्लेषण" : "BILL OF QUANTITIES (BoQ)"}</h3>
              <p className="print:hidden">{isUC ? "परिमाणहरू मोड्युल ३ (नापी खाता) बाट स्वतः लिङ्क हुन्छन्। परिमाणहरू नापी खाता वा भवन/सडक सिटहरूमा सम्पादन गर्नुहोस्।" : "Quantities auto-link from Module 3 (Measurement Sheet). Edit quantities in the measurement sheet or the building/road sheets."}</p>
            </div>
          </div>
          <span className="row-count print:hidden">{safeItems.length} {isUC ? "आइटमहरू" : "items"}</span>
        </div>
        <div className="table-wrap">
          {/* bundle-boq-table: inside the Full Estimate Package the table
              becomes w-full table-fixed with explicit column widths
              (S.N. 5% · Description 43% · Unit 8% · Qty 13% · Rate 14% ·
              Amount 17%) so ESTIMATED AMOUNT never clips at the right
              edge (see FullEstimateBundle.css @media print). Header cells
              are text-[10px] px-1.5 and wrap only at word boundaries
              (whitespace-normal leading-tight) so UNIT and ESTIMATED QTY
              never split mid-word (UNI / T, ESTIMATE / D QTY); numeric
              <td> cells stay whitespace-nowrap. */}
          <table className="report-table bundle-boq-table">
            <colgroup>
              <col style={{ width: "5%" }} />
              <col style={{ width: "43%" }} />
              <col style={{ width: "8%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "17%" }} />
            </colgroup>
            <thead>
              <tr>
                <th className="text-[10px] px-1.5">{pickPrintLabel(mode, "क्र.सं.", "S.N.")}</th>
                <th className="text-[10px] px-1.5">{pickPrintLabel(mode, "नर्म नं. र कार्य विवरण", "Norms No. & Work Description")}</th>
                <th className="text-[10px] px-1.5 whitespace-normal leading-tight text-center">{pickPrintLabel(mode, "एकाइ", "Unit")}</th>
                <th className="num text-[10px] px-1.5 whitespace-normal leading-tight text-right">{pickPrintLabel(mode, "अनुमानित परिमाण", "Estimated Qty")}</th>
                <th className="num text-[10px] px-1.5 whitespace-normal leading-tight text-right">{pickPrintLabel(mode, "एकाइ दर (रु.)", "Unit Rate (NRs.)")}</th>
                <th className="num text-[10px] px-1.5 whitespace-normal leading-tight text-right">{pickPrintLabel(mode, "अनुमानित रकम (रु.)", "Estimated Amount (NRs.)")}</th>
              </tr>
            </thead>
            <tbody>
              {safeItems.map((it, i) => (
                <tr key={it.rowId}>
                  <td>{i + 1}</td>
                  <td>
                    <SmartSpecCell
                      item={it}
                      mode={mode}
                      epoch={specEpoch}
                      isAdmin={adminEditable}
                      customDescriptions={customDescriptions}
                      manualDescriptions={manualDescriptions}
                      specInputs={specInputs}
                      onDescriptionChange={onDescriptionChange}
                    />
                  </td>
                  <td className="whitespace-nowrap text-center">{it.unit}</td>
                  <td className="num whitespace-nowrap text-right">{fmt(it.qty)}</td>
                  <td className="num whitespace-nowrap text-right">{money(it.rate)}</td>
                  <td className="num strong whitespace-nowrap text-right">{money((Number(it.qty) || 0) * (Number(it.rate) || 0))}</td>
                </tr>
              ))}
              {!safeItems.length && (
                <tr>
                  <td colSpan={6} className="muted-cell">
                    {isUC ? "BOQ आइटमहरू छैनन् — नापी खाता (मोड्युल ३) मा आइटमहरू थप्नुहोस् वा Excel BOQ अपलोड गर्नुहोस्।" : "No BOQ items yet — add items in the Estimate Measurement sheet (Module 3) or upload an Excel BOQ."}
                  </td>
                </tr>
              )}
              {/* Grand total lives in <tbody> (NOT <tfoot>) so it prints
                  exactly ONCE at the very bottom — a <tfoot> repeats on
                  every printed page. */}
              {safeItems.length > 0 && (
                <tr className="boq-grand-total-row">
                  <td colSpan={5}>{pickPrintLabel(mode, "कुल अनुमानित रकम (प्रत्यक्ष लागत)", "Total Estimated Amount (Direct Cost)")}</td>
                  <td className="num strong">{money(total)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  );
}
