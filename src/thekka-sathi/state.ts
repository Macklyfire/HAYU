import { blankPartner, type PartnerEqc } from "./types";
import type { VaultDoc } from "./docStore";

export type LetterheadMode = "letterhead" | "blank";
export type StampPrintMode = "with-sign-stamp" | "without-sign-stamp";
export type ProcurementTier = "tierA-sealed" | "tierB-1s1e" | "tierC-1s2e";
export type TabId = "letterhead" | "forms" | "evaluation" | "egp-checklist" | "checklist";
export type BiddingMode = "single" | "jv";

export interface ContractorData {
  firmNameEn: string; firmNameNp: string; address: string;
  proprietorName: string; proprietorDesignation: string;
  phone: string; email: string; panVatNo: string; registrationNo: string;
  employerName: string; contractId: string; projectName: string; estimatedCost: string;
  yearOfConstitution: string; employerSsfNo: string;
  signatureDoc: VaultDoc | null; stampDoc: VaultDoc | null; logoDoc: VaultDoc | null; letterpadDoc: VaultDoc | null;
  letterheadHeader: string; letterheadFooter: string;
  /** @deprecated Use signatureDoc via resolveDocUrl() for printing. */
  signatureDataUrl?: string | null;
  /** @deprecated Use stampDoc via resolveDocUrl() for printing. */
  stampDataUrl?: string | null;
}
export interface BidFormData {
  quotedBidAmount: string; bidValidityDays: string;
  bidSecurityAmount: string; bidSecurityValidityDays: string; performanceSecurityAmount: string;
  /** Quick-start tender core fields */
  contractName?: string; ifbNo?: string; employerName?: string;
  /** Toggle: when true, omit EXP-1, EXP-2(a), EXP-2(b) from print bundle (NCB 1S1E ≤ 20M) */
  experienceRequired?: boolean;
}
export interface BankGuaranteeData { bankName: string; guaranteeNo: string; amount: string; validityDate: string; }
export interface DeclarationData { runningContracts: string; declarationDate: string; declarationPlace: string; fiscalYear: string; }
export interface SiteData { methodStatement: string; mobilizationSchedule: string; }
export interface PersonnelRow { role: string; name: string; qualification: string; experience: string; }
export interface EquipmentRow { item: string; description: string; capacity: string; quantity: string; }
export interface BoqRow { no: string; desc: string; unit: string; qty: string; rate: string; }
export interface CommissionRow { lot: string; commissionPct: string; commissionAmount: string; }
export interface EgpChecklistData {
  biddingMode: BiddingMode;
  domesticBidder: boolean;
  priceAdjustmentApplicable: boolean;
  techAdditionalApplicable: boolean;
  priceAdditionalApplicable: boolean;
  techAdditionalNote: string;
  priceAdditionalNote: string;
  businessLicenseRenewalFY: string;
  taxClearanceFY: string;
  techLetterReady: boolean;
  bidSecurityReady: boolean;
  firmRegReady: boolean;
  vatPanReady: boolean;
  businessLicenseReady: boolean;
  taxClearanceReady: boolean;
  poaReady: boolean;
  jvAgreementReady: boolean;
  qualificationDocsReady: boolean;
  techAdditionalReady: boolean;
  priceLetterReady: boolean;
  boqReady: false;
  priceAdjustmentReady: false;
  priceAdditionalReady: false;
  jvPartnerDocs: Record<string, boolean>;
  authorizedRepName: string;
  authorizedRepDesignation: string;
  poaPlace: string;
  poaDate: string;
  jvAgreementDate: string;
  jvAgreementPlace: string;
}

export const STORAGE_KEY_V3 = "thekka_sathi_data_v3_section34";
export const STORAGE_KEY_V2 = "thekka_sathi_data_v2_ppmo_sep2026";

