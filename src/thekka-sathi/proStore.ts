import { supabase } from "@/integrations/supabase/client";
import type { ContractorProfile, TenderRecord, ProSession } from "./proTypes";
import { DEFAULT_PROFILE, partnerToRow, rowToPartner } from "./proTypes";
import { normalizePartners } from "./partnerUtils";
import type { PartnerEqc, EqcSettings, PriceAdjData } from "./types";
import { DEFAULT_EQC_SETTINGS, DEFAULT_PRICE_ADJ } from "./types";
import {
  DEFAULT_BG, DEFAULT_DECLARATION, DEFAULT_SITE, DEFAULT_PERSONNEL, DEFAULT_EQUIPMENT,
  DEFAULT_BOQ, DEFAULT_EGP,
} from "./state";

const LS_PROFILE = "thekka_pro_profile";
const LS_PARTNERS = "thekka_pro_partners";
const LS_TENDERS = "thekka_pro_tenders";
const LS_SESSION = "thekka_pro_session";

function lsGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function lsSet(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota */
  }
}

export function loadLocalProfile(): ContractorProfile | null {
  return lsGet<ContractorProfile>(LS_PROFILE);
}

export function saveLocalProfile(p: ContractorProfile) {
  lsSet(LS_PROFILE, p);
}

export function loadLocalPartners(): PartnerEqc[] | null {
  const partners = lsGet<PartnerEqc[]>(LS_PARTNERS);
  return partners ? normalizePartners(partners) : null;
}

export function saveLocalPartners(partners: PartnerEqc[]) {
  lsSet(LS_PARTNERS, partners);
}

export function loadLocalTenders(): TenderRecord[] {
  const raw = lsGet<TenderRecord[]>(LS_TENDERS) || [];
  return raw.map((t) => ({
    ...t,
    submissionDeadline: t.submissionDeadline ?? null,
    status: t.status || "draft",
    quotedAmount: t.quotedAmount || "",
    resultNote: t.resultNote || "",
  }));
}

export function saveLocalTenders(tenders: TenderRecord[]) {
  lsSet(LS_TENDERS, tenders);
}

export function loadLocalSession(): ProSession | null {
  return lsGet<ProSession>(LS_SESSION);
}

export function saveLocalSession(s: ProSession | null) {
  if (s) lsSet(LS_SESSION, s);
  else {
    try { localStorage.removeItem(LS_SESSION); } catch { /* ignore */ }
  }
}

/** Database-safe projection: return Storage metadata only, null for local/demo docs. */
/** Database-safe projection for company registration docs: returns Storage
 * metadata only (without dataUrl), null for local/docs, or undefined for local/demo docs
 * (so the key is omitted and any existing cloud value is preserved). */
function docForDb(doc: ContractorProfile["companyRegDoc"]) {
  if (!doc) return null;
  if (doc.source === "storage") {
    const { dataUrl: _drop, ...rest } = doc;
    return rest;
  }
  return undefined;
}

/** Same as docForDb but for logo/signature/stamp docs: returns undefined
 * for local/demo docs (so the key is omitted and any existing cloud value is preserved). */
function docForDbImage(doc: ContractorProfile["logoDoc"]) {
  if (!doc) return null;
  if (doc.source === "storage") {
    const { dataUrl: _drop, ...rest } = doc;
    return rest;
  }
  return undefined;
}

