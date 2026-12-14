import type { PartnerEqc } from "./types";
import type { ContractorData, SiteData, PersonnelRow, EquipmentRow, BoqRow, CommissionRow, BankGuaranteeData, DeclarationData, EgpChecklistData, BidFormData, ProcurementTier, LetterheadMode, PrintMode } from "./state";
import type { EqcSettings, PriceAdjData, PerDetail, EquDetail } from "./types";

export type PlanType = "trial" | "pro";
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
  signatureDataUrl: string | null;
  stampDataUrl: string | null;
  licenseRenewalFy: string;
  licenseRenewalStatus: LicenseRenewalStatus;
  taxClearanceFy: string;
  taxEvidenceType: TaxEvidenceType;
  taxExpiryDate: string;
  auditFy: string;
  auditStatus: AuditStatus;
  plan: PlanType;
  planExpiresAt: string | null;
  isActive: boolean;
  personnel: PersonnelRow[];
  equipment: EquipmentRow[];
  createdAt: string;
  updatedAt: string;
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
  printMode: PrintMode;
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

export const SUPER_ADMIN_EMAIL = "sudiphayu@gmail.com";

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
  licenseRenewalFy: "2082/83",
  licenseRenewalStatus: "Renewed",
  taxClearanceFy: "2081/82",
  taxEvidenceType: "Tax Clearance Certificate",
  taxExpiryDate: "",
  auditFy: "2081/82",
  auditStatus: "Audited & Updated",
  plan: "trial",
  planExpiresAt: null,
  isActive: true,
  personnel: [],
  equipment: [],
  createdAt: "",
  updatedAt: "",
};

export interface ComplianceItem {
  key: "license" | "tax" | "audit";
  label: string;
  detail: string;
  status: "ok" | "warn" | "expired" | "missing";
  daysLeft: number | null;
  message: string;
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

  // Milestone 1 — Business License Renewal
  if (!p.licenseRenewalFy) {
    items.push({ key: "license", label: "Business License Renewal", detail: "Not set", status: "missing", daysLeft: null, message: "Set your license renewal fiscal year in the Vault (Step 2)." });
  } else if (p.licenseRenewalStatus === "Expired") {
    items.push({ key: "license", label: "Business License Renewal", detail: `FY ${p.licenseRenewalFy}`, status: "expired", daysLeft: null, message: `License for FY ${p.licenseRenewalFy} is EXPIRED — renew before bidding.` });
  } else if (p.licenseRenewalStatus === "Pending") {
    items.push({ key: "license", label: "Business License Renewal", detail: `FY ${p.licenseRenewalFy}`, status: "warn", daysLeft: null, message: `License renewal for FY ${p.licenseRenewalFy} is PENDING — complete renewal (Shrawan/Ashoj window).` });
  } else {
    items.push({ key: "license", label: "Business License Renewal", detail: `FY ${p.licenseRenewalFy} — Renewed`, status: "ok", daysLeft: null, message: `License renewed for FY ${p.licenseRenewalFy}.` });
  }

  // Milestone 2 — Tax Clearance / Extension
  const taxDays = daysUntil(p.taxExpiryDate);
  if (!p.taxClearanceFy && !p.taxExpiryDate) {
    items.push({ key: "tax", label: "Tax Clearance / Extension", detail: "Not set", status: "missing", daysLeft: null, message: "Set your tax clearance FY or IRD extension expiry in the Vault (Step 2)." });
  } else if (taxDays !== null && taxDays < 0) {
    items.push({ key: "tax", label: "Tax Clearance / Extension", detail: `${p.taxEvidenceType} · FY ${p.taxClearanceFy}`, status: "expired", daysLeft: taxDays, message: `Tax evidence EXPIRED ${Math.abs(taxDays)} day(s) ago (${p.taxExpiryDate}) — obtain fresh clearance or म्याद थप.` });
  } else if (taxDays !== null && taxDays <= 30) {
    items.push({ key: "tax", label: "Tax Clearance / Extension", detail: `${p.taxEvidenceType} · FY ${p.taxClearanceFy}`, status: "warn", daysLeft: taxDays, message: `Tax evidence expires in ${taxDays} day(s) (${p.taxExpiryDate}) — renew soon.` });
  } else {
    items.push({ key: "tax", label: "Tax Clearance / Extension", detail: `${p.taxEvidenceType} · FY ${p.taxClearanceFy}${taxDays !== null ? ` · ${taxDays} days left` : ""}`, status: "ok", daysLeft: taxDays, message: taxDays !== null ? `Tax evidence valid — ${taxDays} day(s) remaining.` : "Tax evidence on file." });
  }

  // Milestone 3 — Annual Audit
  if (!p.auditFy) {
    items.push({ key: "audit", label: "Annual Audit", detail: "Not set", status: "missing", daysLeft: null, message: "Set your latest audited fiscal year in the Vault (Step 2)." });
  } else if (p.auditStatus === "Pending Audit") {
    items.push({ key: "audit", label: "Annual Audit", detail: `FY ${p.auditFy}`, status: "warn", daysLeft: null, message: `Audit for FY ${p.auditFy} is PENDING — FIN-1/FIN-2 data may be outdated.` });
  } else {
    items.push({ key: "audit", label: "Annual Audit", detail: `FY ${p.auditFy} — Audited & Updated`, status: "ok", daysLeft: null, message: `Financials audited & updated through FY ${p.auditFy}.` });
  }

  return items;
}

export function planStatus(p: ContractorProfile): { expired: boolean; daysLeft: number | null; label: string } {
  if (p.plan !== "pro") return { expired: false, daysLeft: null, label: "Trial Plan" };
  if (!p.planExpiresAt) return { expired: false, daysLeft: null, label: "Annual Pro Plan" };
  const days = Math.round((new Date(p.planExpiresAt).getTime() - Date.now()) / 86400000);
  if (days < 0) return { expired: true, daysLeft: days, label: `Pro Plan EXPIRED ${Math.abs(days)} day(s) ago` };
  return { expired: false, daysLeft: days, label: `Annual Pro Plan · ${days} day(s) left` };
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
    signatureDataUrl: p.signatureDataUrl,
    stampDataUrl: p.stampDataUrl,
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
  };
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
