import { useEffect } from "react";
import { createPortal } from "react-dom";
import { BookOpen, X, Printer, Ruler, ShieldCheck, FileText } from "lucide-react";
import { specForItemDesc, type WorkSpec } from "@/pms/lib/specs";
import { normSpecCitation } from "@/pms/data/norms";
import { useBodyScrollLock } from "@/pms/lib/bodyScrollLock";

export type SpecItemRef = {
  desc: string;
  unit?: string;
  /** Norm reference prefix (e.g. "Norms 20.2(C)") when available. */
  ref?: string;
};

type DrawerProps = {
  item: SpecItemRef | null;
  /** user_committee mode → pure Nepali; contract mode → pure English. */
  isUC: boolean;
  onClose: () => void;
};

/** Small "Spec / नापी नियम" pill button shown on every BOQ/estimate/rate row. */
export function SpecButton({
  isUC,
  onClick,
  title,
}: {
  isUC: boolean;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      className="spec-btn print:hidden"
      title={title ?? (isUC ? "प्राविधिक विवरण र नापी नियम हेर्नुहोस्" : "View technical specification & measurement rule")}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <BookOpen size={12} />
      {isUC ? "नापी नियम" : "Spec"}
    </button>
  );
}

/** Print only the drawer content (body-class scoped print CSS in GovWorkflow.css). */
const printDrawerOnly = () => {
  document.body.classList.add("printing-spec-drawer");
  const cleanup = () => document.body.classList.remove("printing-spec-drawer");
  window.addEventListener("afterprint", cleanup, { once: true });
  try {
    window.print();
  } catch {
    /* print dialog unavailable */
  }
  window.setTimeout(cleanup, 1500);
};

/**
 * Slide-over drawer showing the DUDBC/DOR technical specification for an
 * item: reference code & section, official measurement rule (नापी नियम)
 * and quality-control / material standards. Pure per execution mode.
 */
export default function SpecDrawer({ item, isUC, onClose }: DrawerProps) {
  /* Freeze-overlay body lock: locked while the drawer is open, released
     on close/Escape/unmount via the hook cleanup. */
  useBodyScrollLock(!!item);
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        /* Flipping `item` to null releases the lock via the hook
           cleanup — no manual setBodyOverflow(false) (it would
           double-decrement the counter for nested overlays). */
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  if (!item) return null;
  const spec: WorkSpec = specForItemDesc(item.desc);
  const measure = isUC ? spec.measureNe : spec.measureEn;
  const qc = isUC ? spec.qcNe : spec.qcEn;
  /* Exact bracket citation — `[Norms: <code>, Spec: <clause>]` (contract) /
     `[नर्म्स: <code>, स्पेसिफिकेसन: <clause>]` (user committee). */
  const bracket = normSpecCitation(item, isUC ? "ne" : "en");

  const drawer = (
    <div className="spec-drawer-portal" role="dialog" aria-modal="true" aria-label={isUC ? "प्राविधिक विवरण" : "Technical Specification"}>
      <div className="spec-drawer-backdrop" onClick={onClose} />
      <aside className="spec-drawer">
        <div className="spec-drawer-head">
          <div>
            <span className="spec-drawer-eyebrow">
              <BookOpen size={13} /> {isUC ? "प्राविधिक विवरण र नापी नियम" : "Technical Specification & Measurement Rule"}
            </span>
            <h3>{item.desc}</h3>
            <div className="spec-drawer-chips">
              {item.ref && <span className="spec-chip spec-chip-ref">{item.ref}</span>}
              {item.unit && <span className="spec-chip">{isUC ? "एकाइ" : "Unit"}: {item.unit}</span>}
              <span className="spec-chip spec-chip-cat">{isUC ? spec.titleNe : spec.titleEn}</span>
            </div>
          </div>
          <button type="button" className="icon-btn spec-drawer-close print:hidden" onClick={onClose} aria-label={isUC ? "बन्द गर्नुहोस्" : "Close"}>
            <X size={17} />
          </button>
        </div>

        <div className="spec-drawer-body">
          <section className="spec-section">
            <h4>
              <FileText size={14} /> {isUC ? "सन्दर्भ कोड र खण्ड" : "Reference Code & Section"}
            </h4>
            <p className="spec-refcode">
              {spec.refCode}
              {bracket ? (
                <>
                  <br />
                  <span className="spec-citation">{bracket}</span>
                </>
              ) : null}
            </p>
          </section>

          <section className="spec-section">
            <h4>
              <Ruler size={14} /> {isUC ? "आधिकारिक नापी नियम" : "Official Measurement Rule"}
            </h4>
            <p>{measure}</p>
          </section>

          <section className="spec-section">
            <h4>
              <ShieldCheck size={14} /> {isUC ? "गुणस्तर नियन्त्रण र सामग्री मापदण्ड" : "Quality Control & Material Standards"}
            </h4>
            <ul>
              {qc.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        </div>

        <div className="spec-drawer-foot print:hidden">
          <button type="button" className="btn btn-outline" onClick={printDrawerOnly}>
            <Printer size={14} /> {isUC ? "विवरण प्रिन्ट गर्नुहोस्" : "Print Specification"}
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {isUC ? "बन्द गर्नुहोस्" : "Close"}
          </button>
        </div>
      </aside>
    </div>
  );

  return createPortal(drawer, document.body);
}