function rowToProfile(r: Record<string, unknown>): ContractorProfile {
  return {
    id: (r.id as string) || "",
    userId: (r.user_id as string) || null,
    email: (r.email as string) || "",
    firmNameEn: (r.firm_name_en as string) || "",
    firmNameNp: (r.firm_name_np as string) || "",
    address: (r.address as string) || "",
    proprietorName: (r.proprietor_name as string) || "",
    proprietorDesignation: (r.proprietor_designation as string) || "",
    phone: (r.phone as string) || "",
    emailContact: (r.email_contact as string) || "",
    panVatNo: (r.pan_vat_no as string) || "",
    registrationNo: (r.registration_no as string) || "",
    registrationDate: (r.registration_date as string) || "",
    licenseClass: (r.license_class as string) || "C",
    bolpatraId: (r.bolpatra_id as string) || "",
    letterheadHeader: (r.letterhead_header as string) || "",
    letterheadFooter: (r.letterhead_footer as string) || "",
    // signatureDataUrl and stampDataUrl are stored ONLY locally (localStorage/Zustand)
    // for offline PDF generation. They are NOT persisted to the database.
    signatureDataUrl: null,
    stampDataUrl: null,
    logoDoc: (r.logo_doc as ContractorProfile["logoDoc"]) || null,
    signatureDoc: (r.signature_doc as ContractorProfile["signatureDoc"]) || null,
    stampDoc: (r.stamp_doc as ContractorProfile["stampDoc"]) || null,
    licenseRenewalFy: (r.license_renewal_fy as string) || "",
    licenseRenewalStatus: (r.license_renewal_status as ContractorProfile["licenseRenewalStatus"]) || "Renewed",
    licenseExpiryDate: (r.license_expiry_date as string) || "",
    licenseRenewalDoc: (r.license_renewal_doc as ContractorProfile["licenseRenewalDoc"]) || null,
    taxClearanceFy: (r.tax_clearance_fy as string) || "",
    taxEvidenceType: (r.tax_evidence_type as ContractorProfile["taxEvidenceType"]) || "Tax Clearance Certificate",
    taxExpiryDate: (r.tax_expiry_date as string) || "",
    taxDoc: (r.tax_doc as ContractorProfile["taxDoc"]) || null,
    auditFy: (r.audit_fy as string) || "",
    auditStatus: (r.audit_status as ContractorProfile["auditStatus"]) || "Audited & Updated",
    auditDoc: (r.audit_doc as ContractorProfile["auditDoc"]) || null,
    // JSON sync mirrors (letterhead_json etc.) — flat columns above win;
    // these only fill gaps for rows written by other clients.
    letterheadJson: (r.letterhead_json as ContractorProfile["letterheadJson"]) || null,
    complianceJson: (r.compliance_json as ContractorProfile["complianceJson"]) || null,
    financialsJson: (r.financials_json as ContractorProfile["financialsJson"]) || null,
    experiencesJson: (r.experiences_json as ContractorProfile["experiencesJson"]) || null,
    runningContractsJson: (r.running_contracts_json as ContractorProfile["runningContractsJson"]) || null,
    litigationsJson: (r.litigations_json as ContractorProfile["litigationsJson"]) || null,
    personnelJson: (r.personnel_json as ContractorProfile["personnelJson"]) || null,
    equipmentJson: (r.equipment_json as ContractorProfile["equipmentJson"]) || null,
    auditAssets: (r.audit_assets as string) || "",
    auditLiabilities: (r.audit_liabilities as string) || "",
    auditNetWorth: (r.audit_net_worth as string) || "",
    auditTurnoverExclVat: (r.audit_turnover_excl_vat as string) || "",
    companyRegDoc: (r.company_reg_doc as ContractorProfile["companyRegDoc"]) || null,
    vatPanDoc: (r.vat_pan_doc as ContractorProfile["vatPanDoc"]) || null,
    signatoryDoc: (r.signatory_doc as ContractorProfile["signatoryDoc"]) || null,
    plan: (r.plan as ContractorProfile["plan"]) || "trial",
    subscriptionStatus: (r.subscription_status as ContractorProfile["subscriptionStatus"]) || "active",
    subscriptionExpiresAt: (r.subscription_expires_at as string) || null,
    planExpiresAt: (r.plan_expires_at as string) || null,
    lastAutoRemindedOn: (r.last_auto_reminded_on as string) || null,
    lastRemindedAt: (r.last_reminded_at as string) || null,
    lastReminderChannel: (r.last_reminder_channel as string) || null,
    isActive: r.is_active !== false,
    isApproved: r.is_approved === true,
    personnel: (r.personnel as ContractorProfile["personnel"]) || [],
    equipment: (r.equipment as ContractorProfile["equipment"]) || [],
    createdAt: (r.created_at as string) || "",
    updatedAt: (r.updated_at as string) || "",
  };
}

