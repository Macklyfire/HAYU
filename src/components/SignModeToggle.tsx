import { FileSignature, PenLine } from "lucide-react";
import { useExecutionMode } from "@/context/ExecutionModeContext";

/* =====================================================================
   Sign Mode — "Auto E-Sign" vs "Manual Sign"
   ---------------------------------------------------------------------
   Pure print-job UI state (never persisted to workspace_state or
   master_settings). The selected mode is stamped on <body> as
   `data-sign-mode` by Index.tsx:
    - auto   → each completed workflow stage renders the signatory's
               transparent signature_url image centered above their
               signature line on every A4 report.
    - manual → the space above every signature line stays blank for a
               physical wet-ink signature (also the fallback whenever a
               stage is still Pending… or has no uploaded signature).
   ===================================================================== */

export type SignMode = "auto" | "manual";

export const SIGN_MODE_STORAGE_KEY = "golanjor-sign-mode";

export const normalizeSignMode = (v: unknown): SignMode =>
  v === "manual" ? "manual" : "auto";

export const readStoredSignMode = (): SignMode => {
  try {
    return normalizeSignMode(localStorage.getItem(SIGN_MODE_STORAGE_KEY));
  } catch {
    return "auto";
  }
};

export const storeSignMode = (mode: SignMode): void => {
  try {
    localStorage.setItem(SIGN_MODE_STORAGE_KEY, mode);
  } catch {
    /* storage unavailable — mode still applies to the current print job */
  }
};

type Props = {
  value: SignMode;
  onChange: (mode: SignMode) => void;
  /** Execution mode drives the strict print-language rule for labels:
   *  user_committee = pure Nepali, contract = pure English. */
  executionMode?: "user_committee" | "contract";
  id?: string;
};

/**
 * Compact segmented toggle `[Auto E-Sign] | [Manual Sign]` for the Top
 * Header / Print Bar. Always `print:hidden` — the control never prints.
 */
export default function SignModeToggle({ value, onChange, executionMode, id }: Props) {
  /* Execution mode from the provider (Index.tsx wraps the workspace);
     the `executionMode` prop is kept only for backward compatibility. */
  const { isUserCommittee: isUC } = useExecutionMode();
  const autoLabel = isUC ? "अटो ई-साइन" : "Auto E-Sign";
  const manualLabel = isUC ? "म्यानुअल सही" : "Manual Sign";
  const autoTitle = isUC
    ? "सम्पन्न चरणहरूका हस्ताक्षरकर्ताहरूको अपलोड गरिएको हस्ताक्षर प्रिन्टमा देखाउनुहोस्"
    : "Print each completed stage's uploaded signature above its signature line";
  const manualTitle = isUC
    ? "हस्ताक्षर गर्ने ठाउँ खाली राख्नुहोस् — भौतिक मसीले सही गर्नुहोस्"
    : "Leave the signing space blank for a physical wet-ink signature";

  return (
    <div
      className="sign-mode-toggle print:hidden"
      id={id}
      role="radiogroup"
      aria-label={isUC ? "हस्ताक्षर मोड" : "Sign Mode"}
      title={isUC ? "हस्ताक्षर मोड: अटो ई-साइन वा म्यानुअल सही" : "Sign mode: Auto E-Sign or Manual Sign"}
    >
      <span className="sign-mode-prefix">{isUC ? "सही मोड:" : "Sign Mode:"}</span>
      <button
        type="button"
        role="radio"
        aria-checked={value === "auto"}
        className={`sign-mode-seg ${value === "auto" ? "is-active" : ""}`}
        onClick={() => onChange("auto")}
        title={autoTitle}
      >
        <FileSignature size={13} /> {autoLabel}
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={value === "manual"}
        className={`sign-mode-seg ${value === "manual" ? "is-active" : ""}`}
        onClick={() => onChange("manual")}
        title={manualTitle}
      >
        <PenLine size={13} /> {manualLabel}
      </button>
    </div>
  );
}
