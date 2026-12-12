/* ------------------------------------------------------------------ */
/* Strict execution-mode print language (Tender = Pure English,       */
/* User Committee = Pure Nepali)                                       */
/*                                                                     */
/* Single source of truth for every PRINTED heading, table header,    */
/* financial-summary row and signature label. Screen UI keeps its own */
/* bilingual labels; only print output is forced pure by mode:        */
/*  - contract (Tender): ALL printed labels in Pure English — except   */
/*    the official bilingual municipality letterhead (if configured).  */
/*  - user_committee (उपभोक्ता समिति): ALL printed labels in Pure      */
/*    Nepali, including signature labels.                              */
/*                                                                     */
/* This module is presentation-only: it never touches workspace_state, */
/* master_settings, tax/overhead rules or RBAC/RLS.                    */
/* ------------------------------------------------------------------ */

import type { ExecutionMode } from "@/lib/estimate";

export type PrintMode = ExecutionMode;

/** True when the project executes through a User Committee (pure Nepali prints). */
export const isUserCommitteeMode = (mode: ExecutionMode | undefined | null): boolean =>
  mode === "user_committee";

/** Resolve the effective print mode (defaults to contract/Tender). */
export const printModeOf = (mode: ExecutionMode | undefined | null): PrintMode =>
  mode === "user_committee" ? "user_committee" : "contract";

/**
 * Pick the printed label for a mode: `pick(ne, en)` returns the Nepali
 * string for user_committee and the English string for contract.
 */
export const pickPrintLabel = (
  mode: ExecutionMode | undefined | null,
  ne: string,
  en: string,
): string => (isUserCommitteeMode(mode) ? ne : en);

/** Currency prefix for printed amounts: रु. (UC) / NRs. (Tender). */
export const printCurrency = (mode: ExecutionMode | undefined | null): string =>
  isUserCommitteeMode(mode) ? "रु." : "NRs.";

/* ------------------------------------------------------------------ */
/* Signature labels (printed at the bottom of EVERY A4 page)           */
/* ------------------------------------------------------------------ */

export type SignatureKind = "estimate" | "ipc" | "completion";

export type SignatureColumnLabel = {
  /** Stable column key. */
  key: "contractor" | "prepared" | "checked" | "reviewed" | "approved";
  /** Printed role label (pure by mode). */
  label: string;
  /** Printed designation hint shown under the signature line (pure by mode). */
  designationHint: string;
};

/**
 * Document-specific signature columns:
 *  - estimate (Estimate / AoC / BoQ / Measurement / Rate Analysis /
 *    Technical Specification): Prepared (Sub-Engineer) · Checked
 *    (Engineer) · Approved (CAO)
 *  - ipc (Running Bill / Payment Certificate): Contractor (blank) ·
 *    Prepared (Sub-Engineer) · Checked (Engineer) · Reviewed (Engineer) ·
 *    Approved (CAO) — the required 4-column block collapses the two
 *    Engineer columns into "Reviewed by (Engineer)" per spec; see
 *    `signatureColumnsFor` below for the exact spec mapping.
 *  - completion (Work Completion Certificate): Checked (Sub-Engineer) ·
 *    Reviewed (Engineer) · Approved (CAO) + Office Stamp (NO contractor).
 */