/** Database-safe projection: converts a ContractorProfile to a row object
 * suitable for Supabase insertion. Uses docForDb/docForDbImage to strip
 * dataUrl from local/demo documents, ensuring no Base64 data is sent to DB. */
export function profileToRow(p: ContractorProfile) {
  return {
    user_id: p.userId,
    email: p.email,
    firm_name_en: p.firmNameEn,
    firm_name_np: p.firmNameNp,
    address: p.address,
    proprietor_name: p.proprietorName,
    proprietor_designation: p.proprietorDesignation,
    phone: p.phone,
    email_contact: p.emailContact,
    pan_vat_no: p.panVatNo,
    registration_no: p.registrationNo,
    registration_date: p.registrationDate,
    license_class: p.licenseClass,
    bolpatra_id: p.bolpatraId,
    letterhead_header: p.letterheadHeader,
    letterhead_footer: p.letterheadFooter,
    // signatureDataUrl and stampDataUrl are stored ONLY locally (localStorage/Zustand)
    // for offline PDF generation. They are NOT persisted to the database.
    // signature_data_url: p.signatureDataUrl,
    // stamp_data_url: p.stampDataUrl,
    logo_doc: docForDbImage(p.logoDoc),
    signature_doc: docForDbImage(p.signatureDoc),
    stamp_doc: docForDbImage(p.stampDoc),
    license_renewal_fy: p.licenseRenewalFy,
    license_renewal_status: p.licenseRenewalStatus,
    license_expiry_date: p.licenseExpiryDate || "",
    license_renewal_doc: docForDb(p.licenseRenewalDoc),
    tax_clearance_fy: p.taxClearanceFy,
    tax_evidence_type: p.taxEvidenceType,
    tax_expiry_date: p.taxExpiryDate || null,
    tax_doc: docForDb(p.taxDoc),
    audit_fy: p.auditFy,
    audit_status: p.auditStatus,
    audit_doc: docForDb(p.auditDoc),
    // JSON sync mirrors — kept in step with the flat columns so any client
    // reading letterhead_json / compliance_json / financials_json etc.
    // sees the same vault state.
    letterhead_json: {
      firmNameEn: p.firmNameEn, firmNameNp: p.firmNameNp, address: p.address,
      proprietorName: p.proprietorName, proprietorDesignation: p.proprietorDesignation,
      phone: p.phone, emailContact: p.emailContact, panVatNo: p.panVatNo,
      registrationNo: p.registrationNo, registrationDate: p.registrationDate,
      licenseClass: p.licenseClass, bolpatraId: p.bolpatraId,
      letterheadHeader: p.letterheadHeader, letterheadFooter: p.letterheadFooter,
      // signatureDataUrl and stampDataUrl are NOT stored in the database.
      // They remain in local state (Zustand + localStorage) for offline PDF generation.
    },
    compliance_json: {
      licenseRenewalFy: p.licenseRenewalFy, licenseRenewalStatus: p.licenseRenewalStatus,
      licenseExpiryDate: p.licenseExpiryDate, licenseRenewalDoc: docForDb(p.licenseRenewalDoc),
      taxClearanceFy: p.taxClearanceFy, taxEvidenceType: p.taxEvidenceType,
      taxExpiryDate: p.taxExpiryDate, taxDoc: docForDb(p.taxDoc),
      auditFy: p.auditFy, auditStatus: p.auditStatus, auditDoc: docForDb(p.auditDoc),
      companyRegDoc: docForDb(p.companyRegDoc), vatPanDoc: docForDb(p.vatPanDoc),
      signatoryDoc: docForDb(p.signatoryDoc),
      logoDoc: docForDbImage(p.logoDoc),
      signatureDoc: docForDbImage(p.signatureDoc),
      stampDoc: docForDbImage(p.stampDoc),
    },
    financials_json: {
      auditAssets: p.auditAssets, auditLiabilities: p.auditLiabilities,
      auditNetWorth: p.auditNetWorth, auditTurnoverExclVat: p.auditTurnoverExclVat,
    },
    experiences_json: p.experiencesJson || [],
    running_contracts_json: p.runningContractsJson || [],
    litigations_json: p.litigationsJson || [],
    personnel_json: p.personnel || [],
    equipment_json: p.equipment || [],
    audit_assets: p.auditAssets || "",
    audit_liabilities: p.auditLiabilities || "",
    audit_net_worth: p.auditNetWorth || "",
    audit_turnover_excl_vat: p.auditTurnoverExclVat || "",
    company_reg_doc: docForDb(p.companyRegDoc),
    vat_pan_doc: docForDb(p.vatPanDoc),
    signatory_doc: docForDb(p.signatoryDoc),
    plan: p.plan,
    subscription_status: p.subscriptionStatus,
    subscription_expires_at: p.subscriptionExpiresAt,
    plan_expires_at: p.planExpiresAt,
    last_reminded_at: p.lastRemindedAt || null,
    last_reminder_channel: p.lastReminderChannel || null,
    is_active: p.isActive,
    is_approved: p.isApproved,
    personnel: p.personnel || [],
    equipment: p.equipment || [],
  };
}