export const TIER_LABELS: Record<ProcurementTier, string> = {
  "tierA-sealed": "Tier A — Sealed Quotation (Up to NRs. 2 Million)",
  "tierB-1s1e": "Tier B — NCB 1S1E (Up to NRs. 20 Million — Single Envelope)",
  "tierC-1s2e": "Tier C — NCB 1S2E (Above NRs. 20 Million — Two Envelope)",
};

/** Screen-only UI labels (PPMO SBD Revised Dec 2026). Printable Section IV
 *  forms keep the Official English TIER_LABELS above. Default: NCB 1S1E
 *  (रु. २ करोडसम्म — अनुभव नचाहिने / Without Qualification Requirement). */
export const TIER_UI_LABELS: Record<ProcurementTier, { short: string; np: string; en: string }> = {
  "tierA-sealed": {
    short: "SQ <= 2M",
    np: "SQ <= 2M — सीलबन्द दरभाउपत्र (रु. २० लाखसम्म)",
    en: "SQ <= 2M — Sealed Quotation (up to NRs. 2 Million)",
  },
  "tierB-1s1e": {
    short: "NCB 1S1E <= 20M",
    np: "NCB 1S1E (रु. २ करोडसम्म — अनुभव नचाहिने / Without Qualification Requirement)",
    en: "NCB 1S1E (up to NRs. 20M — Without Qualification Requirement)",
  },
  "tierC-1s2e": {
    short: "NCB 1S2E > 20M",
    np: "NCB 1S2E > 20M (रु. २ करोडभन्दा माथि — दुई खाम)",
    en: "NCB 1S2E > 20M (Above NRs. 20 Million — Two Envelope)",
  },
};

export const TIER_DEFAULTS: Record<ProcurementTier, { bidValidity: string; securityValidity: string }> = {
  "tierA-sealed": { bidValidity: "45", securityValidity: "75" },
  "tierB-1s1e": { bidValidity: "90", securityValidity: "120" },
  "tierC-1s2e": { bidValidity: "90", securityValidity: "120" },
};

export const DEFAULT_CONTRACTOR: ContractorData = {
  firmNameEn: "", firmNameNp: "", address: "", proprietorName: "", proprietorDesignation: "",
  phone: "", email: "", panVatNo: "", registrationNo: "", employerName: "", contractId: "",
  projectName: "", estimatedCost: "", yearOfConstitution: "", employerSsfNo: "",
  signatureDoc: null, stampDoc: null, logoDoc: null, letterpadDoc: null,
  letterheadHeader: "", letterheadFooter: "",
  signatureDataUrl: null, stampDataUrl: null,
};

export const DEFAULT_BG: BankGuaranteeData = { bankName: "", guaranteeNo: "", amount: "", validityDate: "" };
export const DEFAULT_DECLARATION: DeclarationData = { runningContracts: "0", declarationDate: "", declarationPlace: "", fiscalYear: "२०८३/८४" };
export const DEFAULT_SITE: SiteData = { methodStatement: "", mobilizationSchedule: "" };
export const DEFAULT_PERSONNEL: PersonnelRow[] = [
  { role: "Site Supervisor / Site Engineer", name: "", qualification: "", experience: "" },
  { role: "Foreman", name: "", qualification: "", experience: "" },
  { role: "Accountant / Admin", name: "", qualification: "", experience: "" },
];
export const DEFAULT_EQUIPMENT: EquipmentRow[] = [
  { item: "Excavator", description: "", capacity: "", quantity: "" },
  { item: "Roller / Compactor", description: "", capacity: "", quantity: "" },
  { item: "Concrete Mixer", description: "", capacity: "", quantity: "" },
];
export const DEFAULT_BOQ: BoqRow[] = [
  { no: "1", desc: "Earthwork excavation", unit: "cum", qty: "", rate: "" },
  { no: "2", desc: "RCC work (M20)", unit: "cum", qty: "", rate: "" },
  { no: "3", desc: "Stone masonry", unit: "cum", qty: "", rate: "" },
  { no: "4", desc: "Formwork", unit: "sqm", qty: "", rate: "" },
  { no: "5", desc: "Reinforcement", unit: "kg", qty: "", rate: "" },
];

