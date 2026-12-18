import { useState, useCallback, useEffect, useRef, type ChangeEvent } from "react";
import {
  Loader2, AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { parseMoney, fmt, blankPartner, DEFAULT_EQC_SETTINGS, DEFAULT_PRICE_ADJ } from "./types";
import type { PartnerEqc, EqcSettings, PriceAdjData, PerDetail, EquDetail } from "./types";
import { normalizePartners } from "./partnerUtils";
import { calcBidSecurity, calcPerformanceSecurity, calcCombined } from "./calc";
import { exportThekkaExcel } from "./excel";
import { renderAllPrintPages, type PrintCtx } from "./printForms";
import { buildEgpItems } from "./egp";
import {
  STORAGE_KEY_V3, STORAGE_KEY_V2, TIER_LABELS, TIER_DEFAULTS,
  DEFAULT_CONTRACTOR, DEFAULT_BG, DEFAULT_DECLARATION, DEFAULT_SITE,
  DEFAULT_PERSONNEL, DEFAULT_EQUIPMENT, DEFAULT_BOQ, DEFAULT_EGP,
  migrateLegacyToPartners, removeWhiteBackground,
  type LetterheadMode, type PrintMode, type ProcurementTier,
  type ContractorData, type BidFormData, type BankGuaranteeData, type DeclarationData,
  type SiteData, type PersonnelRow, type EquipmentRow, type BoqRow, type CommissionRow,
  type EgpChecklistData,
} from "./state";
import { LetterheadTab } from "./TabsLetterhead";
import { FormsTab } from "./TabsForms";
import { EvaluationTab } from "./TabsEvaluation";
import { EgpChecklistTab } from "./TabsEgpChecklist";
import { ChecklistTab } from "./TabsChecklist";
import { NepaliApplicationsTab } from "./TabsNepaliApplications";
import { LiveEgpTab } from "./TabsLiveEgp";
import type { TrackedTender } from "./trackedTenders";
import { ProAuthGate } from "./ProAuth";
import { ProVault } from "./ProVault";
import { ProDashboard } from "./ProDashboard";
import { ProAdminDrawer } from "./ProAdmin";
import { ProSidebar, WORKSPACE_TABS, type ProTabId } from "./ProSidebar";
import { ProTopHeader } from "./ProTopHeader";
import { ProPrintExport } from "./ProPrintExport";
import type { ContractorProfile, TenderRecord, ProSession } from "./proTypes";
import { profileToContractor, contractorToProfilePatch, planStatus, vaultDocBlockers } from "./proTypes";
import {
  loadLocalProfile, saveLocalProfile, loadLocalPartners, saveLocalPartners,
  loadLocalTenders, saveLocalTenders, loadLocalSession, saveLocalSession,
  fetchProfileByUser, fetchPartners, fetchTenders, upsertProfile, syncPartners,
  upsertTender, deleteTender as deleteTenderRemote, blankTender, defaultProfileFor,
  upsertVerifiedDocument,
} from "./proStore";
import { supabase } from "@/lib/supabase";
import { LangProvider, type UiLang } from "./i18n";
import { VerdictBanner } from "./VerdictBanner";
import { buildVerificationRecord, registerVerification } from "./verify";
import { uploadLogo, uploadSignature, uploadStamp, compressImageForUpload, type VaultDoc, DOC_BUCKET } from "./docStore";
import {
  enqueueSync,
  flushSyncQueue,
  getQueueStats,
  manualSync,
  type SyncEntityType,
  type SyncOperation,
} from "./offlineSync";

export default function ThekkaSathiMain() {
  const [session, setSession] = useState<ProSession | null>(() => loadLocalSession());
  const [profile, setProfile] = useState<ContractorProfile | null>(null);
  const [tenders, setTenders] = useState<TenderRecord[]>([]);
  const [activeTenderId, setActiveTenderId] = useState<string | null>(null);
  const [proTab, setProTab] = useState<ProTabId>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem("thekka-pro-sidebar") === "collapsed"; } catch { return false; }
  });
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false);
  // UI language mode — default नेपाली सहज मोड. Screen-only: printable
  // Section IV forms (printForms.tsx) always stay in Official English.
  const [uiLang, setUiLang] = useState<UiLang>(() => {
    try { return localStorage.getItem("thekka-pro-ui-lang") === "en" ? "en" : "np"; } catch { return "np"; }
  });
  const [adminOpen, setAdminOpen] = useState(false);
  const [savingVault, setSavingVault] = useState(false);
  const [vaultSyncState, setVaultSyncState] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [syncQueueStats, setSyncQueueStats] = useState<{ pending: number; syncing: number; error: number; total: number }>({ pending: 0, syncing: 0, error: 0, total: 0 });
  const [letterheadMode, setLetterheadMode] = useState<LetterheadMode>("letterhead");
  const [printMode, setPrintMode] = useState<PrintMode>("with-sign-stamp");
  const [procurementTier, setProcurementTier] = useState<ProcurementTier>("tierB-1s1e");
  // Full Section III EQC forms (LIT-1, FIN-1..5, EXP-1/2) in the print bundle.
  // Default: true ONLY for NCB 1S2E (> 20M); false for Sealed Quotation & NCB 1S1E.
  // Core forms (Letter of Bid, ELI-1/2/3, PER, EQU, Method, BoQ, PoA, e-GP) always print.
  const [includeFullEqc, setIncludeFullEqc] = useState<boolean>(false);
  // QR प्रमाणीकरण toggle — default true. Persisted in localStorage and
  // mirrored into settings JSON (showVerifyQr) so it round-trips to
  // contractor_tenders.settings like includeFullEqc.
  const [showVerifyQr, setShowVerifyQr] = useState<boolean>(() => {
    try { return localStorage.getItem("thekka-pro-show-verify-qr") !== "false"; } catch { return true; }
  });
  const [isPrinting, setIsPrinting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [uploadingSig, setUploadingSig] = useState(false);
  const [uploadingStamp, setUploadingStamp] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [renewalModalOpen, setRenewalModalOpen] = useState(false);
  const [contractor, setContractor] = useState<ContractorData>(DEFAULT_CONTRACTOR);
  const [partners, setPartners] = useState<PartnerEqc[]>(() => [blankPartner("p1")]);
  const [settings, setSettings] = useState<EqcSettings>(DEFAULT_EQC_SETTINGS);
  const [priceAdj, setPriceAdj] = useState<PriceAdjData>(DEFAULT_PRICE_ADJ);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);
  const [perDetails, setPerDetails] = useState<Record<string, PerDetail>>({});
  const [equDetails, setEquDetails] = useState<Record<string, EquDetail>>({});
  const [bankGuarantee, setBankGuarantee] = useState<BankGuaranteeData>(DEFAULT_BG);
  const [declaration, setDeclaration] = useState<DeclarationData>(DEFAULT_DECLARATION);
  const [siteData, setSiteData] = useState<SiteData>(DEFAULT_SITE);
  const [personnel, setPersonnel] = useState<PersonnelRow[]>(DEFAULT_PERSONNEL);
  const [equipment, setEquipment] = useState<EquipmentRow[]>(DEFAULT_EQUIPMENT);
  const [boqRows, setBoqRows] = useState<BoqRow[]>(DEFAULT_BOQ);
  const [boqAdjustPct, setBoqAdjustPct] = useState<string>("");
  const [bidSecurityRate, setBidSecurityRate] = useState<string>("2.5");
  const [bidForm, setBidForm] = useState<BidFormData>({
    quotedBidAmount: "", bidValidityDays: "90", bidSecurityAmount: "",
    bidSecurityValidityDays: "120", performanceSecurityAmount: "",
    contractName: "", ifbNo: "", employerName: "",
    /** Default true for Tier B (NCB 1S1E ≤ 20M) — omit experience forms */
    experienceRequired: false,
  });
  const [egp, setEgp] = useState<EgpChecklistData>(DEFAULT_EGP);
  const printRef = useRef<HTMLDivElement>(null);
  const renewalShownRef = useRef(false);
  const tenderOpenedRef = useRef(false);
  const vaultBootstrappedRef = useRef(false);
  const vaultSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vaultSyncedSigRef = useRef<string>("");
  const localSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  /* Dynamic browser tab title from the logged-in contractor's firm name
     (contractor_profiles) + active Pro tab; generic fallback when
     logged out or unnamed. */
  useEffect(() => {
    const firmName = (profile?.firmNameEn || profile?.firmNameNp || "").trim();
    const base = firmName ? `ठेक्का साथी Pro — ${firmName}` : "ठेक्का साथी Pro | Contractor SaaS";
    const tabLabels: Record<string, string> = {
      dashboard: "Executive Dashboard",
      vault: "Firm Profile & 3-Step Vault",
      letterhead: "Tender & Letterhead",
      forms: "Section IV Forms",
      evaluation: "EQC & JV Solver",
      "egp-checklist": "e-GP Audit Checklist",
      "nepali-applications": "नेपाली निवेदन (Applications)",
      "live-egp": "Live e-GP Tenders",
      "print-export": "Print & Export",
      checklist: "Final Checklist",
    };
    const viewLabel = tabLabels[proTab] || "";
    document.title = viewLabel ? `${base} · ${viewLabel}` : base;
  }, [profile?.firmNameEn, profile?.firmNameNp, proTab]);

  useEffect(() => {
    try {
      let raw = localStorage.getItem(STORAGE_KEY_V3);
      let isV3 = !!raw;
      if (!raw) {
        const v2 = localStorage.getItem(STORAGE_KEY_V2);
        if (v2) { raw = v2; isV3 = false; }
      }
      if (!raw) {
        const legacy = localStorage.getItem("thekka_sathi_data");
        if (legacy) { raw = legacy; isV3 = false; }
      }
      if (!raw) return;
      const p = JSON.parse(raw) as Record<string, unknown>;
      if (p.contractor) setContractor((prev) => ({ ...prev, ...(p.contractor as ContractorData) }));
      if (isV3) {
        if (Array.isArray(p.partners) && p.partners.length) setPartners(normalizePartners(p.partners as PartnerEqc[]));
        if (p.settings) setSettings((prev) => ({ ...prev, ...(p.settings as EqcSettings) }));
        if (p.priceAdj) setPriceAdj((prev) => ({ ...prev, ...(p.priceAdj as PriceAdjData) }));
        if (Array.isArray(p.commissions)) setCommissions(p.commissions as CommissionRow[]);
        if (p.perDetails) setPerDetails(p.perDetails as Record<string, PerDetail>);
        if (p.equDetails) setEquDetails(p.equDetails as Record<string, EquDetail>);
        if (typeof p.bidSecurityRate === "string") setBidSecurityRate(p.bidSecurityRate);
      } else {
        setPartners(normalizePartners(migrateLegacyToPartners(p)));
        const turnover = (p.turnover || {}) as Record<string, string>;
        if (turnover.bestK) setSettings((prev) => ({ ...prev, bestK: turnover.bestK }));
        if (turnover.requiredMinimum) setSettings((prev) => ({ ...prev, requiredAact: turnover.requiredMinimum }));
      }
      if (p.bankGuarantee) setBankGuarantee((prev) => ({ ...prev, ...(p.bankGuarantee as BankGuaranteeData) }));
      if (p.declaration) setDeclaration((prev) => ({ ...prev, ...(p.declaration as DeclarationData) }));
      if (p.siteData) setSiteData((prev) => ({ ...prev, ...(p.siteData as SiteData) }));
      if (Array.isArray(p.personnel) && p.personnel.length) setPersonnel(p.personnel as PersonnelRow[]);
      if (Array.isArray(p.equipment) && p.equipment.length) setEquipment(p.equipment as EquipmentRow[]);
      if (Array.isArray(p.boqRows) && p.boqRows.length) setBoqRows(p.boqRows as BoqRow[]);
      setBoqAdjustPct((p.boqAdjustPct as string) || "");
      if (p.bidForm) setBidForm((prev) => ({ ...prev, ...(p.bidForm as BidFormData) }));
      if (p.egp) setEgp((prev) => ({ ...prev, ...(p.egp as EgpChecklistData), jvPartnerDocs: (p.egp as EgpChecklistData).jvPartnerDocs || {} }));
      setLetterheadMode((p.letterheadMode as LetterheadMode) || "letterhead");
      setPrintMode((p.printMode as PrintMode) || "with-sign-stamp");
      const tier = p.procurementTier as string;
      if (tier === "tierA-sealed" || tier === "tierC-1s2e" || tier === "tierB-1s1e") setProcurementTier(tier);
      // Print bundle toggle: persisted in settings JSON (round-trips to
      // contractor_tenders.settings). Fall back to the tier default for
      // workspaces saved before this toggle existed, and sync the resolved
      // value back into settings so it persists on the next save.
      const savedEqc = (p.settings as Record<string, unknown> | undefined)?.includeFullEqc;
      const resolvedEqc = typeof savedEqc === "boolean" ? savedEqc : tier === "tierC-1s2e";
      setIncludeFullEqc(resolvedEqc);
      setSettings((prev) => ({ ...prev, includeFullEqc: resolvedEqc }));
      // QR toggle: settings JSON wins, then localStorage, default true.
      const savedQr = (p.settings as Record<string, unknown> | undefined)?.showVerifyQr;
      const resolvedQr = typeof savedQr === "boolean" ? savedQr : (() => { try { return localStorage.getItem("thekka-pro-show-verify-qr") !== "false"; } catch { return true; } })();
      setShowVerifyQr(resolvedQr);
      setSettings((prev) => ({ ...prev, showVerifyQr: resolvedQr }));
    } catch { /* ignore */ }
  }, []);

  const flushLocalSave = useCallback(() => {
    if (localSaveTimerRef.current) {
      clearTimeout(localSaveTimerRef.current);
      localSaveTimerRef.current = null;
    }
    try {
      localStorage.setItem(STORAGE_KEY_V3, JSON.stringify({
        contractor, partners, settings, priceAdj, commissions, perDetails, equDetails,
        bankGuarantee, declaration, siteData, personnel, equipment, boqRows, boqAdjustPct,
        bidForm, bidSecurityRate, letterheadMode, printMode, procurementTier, egp,
      }));
    } catch { /* quota */ }
  }, [contractor, partners, settings, priceAdj, commissions, perDetails, equDetails, bankGuarantee, declaration, siteData, personnel, equipment, boqRows, boqAdjustPct, bidForm, bidSecurityRate, letterheadMode, printMode, procurementTier, egp]);

  useEffect(() => {
    if (localSaveTimerRef.current) clearTimeout(localSaveTimerRef.current);
    localSaveTimerRef.current = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY_V3, JSON.stringify({
          contractor, partners, settings, priceAdj, commissions, perDetails, equDetails,
          bankGuarantee, declaration, siteData, personnel, equipment, boqRows, boqAdjustPct,
          bidForm, bidSecurityRate, letterheadMode, printMode, procurementTier, egp,
        }));
      } catch { /* quota */ }
      localSaveTimerRef.current = null;
    }, 1500);
    return () => {
      if (localSaveTimerRef.current) clearTimeout(localSaveTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractor, partners, settings, priceAdj, commissions, perDetails, equDetails, bankGuarantee, declaration, siteData, personnel, equipment, boqRows, boqAdjustPct, bidForm, bidSecurityRate, letterheadMode, printMode, procurementTier, egp]);

  const selectTier = (tier: ProcurementTier) => {
    setProcurementTier(tier);
    const d = TIER_DEFAULTS[tier];
    setBidForm((prev) => ({ ...prev, bidValidityDays: d.bidValidity, bidSecurityValidityDays: d.securityValidity }));
    // Tier-aware EQC bundle default: full EQC forms only for NCB 1S2E (> 20M).
    setIncludeFullEqc(tier === "tierC-1s2e");
    setSettings((prev) => ({ ...prev, includeFullEqc: tier === "tierC-1s2e" }));
  };

  const handleSetIncludeFullEqc = (v: boolean) => {
    setIncludeFullEqc(v);
    setSettings((prev) => ({ ...prev, includeFullEqc: v }));
  };

  const handleSetShowVerifyQr = useCallback((v: boolean) => {
    setShowVerifyQr(v);
    try { localStorage.setItem("thekka-pro-show-verify-qr", v ? "true" : "false"); } catch { /* ignore */ }
    setSettings((prev) => ({ ...prev, showVerifyQr: v } as EqcSettings));
  }, []);

  // ── Pro platform: session bootstrap ──────────────────────────────────────
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      let prof: ContractorProfile | null = loadLocalProfile();
      if (!session.isDemo && session.userId) {
        try {
          const remote = await fetchProfileByUser(session.userId);
          if (remote) prof = remote;
        } catch { /* offline — local fallback */ }
      }
      if (!prof) {
        prof = defaultProfileFor(session.email, session.userId);
        // Seed identity from legacy workspace data if present
        try {
          const raw = localStorage.getItem(STORAGE_KEY_V3);
          if (raw) {
            const p = JSON.parse(raw) as Record<string, unknown>;
            if (p.contractor) {
              const c = p.contractor as ContractorData;
              prof = { ...prof, ...contractorToProfilePatch(c) };
            }
          }
        } catch { /* ignore */ }
      }
      if (cancelled) return;
      setProfile(prof);
      saveLocalProfile(prof);
      // Subscription lock: expired or suspended → lock print/export, show modal.
      // Guarded by a ref so the modal auto-opens once per login (not on every
      // profile refresh) and never reads stale state.
      if (!session.isDemo && prof) {
        const st = planStatus(prof);
        if ((st.expired || st.suspended) && !renewalShownRef.current) {
          renewalShownRef.current = true;
          setRenewalModalOpen(true);
        }
      }
      // Profile → workspace identity merge: vault identity wins over legacy
      // workspace contractor fields so letterhead/forms never show stale data.
      setContractor((prev) => {
        const fromProfile = profileToContractor(prof);
        const merged: ContractorData = { ...prev };
        (Object.keys(fromProfile) as (keyof ContractorData)[]).forEach((k) => {
          const v = fromProfile[k];
          if (v !== "" && v !== null && v !== undefined) (merged as unknown as Record<string, unknown>)[k] = v;
        });
        return merged;
      });
      if (prof.personnel?.length) setPersonnel(prof.personnel);
      if (prof.equipment?.length) setEquipment(prof.equipment);

      // Partners: remote (if authed) → local vault → legacy workspace
      let vaultPartners: PartnerEqc[] | null = null;
      if (!session.isDemo && prof.id) {
        try {
          const remote = await fetchPartners(prof.id);
          if (remote.length) vaultPartners = remote;
        } catch { /* ignore */ }
      }
      if (!vaultPartners) vaultPartners = loadLocalPartners();
      if (vaultPartners && vaultPartners.length && !cancelled) {
        setPartners(normalizePartners(vaultPartners));
      }

      // Tenders
      let remoteTenders: TenderRecord[] = [];
      if (!session.isDemo) {
        try { remoteTenders = await fetchTenders(prof.id || null, session.userId); } catch { /* ignore */ }
      }
      const localTenders = loadLocalTenders();
      const merged = remoteTenders.length ? remoteTenders : localTenders;
      if (!cancelled) {
        setTenders(merged);
        if (merged.length) setActiveTenderId(merged[0].id);
      }
      vaultBootstrappedRef.current = true;
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.userId, session?.email]);

  const handleAuthenticated = (s: ProSession) => {
    setSession(s);
    saveLocalSession(s);
  };

  const handleLogout = async () => {
    try { await supabase.auth.signOut(); } catch { /* ignore */ }
    setSession(null);
    saveLocalSession(null);
    setProfile(null);
    setTenders([]);
    setActiveTenderId(null);
  };

  const persistProfileLocal = useCallback((p: ContractorProfile) => {
    setProfile(p);
    if (profileSaveTimerRef.current) clearTimeout(profileSaveTimerRef.current);
    profileSaveTimerRef.current = setTimeout(() => {
      saveLocalProfile(p);
      profileSaveTimerRef.current = null;
    }, 1500);
  }, []);

  const flushProfileSave = useCallback(() => {
    if (profileSaveTimerRef.current) {
      clearTimeout(profileSaveTimerRef.current);
      profileSaveTimerRef.current = null;
    }
    if (profile) {
      saveLocalProfile(profile);
    }
  }, [profile]);

  // Letterhead identity edits flow back into the vault profile (debounced)
  // so the Master Vault never shows stale identity after a workspace edit.
  const identitySigRef = useRef<string>("");
  useEffect(() => {
    if (!profile || !vaultBootstrappedRef.current || isTypingRef.current) return;
    const patch = contractorToProfilePatch(contractor);
    const sig = JSON.stringify(patch);
    if (sig === identitySigRef.current) return;
    identitySigRef.current = sig;
    const timer = setTimeout(() => {
      if (isTypingRef.current) return;
      setProfile((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...patch };
        saveLocalProfile(next);
        return next;
      });
    }, 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractor]);

  // Cloud auto-sync via offline queue: debounced enqueue after bootstrap.
  // Skips the initial load (vaultBootstrappedRef) so login never overwrites
  // cloud data with stale local state. Demo stays local-only.
  useEffect(() => {
    if (!session || session.isDemo || !profile || !vaultBootstrappedRef.current || isTypingRef.current) return;
    const normalizedPartners = normalizePartners(partners);
    const sig = JSON.stringify({ p: profile, pt: normalizedPartners });
    if (sig === vaultSyncedSigRef.current) return;
    if (vaultSyncTimerRef.current) clearTimeout(vaultSyncTimerRef.current);
    setVaultSyncState("syncing");
    vaultSyncTimerRef.current = setTimeout(() => {
      // Enqueue profile upsert
      const profileRow = {
        user_id: profile.userId,
        email: profile.email,
        firm_name_en: profile.firmNameEn,
        firm_name_np: profile.firmNameNp,
        address: profile.address,
        proprietor_name: profile.proprietorName,
        proprietor_designation: profile.proprietorDesignation,
        phone: profile.phone,
        email_contact: profile.emailContact,
        pan_vat_no: profile.panVatNo,
        registration_no: profile.registrationNo,
        registration_date: profile.registrationDate,
        license_class: profile.licenseClass,
        bolpatra_id: profile.bolpatraId,
        letterhead_header: profile.letterheadHeader,
        letterhead_footer: profile.letterheadFooter,
        logo_doc: profile.logoDoc?.source === "storage" ? { path: profile.logoDoc.path, fileName: profile.logoDoc.fileName, mimeType: profile.logoDoc.mimeType, sizeBytes: profile.logoDoc.sizeBytes, uploadedAt: profile.logoDoc.uploadedAt, source: "storage" } : null,
        signature_doc: profile.signatureDoc?.source === "storage" ? { path: profile.signatureDoc.path, fileName: profile.signatureDoc.fileName, mimeType: profile.signatureDoc.mimeType, sizeBytes: profile.signatureDoc.sizeBytes, uploadedAt: profile.signatureDoc.uploadedAt, source: "storage" } : null,
        stamp_doc: profile.stampDoc?.source === "storage" ? { path: profile.stampDoc.path, fileName: profile.stampDoc.fileName, mimeType: profile.stampDoc.mimeType, sizeBytes: profile.stampDoc.sizeBytes, uploadedAt: profile.stampDoc.uploadedAt, source: "storage" } : null,
        license_renewal_fy: profile.licenseRenewalFy,
        license_renewal_status: profile.licenseRenewalStatus,
        license_expiry_date: profile.licenseExpiryDate || "",
        license_renewal_doc: profile.licenseRenewalDoc?.source === "storage" ? { path: profile.licenseRenewalDoc.path, fileName: profile.licenseRenewalDoc.fileName, mimeType: profile.licenseRenewalDoc.mimeType, sizeBytes: profile.licenseRenewalDoc.sizeBytes, uploadedAt: profile.licenseRenewalDoc.uploadedAt, source: "storage" } : null,
        tax_clearance_fy: profile.taxClearanceFy,
        tax_evidence_type: profile.taxEvidenceType,
        tax_expiry_date: profile.taxExpiryDate || null,
        tax_doc: profile.taxDoc?.source === "storage" ? { path: profile.taxDoc.path, fileName: profile.taxDoc.fileName, mimeType: profile.taxDoc.mimeType, sizeBytes: profile.taxDoc.sizeBytes, uploadedAt: profile.taxDoc.uploadedAt, source: "storage" } : null,
        audit_fy: profile.auditFy,
        audit_status: profile.auditStatus,
        audit_doc: profile.auditDoc?.source === "storage" ? { path: profile.auditDoc.path, fileName: profile.auditDoc.fileName, mimeType: profile.auditDoc.mimeType, sizeBytes: profile.auditDoc.sizeBytes, uploadedAt: profile.auditDoc.uploadedAt, source: "storage" } : null,
        letterhead_json: {
          firmNameEn: profile.firmNameEn, firmNameNp: profile.firmNameNp, address: profile.address,
          proprietorName: profile.proprietorName, proprietorDesignation: profile.proprietorDesignation,
          phone: profile.phone, emailContact: profile.emailContact, panVatNo: profile.panVatNo,
          registrationNo: profile.registrationNo, registrationDate: profile.registrationDate,
          licenseClass: profile.licenseClass, bolpatraId: profile.bolpatraId,
          letterheadHeader: profile.letterheadHeader, letterheadFooter: profile.letterheadFooter,
        },
        compliance_json: {
          licenseRenewalFy: profile.licenseRenewalFy, licenseRenewalStatus: profile.licenseRenewalStatus,
          licenseExpiryDate: profile.licenseExpiryDate, licenseRenewalDoc: profile.licenseRenewalDoc,
          taxClearanceFy: profile.taxClearanceFy, taxEvidenceType: profile.taxEvidenceType,
          taxExpiryDate: profile.taxExpiryDate, taxDoc: profile.taxDoc,
          auditFy: profile.auditFy, auditStatus: profile.auditStatus, auditDoc: profile.auditDoc,
          companyRegDoc: profile.companyRegDoc, vatPanDoc: profile.vatPanDoc,
          signatoryDoc: profile.signatoryDoc,
          logoDoc: profile.logoDoc, signatureDoc: profile.signatureDoc, stampDoc: profile.stampDoc,
        },
        financials_json: {
          auditAssets: profile.auditAssets, auditLiabilities: profile.auditLiabilities,
          auditNetWorth: profile.auditNetWorth, auditTurnoverExclVat: profile.auditTurnoverExclVat,
        },
        experiences_json: profile.experiencesJson || [],
        running_contracts_json: profile.runningContractsJson || [],
        litigations_json: profile.litigationsJson || [],
        personnel_json: profile.personnel || [],
        equipment_json: profile.equipment || [],
        audit_assets: profile.auditAssets || "",
        audit_liabilities: profile.auditLiabilities || "",
        audit_net_worth: profile.auditNetWorth || "",
        audit_turnover_excl_vat: profile.auditTurnoverExclVat || "",
        company_reg_doc: profile.companyRegDoc?.source === "storage" ? { path: profile.companyRegDoc.path, fileName: profile.companyRegDoc.fileName, mimeType: profile.companyRegDoc.mimeType, sizeBytes: profile.companyRegDoc.sizeBytes, uploadedAt: profile.companyRegDoc.uploadedAt, source: "storage" } : null,
        vat_pan_doc: profile.vatPanDoc?.source === "storage" ? { path: profile.vatPanDoc.path, fileName: profile.vatPanDoc.fileName, mimeType: profile.vatPanDoc.mimeType, sizeBytes: profile.vatPanDoc.sizeBytes, uploadedAt: profile.vatPanDoc.uploadedAt, source: "storage" } : null,
        signatory_doc: profile.signatoryDoc?.source === "storage" ? { path: profile.signatoryDoc.path, fileName: profile.signatoryDoc.fileName, mimeType: profile.signatoryDoc.mimeType, sizeBytes: profile.signatoryDoc.sizeBytes, uploadedAt: profile.signatoryDoc.uploadedAt, source: "storage" } : null,
        plan: profile.plan,
        subscription_status: profile.subscriptionStatus,
        subscription_expires_at: profile.subscriptionExpiresAt,
        plan_expires_at: profile.planExpiresAt,
        last_reminded_at: profile.lastRemindedAt || null,
        last_reminder_channel: profile.lastReminderChannel || null,
        is_active: profile.isActive,
        personnel: profile.personnel || [],
        equipment: profile.equipment || [],
      };
      enqueueSync("contractor_profile", profile.id || "new", "upsert", profileRow);

      // Enqueue partners sync (each partner as individual upsert)
      normalizedPartners.forEach((p, i) => {
        const partnerRow = {
          profile_id: profile.id,
          user_id: session.userId,
          sort_order: i,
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
        enqueueSync("contractor_partners", `${profile.id}:${i}`, "upsert", partnerRow);
      });

      vaultSyncedSigRef.current = sig;
      setVaultSyncState("synced");
      // Update queue stats
      setSyncQueueStats(getQueueStats());
    }, 1500);
    return () => {
      if (vaultSyncTimerRef.current) clearTimeout(vaultSyncTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, partners, session?.userId]);

  const handleSaveVault = useCallback(async () => {
    if (!profile || !session) return;
    const normalizedPartners = normalizePartners(partners);
    setSavingVault(true);
    try {
      saveLocalProfile(profile);
      saveLocalPartners(normalizedPartners);
      if (!session.isDemo) {
        // Enqueue to offline sync queue for immediate processing
        const profileRow = {
          user_id: profile.userId,
          email: profile.email,
          firm_name_en: profile.firmNameEn,
          firm_name_np: profile.firmNameNp,
          address: profile.address,
          proprietor_name: profile.proprietorName,
          proprietor_designation: profile.proprietorDesignation,
          phone: profile.phone,
          email_contact: profile.emailContact,
          pan_vat_no: profile.panVatNo,
          registration_no: profile.registrationNo,
          registration_date: profile.registrationDate,
          license_class: profile.licenseClass,
          bolpatra_id: profile.bolpatraId,
          letterhead_header: profile.letterheadHeader,
          letterhead_footer: profile.letterheadFooter,
          logo_doc: profile.logoDoc?.source === "storage" ? { path: profile.logoDoc.path, fileName: profile.logoDoc.fileName, mimeType: profile.logoDoc.mimeType, sizeBytes: profile.logoDoc.sizeBytes, uploadedAt: profile.logoDoc.uploadedAt, source: "storage" } : null,
          signature_doc: profile.signatureDoc?.source === "storage" ? { path: profile.signatureDoc.path, fileName: profile.signatureDoc.fileName, mimeType: profile.signatureDoc.mimeType, sizeBytes: profile.signatureDoc.sizeBytes, uploadedAt: profile.signatureDoc.uploadedAt, source: "storage" } : null,
          stamp_doc: profile.stampDoc?.source === "storage" ? { path: profile.stampDoc.path, fileName: profile.stampDoc.fileName, mimeType: profile.stampDoc.mimeType, sizeBytes: profile.stampDoc.sizeBytes, uploadedAt: profile.stampDoc.uploadedAt, source: "storage" } : null,
          license_renewal_fy: profile.licenseRenewalFy,
          license_renewal_status: profile.licenseRenewalStatus,
          license_expiry_date: profile.licenseExpiryDate || "",
          license_renewal_doc: profile.licenseRenewalDoc?.source === "storage" ? { path: profile.licenseRenewalDoc.path, fileName: profile.licenseRenewalDoc.fileName, mimeType: profile.licenseRenewalDoc.mimeType, sizeBytes: profile.licenseRenewalDoc.sizeBytes, uploadedAt: profile.licenseRenewalDoc.uploadedAt, source: "storage" } : null,
          tax_clearance_fy: profile.taxClearanceFy,
          tax_evidence_type: profile.taxEvidenceType,
          tax_expiry_date: profile.taxExpiryDate || null,
          tax_doc: profile.taxDoc?.source === "storage" ? { path: profile.taxDoc.path, fileName: profile.taxDoc.fileName, mimeType: profile.taxDoc.mimeType, sizeBytes: profile.taxDoc.sizeBytes, uploadedAt: profile.taxDoc.uploadedAt, source: "storage" } : null,
          audit_fy: profile.auditFy,
          audit_status: profile.auditStatus,
          audit_doc: profile.auditDoc?.source === "storage" ? { path: profile.auditDoc.path, fileName: profile.auditDoc.fileName, mimeType: profile.auditDoc.mimeType, sizeBytes: profile.auditDoc.sizeBytes, uploadedAt: profile.auditDoc.uploadedAt, source: "storage" } : null,
          letterhead_json: {
            firmNameEn: profile.firmNameEn, firmNameNp: profile.firmNameNp, address: profile.address,
            proprietorName: profile.proprietorName, proprietorDesignation: profile.proprietorDesignation,
            phone: profile.phone, emailContact: profile.emailContact, panVatNo: profile.panVatNo,
            registrationNo: profile.registrationNo, registrationDate: profile.registrationDate,
            licenseClass: profile.licenseClass, bolpatraId: profile.bolpatraId,
            letterheadHeader: profile.letterheadHeader, letterheadFooter: profile.letterheadFooter,
          },
          compliance_json: {
            licenseRenewalFy: profile.licenseRenewalFy, licenseRenewalStatus: profile.licenseRenewalStatus,
            licenseExpiryDate: profile.licenseExpiryDate, licenseRenewalDoc: profile.licenseRenewalDoc,
            taxClearanceFy: profile.taxClearanceFy, taxEvidenceType: profile.taxEvidenceType,
            taxExpiryDate: profile.taxExpiryDate, taxDoc: profile.taxDoc,
            auditFy: profile.auditFy, auditStatus: profile.auditStatus, auditDoc: profile.auditDoc,
            companyRegDoc: profile.companyRegDoc, vatPanDoc: profile.vatPanDoc,
            signatoryDoc: profile.signatoryDoc,
            logoDoc: profile.logoDoc, signatureDoc: profile.signatureDoc, stampDoc: profile.stampDoc,
          },
          financials_json: {
            auditAssets: profile.auditAssets, auditLiabilities: profile.auditLiabilities,
            auditNetWorth: profile.auditNetWorth, auditTurnoverExclVat: profile.auditTurnoverExclVat,
          },
          experiences_json: profile.experiencesJson || [],
          running_contracts_json: profile.runningContractsJson || [],
          litigations_json: profile.litigationsJson || [],
          personnel_json: profile.personnel || [],
          equipment_json: profile.equipment || [],
          audit_assets: profile.auditAssets || "",
          audit_liabilities: profile.auditLiabilities || "",
          audit_net_worth: profile.auditNetWorth || "",
          audit_turnover_excl_vat: profile.auditTurnoverExclVat || "",
          company_reg_doc: profile.companyRegDoc?.source === "storage" ? { path: profile.companyRegDoc.path, fileName: profile.companyRegDoc.fileName, mimeType: profile.companyRegDoc.mimeType, sizeBytes: profile.companyRegDoc.sizeBytes, uploadedAt: profile.companyRegDoc.uploadedAt, source: "storage" } : null,
          vat_pan_doc: profile.vatPanDoc?.source === "storage" ? { path: profile.vatPanDoc.path, fileName: profile.vatPanDoc.fileName, mimeType: profile.vatPanDoc.mimeType, sizeBytes: profile.vatPanDoc.sizeBytes, uploadedAt: profile.vatPanDoc.uploadedAt, source: "storage" } : null,
          signatory_doc: profile.signatoryDoc?.source === "storage" ? { path: profile.signatoryDoc.path, fileName: profile.signatoryDoc.fileName, mimeType: profile.signatoryDoc.mimeType, sizeBytes: profile.signatoryDoc.sizeBytes, uploadedAt: profile.signatoryDoc.uploadedAt, source: "storage" } : null,
          plan: profile.plan,
          subscription_status: profile.subscriptionStatus,
          subscription_expires_at: profile.subscriptionExpiresAt,
          plan_expires_at: profile.planExpiresAt,
          last_reminded_at: profile.lastRemindedAt || null,
          last_reminder_channel: profile.lastReminderChannel || null,
          is_active: profile.isActive,
          personnel: profile.personnel || [],
          equipment: profile.equipment || [],
        };
        enqueueSync("contractor_profile", profile.id || "new", "upsert", profileRow);

        // Enqueue partners sync
        normalizedPartners.forEach((p, i) => {
          const partnerRow = {
            profile_id: profile.id,
            user_id: session.userId,
            sort_order: i,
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
          enqueueSync("contractor_partners", `${profile.id}:${i}`, "upsert", partnerRow);
        });

        // Trigger immediate flush if online
        if (navigator.onLine) {
          void flushSyncQueue();
        }

        toast.success(uiLang === "np" ? "भल्ट क्लाउडमा सिङ्क भयो ☁️" : "Vault synced to cloud ☁️");
      } else {
        toast.success(uiLang === "np" ? "भल्ट स्थानीय रूपमा सेभ भयो (Demo Sandbox) 💾" : "Vault saved locally (Demo Sandbox) 💾");
      }
    } catch {
      toast.error(uiLang === "np" ? "क्लाउड सिङ्क असफल — डाटा स्थानीय रूपमा राखिएको छ। जडान जाँचेर फेरि प्रयास गर्नुहोस्।" : "Cloud sync failed — data kept locally. Check connection and retry.");
    } finally {
      setSavingVault(false);
      setSyncQueueStats(getQueueStats());
    }
  }, [profile, partners, session, uiLang]);

  const applyTenderToWorkspace = useCallback((t: TenderRecord) => {
    setContractor((prev) => ({
      ...prev,
      employerName: t.employerName,
      contractId: t.contractId,
      projectName: t.projectName,
      estimatedCost: t.estimatedCost,
    }));
    setSettings(t.settings);
    setBidForm(t.bidForm);
    setPriceAdj(t.priceAdj);
    setBoqRows(t.boqRows);
    setBoqAdjustPct(t.boqAdjustPct);
    setCommissions(t.commissions);
    setBankGuarantee(t.bankGuarantee);
    setDeclaration(t.declaration);
    setSiteData(t.siteData);
    setPersonnel(t.personnel);
    setEquipment(t.equipment);
    setPerDetails(t.perDetails);
    setEquDetails(t.equDetails);
    setEgp(t.egp);
    setBidSecurityRate(t.bidSecurityRate);
    setLetterheadMode(t.letterheadMode);
    setPrintMode(t.printMode);
    setProcurementTier(t.procurementTier);
    // Restore the saved print-bundle toggle (settings JSON mirror), falling
    // back to the tier default for tenders saved before the toggle existed.
    // setSettings above already applied t.settings; sync the resolved value
    // so the fallback persists on the next auto-save.
    const savedEqc = (t.settings as unknown as Record<string, unknown>)?.includeFullEqc;
    const resolvedEqc = typeof savedEqc === "boolean" ? savedEqc : t.procurementTier === "tierC-1s2e";
    setIncludeFullEqc(resolvedEqc);
    setSettings((prev) => ({ ...prev, includeFullEqc: resolvedEqc }));
    const savedQr = (t.settings as unknown as Record<string, unknown>)?.showVerifyQr;
    const resolvedQr = typeof savedQr === "boolean" ? savedQr : true;
    setShowVerifyQr(resolvedQr);
    try { localStorage.setItem("thekka-pro-show-verify-qr", resolvedQr ? "true" : "false"); } catch { /* ignore */ }
    setSettings((prev) => ({ ...prev, showVerifyQr: resolvedQr }));
    setActiveTenderId(t.id);
  }, []);

  const collectWorkspaceTender = useCallback((base: TenderRecord): TenderRecord => ({
    ...base,
    contractId: contractor.contractId,
    projectName: contractor.projectName,
    employerName: contractor.employerName,
    estimatedCost: contractor.estimatedCost,
    procurementTier,
    settings: { ...settings, includeFullEqc, showVerifyQr },
    bidForm, priceAdj, boqRows, boqAdjustPct, commissions,
    bankGuarantee, declaration, siteData, personnel, equipment,
    perDetails, equDetails, egp, bidSecurityRate, letterheadMode, printMode,
    includeFullEqc,
    updatedAt: new Date().toISOString(),
  }), [contractor, procurementTier, settings, includeFullEqc, showVerifyQr, bidForm, priceAdj, boqRows, boqAdjustPct, commissions, bankGuarantee, declaration, siteData, personnel, equipment, perDetails, equDetails, egp, bidSecurityRate, letterheadMode, printMode]);

  const handleCreateTender = useCallback(async (contractId: string, projectName: string, employerName: string, estimatedCost: string, mode: "single" | "jv", submissionDeadline?: string | null) => {
    if (!profile || !session) return;
    // Subscription gatekeeper — computed from the live profile (not the
    // render-scoped `isLocked` below) so this callback never reads a
    // stale or not-yet-initialized value.
    const st = planStatus(profile);
    if (st.expired || st.suspended) {
      setRenewalModalOpen(true);
      return;
    }
    const t = blankTender(profile.id || null, session.userId);
    t.contractId = contractId;
    t.projectName = projectName;
    t.employerName = employerName;
    t.estimatedCost = estimatedCost;
    t.biddingMode = mode;
    t.submissionDeadline = submissionDeadline || null;
    t.egp = { ...t.egp, biddingMode: mode };
    // Seed PER/EQU from the vault master roster (Step 6)
    if (profile.personnel?.length) t.personnel = profile.personnel;
    if (profile.equipment?.length) t.equipment = profile.equipment;
    // Auto-sync: identity from vault, partners already shared via vault state
    setContractor((prev) => ({
      ...prev,
      ...profileToContractor(profile),
      employerName, contractId, projectName, estimatedCost,
    }));
    setEgp((prev) => ({ ...prev, biddingMode: mode }));
    if (mode === "jv" && partners.length < 2) {
      setPartners((prev) => normalizePartners([...prev, blankPartner(`p${prev.length + 1}`)]));
    }
    const next = [t, ...tenders];
    setTenders(next);
    saveLocalTenders(next);
    tenderOpenedRef.current = true;
    setActiveTenderId(t.id);
    if (!session.isDemo) {
      try {
        const saved = await upsertTender(t);
        setTenders((prev) => prev.map((x) => (x.id === t.id ? saved : x)));
        saveLocalTenders(next.map((x) => (x.id === t.id ? saved : x)));
        setActiveTenderId(saved.id);
      } catch { /* local copy retained */ }
    }
    setProTab("dashboard");
  }, [profile, session, partners.length, tenders]);

  const handleOpenTender = useCallback((id: string) => {
    const t = tenders.find((x) => x.id === id);
    if (!t) return;
    tenderOpenedRef.current = true;
    applyTenderToWorkspace(t);
    setProTab("letterhead");
    toast.success(uiLang === "np" ? `ठेक्का खोलियो — भल्ट डाटा आफैं सिङ्क भयो: ${t.projectName}` : `Tender opened — vault data auto-synced: ${t.projectName}`);
  }, [tenders, applyTenderToWorkspace, uiLang]);

  const handleUpdateTenderMeta = useCallback(async (id: string, patch: Partial<TenderRecord>) => {
    const next = tenders.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: new Date().toISOString() } : x));
    setTenders(next);
    saveLocalTenders(next);
    const updated = next.find((x) => x.id === id);
    if (updated && session && !session.isDemo) {
      try { await upsertTender(updated); } catch { /* local retained */ }
    }
  }, [tenders, session]);

  const handleDeleteTender = useCallback(async (id: string) => {
    const next = tenders.filter((x) => x.id !== id);
    setTenders(next);
    saveLocalTenders(next);
    if (activeTenderId === id) setActiveTenderId(next[0]?.id ?? null);
    if (session && !session.isDemo) {
      try { await deleteTenderRemote(id); } catch { /* ignore */ }
    }
    toast.success(uiLang === "np" ? "ठेक्का मेटाइयो।" : "Tender deleted.");
  }, [tenders, activeTenderId, session, uiLang]);

  // Auto-save active tender workspace changes (debounced).
  // Guard: only persist after the user has actually opened/created a tender
  // in this session — never overwrite a stored tender with legacy workspace
  // state on first load. The base tender is re-read inside the timer so a
  // status/deadline edit made in the meantime is never clobbered.
  useEffect(() => {
    if (!session || !activeTenderId || !tenderOpenedRef.current) return;
    const timer = setTimeout(() => {
      setTenders((prev) => {
        const base = prev.find((x) => x.id === activeTenderId);
        if (!base) return prev;
        const updated = collectWorkspaceTender(base);
        const next = prev.map((x) => (x.id === updated.id ? updated : x));
        saveLocalTenders(next);
        if (!session.isDemo) {
          // Enqueue to offline sync queue for idempotent upsert
          const tenderRow = {
            profile_id: updated.profileId,
            user_id: updated.userId,
            contract_id: updated.contractId,
            project_name: updated.projectName,
            employer_name: updated.employerName,
            estimated_cost: updated.estimatedCost,
            procurement_tier: updated.procurementTier,
            bidding_mode: updated.biddingMode,
            settings: updated.settings,
            bid_form: updated.bidForm,
            price_adj: updated.priceAdj,
            boq_rows: updated.boqRows,
            boq_adjust_pct: updated.boqAdjustPct,
            commissions: updated.commissions,
            bank_guarantee: updated.bankGuarantee,
            declaration: updated.declaration,
            site_data: updated.siteData,
            personnel: updated.personnel,
            equipment: updated.equipment,
            per_details: updated.perDetails,
            equ_details: updated.equDetails,
            egp: updated.egp,
            bid_security_rate: updated.bidSecurityRate,
            letterhead_mode: updated.letterheadMode,
            print_mode: updated.printMode,
            submission_deadline: updated.submissionDeadline || null,
            status: updated.status || "draft",
            quoted_amount: updated.quotedAmount || "",
            result_note: updated.resultNote || "",
          };
          enqueueSync("contractor_tender", updated.id, "upsert", tenderRow);
          setSyncQueueStats(getQueueStats());
        }
        return next;
      });
    }, 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractor, settings, bidForm, priceAdj, boqRows, boqAdjustPct, commissions, bankGuarantee, declaration, siteData, personnel, equipment, perDetails, equDetails, egp, bidSecurityRate, letterheadMode, printMode, procurementTier, activeTenderId]);

  const estimatedCostNum = parseMoney(contractor.estimatedCost);
  const quotedBidNum = parseMoney(bidForm.quotedBidAmount);
  const isTierA = procurementTier === "tierA-sealed";
  const isTierB = procurementTier === "tierB-1s1e";
  const isTierC = procurementTier === "tierC-1s2e";
  const isTwoEnvelope = isTierC;
  // PPMO SBD Revised Dec 2026 — NCB Works up to NRs. 20 Million
  // (Without Qualification Requirement): FIN-1, AACT (FIN-2), Cash Flow
  // (FIN-3), Bid Capacity (FIN-5) and EXP-1 warnings are hidden entirely;
  // only statutory checks apply. Also true for Sealed Quotation (<= 2M).
  const withoutQualification = isTierA || isTierB;
  // Estimate 0/empty → calm neutral prompt instead of false shortfall alerts.
  const estimateMissing = !contractor.estimatedCost.trim() || estimatedCostNum <= 0;
  const belowPct = estimatedCostNum > 0 && quotedBidNum > 0 ? ((estimatedCostNum - quotedBidNum) / estimatedCostNum) * 100 : 0;
  const isLowBidDisqualified = belowPct > 30;

  const combined = calcCombined(partners, settings, estimatedCostNum, quotedBidNum);
  const eachPct = parseMoney(settings.eachPartnerPct) || 25;
  const onePct = parseMoney(settings.onePartnerPct) || 40;
  const bestK = Math.min(10, Math.max(1, parseInt(settings.bestK, 10) || 3));
  const minAact = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0;
  const minFin3 = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.fin3Total)) : 0;
  const minBidCap = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.bidCapacity)) : 0;
  const aactPass = combined.combinedAact >= combined.requiredAact && minAact >= combined.requiredAact * eachPct / 100 && combined.maxAact >= combined.requiredAact * onePct / 100;
  const expPass = combined.maxExpEscalated >= combined.expOneRequired && combined.perPartner.every((c) => c.expRatePass) && (!settings.complexWork || combined.minExpEachEscalated >= combined.expEachRequired);
  const financialPass = combined.combinedFin3 >= combined.requiredCashFlow && minFin3 >= combined.requiredCashFlow * eachPct / 100 && combined.maxFin3 >= combined.requiredCashFlow * onePct / 100;
  const bidCapacityPass = combined.combinedBidCapacity >= combined.requiredBidCapacity && minBidCap >= combined.requiredBidCapacity * eachPct / 100 && combined.maxBidCapacity >= combined.requiredBidCapacity * onePct / 100;
  const multiLotPass = !settings.multiLot || (combined.combinedAact >= combined.multiLotAactRequired && combined.maxExpEscalated >= combined.multiLotExpRequired && combined.combinedFin3 >= combined.multiLotCashRequired && combined.combinedBidCapacity >= combined.multiLotBidCapRequired);
  const eqcAllPass = combined.perPartner.every((c) => c.netWorthPass && c.runningPass && c.litPass) && aactPass && expPass && financialPass && bidCapacityPass && multiLotPass;

  // PPMO Sep 2026: Bid Security ~2.5% of estimate excl. VAT; fall back to quoted bid if estimate is 0/empty
    const bidSecurityRateNum = parseFloat(bidSecurityRate) || 2.5;
    const bidSecurityCalc = estimatedCostNum > 0 ? calcBidSecurity(estimatedCostNum, bidSecurityRateNum) : (quotedBidNum * bidSecurityRateNum) / 100;
    // PPMO Sep 2026 Performance Security: 5% of bid price; note if bid >15% below estimate
    const { amount: performanceSecurityAmount, note: performanceSecurityNote } = calcPerformanceSecurity(quotedBidNum, estimatedCostNum, belowPct);
    const frontLoadingAdditional = belowPct > 15 && estimatedCostNum > 0 && quotedBidNum > 0
      ? 0.5 * (0.85 * estimatedCostNum - quotedBidNum) : 0;
  const bidValidityDaysNum = parseInt(bidForm.bidValidityDays, 10) || 0;
  const bidSecurityValidityDaysNum = parseInt(bidForm.bidSecurityValidityDays, 10) || 0;
  const minBidSecurityValidity = bidValidityDaysNum + 30;
  const bidSecurityValidityPass = bidValidityDaysNum > 0 && bidSecurityValidityDaysNum >= minBidSecurityValidity;
  const bgAmount = parseMoney(bankGuarantee.amount);
  const bgValidityOk = (() => {
    if (!bankGuarantee.validityDate || bidValidityDaysNum <= 0) return false;
    const expiry = new Date(bankGuarantee.validityDate + "T00:00:00").getTime();
    const required = new Date(Date.now() + (bidValidityDaysNum + 30) * 86400000).getTime();
    return expiry >= required;
  })();
  const bgPass = bankGuarantee.bankName.trim() !== "" && bankGuarantee.guaranteeNo.trim() !== "" && bgAmount > 0 && bgValidityOk;
  const runningContractsNum = parseInt(declaration.runningContracts, 10) || 0;
  const saturationPass = runningContractsNum < 5;
  const boqTotal = boqRows.reduce((s, r) => s + parseMoney(r.qty) * parseMoney(r.rate), 0);
  const boqAdjustNum = parseFloat(boqAdjustPct) || 0;
  const boqAdjustedTotal = boqTotal * (1 + boqAdjustNum / 100);

  const isJV = egp.biddingMode === "jv";
  const jvShareTotal = partners.reduce((s, x) => s + (parseFloat(x.share) || 0), 0);
  const jvShareValid = !isJV || Math.abs(jvShareTotal - 100) < 0.01;
  const authorizedRepName = egp.authorizedRepName.trim() || contractor.proprietorName;
  const authorizedRepDesignation = egp.authorizedRepDesignation.trim() || contractor.proprietorDesignation;

  // Master Vault PDF gate — e-GP rows 3–7 auto-sync only when the actual
  // PDF/JPG/PNG is uploaded in the vault (and license/tax are still valid).
  const vaultGate = (() => {
    if (!profile) return undefined;
    const daysUntil = (d: string) => {
      if (!d) return null;
      const t = new Date(d + "T00:00:00").getTime();
      if (isNaN(t)) return null;
      return Math.round((t - new Date(new Date().toDateString()).getTime()) / 86400000);
    };
    const licDays = daysUntil(profile.licenseExpiryDate);
    const taxDays = daysUntil(profile.taxExpiryDate);
    const isExtension = profile.taxEvidenceType === "IRD Time Extension (म्याद थप)";
    return {
      companyRegDoc: !!profile.companyRegDoc,
      vatPanDoc: !!profile.vatPanDoc,
      licenseRenewalDoc: !!profile.licenseRenewalDoc,
      licenseValid: profile.licenseRenewalStatus !== "Expired" && (licDays === null || licDays >= 0),
      taxDoc: !!profile.taxDoc,
      taxValid: taxDays === null || taxDays >= 0,
      taxEvidenceLabel: isExtension
        ? "IRD Time Extension Letter (म्याद थप पत्र)"
        : profile.taxEvidenceType === "Tax Return Submission Evidence"
          ? "Tax Return Submission Evidence (आय विवरण पेस गरेको प्रमाण)"
          : "Tax Clearance Certificate (कर चुक्ता प्रमाणपत्र)",
      taxDaysLeft: taxDays,
      signatoryDoc: !!profile.signatoryDoc,
      auditDoc: !!profile.auditDoc,
    };
  })();

  const egpBuilt = buildEgpItems({
    egp, isJV, bgPass,
    bidSecurityAmountNum: parseMoney(bidForm.bidSecurityAmount),
    minBidSecurityValidity,
    registrationNo: contractor.registrationNo,
    panVatNo: contractor.panVatNo,
    aactPass, expPass, boqTotal,
    partnerNames: partners.map((p) => p.name),
    jvShareValid, jvShareTotal,
    vault: vaultGate,
  });

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]; if (!file) return;
          // 5 MB max file size validation
          const maxBytes = 5 * 1024 * 1024;
          if (file.size > maxBytes) {
            toast.error(uiLang === "np" ? `लोगो फाइल 5MB बाट बड़ी छ — अधिकतम 5MB मात्र अनुमत छ।` : `Logo file exceeds 5MB — maximum 5MB allowed.`);
            setUploadingLogo(false); e.currentTarget.value = "";
            return;
          }
          setUploadingLogo(true);
      try {
        const doc = await uploadLogo(file, { userId: session.userId, isDemo: session.isDemo });
        setContractor((prev) => ({ ...prev, logoDoc: doc }));
        toast.success(uiLang === "np" ? `कम्पनी लोगो भल्टमा अपलोड भयो ☁️` : `Company logo uploaded to vault ☁️`);
      } catch { toast.error(uiLang === "np" ? "लोगो अपलोड गर्न असफल भयो" : "Failed to upload logo"); }
      finally { setUploadingLogo(false); e.currentTarget.value = ""; }
    };
 
    const handleSignatureUpload = async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]; if (!file) return;
          // 5 MB max file size validation
          const maxBytes = 5 * 1024 * 1024;
          if (file.size > maxBytes) {
            toast.error(uiLang === "np" ? `सही फाइल 5MB बाट बड़ी छ — अधिकतम 5MB मात्र अनुमत छ।` : `Signature file exceeds 5MB — maximum 5MB allowed.`);
            setUploadingSig(false); e.currentTarget.value = "";
            return;
          }
          setUploadingSig(true);
      try {
        const result = await removeWhiteBackground(file);
        const res = await fetch(result.dataUrl);
        const blob = await res.blob();
        const fileToUpload = new File([blob], `signature-${Date.now()}.png`, { type: "image/png" });
        const doc = await uploadSignature(fileToUpload, { userId: session.userId, isDemo: session.isDemo });
        setContractor((prev) => ({ ...prev, signatureDoc: doc }));
        toast.success(uiLang === "np" ? `सही भल्टमा अपलोड भयो ☁️ (${result.sizeKB} KB)` : `Signature uploaded to vault ☁️ (${result.sizeKB} KB)`);
      } catch { toast.error(uiLang === "np" ? "सहीको तस्बिर प्रशोधन वा अपलोड गर्न असफल भयो" : "Failed to process or upload signature image"); }
      finally { setUploadingSig(false); e.currentTarget.value = ""; }
    };
    const handleStampUpload = async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]; if (!file) return;
          // 5 MB max file size validation
          const maxBytes = 5 * 1024 * 1024;
          if (file.size > maxBytes) {
            toast.error(uiLang === "np" ? `छाप फाइल 5MB बाट बड़ी छ — अधिकतम 5MB मात्र अनुमत छ।` : `Stamp file exceeds 5MB — maximum 5MB allowed.`);
            setUploadingStamp(false); e.currentTarget.value = "";
            return;
          }
          setUploadingStamp(true);
      try {
        const result = await removeWhiteBackground(file);
        const res = await fetch(result.dataUrl);
        const blob = await res.blob();
        const fileToUpload = new File([blob], `stamp-${Date.now()}.png`, { type: "image/png" });
        const doc = await uploadStamp(fileToUpload, { userId: session.userId, isDemo: session.isDemo });
        setContractor((prev) => ({ ...prev, stampDoc: doc }));
        toast.success(uiLang === "np" ? `कम्पनी छाप भल्टमा अपलोड भयो ☁️ (${result.sizeKB} KB)` : `Company stamp uploaded to vault ☁️ (${result.sizeKB} KB)`);
      } catch { toast.error(uiLang === "np" ? "छापको तस्बिर प्रशोधन वा अपलोड गर्न असफल भयो" : "Failed to process or upload stamp image"); }
      finally { setUploadingStamp(false); e.currentTarget.value = ""; }
    };
  const plan = profile ? planStatus(profile) : null;
  const isLocked = plan ? (plan.expired || plan.suspended) : false;

  const handlePrint = useCallback(() => {
    if (isLocked) {
      setRenewalModalOpen(true);
      return;
    }
    // QR Verification Ownership Guard: ensure the active tender belongs to
    // the authenticated contractor profile before upserting to verified_documents.
    const activeTender = tenders.find((t) => t.id === activeTenderId);
    if (!activeTender || (!activeTender.profileId && !activeTender.userId)) {
      toast.error(uiLang === "np" ? "सक्रिय ठेक्का यहाँ छैन — कृपया ठेक्का खोलीं गर्नुहोस्।" : "No active tender — please open a tender first.");
      return;
    }
    if (activeTender.profileId && activeTender.profileId !== profile.id) {
      toast.error(uiLang === "np" ? "त्यो ठेक्का तपाईंको नाहीं छ — केवल ठेक्काको मालिकले छाप र निर्यात गर्न सक्छ।" : "That tender does not belong to you — only the tender owner can print/export.");
      return;
    }
    if (activeTender.userId && activeTender.userId !== session.userId) {
      toast.error(uiLang === "np" ? "त्यो ठेक्का तपाईंको नाहीं छ — केवल ठेक्काको मालिकले छाप र निर्यात गर्न सक्छ।" : "That tender does not belong to you — only the tender owner can print/export.");
      return;
    }
    // Build deterministic verification record and upsert to public
    // verified_documents table (keyed by verify_code = TS-...). This is
    // the source of truth for the public QR verification portal.
    const rec = buildVerificationRecord({
      firmName: contractor.firmNameEn || contractor.firmNameNp,
      panVat: contractor.panVatNo,
      contractId: contractor.contractId,
      employer: contractor.employerName,
      quotedAmount: quotedBidNum,
      eqcPass: eqcAllPass,
    });
    try {
      registerVerification(rec);
    } catch { /* ignore */ }
    // Upsert full snapshot to Supabase verified_documents (best-effort).
    const snapshot = {
      contractId: contractor.contractId,
      projectName: contractor.projectName,
      employerName: contractor.employerName,
      firmNameEn: contractor.firmNameEn,
      firmNameNp: contractor.firmNameNp,
      panVat: contractor.panVatNo,
      regNo: contractor.registrationNo,
      proprietor: contractor.proprietorName,
      designation: contractor.proprietorDesignation,
      phone: contractor.phone,
      email: contractor.email,
      address: contractor.address,
      estimate: estimatedCostNum,
      quoted: quotedBidNum,
      bidValidity: bidForm.bidValidityDays,
      bidSecurityValidity: bidForm.bidSecurityValidityDays,
      bidSecurityAmount: bidForm.bidSecurityAmount,
      performanceSecurityAmount: bidForm.performanceSecurityAmount,
      tierLabel: TIER_LABELS[procurementTier],
      isTwoEnvelope, isTierA, isJV,
      partners, settings, priceAdj,
      personnel, equipment, perDetails, equDetails,
      boqRows, boqAdjustPct,
      authorizedRepName, authorizedRepDesignation,
      poaPlace: egp.poaPlace, poaDate: egp.poaDate,
      jvAgreementDate: egp.jvAgreementDate, jvAgreementPlace: egp.jvAgreementPlace,
      declarationDate: declaration.declarationDate, declarationPlace: declaration.declarationPlace,
      procurementTier, includeFullEqc,
      egpScore: egpBuilt.score, egpReady: egpBuilt.readyForScore, egpTotal: egpBuilt.totalForScore, egpRisk: egpBuilt.nonResponsiveRisk,
      egpTechItems: egpBuilt.techItems, egpPriceItems: egpBuilt.priceItems, jvPartnerDocs: egp.jvPartnerDocs,
      belowPct, isLowBidDisqualified,
      performanceSecurityCalc: performanceSecurityAmount, bidSecurityCalc, bidSecurityRate: bidSecurityRateNum,
      frontLoadingAdditional,
      lots: settings.lots.map((l) => ({ name: l.name, estimateV: l.estimateV, quoted: l.quoted })),
      commissions,
      methodStatement: siteData.methodStatement, mobilizationSchedule: siteData.mobilizationSchedule,
      printMode, letterheadMode,
    };
    try {
      upsertVerifiedDocument({
        verifyCode: rec.code,
        contractId: contractor.contractId,
        projectTitle: contractor.projectName || null,
        procuringEntity: contractor.employerName || null,
        firmNameEn: contractor.firmNameEn || null,
        firmNameNp: contractor.firmNameNp || null,
        panVat: contractor.panVatNo || null,
        regNo: contractor.registrationNo || null,
        signatoryName: contractor.proprietorName || null,
        quotedAmount: quotedBidNum || null,
        snapshotJson: snapshot,
      });
    } catch { /* ignore */ }
    setIsPrinting(true);
    // 350ms gives the async SVG QR generation time to paint before the
    // print snapshot is taken (same pattern as handlePrintTender).
    setTimeout(() => { window.print(); setIsPrinting(false); }, 350);
  }, [isLocked, contractor, quotedBidNum, eqcAllPass, estimatedCostNum, bidForm, procurementTier, TIER_LABELS, isTwoEnvelope, isTierA, isJV, partners, settings, priceAdj, personnel, equipment, perDetails, equDetails, boqRows, boqAdjustPct, authorizedRepName, authorizedRepDesignation, egp, declaration, includeFullEqc, egpBuilt, belowPct, isLowBidDisqualified, performanceSecurityAmount, bidSecurityCalc, bidSecurityRateNum, frontLoadingAdditional, commissions, siteData, printMode, letterheadMode]);

  /* Print a specific tender from the dashboard table: open it into the
     workspace (auto-save guard keeps the stored record intact), then
     print the Section IV pack. */
  const handlePrintTender = useCallback((id: string) => {
    const t = tenders.find((x) => x.id === id);
    if (!t) return;
    if (isLocked) {
      setRenewalModalOpen(true);
      return;
    }
    tenderOpenedRef.current = true;
    applyTenderToWorkspace(t);
    setProTab("print-export");
    const rec = buildVerificationRecord({
      firmName: contractor.firmNameEn || contractor.firmNameNp,
      panVat: contractor.panVatNo,
      contractId: t.contractId,
      employer: t.employerName,
      quotedAmount: parseMoney(t.bidForm.quotedBidAmount),
      eqcPass: eqcAllPass,
    });
    try {
      registerVerification(rec);
    } catch { /* ignore */ }
    const snapshot = {
      contractId: t.contractId,
      projectName: t.projectName,
      employerName: t.employerName,
      firmNameEn: contractor.firmNameEn,
      firmNameNp: contractor.firmNameNp,
      panVat: contractor.panVatNo,
      regNo: contractor.registrationNo,
      proprietor: contractor.proprietorName,
      designation: contractor.proprietorDesignation,
      phone: contractor.phone,
      email: contractor.email,
      address: contractor.address,
      estimate: estimatedCostNum,
      quoted: parseMoney(t.bidForm.quotedBidAmount),
      bidValidity: bidForm.bidValidityDays,
      bidSecurityValidity: bidForm.bidSecurityValidityDays,
      bidSecurityAmount: bidForm.bidSecurityAmount,
      performanceSecurityAmount: bidForm.performanceSecurityAmount,
      tierLabel: TIER_LABELS[procurementTier],
      isTwoEnvelope, isTierA, isJV,
      partners, settings, priceAdj,
      personnel, equipment, perDetails, equDetails,
      boqRows, boqAdjustPct,
      authorizedRepName, authorizedRepDesignation,
      poaPlace: egp.poaPlace, poaDate: egp.poaDate,
      jvAgreementDate: egp.jvAgreementDate, jvAgreementPlace: egp.jvAgreementPlace,
      declarationDate: declaration.declarationDate, declarationPlace: declaration.declarationPlace,
      procurementTier, includeFullEqc,
      egpScore: egpBuilt.score, egpReady: egpBuilt.readyForScore, egpTotal: egpBuilt.totalForScore, egpRisk: egpBuilt.nonResponsiveRisk,
      egpTechItems: egpBuilt.techItems, egpPriceItems: egpBuilt.priceItems, jvPartnerDocs: egp.jvPartnerDocs,
      belowPct, isLowBidDisqualified,
      performanceSecurityCalc: performanceSecurityAmount, bidSecurityCalc, bidSecurityRate: bidSecurityRateNum,
      frontLoadingAdditional,
      lots: settings.lots.map((l) => ({ name: l.name, estimateV: l.estimateV, quoted: l.quoted })),
      commissions,
      methodStatement: siteData.methodStatement, mobilizationSchedule: siteData.mobilizationSchedule,
      printMode, letterheadMode,
    };
    try {
      upsertVerifiedDocument({
        verifyCode: rec.code,
        contractId: t.contractId,
        projectTitle: t.projectName || null,
        procuringEntity: t.employerName || null,
        firmNameEn: contractor.firmNameEn || null,
        firmNameNp: contractor.firmNameNp || null,
        panVat: contractor.panVatNo || null,
        regNo: contractor.registrationNo || null,
        signatoryName: contractor.proprietorName || null,
        quotedAmount: parseMoney(t.bidForm.quotedBidAmount) || null,
        snapshotJson: snapshot,
      });
    } catch { /* ignore */ }
    setIsPrinting(true);
    setTimeout(() => { window.print(); setIsPrinting(false); }, 350);
  }, [tenders, isLocked, applyTenderToWorkspace, contractor, eqcAllPass, estimatedCostNum, bidForm, procurementTier, TIER_LABELS, isTwoEnvelope, isTierA, isJV, partners, settings, priceAdj, personnel, equipment, perDetails, equDetails, boqRows, boqAdjustPct, authorizedRepName, authorizedRepDesignation, egp, declaration, includeFullEqc, egpBuilt, belowPct, isLowBidDisqualified, performanceSecurityAmount, bidSecurityCalc, bidSecurityRateNum, frontLoadingAdditional, commissions, siteData, printMode, letterheadMode]);

  /* Live e-GP Bid Tracker → "Create Bid Docs": pre-fill the document
     generator (Contract ID / Project Name / Procuring Entity) from the
     tracked tender and jump straight to the Section IV forms tab
     (Power of Attorney / Self-Declaration / JV live there). */
  const handleCreateBidDocs = useCallback((t: TrackedTender) => {
    setContractor((prev) => ({
      ...prev,
      contractId: t.contractId || prev.contractId,
      projectName: t.projectTitle || prev.projectName,
      employerName: t.procuringEntity || prev.employerName,
    }));
    setProTab("forms");
    toast.success(uiLang === "np"
      ? `बिड कागजात तयार — Contract ID, Project र Entity भरियो: ${t.contractId}`
      : `Bid docs ready — Contract ID, Project and Entity pre-filled: ${t.contractId}`);
  }, [uiLang]);

  /* Sidebar "+ New Tender" shortcut: jump to the dashboard create dialog. */
  const handleSidebarNewTender = useCallback(() => {
    setProTab("dashboard");
    setTimeout(() => {
      const btn = document.querySelector<HTMLButtonElement>("[data-new-tender-cta]");
      if (btn) btn.click();
    }, 80);
  }, []);

  const handleUiLangChange = useCallback((lang: UiLang) => {
    setUiLang(lang);
    try { localStorage.setItem("thekka-pro-ui-lang", lang); } catch { /* ignore */ }
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem("thekka-pro-sidebar", next ? "collapsed" : "expanded"); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const handleExportExcel = useCallback(() => {
    if (isLocked) {
      setRenewalModalOpen(true);
      return;
    }
    // QR Verification Ownership Guard: ensure the active tender belongs to
    // the authenticated contractor profile before upserting to verified_documents.
    const activeTender = tenders.find((t) => t.id === activeTenderId);
    if (!activeTender || (!activeTender.profileId && !activeTender.userId)) {
      toast.error(uiLang === "np" ? "सक्रिय ठेक्का यहाँ छैन — कृपया ठेक्का खोलीं गर्नुहोस्।" : "No active tender — please open a tender first.");
      return;
    }
    if (activeTender.profileId && activeTender.profileId !== profile.id) {
      toast.error(uiLang === "np" ? "त्यो ठेक्का तपाईंको नाहींछ — केवल ठेक्काको मालिकले छाप र निर्यात गर्न सक्छ।" : "That tender does not belong to you — only the tender owner can print/export.");
      return;
    }
    if (activeTender.userId && activeTender.userId !== session.userId) {
      toast.error(uiLang === "np" ? "त्यो ठेक्का तपाईंको नाहींछ — केवल ठेक्काको मालिकले छाप र निर्यात गर्न सक्छ।" : "That tender does not belong to you — only the tender owner can print/export.");
      return;
    }
    const rec = buildVerificationRecord({
      firmName: contractor.firmNameEn || contractor.firmNameNp,
      panVat: contractor.panVatNo,
      contractId: contractor.contractId,
      employer: contractor.employerName,
      quotedAmount: quotedBidNum,
      eqcPass: eqcAllPass,
    });
    const snapshot = {
      contractId: contractor.contractId,
      projectName: contractor.projectName,
      employerName: contractor.employerName,
      firmNameEn: contractor.firmNameEn,
      firmNameNp: contractor.firmNameNp,
      panVat: contractor.panVatNo,
      regNo: contractor.registrationNo,
      proprietor: contractor.proprietorName,
      designation: contractor.proprietorDesignation,
      phone: contractor.phone,
      email: contractor.email,
      address: contractor.address,
      estimate: estimatedCostNum,
      quoted: quotedBidNum,
      bidValidity: bidForm.bidValidityDays,
      bidSecurityValidity: bidForm.bidSecurityValidityDays,
      bidSecurityAmount: bidForm.bidSecurityAmount,
      performanceSecurityAmount: bidForm.performanceSecurityAmount,
      tierLabel: TIER_LABELS[procurementTier],
      isTwoEnvelope, isTierA, isJV,
      partners, settings, priceAdj,
      personnel, equipment, perDetails, equDetails,
      boqRows, boqAdjustPct,
      authorizedRepName, authorizedRepDesignation,
      poaPlace: egp.poaPlace, poaDate: egp.poaDate,
      jvAgreementDate: egp.jvAgreementDate, jvAgreementPlace: egp.jvAgreementPlace,
      declarationDate: declaration.declarationDate, declarationPlace: declaration.declarationPlace,
      procurementTier, includeFullEqc,
      egpScore: egpBuilt.score, egpReady: egpBuilt.readyForScore, egpTotal: egpBuilt.totalForScore, egpRisk: egpBuilt.nonResponsiveRisk,
      egpTechItems: egpBuilt.techItems, egpPriceItems: egpBuilt.priceItems, jvPartnerDocs: egp.jvPartnerDocs,
      belowPct, isLowBidDisqualified,
      performanceSecurityCalc: performanceSecurityAmount, bidSecurityCalc, bidSecurityRate: bidSecurityRateNum,
      frontLoadingAdditional,
      lots: settings.lots.map((l) => ({ name: l.name, estimateV: l.estimateV, quoted: l.quoted })),
      commissions,
      methodStatement: siteData.methodStatement, mobilizationSchedule: siteData.mobilizationSchedule,
      printMode, letterheadMode,
    };
    try {
      upsertVerifiedDocument({
        verifyCode: rec.code,
        contractId: contractor.contractId,
        projectTitle: contractor.projectName || null,
        procuringEntity: contractor.employerName || null,
        firmNameEn: contractor.firmNameEn || null,
        firmNameNp: contractor.firmNameNp || null,
        panVat: contractor.panVatNo || null,
        regNo: contractor.registrationNo || null,
        signatoryName: contractor.proprietorName || null,
        quotedAmount: quotedBidNum || null,
        snapshotJson: snapshot,
      });
    } catch { /* ignore */ }
    setIsExporting(true);
    setTimeout(() => {
      try {
        exportThekkaExcel({
          firmEn: contractor.firmNameEn, firmNp: contractor.firmNameNp, address: contractor.address,
          proprietor: contractor.proprietorName, designation: contractor.proprietorDesignation,
          panVat: contractor.panVatNo, regNo: contractor.registrationNo,
          employer: contractor.employerName, contractId: contractor.contractId, projectName: contractor.projectName,
          estimate: estimatedCostNum, quoted: quotedBidNum,
          bidValidity: bidValidityDaysNum, bidSecurityValidity: bidSecurityValidityDaysNum,
          bidSecurityAmount: parseMoney(bidForm.bidSecurityAmount), bidSecurityRate: bidSecurityRateNum,
          performanceSecurity: performanceSecurityAmount, belowPct,
          tierLabel: TIER_LABELS[procurementTier], isJV, includeFullEqc,
          experienceRequired: bidForm.experienceRequired,
          partners, settings, boqRows, boqAdjustPct, priceAdj,
          egpScore: egpBuilt.score, egpReady: egpBuilt.readyForScore, egpTotal: egpBuilt.totalForScore, egpRisk: egpBuilt.nonResponsiveRisk,
        });
        toast.success(includeFullEqc
          ? (uiLang === "np" ? "लिङ्क गरिएको Excel निर्यात भयो — EQC_Gap_Summary, FIN1_FIN2_10Yr, FIN3_FIN4_FIN5_B, EXP_Running_LIT, Quoted_BoQ, Price_Adjustment (लाइभ सूत्रहरू, fullCalcOnLoad)" : "Linked Excel exported — EQC_Gap_Summary, FIN1_FIN2_10Yr, FIN3_FIN4_FIN5_B, EXP_Running_LIT, Quoted_BoQ, Price_Adjustment (live formulas, fullCalcOnLoad)")
          : (uiLang === "np" ? "लिङ्क गरिएको Excel निर्यात भयो (मुख्य फारमहरू मात्र) — EQC_Gap_Summary, Quoted_BoQ, Price_Adjustment (लाइभ सूत्रहरू, fullCalcOnLoad)" : "Linked Excel exported (Core Forms Only) — EQC_Gap_Summary, Quoted_BoQ, Price_Adjustment (live formulas, fullCalcOnLoad)"));
      } catch {
        toast.error(uiLang === "np" ? "Excel वर्कबुक निर्यात गर्न असफल भयो" : "Failed to export Excel workbook");
      } finally { setIsExporting(false); }
    }, 100);
  }, [contractor, bidForm, partners, settings, priceAdj, boqRows, boqAdjustPct, procurementTier, isJV, includeFullEqc, estimatedCostNum, quotedBidNum, bidValidityDaysNum, bidSecurityValidityDaysNum, bidSecurityRateNum, performanceSecurityAmount, belowPct, egpBuilt, profile, eqcAllPass, egp, declaration, siteData, printMode, letterheadMode, TIER_LABELS, isTwoEnvelope, isTierA]);

  /* Deterministic QR verification record for the active tender. The
     timestamp is stable per (firm|PAN|contract|employer|quoted|EQC) so
     re-printing the same tender yields the same code; editing any field
     produces a fresh tamper-evident code. Registered locally on print. */
  const verificationRecord = buildVerificationRecord({
    firmName: contractor.firmNameEn || contractor.firmNameNp,
    panVat: contractor.panVatNo,
    contractId: contractor.contractId,
    employer: contractor.employerName,
    quotedAmount: quotedBidNum,
    eqcPass: eqcAllPass,
  });

  // Resolve signature/stamp URLs from VaultDoc for print context
    const resolveVaultDocUrl = async (doc: VaultDoc | null): Promise<string | null> => {
      if (!doc) return null;
      if (doc.source === "local" && doc.dataUrl) return doc.dataUrl;
      if (doc.path) {
        const { data, error } = await supabase.storage
          .from(DOC_BUCKET)
          .createSignedUrl(doc.path, 3600);
        if (!error && data?.signedUrl) return data.signedUrl;
      }
      if (doc.dataUrl) return doc.dataUrl;
      return null;
    };
 
    const [resolvedSigUrl, setResolvedSigUrl] = useState<string | null>(null);
    const [resolvedStampUrl, setResolvedStampUrl] = useState<string | null>(null);
 
    useEffect(() => {
      let cancelled = false;
      (async () => {
        const sig = await resolveVaultDocUrl(contractor.signatureDoc);
        const stamp = await resolveVaultDocUrl(contractor.stampDoc);
        if (!cancelled) {
          setResolvedSigUrl(sig);
          setResolvedStampUrl(stamp);
        }
      })();
      return () => { cancelled = true; };
    }, [contractor.signatureDoc, contractor.stampDoc]);
 
    const printCtx: PrintCtx = {
          firmEn: contractor.firmNameEn, firmNp: contractor.firmNameNp, address: contractor.address,
          proprietor: contractor.proprietorName, designation: contractor.proprietorDesignation,
          phone: contractor.phone, email: contractor.email, panVat: contractor.panVatNo, regNo: contractor.registrationNo,
          employer: contractor.employerName, contractId: contractor.contractId, projectName: contractor.projectName,
          yearOfConstitution: contractor.yearOfConstitution, employerSsfNo: contractor.employerSsfNo,
          estimate: estimatedCostNum, quoted: quotedBidNum,
      bidValidity: bidForm.bidValidityDays, bidSecurityValidity: bidForm.bidSecurityValidityDays,
      bidSecurityAmount: bidForm.bidSecurityAmount, performanceSecurityAmount: bidForm.performanceSecurityAmount,
      tierLabel: TIER_LABELS[procurementTier], isTwoEnvelope, isTierA, isJV,
      partners, settings, priceAdj, personnel, equipment, perDetails, equDetails,
      boqRows, boqAdjustPct, authorizedRepName, authorizedRepDesignation,
      poaPlace: egp.poaPlace, poaDate: egp.poaDate, jvAgreementDate: egp.jvAgreementDate, jvAgreementPlace: egp.jvAgreementPlace,
      declarationDate: declaration.declarationDate, declarationPlace: declaration.declarationPlace,
      // Contractor's OWN signature/stamp only (contractor_profiles via profileToContractor).
      // Never PMS user_profiles — thekka-sathi print must not leak PMS signatories.
      letterheadMode, printMode, signatureDataUrl: resolvedSigUrl, stampDataUrl: resolvedStampUrl,
      procurementTier, includeFullEqc,
      experienceRequired: bidForm.experienceRequired,
      egpScore: egpBuilt.score, egpReady: egpBuilt.readyForScore, egpTotal: egpBuilt.totalForScore, egpRisk: egpBuilt.nonResponsiveRisk,
      egpTechItems: egpBuilt.techItems, egpPriceItems: egpBuilt.priceItems, jvPartnerDocs: egp.jvPartnerDocs,
      belowPct, isLowBidDisqualified, performanceSecurityCalc: performanceSecurityAmount, bidSecurityCalc, bidSecurityRate: bidSecurityRateNum,
      frontLoadingAdditional,
      lots: settings.lots.map((l) => ({ name: l.name, estimateV: l.estimateV, quoted: l.quoted })),
      commissions,
      methodStatement: siteData.methodStatement, mobilizationSchedule: siteData.mobilizationSchedule,
      showVerifyQr,
      verificationCode: verificationRecord.code,
      verificationUrl: verificationRecord.url,
    };

  const letterheadComplete = !!(contractor.firmNameEn && contractor.firmNameNp && contractor.address && contractor.proprietorName && contractor.proprietorDesignation && contractor.phone && contractor.email && contractor.panVatNo && contractor.registrationNo && contractor.employerName && contractor.contractId && contractor.projectName && contractor.estimatedCost);
  const eqcDetail = `Combined AACT NRs. ${fmt(combined.combinedAact)} vs Req NRs. ${fmt(combined.requiredAact)} · Each (${eachPct}%) min NRs. ${fmt(minAact)} · One (${onePct}%) max NRs. ${fmt(combined.maxAact)} · EXP One NRs. ${fmt(combined.maxExpEscalated)} vs Req NRs. ${fmt(combined.expOneRequired)} · BidCap Combined NRs. ${fmt(combined.combinedBidCapacity)} vs Req NRs. ${fmt(combined.requiredBidCapacity)}`;

  if (!session) {
    return (
      <LangProvider lang={uiLang}>
        <ProAuthGate onAuthenticated={handleAuthenticated} />
        <Toaster />
      </LangProvider>
    );
  }

  const activeTender = tenders.find((t) => t.id === activeTenderId) || null;
  const breadcrumb = proTab === "dashboard"
    ? "Executive Dashboard"
    : proTab === "live-egp"
      ? "Live e-GP Tenders"
    : proTab === "vault"
      ? "Firm Profile & 3-Step Vault"
      : `${WORKSPACE_TABS.find((t) => t.id === proTab)?.label || "Active Tender Workspace"}${activeTender ? ` · ${activeTender.projectName || activeTender.contractId}` : ""}`;
  const inWorkspace = WORKSPACE_TABS.some((t) => t.id === proTab) || proTab === "checklist";

  return (
    <LangProvider lang={uiLang}>
    <div className="thekka-sathi min-h-screen bg-[#0f172a]">
      <Toaster />
      <div className="flex items-start">
        <ProSidebar
          profile={profile}
          sessionEmail={session.email}
          tenders={tenders}
          activeTenderId={activeTenderId}
          proTab={proTab}
          collapsed={sidebarCollapsed}
          mobileOpen={sidebarMobileOpen}
          onToggleCollapse={toggleSidebarCollapsed}
          onCloseMobile={() => setSidebarMobileOpen(false)}
          onGoDashboard={() => setProTab("dashboard")}
          onGoVault={() => setProTab("vault")}
          onSelectTab={(tab) => setProTab(tab)}
          onOpenTender={handleOpenTender}
          onNewTender={handleSidebarNewTender}
          onOpenAdmin={() => setAdminOpen(true)}
          onLogout={handleLogout}
        />

        <div className="flex-1 min-w-0">
          <ProTopHeader
            breadcrumb={breadcrumb}
            tenders={tenders}
            activeTenderId={activeTenderId}
            onSelectTender={handleOpenTender}
            procurementTier={procurementTier}
            onSelectTier={selectTier}
            printMode={printMode}
            onPrintModeChange={setPrintMode}
            letterheadMode={letterheadMode}
            onLetterheadModeChange={setLetterheadMode}
            syncState={vaultSyncState}
            isDemo={session.isDemo}
            isLocked={isLocked}
            isPrinting={isPrinting}
            isExporting={isExporting}
            onPrint={handlePrint}
            onExport={handleExportExcel}
            onOpenMobileSidebar={() => setSidebarMobileOpen(true)}
            onInstallApp={() => {
              // The PwaInstallButton handles the install prompt internally
              // We just need to trigger it - the button component manages the beforeinstallprompt event
              const event = new CustomEvent('thekka-pwa-install');
              window.dispatchEvent(event);
            }}
            uiLang={uiLang}
            onUiLangChange={handleUiLangChange}
          />

          <main className="px-4 py-5 sm:px-6">
            {/* तपाईंको ठेक्काको निचोड — plain-Nepali verdict at the top of
                the Active Tender Workspace (screen only, never printed). */}
            {inWorkspace && activeTender && (
              <div className="mb-4 print:hidden">
                <VerdictBanner
                  data={{
                    qualified: eqcAllPass,
                    shortfallLabels: [
                      ...(!aactPass && !withoutQualification ? ["AACT (FIN-2)"] : []),
                      ...(!financialPass && !withoutQualification ? ["Cash Flow (FIN-3)"] : []),
                      ...(!bidCapacityPass && !withoutQualification ? ["Bid Capacity (FIN-5)"] : []),
                      ...(!expPass && !withoutQualification ? ["Specific Experience (EXP-1)"] : []),
                      ...(!combined.perPartner.every((c) => c.runningPass) ? ["ELI-3 Running Contracts"] : []),
                      ...(!combined.perPartner.every((c) => c.netWorthPass) && !withoutQualification ? ["FIN-1 Net Worth"] : []),
                      ...(!combined.perPartner.every((c) => c.litPass) && !withoutQualification ? ["LIT-1 Litigation"] : []),
                    ],
                    bidSecurityAmount: parseMoney(bidForm.bidSecurityAmount) || bidSecurityCalc,
                    bidSecurityValidityDays: bidSecurityValidityDaysNum,
                    performanceSecurityAmount: parseMoney(bidForm.performanceSecurityAmount) || performanceSecurityAmount,
                    belowPct,
                    withoutQualification,
                    estimateMissing,
                  }}
                />
              </div>
            )}

            {inWorkspace && (
              <div className="print:hidden sticky top-[104px] md:top-[57px] z-20 mb-4 -mx-1 px-1">
                <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-700/80 bg-[#1e293b]/90 backdrop-blur-md p-1.5 shadow-sm print:hidden">
                  {WORKSPACE_TABS.map((t) => {
                    const Icon = t.icon;
                    const active = proTab === t.id || (t.id === "print-export" && proTab === "checklist");
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setProTab(t.id)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-bold whitespace-nowrap transition-colors",
                          active ? "bg-emerald-500 text-slate-950 shadow-sm" : "text-slate-300 hover:bg-slate-800 hover:text-white",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="hidden sm:inline">{`${t.num}. ${t.label}`}</span>
                        <span className="sm:hidden">{t.label}</span>
                        {t.id === "egp-checklist" && (
                          <span className={cn(
                            "rounded-full px-1.5 py-0 text-[9px] font-extrabold",
                            egpBuilt.nonResponsiveRisk ? "bg-red-600 text-white" : "bg-emerald-600 text-white",
                          )}>
                            {egpBuilt.nonResponsiveRisk ? "RISK" : `${egpBuilt.score}%`}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {proTab === "dashboard" && (
              profile ? (
                <ProDashboard
                  profile={profile}
                  onProfileChange={persistProfileLocal}
                  partners={partners}
                  tenders={tenders}
                  activeTenderId={activeTenderId}
                  onCreateTender={handleCreateTender}
                  onOpenTender={handleOpenTender}
                  onDeleteTender={handleDeleteTender}
                  onUpdateTenderMeta={handleUpdateTenderMeta}
                  onGoVault={() => setProTab("vault")}
                  onGoWorkspace={() => setProTab("letterhead")}
                  onPrintTender={handlePrintTender}
                  userId={session.userId}
                  isDemo={session.isDemo}
                />
              ) : (
                <div className="flex items-center justify-center py-16 text-slate-500"><Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading your vault…</div>
              )
            )}

            {proTab === "vault" && (
              profile ? (
                <ProVault
                  profile={profile}
                  onProfileChange={persistProfileLocal}
                  flushProfileSave={flushProfileSave}
                  isTypingRef={isTypingRef}
                  partners={partners}
                  onPartnersChange={(next) => { const normalized = normalizePartners(next); setPartners(normalized); saveLocalPartners(normalized); }}
                  onSave={handleSaveVault}
                  saving={savingVault}
                  syncState={vaultSyncState}
                  userId={session.userId}
                  isDemo={session.isDemo}
                />
              ) : (
                <div className="flex items-center justify-center py-16 text-slate-500"><Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading your vault…</div>
              )
            )}

            {proTab === "letterhead" && (
              <LetterheadTab
                contractor={contractor} setContractor={setContractor}
                procurementTier={procurementTier} selectTier={selectTier}
                isTierA={isTierA} isTierB={isTierB} isTierC={isTierC}
                egp={egp} setEgp={setEgp} isJV={isJV}
                uploadingSig={uploadingSig} uploadingStamp={uploadingStamp} uploadingLogo={uploadingLogo}
                userId={session.userId} isDemo={session.isDemo}
                onLogoUpload={handleLogoUpload}
                onSignatureUpload={handleSignatureUpload} onStampUpload={handleStampUpload}
                flushLocalSave={flushLocalSave}
                isTypingRef={isTypingRef}
              />
            )}

            {proTab === "forms" && (
              <FormsTab
                contractor={contractor} setContractor={setContractor}
                procurementTier={procurementTier} isTierA={isTierA} isTierB={isTierB} isTierC={isTierC} isTwoEnvelope={isTwoEnvelope}
                bidForm={bidForm} setBidForm={setBidForm}
                partners={partners} setPartners={setPartners} isJV={isJV}
                declaration={declaration} setDeclaration={setDeclaration}
                siteData={siteData} setSiteData={setSiteData}
                personnel={personnel} setPersonnel={setPersonnel}
                equipment={equipment} setEquipment={setEquipment}
                perDetails={perDetails} setPerDetails={setPerDetails}
                equDetails={equDetails} setEquDetails={setEquDetails}
                bankGuarantee={bankGuarantee} setBankGuarantee={setBankGuarantee}
                boqRows={boqRows} setBoqRows={setBoqRows}
                boqAdjustPct={boqAdjustPct} setBoqAdjustPct={setBoqAdjustPct}
                priceAdj={priceAdj} setPriceAdj={setPriceAdj}
                commissions={commissions} setCommissions={setCommissions}
                egp={egp} setEgp={setEgp}
                authorizedRepName={authorizedRepName} authorizedRepDesignation={authorizedRepDesignation}
                belowPct={belowPct} isLowBidDisqualified={isLowBidDisqualified}
                boqTotal={boqTotal} boqAdjustedTotal={boqAdjustedTotal}
                performanceSecurityAmount={performanceSecurityAmount} bidSecurityCalc={bidSecurityCalc}
                bidSecurityRate={bidSecurityRateNum} frontLoadingAdditional={frontLoadingAdditional}
                bidSecurityValidityPass={bidSecurityValidityPass} minBidSecurityValidity={minBidSecurityValidity}
                bidSecurityValidityDaysNum={bidSecurityValidityDaysNum}
                bgPass={bgPass} bgValidityOk={bgValidityOk}
                saturationPass={saturationPass} runningContractsNum={runningContractsNum}
                jvShareTotal={jvShareTotal} jvShareValid={jvShareValid}
                quotedBidNum={quotedBidNum} estimatedCostNum={estimatedCostNum}
                employerSsfNo={contractor.employerSsfNo}
                flushLocalSave={flushLocalSave}
                isTypingRef={isTypingRef}
              />
            )}

            {proTab === "evaluation" && (
              <EvaluationTab
                procurementTier={procurementTier} isTierA={isTierA} isTierB={isTierB} isTierC={isTierC}
                partners={partners} setPartners={setPartners}
                settings={settings} setSettings={setSettings}
                estimateV={estimatedCostNum} quotedBid={quotedBidNum}
                belowPct={belowPct} isLowBidDisqualified={isLowBidDisqualified} isJV={isJV}
                bidSecurityCalc={bidSecurityCalc} performanceSecurityAmount={performanceSecurityAmount}
                bidSecurityValidityPass={bidSecurityValidityPass} minBidSecurityValidity={minBidSecurityValidity}
                bidSecurityValidityDaysNum={bidSecurityValidityDaysNum} bidValidityDaysNum={bidValidityDaysNum}
                bidSecurityRate={bidSecurityRate} setBidSecurityRate={setBidSecurityRate}
              />
            )}

            {proTab === "egp-checklist" && (
              <EgpChecklistTab
                egp={egp} setEgp={setEgp} isJV={isJV}
                techItems={egpBuilt.techItems} priceItems={egpBuilt.priceItems}
                score={egpBuilt.score} readyForScore={egpBuilt.readyForScore} totalForScore={egpBuilt.totalForScore}
                nonResponsiveRisk={egpBuilt.nonResponsiveRisk} missingItems={egpBuilt.missingItems}
                jvMissingLabels={egpBuilt.jvMissingLabels} jvMissingLabelsNp={egpBuilt.jvMissingLabelsNp} jvDocTotal={egpBuilt.jvDocTotal} jvDocReady={egpBuilt.jvDocReady}
                jvPartnerIndices={egpBuilt.jvPartnerIndices}
                partnerNames={partners.map((p) => p.name)} partnerShares={partners.map((p) => p.share)}
                jvShareTotal={jvShareTotal} jvShareValid={jvShareValid}
                onPrint={handlePrint} onExport={handleExportExcel} isPrinting={isPrinting} isExporting={isExporting}
                vaultDocs={profile ? {
                  companyRegDoc: profile.companyRegDoc,
                  vatPanDoc: profile.vatPanDoc,
                  licenseRenewalDoc: profile.licenseRenewalDoc,
                  taxDoc: profile.taxDoc,
                  signatoryDoc: profile.signatoryDoc,
                  auditDoc: profile.auditDoc,
                } : undefined}
                vaultBlockers={profile ? vaultDocBlockers(profile) : []}
                taxDaysLeft={vaultGate?.taxDaysLeft ?? null}
                isTaxExtension={profile?.taxEvidenceType === "IRD Time Extension (म्याद थप)"}
                packName={`${(contractor.firmNameEn || "Tender").replace(/[^a-zA-Z0-9]+/g, "-")}-Document-Pack`}
              />
            )}

            {proTab === "nepali-applications" && (
              <NepaliApplicationsTab
                contractor={contractor}
                isLocked={isLocked}
                onLockedPrint={() => setRenewalModalOpen(true)}
              />
            )}

            {proTab === "live-egp" && (
              <LiveEgpTab
                profileId={profile?.id || null}
                userId={session.userId}
                isDemo={session.isDemo}
                onCreateBidDocs={handleCreateBidDocs}
              />
            )}

            {proTab === "print-export" && (
                          <ProPrintExport
                            printMode={printMode}
                            onPrintModeChange={setPrintMode}
                            letterheadMode={letterheadMode}
                            onLetterheadModeChange={setLetterheadMode}
                            includeFullEqc={includeFullEqc}
                            onIncludeFullEqcChange={handleSetIncludeFullEqc}
                            showVerifyQr={showVerifyQr}
                            onShowVerifyQrChange={handleSetShowVerifyQr}
                            verificationCode={verificationRecord.code}
                            isTierA={isTierA}
                            isTierB={isTierB}
                            isTierC={isTierC}
                            isLocked={isLocked}
                            isPrinting={isPrinting}
                            isExporting={isExporting}
                            onPrint={handlePrint}
                            onExport={handleExportExcel}
                            egpScore={egpBuilt.score}
                            egpReady={egpBuilt.readyForScore}
                            egpTotal={egpBuilt.totalForScore}
                            egpRisk={egpBuilt.nonResponsiveRisk}
                            eqcAllPass={eqcAllPass}
                            hasSignature={!!contractor.signatureDoc}
                            hasStamp={!!contractor.stampDoc}
                            onOpenChecklist={() => setProTab("checklist")}
                          />
                        )}

            {proTab === "checklist" && (
                          <ChecklistTab
                            procurementTier={procurementTier} isTierA={isTierA} isTierB={isTierB} isTierC={isTierC}
                            contractorComplete={letterheadComplete}
                            hasSignature={!!contractor.signatureDoc} hasStamp={!!contractor.stampDoc}
                            aactPass={aactPass} aact={combined.combinedAact} aactRequired={combined.requiredAact} aactGap={combined.combinedAact - combined.requiredAact} bestK={bestK}
                            expPass={expPass} expValue={combined.maxExpEscalated} expThreshold={combined.expOneRequired}
                            expRuleRef={combined.expOnePct === 0.6 ? "PPMO SBD Sep 2026 — >NRs. 100M (60%)" : "PPMO SBD Sep 2026 — up to NRs. 100M (40%)"}
                            productionRate={combined.perPartner.every((c) => c.expRatePass) ? "PASS (all key activities ≥80%)" : "FAIL (some key activity <80%)"}
                            financialPass={financialPass} financialResources={combined.combinedFin3} requiredLiquid={combined.requiredCashFlow}
                            bidCapacityPass={bidCapacityPass} bidCapacityVal={combined.combinedBidCapacity} quotedBidNum={combined.requiredBidCapacity}
                            saturationPass={saturationPass} runningContractsNum={runningContractsNum}
                            bgPass={bgPass} bgDetail={`${bankGuarantee.bankName || "—"} · ${bankGuarantee.guaranteeNo || "—"} · NRs. ${fmt(bgAmount)} · Valid to ${bankGuarantee.validityDate || "—"}`}
                            isLowBidDisqualified={isLowBidDisqualified} belowPct={belowPct}
                            bidValidityPass={bidValidityDaysNum >= (isTierA ? 45 : 90)} bidValidityDays={bidForm.bidValidityDays} tierValidityLabel={isTierA ? "45" : "90"}
                            bidSecurityValidityPass={bidSecurityValidityPass} bidSecurityValidityDaysNum={bidSecurityValidityDaysNum} minBidSecurityValidity={minBidSecurityValidity}
                            taxDocsPass={!!contractor.panVatNo && !!contractor.registrationNo}
                            egpScore={egpBuilt.score} egpReady={egpBuilt.readyForScore} egpTotal={egpBuilt.totalForScore} egpRisk={egpBuilt.nonResponsiveRisk}
                            eqcAllPass={eqcAllPass} eqcDetail={eqcDetail}
                            licenseRenewalPass={profile?.licenseRenewalStatus === "Renewed" && !!profile?.licenseRenewalDoc}
                            ssfPass={!!contractor.employerSsfNo?.trim()}
                            withoutQualification={withoutQualification}
                            estimateMissing={estimateMissing}
                          />
                        )}

            <p className="print:hidden text-xs text-slate-500 mt-5">{`Active view: ${proTab} · EQC: ${eqcAllPass ? "ALL PASS" : "CHECK GAPS"} · e-GP: ${egpBuilt.score}%`}</p>

            {/* Bottom ← Previous / Save & Next → navigation (workspace only).
                Save & Next keeps the debounced auto-save and advances the
                contractor through the numbered tender steps. */}
            {inWorkspace && (
              <div className="print:hidden sticky bottom-0 z-20 -mx-1 px-1 pb-1 pt-3">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-700/80 bg-[#1e293b]/95 backdrop-blur-md p-2.5 shadow-lg">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const idx = WORKSPACE_TABS.findIndex((t) => t.id === proTab);
                      const prev = idx > 0 ? WORKSPACE_TABS[idx - 1] : null;
                      if (prev) { flushLocalSave(); setProTab(prev.id); }
                    }}
                    disabled={proTab === WORKSPACE_TABS[0].id}
                    className="rounded-full border-slate-600 bg-[#0f172a] text-slate-200 font-bold hover:bg-slate-800 hover:text-white"
                  >
                    {"←"} {uiLang === "np" ? "अघिल्लो" : "Previous"}
                  </Button>
                  <p className="hidden sm:block text-[12px] font-semibold text-slate-400 truncate">
                    {`${WORKSPACE_TABS.find((t) => t.id === proTab)?.num ?? ""}. ${WORKSPACE_TABS.find((t) => t.id === proTab)?.label ?? "Final Checklist"}`}
                  </p>
                  <Button
                    type="button"
                    onClick={() => {
                      const idx = WORKSPACE_TABS.findIndex((t) => t.id === proTab);
                      const next = idx >= 0 && idx < WORKSPACE_TABS.length - 1 ? WORKSPACE_TABS[idx + 1] : null;
                      if (next) { flushLocalSave(); setProTab(next.id); }
                      else { flushLocalSave(); setProTab("checklist"); }
                    }}
                    className="rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
                  >
                    {uiLang === "np" ? "सेभ गरेर अर्को" : "Save & Next"} {"→"}
                  </Button>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      <ProAdminDrawer open={adminOpen} onOpenChange={setAdminOpen} className="print:hidden" />

      {/* Subscription Renewal Modal — shown when print/export is locked.
          Rendered ONLY while open: an always-mounted fixed overlay would
          intercept every click on the page behind it. */}
      {renewalModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm print:hidden" role="dialog" aria-modal="true" aria-label="Subscription locked">
          <div className="bg-[#1e293b] border border-slate-700/80 rounded-3xl shadow-2xl w-full max-w-md mx-4 p-6 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5 text-red-400" />
              </div>
              <h2 className="text-xl font-bold text-slate-100">{uiLang === "np" ? "सदस्यता बन्द छ" : "Subscription Locked"}</h2>
            </div>
            <p className="text-slate-300 mb-6">
              {profile && planStatus(profile).suspended
                ? (uiLang === "np" ? "तपाईंको खाता Super Admin ले निलम्बन गरेको छ। पुनः सक्रिय गर्न सहयोग टोलीलाई सम्पर्क गर्नुहोस्।" : "Your account has been suspended by the Super Admin. Please contact support to reactivate.")
                : (uiLang === "np" ? "तपाईंको वार्षिक Pro योजना सकिएको छ। PDF प्रिन्ट, Excel निर्यात र क्लाउड सिङ्क खोल्न नवीकरण गर्नुहोस्।" : "Your Annual Pro Plan has expired. Renew to unlock PDF printing, Excel export, and cloud sync.")}
            </p>
            <div className="space-y-3 mb-6">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
                <p className="text-xs font-bold text-amber-300 mb-1">{uiLang === "np" ? "वार्षिक सदस्यता नवीकरण गर्नुहोस्" : "Renew Annual Subscription"}</p>
                <p className="text-xs text-amber-200">{uiLang === "np" ? "एडमिनलाई सम्पर्क गर्नुहोस्:" : "Contact Admin:"} <span className="font-mono text-amber-200">sudiphayu@gmail.com</span></p>
                <p className="text-xs text-amber-200">{uiLang === "np" ? "भुक्तानी: eSewa · Khalti · बैंक ट्रान्सफर" : "Payment: eSewa · Khalti · Bank Transfer"}</p>
                <p className="text-xs text-amber-200">{uiLang === "np" ? "बैंक: Nabil Bank · खाता: 0123456789 · SWIFT: NARBNPKA" : "Bank: Nabil Bank · A/C: 0123456789 · SWIFT: NARBNPKA"}</p>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <Button
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-lg py-3"
                onClick={() => {
                  setRenewalModalOpen(false);
                  window.location.href = `mailto:sudiphayu@gmail.com?subject=Thekka%20Sathi%20Pro%20Renewal&body=Dear%20Admin,%20I%20would%20like%20to%20renew%20my%20Annual%20Pro%20subscription.%20My%20email:%20${encodeURIComponent(profile?.email || "")}`;
                }}
              >
                {uiLang === "np" ? "नवीकरणका लागि एडमिनलाई सम्पर्क गर्नुहोस्" : "Contact Admin for Renewal"}
              </Button>
              <Button variant="outline" className="w-full text-slate-300 border-slate-600 hover:bg-slate-800 hover:text-white font-semibold" onClick={() => setRenewalModalOpen(false)}>
                {uiLang === "np" ? "अहिले होइन — डाटा हेर्न मात्र राख्नुहोस्" : "Not Now — Keep Data Read-Only"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div id="print-root" className="print-root">
        <div className="print-layout" ref={printRef}>
          {renderAllPrintPages(printCtx)}
        </div>
      </div>

      <style>{`
        .print-root { display: none; }
        @media print {
          @page { size: A4 portrait; margin: 12mm 14mm; }
          html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
          body * { visibility: hidden !important; }
          .print-root, .print-root * { visibility: visible !important; }
          .print-root { display: block !important; position: absolute !important; top: 0; left: 0; width: 100%; height: auto !important; background: #fff; }
          /* Outer shell: switch from min-h-screen flex to print-friendly block */
          .thekka-sathi { display: block !important; height: auto !important; min-height: auto !important; overflow: visible !important; }
          .thekka-sathi > .flex.items-start { display: block !important; height: auto !important; overflow: visible !important; }
          /* Hide shell chrome: sidebar, header, tabs, modals, toaster */
          .thekka-sathi > .flex.items-start > aside,
          .thekka-sathi > .flex.items-start > div > header,
          .thekka-sathi > .flex.items-start > div > main > div:first-child,
          .thekka-sathi > .flex.items-start > div > main > p,
          .thekka-sathi > .pro-admin-drawer,
          .thekka-sathi > .fixed.inset-0,
          .thekka-sathi > .toaster,
          .thekka-sathi > .toast,
          .thekka-sathi > [class*="toaster"],
          .thekka-sathi > [class*="sonner"] { display: none !important; }
          /* Ensure printable container is fully visible */
          .print-root { display: block !important; }
          .print-layout { width: 100% !important; background: #fff !important; font-family: 'Inter', 'Noto Sans Devanagari', sans-serif; letter-spacing: normal; }
          .print-page { page-break-after: always; break-after: page; width: 100%; padding: 0; margin: 0; background: #fff; color: #000; }
          .print-page:last-child { page-break-after: auto; break-after: auto; }
          .print-header { border-bottom: 2px solid #000; padding-bottom: 3mm; margin-bottom: 3mm; }
          .print-letterhead { text-align: center; margin-bottom: 2mm; }
          .print-firm-name { font-size: 15pt; font-weight: bold; letter-spacing: normal; }
          .print-firm-name-np { font-size: 12pt; font-weight: bold; color: #444; letter-spacing: normal; }
          .print-firm-address { font-size: 9pt; color: #666; letter-spacing: normal; }
          .print-firm-contact { font-size: 8pt; color: #666; margin-top: 1mm; }
          .print-content { font-size: 10pt; line-height: 1.4; letter-spacing: normal; }
          .print-title { font-size: 14pt; font-weight: bold; text-align: center; margin-bottom: 1mm; }
          .print-subtitle { text-align: center; font-size: 8.5pt; color: #666; margin-bottom: 3mm; }
          .print-section { margin-bottom: 2mm; page-break-inside: avoid; break-inside: avoid; }
          .print-label { font-weight: bold; color: #333; }
          .print-value { margin-left: 4mm; text-align: justify; letter-spacing: normal; }
          .print-head-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1mm 6mm; margin-bottom: 3mm; font-size: 10pt; }
          .print-head-wide { grid-column: 1 / -1; }
          .print-footer-row { page-break-inside: avoid; break-inside: avoid; }
          .print-sign-block { margin-top: 3mm; page-break-inside: avoid; break-inside: avoid; }
          .print-sign-inner { display: flex; justify-content: flex-end; align-items: flex-end; gap: 6mm; }
          .print-sign-col { width: 62mm; text-align: left; }
          .print-sig-img { height: 12mm; max-width: 55mm; object-fit: contain; display: block; }
          .print-stamp-img { height: 14mm; max-width: 32mm; object-fit: contain; }
          .print-sig-placeholder { height: 12mm; width: 100%; }
          .print-sig-rule { border-bottom: 1px solid #000; margin-top: 1mm; }
          .print-sig-label { font-size: 9pt; margin-top: 1.5mm; line-height: 1.35; letter-spacing: normal; }
          .print-sig-name { font-weight: bold; }
          .print-declaration { font-style: italic; }
          .print-table { width: 100%; margin-top: 2mm; }
          .print-table table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
          .print-table th, .print-table td { border: 1px solid #000; padding: 1.2mm 1.5mm; text-align: left; letter-spacing: normal; }
          .print-table th { background: #f0f0f0; font-weight: bold; }
          .print-table thead { display: table-header-group; }
          .print-table tr { page-break-inside: avoid; break-inside: avoid; }
          .print-verify-footer { page-break-inside: avoid; break-inside: avoid; }
          .print-verify-footer svg { width: 54px; height: 54px; display: block; }
        }
      `}</style>
      </div>
      </LangProvider>
    );
  }
}