export async function fetchProfileByUser(userId: string): Promise<ContractorProfile | null> {
  const { data, error } = await supabase
    .from("contractor_profiles")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return rowToProfile(data as Record<string, unknown>);
}

export async function fetchAllProfiles(): Promise<ContractorProfile[]> {
  const { data, error } = await supabase
    .from("contractor_profiles")
    .select("*")
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map(rowToProfile);
}

export async function upsertProfile(p: ContractorProfile): Promise<ContractorProfile> {
  const row = profileToRow(p);
  if (p.id) {
    const { data, error } = await supabase
      .from("contractor_profiles")
      .update({ ...row, updated_at: new Date().toISOString() })
      .eq("id", p.id)
      .select("*")
      .single();
    if (error) throw error;
    return rowToProfile(data as Record<string, unknown>);
  }
  const { data, error } = await supabase
    .from("contractor_profiles")
    .insert(row)
    .select("*")
    .single();
  if (error) throw error;
  return rowToProfile(data as Record<string, unknown>);
}

export async function fetchPartners(profileId: string): Promise<PartnerEqc[]> {
  const { data, error } = await supabase
    .from("contractor_partners")
    .select("*")
    .eq("profile_id", profileId)
    .order("sort_order", { ascending: true });
  if (error || !data) return [];
  return normalizePartners((data as Record<string, unknown>[]).map(rowToPartner));
}

export async function syncPartners(profileId: string, userId: string | null, partners: PartnerEqc[]): Promise<void> {
  const normalized = normalizePartners(partners);
  await supabase.from("contractor_partners").delete().eq("profile_id", profileId);
  if (normalized.length === 0) return;
  const rows = normalized.map((p, i) => partnerToRow(p, profileId, userId, i));
  const { error } = await supabase.from("contractor_partners").insert(rows);
  if (error) throw error;
}

