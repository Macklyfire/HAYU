import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Plus, Printer, RefreshCw, Trash2, X } from "lucide-react";
import type { ExecutionMode } from "@/lib/estimate";
import type { LetterheadSettings } from "@/lib/letterhead";
import { normalizeMunicipality, type MunicipalityProfile } from "@/lib/municipality";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import {
  buildTechnicalSpecification,
  type TechSpecField,
  type TechnicalSpecifications,
} from "@/lib/techSpec";
import { smartSpecItemKey, type SmartSpecInput } from "@/lib/smartSpec";
import type { MasterSpecification } from "@/types/masterSpecification";
import { formatDisplayProjectCode } from "@/lib/projects";
import { readSmartSpecInputs } from "@/components/SmartSpecCell";
import { setPrintTabClass } from "@/lib/printCoordination";
import OfficialLetterhead from "@/components/OfficialLetterhead";
import { EstimateSignatureBlock, PrintSignatureFooter } from "@/components/SignatureBlocks";

/** Window event used to persist overrides when no direct callback is passed
 *  (Index.tsx listens and writes workspace_state.technicalSpecifications). */
export const TECHSPEC_EVENT = "techspec-specifications";

/** Window event asking every mounted TechnicalSpecification copy to flush
 *  its pending debounced persist immediately (dispatched by Index.tsx
 *  before printing from the header menu). */
export const TECHSPEC_FLUSH_EVENT = "techspec-flush";

/* Dataset bridges removed: project particulars, signatures, master specs
   and overrides now come from props + MasterSettingsContext (wired in
   Index.tsx). This helper returns undefined for the legacy fallbacks. */
const readDatasetJson = <T,>(name: string): T | undefined => {
  void name;
  return undefined;
};

type TechSpecProjectStamp = {
  projectName?: string;
  projectCode?: string;
  wardLocation?: string;
  fiscalYear?: string;
  municipalityNameNp?: string;
  municipalityNameEn?: string;
};

type TechSpecSigStamp = {
  directory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: Props["signatures"];
};

type SigPerson = { name: string; designation: string; date: string };

type Props = {
  /** Consolidated AoC/BoQ items (deptItems). */
  items: Array<{ desc?: string; unit?: string; rate?: number; rowId?: string; sourceRowIds?: string[] }>;
  /** Rate Analysis inputs per source rowId. */
  specInputs?: Record<string, SmartSpecInput>;
  /** Master Specifications library (master_settings.specifications) — when a
      spec resolves for an item, its description/measurement/quality/clause
      drive the report fields. Falls back to body[data-master-specifications]. */
  masterSpecifications?: MasterSpecification[];
  executionMode: ExecutionMode;
  /** Persisted overrides (workspace_state.technicalSpecifications). */
  technicalSpecifications?: TechnicalSpecifications;
  /** Persist the full overrides object (null clears all). */
  onChangeTechnicalSpecifications?: (next: TechnicalSpecifications | null) => void;
  /** Project particulars for the document header. */
  projectName?: string;
  projectCode?: string;
  wardLocation?: string;
  fiscalYear?: string;
  municipality?: MunicipalityProfile | null;
  letterhead?: LetterheadSettings | null;
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: { prepared: SigPerson; checked: SigPerson; approved: SigPerson };
  /** Print only the specification document (sets data-print-tab=techspec). */
  onPrint?: () => void;
  /** Close the sub-view and return to the BoQ table. */
  onClose?: () => void;
};

const FIELD_LABELS_EN: Record<TechSpecField, string> = {
  reference: "Specification Reference & Norm Code",
  scope: "Scope of Work",
  materials: "Materials & Quality Standards",
  methodology: "Construction Methodology & Workmanship",
  measurement: "Measurement & Payment",
};

const FIELD_LABELS_NE: Record<TechSpecField, string> = {
  reference: "स्पेसिफिकेसन सन्दर्भ तथा नर्म कोड",
  scope: "कार्यको दायरा",
  materials: "सामग्री तथा गुणस्तर मापदण्ड",
  methodology: "निर्माण विधि तथा कार्यशैली",
  measurement: "नापी तथा भुक्तानी",
};

const FIELDS: TechSpecField[] = ["reference", "scope", "materials", "methodology", "measurement"];

/** Batched auto-grow for many textareas: reset all heights first, then
 *  measure + set — one reflow instead of one per element. */
const autoGrowAll = (els: NodeListOf<HTMLTextAreaElement>) => {
  const list = Array.from(els);
  list.forEach((el) => {
    el.style.height = "auto";
  });
  const heights = list.map((el) => el.scrollHeight);
  list.forEach((el, i) => {
    el.style.height = `${heights[i]}px`;
  });
};

