import { FileText, Layers } from "lucide-react";
import { useExecutionMode } from "@/context/ExecutionModeContext";

/* =====================================================================
   Print Header Mode — "With Municipal Letterhead" vs "Pre-Printed Pad"
   ---------------------------------------------------------------------
   Pure print-job UI state (never persisted to workspace_state or
   master_settings). The selected mode is stamped on <body> as
   `data-print-header-mode` by Index.tsx; @media print CSS in
   PrintSignatureFooter.css then either renders the full official
   municipality letterhead (with_letterhead, default) or hides the
   digital letterhead and reserves an empty 38mm top spacer
   (blank_pad) so text starts cleanly below the physical pre-printed
   letterhead on official stationery — no overlap. The repeating
   per-page signature footer is untouched in BOTH modes.
   ===================================================================== */

export type PrintHeaderMode = "with_letterhead" | "blank_pad";

export const PRINT_HEADER_MODE_STORAGE_KEY = "golanjor-print-header-mode";

export const normalizePrintHeaderMode = (v: unknown): PrintHeaderMode =>
  v === "blank_pad" ? "blank_pad" : "with_letterhead";

export const readStoredPrintHeaderMode = (): PrintHeaderMode => {
  try {
    return normalizePrintHeaderMode(localStorage.getItem(PRINT_HEADER_MODE_STORAGE_KEY));
  } catch {
    return "with_letterhead";
  }
};

export const storePrintHeaderMode = (mode: PrintHeaderMode): void => {
  try {
    localStorage.setItem(PRINT_HEADER_MODE_STORAGE_KEY, mode);
  } catch {
    /* storage unavailable — mode still applies to the current print job */
  }
};

type Props = {
  value: PrintHeaderMode;
  onChange: (mode: PrintHeaderMode) => void;
  /** Execution mode drives the strict print-language rule for labels:
   *  user_committee = pure Nepali, contract = pure English. */
  executionMode?: "user_committee" | "contract";
  /** "compact" = top header bar segmented toggle.
   *  "modal" = larger labelled block inside the bundle print modal. */
  variant?: "compact" | "modal";
  id?: string;
};

/**
 * Compact segmented toggle `[With Letterhead] | [Blank Pad]`.
 * Always `print:hidden` — the control itself never prints.
 */
export default function PrintHeaderModeToggle({
  value,
  onChange,
  executionMode,
  variant = "compact",
  id,
}: Props) {
  /* Execution mode from the provider (Index.tsx wraps the workspace);
     the `executionMode` prop is kept only for backward compatibility. */
  const { isUserCommittee: isUC } = useExecutionMode();
  const withLabel = isUC ? "लेटरप्याडसहित" : "With Letterhead";
  const blankLabel = isUC ? "ब्ल्याङ्क प्याड" : "Blank Pad";
  const withTitle = isUC
    ? "सादा A4 कागजमा प्रणालीद्वारा निर्मित आधिकारिक नगरपालिका लेटरप्याडसहित प्रिन्ट गर्नुहोस्"
    : "Print on plain A4 paper with the system-generated municipality letterhead";
  const blankTitle = isUC
    ? "पहिले नै छापिएको आधिकारिक लेटरप्याड प्याडमा प्रिन्ट गर्नुहोस् — डिजिटल लेटरप्याड लुकाइन्छ, माथि ३८mm खाली ठाउँ रहन्छ"
    : "Print onto pre-printed official letterhead stationery — the digital letterhead is hidden and a 38mm blank top margin is reserved";

  if (variant === "modal") {
    return (
      <div className="print-header-mode-modal print:hidden" id={id}>
        <div className="print-header-mode-modal-head">
          <span className="print-header-mode-modal-title">
            {isUC ? "प्रिन्ट हेडर मोड" : "Print Header Mode"}
          </span>
          <span className="print-header-mode-modal-hint">
            {isUC
              ? "कागज अनुसार छान्नुहोस् — हस्ताक्षर ब्लक दुवै मोडमा रहन्छ।"
              : "Choose for your paper — the signature block prints in both modes."}
          </span>
        </div>
        <div className="print-header-mode-segmented" role="radiogroup" aria-label={isUC ? "प्रिन्ट हेडर मोड" : "Print Header Mode"}>
          <button
            type="button"
            role="radio"
            aria-checked={value === "with_letterhead"}
            className={`print-header-mode-btn ${value === "with_letterhead" ? "is-active" : ""}`}
            onClick={() => onChange("with_letterhead")}
            title={withTitle}
          >
            <FileText size={15} />
            <span>
              <b>{isUC ? "लेटरप्याडसहित" : "With Letterhead"}</b>
              <small>
                {isUC
                  ? "सादा A4 · प्रणालीको लेटरप्याड"
                  : "Plain A4 · system letterhead"}
              </small>
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={value === "blank_pad"}
            className={`print-header-mode-btn ${value === "blank_pad" ? "is-active" : ""}`}
            onClick={() => onChange("blank_pad")}
            title={blankTitle}
          >
            <Layers size={15} />
            <span>
              <b>{isUC ? "पहिले छापिएको प्याड" : "Pre-Printed Pad"}</b>
              <small>
                {isUC
                  ? "ब्ल्याङ्क हेडर · ३८mm खाली ठाउँ"
                  : "Blank Header · 38mm top margin"}
              </small>
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="print-header-mode-toggle print:hidden"
      id={id}
      role="radiogroup"
      aria-label={isUC ? "प्रिन्ट हेडर मोड" : "Print Header Mode"}
      title={isUC ? "प्रिन्ट हेडर: लेटरप्याडसहित वा ब्ल्याङ्क प्याड" : "Print header: with letterhead or blank pad"}
    >
      <button
        type="button"
        role="radio"
        aria-checked={value === "with_letterhead"}
        className={`print-header-mode-seg ${value === "with_letterhead" ? "is-active" : ""}`}
        onClick={() => onChange("with_letterhead")}
        title={withTitle}
      >
        <FileText size={13} /> {withLabel}
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={value === "blank_pad"}
        className={`print-header-mode-seg ${value === "blank_pad" ? "is-active" : ""}`}
        onClick={() => onChange("blank_pad")}
        title={blankTitle}
      >
        <Layers size={13} /> {blankLabel}
      </button>
    </div>
  );
}