function rowToTender(r: Record<string, unknown>): TenderRecord {
  return {
    id: (r.id as string) || "",
    profileId: (r.profile_id as string) || null,
    userId: (r.user_id as string) || null,
    contractId: (r.contract_id as string) || "",
    projectName: (r.project_name as string) || "",
    employerName: (r.employer_name as string) || "",
    estimatedCost: (r.estimated_cost as string) || "",
    procurementTier: (r.procurement_tier as TenderRecord["procurementTier"]) || "tierB-1s1e",
    biddingMode: (r.bidding_mode as TenderRecord["biddingMode"]) || "single",
    // NOTE: DEFAULT_EQC_SETTINGS.includeFullEqc (false) must NOT mask the
    // "never saved" state — legacy NCB 1S2E tenders need the tier-default
    // fallback (full EQC). So: defaults first, then raw settings, then
    // explicitly restore the raw includeFullEqc (possibly undefined).
    settings: (() => {
      const rawSettings = (r.settings as EqcSettings) || {};
      const merged: EqcSettings = { ...DEFAULT_EQC_SETTINGS, ...rawSettings };
      if (!("includeFullEqc" in rawSettings)) delete merged.includeFullEqc;
      return merged;
    })(),
    bidForm: (r.bid_form as TenderRecord["bidForm"]) || { quotedBidAmount: "", bidValidityDays: "90", bidSecurityAmount: "", bidSecurityValidityDays: "120", performanceSecurityAmount: "" },
    priceAdj: { ...DEFAULT_PRICE_ADJ, ...((r.price_adj as PriceAdjData) || {}) },
    boqRows: (r.boq_rows as TenderRecord["boqRows"]) || DEFAULT_BOQ,
    boqAdjustPct: (r.boq_adjust_pct as string) || "",
    commissions: (r.commissions as TenderRecord["commissions"]) || [],
    bankGuarantee: { ...DEFAULT_BG, ...((r.bank_guarantee as TenderRecord["bankGuarantee"]) || {}) },
    declaration: { ...DEFAULT_DECLARATION, ...((r.declaration as TenderRecord["declaration"]) || {}) },
    siteData: { ...DEFAULT_SITE, ...((r.site_data as TenderRecord["siteData"]) || {}) },
    personnel: (r.personnel as TenderRecord["personnel"]) || DEFAULT_PERSONNEL,
    equipment: (r.equipment as TenderRecord["equipment"]) || DEFAULT_EQUIPMENT,
    perDetails: (r.per_details as TenderRecord["perDetails"]) || {},
    equDetails: (r.equ_details as TenderRecord["equDetails"]) || {},
    egp: { ...DEFAULT_EGP, ...((r.egp as TenderRecord["egp"]) || {}) },
    bidSecurityRate: (r.bid_security_rate as string) || "2.5",
    letterheadMode: (r.letterhead_mode as TenderRecord["letterheadMode"]) || "letterhead",
    printMode: (r.print_mode as TenderRecord["printMode"]) || "with-sign-stamp",
    submissionDeadline: (r.submission_deadline as string) || null,
    status: (r.status as TenderRecord["status"]) || "draft",
    quotedAmount: (r.quoted_amount as string) || "",
    resultNote: (r.result_note as string) || "",
    createdAt: (r.created_at as string) || "",
    updatedAt: (r.updated_at as string) || "",
  };
}

function tenderToRow(t: TenderRecord) {
  return {
    profile_id: t.profileId,
    user_id: t.userId,
    contract_id: t.contractId,
    project_name: t.projectName,
    employer_name: t.employerName,
    estimated_cost: t.estimatedCost,
    procurement_tier: t.procurementTier,
    bidding_mode: t.biddingMode,
    settings: t.settings,
    bid_form: t.bidForm,
    price_adj: t.priceAdj,
    boq_rows: t.boqRows,
    boq_adjust_pct: t.boqAdjustPct,
    commissions: t.commissions,
    bank_guarantee: t.bankGuarantee,
    declaration: t.declaration,
    site_data: t.siteData,
    personnel: t.personnel,
    equipment: t.equipment,
    per_details: t.perDetails,
    equ_details: t.equDetails,
    egp: t.egp,
    bid_security_rate: t.bidSecurityRate,
    letterhead_mode: t.letterheadMode,
    print_mode: t.printMode,
    submission_deadline: t.submissionDeadline || null,
    status: t.status || "draft",
    quoted_amount: t.quotedAmount || "",
    result_note: t.resultNote || "",
  };
}