export const signatureColumnsFor = (
  kind: SignatureKind,
  mode: ExecutionMode | undefined | null,
): SignatureColumnLabel[] => {
  const uc = isUserCommitteeMode(mode);
  if (kind === "ipc") {
    return uc
      ? [
          { key: "contractor", label: "निर्माण व्यवसायीको सही", designationHint: "निर्माण व्यवसायीको सही र छाप" },
          { key: "prepared", label: "तयार गर्ने (सब-इन्जिनियर)", designationHint: "सब-इन्जिनियर" },
          { key: "checked", label: "जाँच गर्ने (इन्जिनियर)", designationHint: "इन्जिनियर" },
          { key: "approved", label: "स्वीकृत गर्ने (प्रमुख प्रशासकीय अधिकृत)", designationHint: "प्रमुख प्रशासकीय अधिकृत" },
        ]
      : [
          { key: "contractor", label: "Contractor Signature", designationHint: "Contractor Signature & Stamp" },
          { key: "prepared", label: "Prepared by (Sub-Engineer)", designationHint: "Sub-Engineer" },
          { key: "checked", label: "Checked by (Engineer)", designationHint: "Engineer" },
          { key: "approved", label: "Approved by (CAO)", designationHint: "Chief Administrative Officer" },
        ];
  }
  if (kind === "completion") {
    return uc
      ? [
          { key: "checked", label: "जाँच गर्ने (सब-इन्जिनियर)", designationHint: "सब-इन्जिनियर" },
          { key: "reviewed", label: "पुनरावलोकन गर्ने (इन्जिनियर)", designationHint: "इन्जिनियर" },
          { key: "approved", label: "स्वीकृत गर्ने (प्रमुख प्रशासकीय अधिकृत)", designationHint: "प्रमुख प्रशासकीय अधिकृत" },
        ]
      : [
          { key: "checked", label: "Checked by (Sub-Engineer)", designationHint: "Sub-Engineer" },
          { key: "reviewed", label: "Reviewed by (Engineer)", designationHint: "Engineer" },
          { key: "approved", label: "Approved by (CAO)", designationHint: "Chief Administrative Officer" },
        ];
  }
  /* estimate */
  return uc
    ? [
        { key: "prepared", label: "तयार गर्ने (सब-इन्जिनियर)", designationHint: "सब-इन्जिनियर" },
        { key: "checked", label: "जाँच गर्ने (इन्जिनियर)", designationHint: "इन्जिनियर" },
        { key: "approved", label: "स्वीकृत गर्ने (प्रमुख प्रशासकीय अधिकृत)", designationHint: "प्रमुख प्रशासकीय अधिकृत" },
      ]
    : [
        { key: "prepared", label: "Prepared by (Sub-Engineer)", designationHint: "Sub-Engineer" },
        { key: "checked", label: "Checked by (Engineer)", designationHint: "Engineer" },
        { key: "approved", label: "Approved by (CAO)", designationHint: "Chief Administrative Officer" },
      ];
};

/** Office-stamp caption for the Work Completion Certificate (pure by mode). */
export const officeStampLabel = (mode: ExecutionMode | undefined | null): { title: string; sub: string } =>
  isUserCommitteeMode(mode)
    ? { title: "कार्यालयको छाप", sub: "" }
    : { title: "Office Stamp", sub: "" };

/** "Date:" prefix for signature dates (pure by mode). */
export const printDateLabel = (mode: ExecutionMode | undefined | null): string =>
  isUserCommitteeMode(mode) ? "मिति" : "Date";

/* ------------------------------------------------------------------ */
/* Common printed headings / financial rows (pure by mode)             */
/* ------------------------------------------------------------------ */

export const PRINT_LABELS = {
  projectName: { ne: "योजनाको नाम", en: "Project Name" },
  projectCode: { ne: "योजना कोड", en: "Project Code" },
  wardNo: { ne: "वडा नं.", en: "Ward No." },
  fiscalYear: { ne: "आर्थिक वर्ष", en: "Fiscal Year" },
  executionMode: { ne: "कार्यान्वयन विधि", en: "Execution Mode" },
  allocatedBudget: { ne: "विनियोजित बजेट", en: "Allocated Budget" },
  directCost: { ne: "प्रत्यक्ष लागत अनुमान", en: "Direct Estimate Cost" },
  totalCost: { ne: "कुल लागत अनुमान", en: "Total Estimated Cost" },
  amountInWords: { ne: "शब्दमा रकम", en: "Amount in Words" },
  sn: { ne: "क्र.सं.", en: "S.N." },
  description: { ne: "विवरण", en: "Description" },
  unit: { ne: "एकाइ", en: "Unit" },
  quantity: { ne: "परिमाण", en: "Quantity" },
  rate: { ne: "दर (रु.)", en: "Rate (NRs.)" },
  amount: { ne: "रकम (रु.)", en: "Amount (NRs.)" },
  total: { ne: "जम्मा", en: "Total" },
  remarks: { ne: "कैफियत", en: "Remarks" },
  contractor: { ne: "निर्माण व्यवसायी", en: "Contractor" },
  agreementNo: { ne: "सम्झौता नं.", en: "Agreement No." },
  agreementDate: { ne: "सम्झौता मिति", en: "Agreement Date" },
  workOrderNo: { ne: "कार्य आदेश नं.", en: "Work Order No." },
  completionDate: { ne: "सम्पन्न मिति", en: "Completion Date" },
} as const;

export type PrintLabelKey = keyof typeof PRINT_LABELS;

/** Printed label for a common key, pure by execution mode. */
export const printLabel = (mode: ExecutionMode | undefined | null, key: PrintLabelKey): string =>
  pickPrintLabel(mode, PRINT_LABELS[key].ne, PRINT_LABELS[key].en);
