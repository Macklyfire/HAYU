import type { PartnerEqc } from "./types";
import type { ContractorData, SiteData, PersonnelRow, EquipmentRow, BoqRow, CommissionRow, BankGuaranteeData, DeclarationData, EgpChecklistData, BidFormData, ProcurementTier, LetterheadMode, StampPrintMode } from "./state";
import type { EqcSettings, PriceAdjData, PerDetail, EquDetail } from "./types";
import type { VaultDoc } from "./docStore";

export type PlanType = "trial" | "basic" | "pro" | "annual_pro";
export type SubscriptionStatus = "active" | "expired" | "suspended";
export type TenderStatus = "draft" | "submitted" | "won" | "lost" | "cancelled";

export const TENDER_STATUS_LABELS: Record<TenderStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  won: "Won 🏆",
  lost: "Lost",
  cancelled: "Cancelled",
};

export function tenderDeadlineInfo(t: { submissionDeadline?: string | null }): { daysLeft: number | null; label: string; tone: "ok" | "warn" | "overdue" | "none" } {
  const d = t.submissionDeadline;
  if (!d) return { daysLeft: null, label: "No deadline set", tone: "none" };
  const days = Math.round((new Date(d + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
  if (days < 0) return { daysLeft: days, label: `Deadline passed ${Math.abs(days)}d ago (${d})`, tone: "overdue" };
  if (days === 0) return { daysLeft: days, label: `Deadline TODAY (${d})`, tone: "warn" };
  if (days <= 7) return { daysLeft: days, label: `${days} day(s) left · ${d}`, tone: "warn" };
  return { daysLeft: days, label: `${days} day(s) left · ${d}`, tone: "ok" };
}
export type LicenseRenewalStatus = "Renewed" | "Expired" | "Pending";
export type TaxEvidenceType = "Tax Clearance Certificate" | "Tax Return Submission Evidence" | "IRD Time Extension (म्याद थप)";
export type AuditStatus = "Audited & Updated" | "Pending Audit";

export interface ContractorProfile {
  id: string;
  userId: string | null;
  email: string;
  firmNameEn: string;
  firmNameNp: string;
  address: string;
  proprietorName: string;
  proprietorDesignation: string;
  phone: string;
  emailContact: string;
  panVatNo: string;
  registrationNo: string;
  registrationDate: string;
  licenseClass: string;
  bolpatraId: string;
  letterheadHeader: string;
  letterheadFooter: string;
  /** @deprecated Use signatureDoc.path + resolveDocUrl() instead. Kept for backward compat during migration. */
  signatureDataUrl: string | null;
  /** @deprecated Use stampDoc.path + resolveDocUrl() instead. Kept for backward compat during migration. */
  stampDataUrl: string | null;
  /** Company logo stored in contractor-docs bucket. */
  logoDoc: VaultDoc | null;
  /** Authorized signature stored in contractor-docs bucket. */
  signatureDoc: VaultDoc | null;
  /** Company stamp stored in contractor-docs bucket. */
  stampDoc: VaultDoc | null;
  /** Company letterpad stored in contractor-docs bucket. */
  letterpadDoc: VaultDoc | null;
  licenseRenewalFy: string;
  licenseRenewalStatus: LicenseRenewalStatus;
  /** AD expiry of the renewed licence (YYYY-MM-DD). */
  licenseExpiryDate: string;
  /** Uploaded Renewed Licence & Renewal Receipt PDF/image (mandatory). */
  licenseRenewalDoc: VaultDoc | null;
  taxClearanceFy: string;
  taxEvidenceType: TaxEvidenceType;
  taxExpiryDate: string;
  /** Uploaded Tax Clearance / Return Evidence / IRD Time Extension PDF/image (mandatory). */
  taxDoc: VaultDoc | null;
  auditFy: string;
  auditStatus: AuditStatus;
  /** Uploaded Audited Balance Sheet & Income Statement PDF/image (mandatory). */
  auditDoc: VaultDoc | null;
  /** Latest audited figures (Stage 3) — entered alongside the audit PDF. */
  auditAssets: string;
  auditLiabilities: string;
  auditNetWorth: string;
  auditTurnoverExclVat: string;
  /** Permanent Master Profile documents (uploaded once). */
  companyRegDoc: VaultDoc | null;
  vatPanDoc: VaultDoc | null;
  signatoryDoc: VaultDoc | null;
  plan: PlanType;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
  planExpiresAt: string | null;
  /** Date (YYYY-MM-DD) the daily auto-email cron last reminded this contractor. */
  lastAutoRemindedOn: string | null;
  /** ISO timestamp of last manual WhatsApp/SMS/Email reminder (Super Admin or contractor). */
  lastRemindedAt?: string | null;
  lastReminderChannel?: string | null;
  isActive: boolean;
  /** Super Admin approval gate — true = full workspace access granted. */
  isApproved: boolean;
  personnel: PersonnelRow[];
  equipment: EquipmentRow[];
  /** JSON sync mirrors persisted alongside the flat columns
   *  (letterhead_json, compliance_json, financials_json, experiences_json,
   *  running_contracts_json, litigations_json, personnel_json, equipment_json). */
  letterheadJson?: Record<string, unknown> | null;
  complianceJson?: Record<string, unknown> | null;
  financialsJson?: Record<string, unknown> | null;
  experiencesJson?: unknown[] | null;
  runningContractsJson?: unknown[] | null;
  litigationsJson?: unknown[] | null;
  personnelJson?: PersonnelRow[] | null;
  equipmentJson?: EquipmentRow[] | null;
  createdAt: string;
  updatedAt: string;
  /** Year of Constitution (स्थापना वर्ष) — for PPMO SBD Revised Dec 2026 */
  yearOfConstitution?: string;
  /** Employer SSF No. (सामाजिक सुरक्षा कोष नं.) — for PPMO SBD Revised Dec 2026 */
  employerSsfNo?: string;
}

export interface TenderRecord {
  id: string;
  profileId: string | null;
  userId: string | null;
  contractId: string;
  projectName: string;
  employerName: string;
  estimatedCost: string;
  procurementTier: ProcurementTier;
  biddingMode: "single" | "jv";
  settings: EqcSettings;
  bidForm: BidFormData;
  priceAdj: PriceAdjData;
  boqRows: BoqRow[];
  boqAdjustPct: string;
  commissions: CommissionRow[];
  bankGuarantee: BankGuaranteeData;
  declaration: DeclarationData;
  siteData: SiteData;
  personnel: PersonnelRow[];
  equipment: EquipmentRow[];
  perDetails: Record<string, PerDetail>;
  equDetails: Record<string, EquDetail>;
  egp: EgpChecklistData;
  bidSecurityRate: string;
  letterheadMode: LetterheadMode;
    printMode: StampPrintMode;
  /** Print bundle: include full Section III EQC forms (LIT-1, FIN-1..5,
   *  EXP-1/2). Default false for NCB 1S1E (≤ 20M) per PPMO SBD Revised Dec 2026.
   *  Set true only for NCB 1S2E (> 20M) or Sealed Quotation.
   *  Mirrors settings JSON for round-tripping; tier default applied on save.
   */
  includeFullEqc?: boolean;
  /** QR verification toggle (default true). True = print the QR verification footer on every Section IV form. */
  showVerifyQr?: boolean;
  submissionDeadline: string | null;
  status: TenderStatus;
  quotedAmount: string;
  resultNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProSession {
  userId: string | null;
  email: string;
  isDemo: boolean;
  isSuperAdmin: boolean;
}

export const DEFAULT_PROFILE: ContractorProfile = {
  id: "",
  userId: null,
  email: "",
  firmNameEn: "",
  firmNameNp: "",
  address: "",
  proprietorName: "",
  proprietorDesignation: "",
  phone: "",
  emailContact: "",
  panVatNo: "",
  registrationNo: "",
  registrationDate: "",
  licenseClass: "C",
  bolpatraId: "",
  letterheadHeader: "",
  letterheadFooter: "",
  signatureDataUrl: null,
  stampDataUrl: null,
  logoDoc: null,
  signatureDoc: null,
  stampDoc: null,
  letterpadDoc: null,
  licenseRenewalFy: "2082/83",
  licenseRenewalStatus: "Renewed",
  licenseExpiryDate: "",
  licenseRenewalDoc: null,
  taxClearanceFy: "2081/82",
  taxEvidenceType: "Tax Clearance Certificate",
  taxExpiryDate: "",
  taxDoc: null,
  auditFy: "2081/82",
  auditStatus: "Audited & Updated",
  auditDoc: null,
  auditAssets: "",
  auditLiabilities: "",
  auditNetWorth: "",
  auditTurnoverExclVat: "",
  companyRegDoc: null,
  vatPanDoc: null,
  signatoryDoc: null,
  plan: "trial",
  subscriptionStatus: "active",
  subscriptionExpiresAt: null,
  planExpiresAt: null,
  lastAutoRemindedOn: null,
  lastRemindedAt: null,
  lastReminderChannel: null,
  isActive: true,
  isApproved: false,
  personnel: [],
  equipment: [],
  letterheadJson: null,
  complianceJson: null,
  financialsJson: null,
  experiencesJson: null,
  runningContractsJson: null,
  litigationsJson: null,
  personnelJson: null,
  equipmentJson: null,
  createdAt: "",
  updatedAt: "",
  /** Year of Constitution (स्थापना वर्ष) — for PPMO SBD Revised Dec 2026 */
  yearOfConstitution: "",
  /** Employer SSF No. (सामाजिक सुरक्षा कोष नं.) — for PPMO SBD Revised Dec 2026 */
  employerSsfNo: "",
};

export interface ComplianceItem {
  key: "license" | "tax" | "audit";
  label: string;
  detail: string;
  status: "ok" | "warn" | "expired" | "missing";
  daysLeft: number | null;
  message: string;
  /** True when the mandatory PDF/image is uploaded and previewable. */
  hasDoc: boolean;
  /** Exact red-flag text when the mandatory PDF is missing/expired. */
  docWarning: string | null;
}

function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const t = new Date(dateStr + "T00:00:00").getTime();
  if (isNaN(t)) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((t - now.getTime()) / 86400000);
}

export function computeCompliance(p: ContractorProfile): ComplianceItem[] {
  const items: ComplianceItem[] = [];

  // Milestone 1 — Business License Renewal (PDF mandatory for "ok")
  const licDays = daysUntil(p.licenseExpiryDate);
  const licHasDoc = !!p.licenseRenewalDoc;
  const licDocWarning = licHasDoc
    ? null
    : "⚠️ License Renewal PDF Missing — Non-Responsive Risk";
  if (!p.licenseRenewalFy) {
    items.push({ key: "license", label: "Business License Renewal", detail: "Not set", status: "missing", daysLeft: licDays, hasDoc: licHasDoc, docWarning: licDocWarning, message: "Set your license renewal fiscal year in the Vault (Step 2)." });
  } else if (p.licenseRenewalStatus === "Expired" || (licDays !== null && licDays < 0)) {
    items.push({ key: "license", label: "Business License Renewal", detail: `FY ${p.licenseRenewalFy}`, status: "expired", daysLeft: licDays, hasDoc: licHasDoc, docWarning: licDocWarning, message: `License for FY ${p.licenseRenewalFy} is EXPIRED — renew before bidding.` });
  } else if (p.licenseRenewalStatus === "Pending") {
    items.push({ key: "license", label: "Business License Renewal", detail: `FY ${p.licenseRenewalFy}`, status: "warn", daysLeft: licDays, hasDoc: licHasDoc, docWarning: licDocWarning, message: `License renewal for FY ${p.licenseRenewalFy} is PENDING — complete renewal (Shrawan/Ashoj window).` });
  } else if (!licHasDoc) {
    items.push({ key: "license", label: "Business License Renewal", detail: `FY ${p.licenseRenewalFy} — PDF missing`, status: "warn", daysLeft: licDays, hasDoc: false, docWarning: licDocWarning, message: `License marked Renewed for FY ${p.licenseRenewalFy}, but the Renewed License & Renewal Receipt PDF is not uploaded — upload it in the Vault (Step 2) before e-GP submission.` });
  } else {
    items.push({ key: "license", label: "Business License Renewal", detail: `FY ${p.licenseRenewalFy} — Renewed ✓ PDF`, status: "ok", daysLeft: licDays, hasDoc: true, docWarning: null, message: `License renewed for FY ${p.licenseRenewalFy} with PDF on file.` });
  }

  // Milestone 2 — Tax Clearance / Extension (PDF mandatory for "ok")
  const taxDays = daysUntil(p.taxExpiryDate);
  const taxHasDoc = !!p.taxDoc;
  const isExtension = p.taxEvidenceType === "IRD Time Extension (म्याद थप)";
  const taxDocWarning = taxHasDoc
    ? null
    : isExtension
      ? "⚠️ IRD Time Extension Letter PDF Missing — Non-Responsive Risk"
      : "⚠️ Tax Clearance / Return Evidence PDF Missing — Non-Responsive Risk";
  if (!p.taxClearanceFy && !p.taxExpiryDate) {
    items.push({ key: "tax", label: "Tax Clearance / Extension", detail: "Not set", status: "missing", daysLeft: taxDays, hasDoc: taxHasDoc, docWarning: taxDocWarning, message: "Set your tax clearance FY or IRD extension expiry in the Vault (Step 2)." });
  } else if (taxDays !== null && taxDays < 0) {
    items.push({ key: "tax", label: "Tax Clearance / Extension", detail: `${p.taxEvidenceType} · FY ${p.taxClearanceFy}`, status: "expired", daysLeft: taxDays, hasDoc: taxHasDoc, docWarning: taxDocWarning, message: isExtension
      ? `IRD Time Extension EXPIRED ${Math.abs(taxDays)} day(s) ago (${p.taxExpiryDate}) — upload the final Tax Clearance Certificate immediately.`
      : `Tax evidence EXPIRED ${Math.abs(taxDays)} day(s) ago (${p.taxExpiryDate}) — obtain fresh clearance or म्याद थप.` });
  } else if (taxDays !== null && taxDays <= 30) {
    items.push({ key: "tax", label: "Tax Clearance / Extension", detail: `${p.taxEvidenceType} · FY ${p.taxClearanceFy}`, status: "warn", daysLeft: taxDays, hasDoc: taxHasDoc, docWarning: taxDocWarning, message: isExtension
      ? `म्याद थप expires in ${taxDays} day(s) (${p.taxExpiryDate}) — prepare the final Tax Clearance Certificate now.`
      : `Tax evidence expires in ${taxDays} day(s) (${p.taxExpiryDate}) — renew soon.` });
  } else if (!taxHasDoc) {
    items.push({ key: "tax", label: "Tax Clearance / Extension", detail: `${p.taxEvidenceType} · FY ${p.taxClearanceFy} — PDF missing`, status: "warn", daysLeft: taxDays, hasDoc: false, docWarning: taxDocWarning, message: `Tax evidence recorded for FY ${p.taxClearanceFy}, but the actual PDF/image is not uploaded — upload it in the Vault (Step 2) before e-GP submission.` });
  } else {
    items.push({ key: "tax", label: "Tax Clearance / Extension", detail: `${p.taxEvidenceType} · FY ${p.taxClearanceFy}${taxDays !== null ? ` · ${taxDays} days left` : ""} ✓ PDF`, status: "ok", daysLeft: taxDays, hasDoc: true, docWarning: null, message: taxDays !== null ? `Tax evidence valid — ${taxDays} day(s) remaining.` : "Tax evidence PDF on file." });
  }

  // Milestone 3 — Annual Audit (PDF mandatory for "ok")
  const auditHasDoc = !!p.auditDoc;
  const auditDocWarning = auditHasDoc
    ? null
    : "⚠️ Audited Financial Statements PDF Missing — FIN-1/FIN-2 Non-Responsive Risk";
  if (!p.auditFy) {
    items.push({ key: "audit", label: "Annual Audit", detail: "Not set", status: "missing", daysLeft: null, hasDoc: auditHasDoc, docWarning: auditDocWarning, message: "Set your latest audited fiscal year in the Vault (Step 2)." });
  } else if (p.auditStatus === "Pending Audit") {
    items.push({ key: "audit", label: "Annual Audit", detail: `FY ${p.auditFy}`, status: "warn", daysLeft: null, hasDoc: auditHasDoc, docWarning: auditDocWarning, message: `Audit for FY ${p.auditFy} is PENDING — FIN-1/FIN-2 data may be outdated.` });
  } else if (!auditHasDoc) {
    items.push({ key: "audit", label: "Annual Audit", detail: `FY ${p.auditFy} — PDF missing`, status: "warn", daysLeft: null, hasDoc: false, docWarning: auditDocWarning, message: `Audit marked updated for FY ${p.auditFy}, but the Audited Balance Sheet & Income Statement PDF is not uploaded — upload it in the Vault (Step 2).` });
  } else {
    items.push({ key: "audit", label: "Annual Audit", detail: `FY ${p.auditFy} — Audited & Updated ✓ PDF`, status: "ok", daysLeft: null, hasDoc: true, docWarning: null, message: `Financials audited & updated through FY ${p.auditFy} with PDF on file.` });
  }

  return items;
}

/** Exact red warnings for every mandatory vault PDF that is missing/expired. */
export function vaultDocBlockers(p: ContractorProfile): string[] {
  const out: string[] = [];
  const licDays = daysUntil(p.licenseExpiryDate);
  if (!p.licenseRenewalDoc) out.push("Upload Renewed License & Renewal Receipt PDF (इजाजतपत्र नवीकरण) — Vault Step 2, Stage 1.");
  else if (p.licenseRenewalStatus === "Expired" || (licDays !== null && licDays < 0)) out.push("Renewed License is EXPIRED — renew and upload the fresh Renewal Receipt PDF (Vault Step 2, Stage 1).");
  const taxDays = daysUntil(p.taxExpiryDate);
  if (!p.taxDoc) out.push(p.taxEvidenceType === "IRD Time Extension (म्याद थप)"
    ? "Upload IRD Time Extension Letter PDF (म्याद थप पत्र) — Vault Step 2, Stage 2."
    : "Upload Tax Clearance Certificate / Return Evidence PDF (कर चुक्ता प्रमाणपत्र) — Vault Step 2, Stage 2.");
  else if (taxDays !== null && taxDays < 0) out.push("Tax evidence / म्याद थप has EXPIRED — upload the final Tax Clearance Certificate PDF (Vault Step 2, Stage 2).");
  if (!p.auditDoc) out.push("Upload Audited Balance Sheet & Income Statement PDF (FIN-1 & FIN-2) — Vault Step 2, Stage 3.");
  if (!p.companyRegDoc) out.push("Upload Company / Firm Registration Certificate PDF (कम्पनी/फर्म दर्ता प्रमाणपत्र) — Master Profile, Vault Step 1.");
  if (!p.vatPanDoc) out.push("Upload VAT & PAN Registration Certificate PDF (मूल्य अभिवृद्धि कर तथा प्यान दर्ता प्रमाणपत्र) — Master Profile, Vault Step 1.");
  if (!p.signatoryDoc) out.push("Upload Authorized Signatory Citizenship / ID & Board Resolution PDF — Master Profile, Vault Step 1.");
  return out;
}

export function planStatus(p: ContractorProfile): { expired: boolean; suspended: boolean; daysLeft: number | null; label: string; planLabel: string } {
  const planLabel = p.plan === "annual_pro" ? "Annual Pro Plan" : p.plan === "pro" ? "Pro Plan" : p.plan === "basic" ? "Basic Plan" : "Trial Plan";
  // Suspended accounts are always locked regardless of plan
  if (p.subscriptionStatus === "suspended") {
    return { expired: false, suspended: true, daysLeft: null, label: "Account Suspended — Contact Admin", planLabel };
  }
  const expiry = p.subscriptionExpiresAt || p.planExpiresAt;
  // Any plan (trial/basic/pro) with an expiry date in the past is expired.
  // Plans without an expiry date never expire (legacy rows / open trials).
  if (!expiry) return { expired: false, suspended: false, daysLeft: null, label: planLabel, planLabel };
  const days = Math.round((new Date(expiry).getTime() - Date.now()) / 86400000);
  if (days < 0) return { expired: true, suspended: false, daysLeft: days, label: `${planLabel} EXPIRED ${Math.abs(days)} day(s) ago`, planLabel };
  return { expired: false, suspended: false, daysLeft: days, label: `${planLabel} — ${days} day(s) left`, planLabel };
}

/** True when print/export should be locked (expired or suspended subscription). */
export function isSubscriptionLocked(p: ContractorProfile): boolean {
  const st = planStatus(p);
  return st.expired || st.suspended;
}

export function complianceHealth(p: ContractorProfile): { score: number; items: ComplianceItem[]; worst: ComplianceItem["status"] } {
  const items = computeCompliance(p);
  const score = Math.round((items.filter((i) => i.status === "ok").length / items.length) * 100);
  const worst: ComplianceItem["status"] = items.some((i) => i.status === "expired") ? "expired" : items.some((i) => i.status === "missing") ? "missing" : items.some((i) => i.status === "warn") ? "warn" : "ok";
  return { score, items, worst };
}

export function profileToContractor(p: ContractorProfile): ContractorData {
  return {
    firmNameEn: p.firmNameEn,
    firmNameNp: p.firmNameNp,
    address: p.address,
    proprietorName: p.proprietorName,
    proprietorDesignation: p.proprietorDesignation,
    phone: p.phone,
    email: p.emailContact || p.email,
    panVatNo: p.panVatNo,
    registrationNo: p.registrationNo,
    employerName: "",
    contractId: "",
    projectName: "",
    estimatedCost: "",
    yearOfConstitution: p.yearOfConstitution,
    employerSsfNo: p.employerSsfNo,
    signatureDoc: p.signatureDoc,
    stampDoc: p.stampDoc,
    logoDoc: p.logoDoc,
    letterpadDoc: p.letterpadDoc,
    /** @deprecated Use signatureDoc via resolveDocUrl() for printing. */
    signatureDataUrl: p.signatureDataUrl,
    /** @deprecated Use stampDoc via resolveDocUrl() for printing. */
    stampDataUrl: p.stampDataUrl,
    letterheadHeader: "",
    letterheadFooter: "",
  };
}

export function contractorToProfilePatch(c: ContractorData): Partial<ContractorProfile> {
  return {
    firmNameEn: c.firmNameEn,
    firmNameNp: c.firmNameNp,
    address: c.address,
    proprietorName: c.proprietorName,
    proprietorDesignation: c.proprietorDesignation,
    phone: c.phone,
    emailContact: c.email,
    panVatNo: c.panVatNo,
    registrationNo: c.registrationNo,
    signatureDataUrl: c.signatureDataUrl,
    stampDataUrl: c.stampDataUrl,
    yearOfConstitution: c.yearOfConstitution,
    employerSsfNo: c.employerSsfNo,
  };
}

/** Helper to get the latest available signature URL (Storage > legacy dataUrl). */
export async function getSignatureUrl(
  p: ContractorProfile,
  resolveDocUrl: (doc: VaultDoc) => Promise<string>,
): Promise<string | null> {
  if (p.signatureDoc?.path) {
    try {
      return await resolveDocUrl(p.signatureDoc);
    } catch {
      /* fall through to legacy */
    }
  }
  return p.signatureDataUrl ?? null;
}

/** Helper to get the latest available stamp URL (Storage > legacy dataUrl). */
export async function getStampUrl(
  p: ContractorProfile,
  resolveDocUrl: (doc: VaultDoc) => Promise<string>,
): Promise<string | null> {
  if (p.stampDoc?.path) {
    try {
      return await resolveDocUrl(p.stampDoc);
    } catch {
      /* fall through to legacy */
    }
  }
  return p.stampDataUrl ?? null;
}

/** Helper to get the latest available logo URL (Storage > legacy dataUrl). */
export async function getLogoUrl(
  p: ContractorProfile,
  resolveDocUrl: (doc: VaultDoc) => Promise<string>,
): Promise<string | null> {
  if (p.logoDoc?.path) {
    try {
      return await resolveDocUrl(p.logoDoc);
    } catch {
      /* fall through to legacy */
    }
  }
  return null;
}

export function partnerToRow(p: PartnerEqc, profileId: string | null, userId: string | null, sortOrder: number) {
  return {
    profile_id: profileId,
    user_id: userId,
    sort_order: sortOrder,
    name: p.name,
    share: p.share,
    fin1: p.fin1,
    fin2: p.fin2,
    fin3: p.fin3,
    fin5: p.fin5,
    exp: p.exp,
    running: p.running,
    lit: p.lit,
    a_override: p.aOverride,
  };
}

export function rowToPartner(r: Record<string, unknown>): PartnerEqc {
  return {
    id: (r.id as string) || "",
    name: (r.name as string) || "",
    share: (r.share as string) || "",
    fin1: (r.fin1 as PartnerEqc["fin1"]) || [],
    fin2: (r.fin2 as PartnerEqc["fin2"]) || [],
    fin3: (r.fin3 as PartnerEqc["fin3"]) || { liquidAssets: "", unencumberedRealAssets: "", lineOfCredit: "" },
    fin5: (r.fin5 as PartnerEqc["fin5"]) || [],
    exp: (r.exp as PartnerEqc["exp"]) || [],
    running: (r.running as PartnerEqc["running"]) || [],
    lit: (r.lit as PartnerEqc["lit"]) || [],
    aOverride: (r.a_override as string) || "",
  };
}