export async function fetchTenders(profileId: string | null, userId: string | null): Promise<TenderRecord[]> {
  let q = supabase.from("contractor_tenders").select("*").order("updated_at", { ascending: false });
  if (profileId) q = q.eq("profile_id", profileId);
  else if (userId) q = q.eq("user_id", userId);
  const { data, error } = await q;
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map(rowToTender);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function upsertTender(t: TenderRecord): Promise<TenderRecord> {
  const row = tenderToRow(t);
  if (t.id && UUID_RE.test(t.id)) {
    const { data, error } = await supabase
      .from("contractor_tenders")
      .update({ ...row, updated_at: new Date().toISOString() })
      .eq("id", t.id)
      .select("*")
      .single();
    if (error) throw error;
    return rowToTender(data as Record<string, unknown>);
  }
  const { data, error } = await supabase
    .from("contractor_tenders")
    .insert(row)
    .select("*")
    .single();
  if (error) throw error;
  return rowToTender(data as Record<string, unknown>);
}

export async function deleteTender(id: string): Promise<void> {
  await supabase.from("contractor_tenders").delete().eq("id", id);
}

export function newTenderId(): string {
  return `t_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Upsert the official document snapshot into `public.verified_documents`
 *  keyed by `verify_code` (TS-...). Called on every Print/PDF export so
 *  the public QR verification portal can retrieve the registered record. */
export async function upsertVerifiedDocument(params: {
  verifyCode: string;
  contractId: string;
  projectTitle?: string | null;
  procuringEntity?: string | null;
  firmNameEn?: string | null;
  firmNameNp?: string | null;
  panVat?: string | null;
  regNo?: string | null;
  signatoryName?: string | null;
  quotedAmount?: number | null;
  snapshotJson: Record<string, unknown>;
}): Promise<void> {
  try {
    const { data, error } = await supabase
      .from("verified_documents")
      .upsert(
        {
          verify_code: params.verifyCode,
          contract_id: params.contractId,
          project_title: params.projectTitle ?? null,
          procuring_entity: params.procuringEntity ?? null,
          firm_name_en: params.firmNameEn ?? null,
          firm_name_np: params.firmNameNp ?? null,
          pan_vat: params.panVat ?? null,
          reg_no: params.regNo ?? null,
          signatory_name: params.signatoryName ?? null,
          quoted_amount: params.quotedAmount ?? 0,
          snapshot_json: params.snapshotJson,
          created_at: new Date().toISOString(),
        },
        { onConflict: "verify_code" },
      )
      .select();
    if (error) throw error;
  } catch {
    // Best-effort: public verify view falls back to local registry / payload.
  }
}

export function blankTender(profileId: string | null, userId: string | null): TenderRecord {
  return {
    id: newTenderId(),
    profileId,
    userId,
    contractId: "",
    projectName: "",
    employerName: "",
    estimatedCost: "",
    procurementTier: "tierB-1s1e",
    biddingMode: "single",
    settings: { ...DEFAULT_EQC_SETTINGS },
    bidForm: { quotedBidAmount: "", bidValidityDays: "90", bidSecurityAmount: "", bidSecurityValidityDays: "120", performanceSecurityAmount: "" },
    priceAdj: { ...DEFAULT_PRICE_ADJ },
    boqRows: DEFAULT_BOQ,
    boqAdjustPct: "",
    commissions: [],
    bankGuarantee: { ...DEFAULT_BG },
    declaration: { ...DEFAULT_DECLARATION },
    siteData: { ...DEFAULT_SITE },
    personnel: DEFAULT_PERSONNEL,
    equipment: DEFAULT_EQUIPMENT,
    perDetails: {},
    equDetails: {},
    egp: { ...DEFAULT_EGP },
    bidSecurityRate: "2.5",
    letterheadMode: "letterhead",
    printMode: "with-sign-stamp",
    submissionDeadline: null,
    status: "draft",
    quotedAmount: "",
    resultNote: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function defaultProfileFor(email: string, userId: string | null): ContractorProfile {
  return {
    ...DEFAULT_PROFILE,
    userId,
    email,
    emailContact: email,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}