export const DEFAULT_EGP: EgpChecklistData = {
  biddingMode: "single",
  domesticBidder: true,
  priceAdjustmentApplicable: false,
  techAdditionalApplicable: false,
  priceAdditionalApplicable: false,
  techAdditionalNote: "",
  priceAdditionalNote: "",
  businessLicenseRenewalFY: "2082/83",
  taxClearanceFY: "2081/82",
  techLetterReady: false,
  bidSecurityReady: false,
  firmRegReady: false,
  vatPanReady: false,
  businessLicenseReady: false,
  taxClearanceReady: false,
  poaReady: false,
  jvAgreementReady: false,
  qualificationDocsReady: false,
  techAdditionalReady: false,
  priceLetterReady: false,
  boqReady: false,
  priceAdjustmentReady: false,
  priceAdditionalReady: false,
  jvPartnerDocs: {},
  authorizedRepName: "",
  authorizedRepDesignation: "",
  poaPlace: "",
  poaDate: "",
  jvAgreementDate: "",
  jvAgreementPlace: "",
};

/** Migrate v2 single-entity fields into the new per-partner EQC model. */
export function migrateLegacyToPartners(p: Record<string, unknown>): PartnerEqc[] {
  const partners: PartnerEqc[] = [];
  const base = blankPartner("p1");
  const turnover = (p.turnover || {}) as Record<string, string>;
  for (let i = 0; i < 10; i++) {
    base.fin2[i] = {
      fy: base.fin2[i].fy,
      turnover: turnover[`year${i + 1}`] || "",
      factor: turnover[`escalationFactor${i + 1}`] || "1.0",
    };
  }
  const financial = (p.financial || {}) as Record<string, string>;
  base.fin3 = {
    liquidAssets: financial.liquidAssets || "",
    unencumberedRealAssets: "",
    lineOfCredit: financial.lineOfCredit || "",
  };
  const experience = (p.experience || {}) as Record<string, string>;
  if (experience.contractValue) {
    base.exp = [{
      contractName: "", employer: "", completionDate: "",
      totalAmountExclVat: experience.contractValue, participationPct: "100",
      escalationFactor: "1.0", keyActivity: "",
      requiredRate: "", achievedRate: experience.annualProductionRate || "",
      status: "Completed",
    }];
  }
  const bidCapacity = (p.bidCapacity || {}) as Record<string, string>;
  if (bidCapacity.a) base.aOverride = bidCapacity.a;
  partners.push(base);
  const jv = (p.jvPartners || []) as { name: string; share: string }[];
  jv.forEach((jp, idx) => {
    if (idx === 0) {
      base.name = jp.name || "";
      base.share = jp.share || "";
    } else if (idx < 3) {
      const extra = blankPartner("p" + (idx + 1), jp.name || "");
      extra.share = jp.share || "";
      partners.push(extra);
    }
  });
  return partners.slice(0, 3);
}

export function removeWhiteBackground(file: File): Promise<{ dataUrl: string; sizeKB: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) { reject(new Error("Canvas context unavailable")); return; }
      const maxDim = 800; let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale); height = Math.round(height * scale);
      }
      canvas.width = width; canvas.height = height;
      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data; const threshold = 40;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]; const g = data[i + 1]; const b = data[i + 2];
        if (r > 245 - threshold && g > 245 - threshold && b > 245 - threshold) data[i + 3] = 0;
      }
      ctx.putImageData(imageData, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) { reject(new Error("Failed to create blob")); return; }
        const reader = new FileReader();
        reader.onloadend = () => resolve({ dataUrl: reader.result as string, sizeKB: Math.round((blob.size / 1024) * 10) / 10 });
        reader.readAsDataURL(blob);
      }, "image/png", 0.92);
    };
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = URL.createObjectURL(file);
  });
}