/**
 * Technical Specification (Bid Document Section VI) — auto-generated from
 * the active project's consolidated AoC/BoQ items and their Rate Analysis.
 * Every general clause and item-wise field is inline-editable on screen;
 * edits persist to `workspace_state.technicalSpecifications`. Print renders
 * a clean, paginated A4 document (textareas/buttons hidden).
 */
export default function TechnicalSpecification({
  items,
  specInputs,
  masterSpecifications,
  executionMode,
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
  onPrint,
  onClose,
}: Props) {
  const isUC = executionMode === "user_committee";
  const [newClauseTitle, setNewClauseTitle] = useState("");
  const [newClauseBody, setNewClauseBody] = useState("");

  const safeItems = Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : [];
  /* Dataset bridge fallback (Index stamps body[data-smart-spec-inputs] +
     body[data-techspec-project] + body[data-techspec-signatures]) so the
     always-mounted print host and the BoQ sub-view both resolve inputs
     even when explicit props are not passed. */
  const stampedInputs = readSmartSpecInputs();
  const safeInputs =
    specInputs && typeof specInputs === "object" && Object.keys(specInputs).length
      ? specInputs
      : stampedInputs;
  const stampedProject = readDatasetJson<TechSpecProjectStamp>("techspecProject");
  const stampedSigs = readDatasetJson<TechSpecSigStamp>("techspecSignatures");
  const effProjectName = projectName || stampedProject?.projectName || "";
  const effProjectCode = formatDisplayProjectCode(projectCode || stampedProject?.projectCode || "");
  const effWard = wardLocation || stampedProject?.wardLocation || "";
  const effFiscalYear = fiscalYear || stampedProject?.fiscalYear || "";
  const effMunicipalityName = municipality
    ? (() => {
        const p = normalizeMunicipality(municipality);
        return isUC ? p.nameNp || p.nameEn : p.nameEn || p.nameNp;
      })()
    : isUC
      ? stampedProject?.municipalityNameNp || stampedProject?.municipalityNameEn || ""
      : stampedProject?.municipalityNameEn || stampedProject?.municipalityNameNp || "";
  const effDirectory = staffDirectory ?? stampedSigs?.directory;
  const effWorkflow = workflow ?? stampedSigs?.workflow;
  const effSignatures = signatures ?? stampedSigs?.signatures;

  const stampedSpecs = readDatasetJson<MasterSpecification[]>("masterSpecifications");
  const safeMasterSpecs =
    masterSpecifications && masterSpecifications.length
      ? masterSpecifications
      : Array.isArray(stampedSpecs)
        ? stampedSpecs
        : [];
  const doc = useMemo(
    () => buildTechnicalSpecification(safeItems, safeInputs, executionMode, (it) => smartSpecItemKey(it), safeMasterSpecs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(safeItems), JSON.stringify(safeInputs), executionMode, JSON.stringify(safeMasterSpecs)],
  );

  const stampedOverrides = readDatasetJson<TechnicalSpecifications>("technicalSpecifications");
  const propOverrides: TechnicalSpecifications = technicalSpecifications ?? stampedOverrides ?? {};

  /* Local mirror for instant editing: every keystroke updates local state
     immediately (no re-render lag from the parent), then persists to
     workspace_state.technicalSpecifications (debounced). External changes
     (Reset from another copy, project switch) re-sync via the effect below. */
  const [localOverrides, setLocalOverrides] = useState<TechnicalSpecifications>(propOverrides);
  const lastPropJsonRef = useRef<string>(JSON.stringify(propOverrides));
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const json = JSON.stringify(propOverrides);
    if (json !== lastPropJsonRef.current) {
      lastPropJsonRef.current = json;
      setLocalOverrides(propOverrides);
    }
  }, [propOverrides]);

  useEffect(
    () => () => {
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    },
    [],
  );

  const overrides: TechnicalSpecifications = localOverrides;
  const generalOverrides = overrides.generalOverrides ?? {};
  const itemOverrides = overrides.itemOverrides ?? {};
  const customClauses = overrides.customClauses ?? [];

  /* Auto-grow every editor textarea to fit its content after each render
     (covers typing, Reset, and project switches — not just ref mounts). */
  const panelRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const els = panelRef.current?.querySelectorAll<HTMLTextAreaElement>("textarea.techspec-edit");
    if (els) autoGrowAll(els);
  }, [localOverrides, doc]);

  const persistNow = (next: TechnicalSpecifications | null) => {
    if (onChangeTechnicalSpecifications) {
      onChangeTechnicalSpecifications(next);
      return;
    }
    try {
      window.dispatchEvent(new CustomEvent(TECHSPEC_EVENT, { detail: { next } }));
    } catch {
      /* window unavailable — overrides remain in local state for this view */
    }
  };

  const persist = (next: TechnicalSpecifications | null) => {
    setLocalOverrides(next ?? {});
    lastPropJsonRef.current = JSON.stringify(next ?? {});
    if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    persistTimerRef.current = setTimeout(() => persistNow(next), 400);
  };

  /* Flush a pending debounced persist immediately (used before printing so
     the always-mounted print host copy — a separate React root — renders
     the latest edits instead of the pre-edit text). */
  const flushPersist = () => {
    if (!persistTimerRef.current) return;
    clearTimeout(persistTimerRef.current);
    persistTimerRef.current = null;
    persistNow(localOverrides);
  };

  /* Header-menu printing (Index.tsx) dispatches TECHSPEC_FLUSH_EVENT so
     this copy's pending edits reach the parent before the print snapshot. */
  useEffect(() => {
    const h = () => flushPersist();
    window.addEventListener(TECHSPEC_FLUSH_EVENT, h);
    return () => window.removeEventListener(TECHSPEC_FLUSH_EVENT, h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localOverrides]);

  const setGeneralOverride = (id: string, text: string) => {
    const nextGeneral = { ...generalOverrides };
    if (text.trim() === "") delete nextGeneral[id];
    else nextGeneral[id] = text;
    persist({ ...overrides, generalOverrides: nextGeneral });
  };

  const setItemOverride = (key: string, field: TechSpecField, text: string) => {
    const nextItems = { ...itemOverrides };
    const current = { ...(nextItems[key] ?? {}) };
    if (text.trim() === "") delete current[field];
    else current[field] = text;
    if (Object.keys(current).length) nextItems[key] = current;
    else delete nextItems[key];
    persist({ ...overrides, itemOverrides: nextItems });
  };

  const handleReset = () => {
    if (!window.confirm(isUC ? "सबै सम्पादन हटाएर BOQ बाट पुनः तयार गर्ने?" : "Clear all edits and regenerate from the current BoQ?")) return;
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    setLocalOverrides({});
    lastPropJsonRef.current = JSON.stringify({});
    persistNow(null);
  };

  const addCustomClause = () => {
    const title = newClauseTitle.trim();
    const body = newClauseBody.trim();
    if (!title && !body) return;
    const clause = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: title || (isUC ? "विशेष स्पेसिफिकेसन" : "Special Specification"),
      body,
    };
    persist({ ...overrides, customClauses: [...customClauses, clause] });
    setNewClauseTitle("");
    setNewClauseBody("");
  };

  const updateCustomClause = (id: string, patch: Partial<{ title: string; body: string }>) => {
    persist({
      ...overrides,
      customClauses: customClauses.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const removeCustomClause = (id: string) => {
    persist({ ...overrides, customClauses: customClauses.filter((c) => c.id !== id) });
  };

  const docTitle = isUC
    ? "खण्ड ६: प्राविधिक स्पेसिफिकेसन"
    : "SECTION VI: TECHNICAL SPECIFICATIONS";
  const part1Title = isUC ? "भाग १: सामान्य स्पेसिफिकेसन तथा मापदण्डहरू" : "PART 1: GENERAL SPECIFICATIONS & STANDARDS";
  const part2Title = isUC ? "भाग २: आइटम अनुसार विशेष स्पेसिफिकेसन" : "PART 2: ITEM-WISE PARTICULAR SPECIFICATIONS";
  const municipalityName = effMunicipalityName;

  const handlePrint = () => {
    flushPersist();
    /* Defer one tick so React flushes the parent update (and the separate
       print-host root re-renders with the latest overrides) before the
       print snapshot is taken. */
    window.setTimeout(() => {
      if (onPrint) {
        onPrint();
        return;
      }
      setPrintTabClass("techspec");
      try {
        window.print();
      } catch {
        /* print dialog unavailable */
      } finally {
        setPrintTabClass(null);
      }
    }, 0);
  };

  return (
    <div ref={panelRef} className="suite-panel print-area techspec-panel" data-print-area="techspec">
      <OfficialLetterhead letterhead={letterhead} municipality={municipality} />
      {effDirectory && (
        <PrintSignatureFooter kind="estimate" directory={effDirectory} workflow={effWorkflow} signatures={effSignatures} executionMode={executionMode} />
      )}

      {/* Screen toolbar (never printed) */}
      <div className="techspec-toolbar print:hidden">
        <div className="techspec-toolbar-info">
          <BookOpen size={16} />
          <span>
            {isUC
              ? "BOQ/AoC आइटम र दर विश्लेषणबाट स्वतः तयार — सम्पादनहरू स्वतः सुरक्षित हुन्छन्।"
              : "Auto-generated from the current AoC/BoQ items and Rate Analysis — edits save automatically."}
          </span>
        </div>
        <div className="techspec-toolbar-actions">
          <button type="button" className="btn btn-outline" onClick={handleReset} title={isUC ? "BOQ बाट पुनः तयार गर्नुहोस्" : "Regenerate from the current BoQ"}>
            <RefreshCw size={14} /> {isUC ? "पुनः तयार गर्नुहोस्" : "Reset / Regenerate from BoQ"}
          </button>
          <button type="button" className="btn btn-primary" onClick={handlePrint}>
            <Printer size={14} /> {isUC ? "प्राविधिक स्पेसिफिकेसन प्रिन्ट गर्नुहोस्" : "Print Technical Specification"}
          </button>
          {onClose && (
            <button type="button" className="btn btn-outline" onClick={onClose}>
              <X size={14} /> {isUC ? "BOQ मा फर्कनुहोस्" : "Back to BoQ"}
            </button>
          )}
        </div>
      </div>

      {/* Document header */}
      <div className="techspec-doc-head">
        {municipalityName && <div className="techspec-muni">{municipalityName}</div>}
        <h2 className="techspec-title">{docTitle}</h2>
        <div className="techspec-particulars">
          <div>
            <span>{isUC ? "योजनाको नाम" : "Project Name"}</span>
            <b>{effProjectName || "—"}</b>
          </div>
          <div>
            <span>{isUC ? "योजना कोड" : "Project Code"}</span>
            <b>{effProjectCode || "—"}</b>
          </div>
          <div>
            <span>{isUC ? "वडा" : "Ward"}</span>
            <b>{effWard || "—"}</b>
          </div>
          <div>
            <span>{isUC ? "आर्थिक वर्ष" : "Fiscal Year"}</span>
            <b>{effFiscalYear || "—"}</b>
          </div>
          <div>
            <span>{isUC ? "कार्यान्वयन विधि" : "Execution Mode"}</span>
            <b>
              {isUC
                ? "उपभोक्ता समिति"
                : "Contract / Tender"}
            </b>
          </div>
        </div>
        <p className="techspec-refs">
          {isUC
            ? "सन्दर्भ मापदण्डहरू: DWRI २०८१ (संशोधन १) · DoR २०७३ (तेस्रो संशोधन २०८२) · DUDBC भवन निर्माण स्पेसिफिकेसन"
            : "Reference standards: DWRI 2081 (Rev. 1) · DoR 2073 (3rd Amendment 2082) · DUDBC Building Civil Specifications"}
        </p>
      </div>

      {/* Part 1 — General Specifications */}
      <h3 className="techspec-part-title">{part1Title}</h3>
      {doc.general.map((clause) => {
        const value = generalOverrides[clause.id] ?? clause.body;
        const modified = generalOverrides[clause.id] !== undefined;
        return (
          <section key={clause.id} className="techspec-clause">
            <h4>
              {clause.title}
              {modified && (
                <span className="techspec-modified-dot print:hidden" title={isUC ? "सम्पादन गरिएको" : "Edited"} aria-label={isUC ? "सम्पादन गरिएको" : "Edited"} />
              )}
            </h4>
            <textarea
              className="techspec-edit print:hidden"
              value={value}
              rows={4}
              spellCheck={false}
              aria-label={clause.title}
              onChange={(e) => setGeneralOverride(clause.id, e.target.value)}
            />
            <p className="techspec-print-text hidden print:block">{value}</p>
          </section>
        );
      })}

      {/* Custom Special Specification clauses */}
      {customClauses.map((clause, i) => (
        <section key={clause.id} className="techspec-clause techspec-custom-clause">
          <div className="techspec-custom-head print:hidden">
            <span className="techspec-custom-badge">
              {isUC ? `विशेष स्पेसिफिकेसन ${i + 1}` : `Special Specification ${i + 1}`}
            </span>
            <button
              type="button"
              className="icon-btn delete"
              onClick={() => removeCustomClause(clause.id)}
              title={isUC ? "यो खण्ड हटाउनुहोस्" : "Remove this clause"}
              aria-label={isUC ? "खण्ड हटाउनुहोस्" : "Remove clause"}
            >
              <Trash2 size={14} />
            </button>
          </div>
          <input
            className="techspec-edit techspec-custom-title print:hidden"
            value={clause.title}
            placeholder={isUC ? "खण्डको शीर्षक" : "Clause title"}
            aria-label={isUC ? "विशेष खण्डको शीर्षक" : "Special clause title"}
            onChange={(e) => updateCustomClause(clause.id, { title: e.target.value })}
          />
          <h4 className="hidden print:block">{clause.title}</h4>
          <textarea
            className="techspec-edit print:hidden"
            value={clause.body}
            rows={3}
            spellCheck={false}
            placeholder={isUC ? "विशेष स्पेसिफिकेसनको विवरण लेख्नुहोस्…" : "Write the special specification clause…"}
            aria-label={isUC ? "विशेष खण्डको विवरण" : "Special clause body"}
            onChange={(e) => updateCustomClause(clause.id, { body: e.target.value })}
          />
          <p className="techspec-print-text hidden print:block">{clause.body}</p>
        </section>
      ))}

      {/* Add custom clause (screen only) */}
      <div className="techspec-add-clause print:hidden">
        <h4>{isUC ? "विशेष स्पेसिफिकेसन खण्ड थप्नुहोस्" : "Add Special Specification Clause"}</h4>
        <input
          className="techspec-edit"
          value={newClauseTitle}
          placeholder={isUC ? "शीर्षक (जस्तै: साइट विशेष अवस्था)" : "Title (e.g. Site-specific condition)"}
          aria-label={isUC ? "नयाँ खण्डको शीर्षक" : "New clause title"}
          onChange={(e) => setNewClauseTitle(e.target.value)}
        />
        <textarea
          className="techspec-edit"
          value={newClauseBody}
          rows={3}
          spellCheck={false}
          placeholder={isUC ? "खण्डको विवरण लेख्नुहोस्…" : "Write the clause…"}
          aria-label={isUC ? "नयाँ खण्डको विवरण" : "New clause body"}
          onChange={(e) => setNewClauseBody(e.target.value)}
        />
        <button type="button" className="btn btn-outline" onClick={addCustomClause} disabled={!newClauseTitle.trim() && !newClauseBody.trim()}>
          <Plus size={14} /> {isUC ? "खण्ड थप्नुहोस्" : "Add Clause"}
        </button>
      </div>

      {/* Part 2 — Item-wise Particular Specifications */}
      <h3 className="techspec-part-title">{part2Title}</h3>
      {!doc.items.length && (
        <p className="techspec-empty">
          {isUC
            ? "BOQ आइटमहरू छैनन् — पहिले नापी खाता (मोड्युल ३) मा आइटमहरू थप्नुहोस्।"
            : "No BOQ items yet — add items in the Quantity Estimate (Module 3) first."}
        </p>
      )}
      {doc.items.map((block) => {
        const ov = itemOverrides[block.key] ?? {};
        const itemLabel = isUC ? `आइटम ${block.index}` : `Item ${block.index}`;
        return (
          <section key={block.key || block.index} className="techspec-item">
            <h4 className="techspec-item-title">
              {itemLabel}: {block.title}
              {block.unit ? <span className="techspec-item-unit"> ({block.unit})</span> : null}
            </h4>
            {FIELDS.map((field) => {
              const value = ov[field] ?? block.fields[field];
              const modified = ov[field] !== undefined;
              const label = isUC ? FIELD_LABELS_NE[field] : FIELD_LABELS_EN[field];
              return (
                <div key={field} className="techspec-field">
                  <span className="techspec-field-label">
                    {label}:
                    {modified && (
                      <span className="techspec-modified-dot print:hidden" title={isUC ? "सम्पादन गरिएको" : "Edited"} aria-label={isUC ? "सम्पादन गरिएको" : "Edited"} />
                    )}
                  </span>
                  <textarea
                    className="techspec-edit print:hidden"
                    value={value}
                    rows={field === "materials" ? 5 : 3}
                    spellCheck={false}
                    aria-label={`${itemLabel} — ${label}`}
                    onChange={(e) => setItemOverride(block.key, field, e.target.value)}
                  />
                  <p className="techspec-print-text hidden print:block">{value}</p>
                </div>
              );
            })}
          </section>
        );
      })}

      {/* Signature block */}
      {effDirectory && (
        <EstimateSignatureBlock directory={effDirectory} workflow={effWorkflow} signatures={effSignatures} executionMode={executionMode} />
      )}
    </div>
  );
}
