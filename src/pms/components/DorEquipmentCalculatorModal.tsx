import { X } from "lucide-react";
import DorEquipmentCalculator from "@/pms/components/DorEquipmentCalculator";
import type { DistrictEquipmentInputs, DorEquipmentNorm } from "@/pms/data/dorEquipment";
import type { Language } from "@/pms/lib/translations";
import type { Precision } from "@/pms/lib/format";

export interface DorEquipmentCalculatorModalProps {
  open: boolean;
  onClose: () => void;
  /** Interface language — pure Nepali for user_committee, pure English for contract. */
  language?: Language;
  precision?: Precision;
  /** True only for engineer_admin — gates saving defaults + applying to Master Rates. */
  canEdit?: boolean;
  /** Saved district defaults (master_settings.rates.dor_equipment_inputs). */
  savedInputs?: DistrictEquipmentInputs;
  /** Engineer (Admin) only: persist district inputs without overwriting existing rates. */
  onSaveInputs?: (inputs: DistrictEquipmentInputs) => void;
  /** Engineer (Admin) only: apply calculated hourly rates into Master Rates. */
  onApplyToMasterRates?: (rates: Record<string, number>) => void;
  /** Append one equipment row (with its calculated hourly rate) to the current Rate Analysis item. */
  onApplyToRateAnalysis?: (norm: DorEquipmentNorm, totalHourlyRate: number) => void;
}

/**
 * Modal wrapper around the DoR 48 Plant & Machinery Hourly Rate
 * Calculator. Uses the official DoR formulas implemented in
 * `src/data/dorEquipment.ts`:
 *   Fuel Cost = Fuel Demand × Rate / 1.13
 *   Crew/hr   = 30 × Daily Rate / (8 × 26)
 * District inputs (diesel, heating oil, electricity, crew daily rates)
 * are saved by engineer_admin into
 * `master_settings.rates.dor_equipment_inputs` via `onSaveInputs` —
 * existing master rates are never overwritten by saving inputs.
 */
export default function DorEquipmentCalculatorModal({
  open,
  onClose,
  language = "en",
  precision = 2,
  canEdit = false,
  savedInputs,
  onSaveInputs,
  onApplyToMasterRates,
  onApplyToRateAnalysis,
}: DorEquipmentCalculatorModalProps) {
  if (!open) return null;
  const ne = language === "ne";
  return (
    <div
      className="modal-backdrop print:hidden"
      style={{ zIndex: 90 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={
        ne
          ? "सडक विभाग प्लान्ट तथा मेसिनरी घण्टा दर क्याल्कुलेटर"
          : "DoR Plant & Machinery Hourly Rate Calculator"
      }
    >
      <div
        className="modal"
        style={{ width: "min(1280px,96vw)", maxHeight: "94vh", overflowY: "auto", padding: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label={ne ? "बन्द गर्नुहोस्" : "Close"}
          title={ne ? "बन्द गर्नुहोस्" : "Close"}
          style={{ position: "absolute", top: 10, right: 10, zIndex: 5, background: "var(--ec-panel-2)", color: "var(--ec-text)", border: "1px solid var(--ec-border)" }}
        >
          <X size={18} />
        </button>
        <DorEquipmentCalculator
          language={language}
          precision={precision}
          canEdit={canEdit}
          savedInputs={savedInputs}
          onSaveInputs={onSaveInputs}
          onApplyToMasterRates={onApplyToMasterRates}
          onApplyToRateAnalysis={onApplyToRateAnalysis}
          onBack={onClose}
        />
      </div>
    </div>
  );
}
