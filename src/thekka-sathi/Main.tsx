import { useState, useCallback, useEffect, useRef, type ChangeEvent } from "react";
import {
  ArrowLeft, Download, Printer, Loader2, Building, FileText,
  Calculator, ClipboardCheck, ShieldAlert, LayoutDashboard, Database, Crown,
  ShieldCheck, LogOut, AlertTriangle, Clock, Mail, Phone, Banknote,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { parseMoney, fmt, blankPartner, DEFAULT_EQC_SETTINGS, DEFAULT_PRICE_ADJ } from "./types";
import type { PartnerEqc, EqcSettings, PriceAdjData, PerDetail, EquDetail } from "./types";
import { calcCombined } from "./calc";
import { exportThekkaExcel } from "./excel";
import { renderAllPrintPages, type PrintCtx } from "./printForms";
import { buildEgpItems } from "./egp";
import {
  STORAGE_KEY_V3, STORAGE_KEY_V2, TIER_LABELS, TIER_DEFAULTS,
  DEFAULT_CONTRACTOR, DEFAULT_BG, DEFAULT_DECLARATION, DEFAULT_SITE,
  DEFAULT_PERSONNEL, DEFAULT_EQUIPMENT, DEFAULT_BOQ, DEFAULT_EGP,
  migrateLegacyToPartners, removeWhiteBackground,
  type LetterheadMode, type PrintMode, type ProcurementTier, type TabId,
  type ContractorData, type BidFormData, type BankGuaranteeData, type DeclarationData,
  type SiteData, type PersonnelRow, type EquipmentRow, type BoqRow, type CommissionRow,
  type EgpChecklistData,
} from "./state";
import { LetterheadTab } from "./TabsLetterhead";
import { FormsTab } from "./TabsForms";
import { EvaluationTab } from "./TabsEvaluation";
import { EgpChecklistTab } from "./TabsEgpChecklist";
import { ChecklistTab } from "./TabsChecklist";
import { ProAuthGate } from "./ProAuth";
import { ProVault } from "./ProVault";
import { ProDashboard } from "./ProDashboard";
import { ProAdminDrawer } from "./ProAdmin";
import type { ContractorProfile, TenderRecord, ProSession } from "./proTypes";
import { profileToContractor, contractorToProfilePatch, planStatus, vaultDocBlockers } from "./proTypes";
import {
  loadLocalProfile, saveLocalProfile, loadLocalPartners, saveLocalPartners,
  loadLocalTenders, saveLocalTenders, loadLocalSession, saveLocalSession,
  fetchProfileByUser, fetchPartners, fetchTenders, upsertProfile, syncPartners,
  upsertTender, deleteTender as deleteTenderRemote, blankTender, defaultProfileFor,
} from "./proStore";
import { supabase } from "@/integrations/supabase/client";

type ProTabId = TabId | "dashboard" | "vault";

export default function ThekkaSathiMain() {
  const [session, setSession] = useState<ProSession | null>(() => loadLocalSession());
  const [profile, setProfile] = useState<ContractorProfile | null>(null);
  const [tenders, setTenders] = useState<TenderRecord[]>([]);
  const [activeTenderId, setActiveTenderId] = useState<string | null>(null);
  const [proTab, setProTab] = useState<ProTabId>("dashboard");
  const [adminOpen, setAdminOpen] = useState(false);
  const [savingVault, setSavingVault] = useState(false);
  const [vaultSyncState, setVaultSyncState] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [letterheadMode, setLetterheadMode] = useState<LetterheadMode>("letterhead");
  const [printMode, setPrintMode] = useState<PrintMode>("with-sign-stamp");
  const [procurementTier, setProcurementTier] = useState<ProcurementTier>("tierB-1s1e");
  // Full Section III EQC forms (LIT-1, FIN-1..5, EXP-1/2) in the print bundle.
  // Default: true ONLY for NCB 1S2E (> 20M); false for Sealed Quotation & NCB 1S1E.
  // Core forms (Letter of Bid, ELI-1/2/3, PER, EQU, Method, BoQ, PoA, e-GP) always print.
  const [includeFullEqc, setIncludeFullEqc] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [uploadingSig, setUploadingSig] = useState(false);
  const [uploadingStamp, setUploadingStamp] = useState(false);
  const [subscriptionLocked, setSubscriptionLocked] = useState(false);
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
  });
  const [egp, setEgp] = useState<EgpChecklistData>(DEFAULT_EGP);
  const printRef = useRef<HTMLDivElement>(null);
  const renewalShownRef = useRef(false);
  const tenderOpenedRef = useRef(false);
  const vaultBootstrappedRef = useRef(false);
  const vaultSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vaultSyncedSigRef = useRef<string>("");

  /* Dynamic browser tab title from the logged-in contractor's firm name
     (contractor_profiles) + active Pro tab; generic fallback when
     logged out or unnamed. */
  useEffect(() => {
    const firmName = (profile?.firmNameEn || profile?.firmNameNp || "").trim();
    const base = firmName ? `ठेक्का साथी Pro — ${firmName}` : "ठेक्का साथी Pro | Contractor SaaS";
    const tabLabels: Record<string, string> = {
      dashboard: "Pro Dashboard",
      vault: "Master Vault",
      letterhead: "Letterhead & Tender Setup",
      forms: "Section IV Bidding Forms",
      evaluation: "Section III EQC Engine",
      "egp-checklist": "e-GP Submission Checklist",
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
        if (Array.isArray(p.partners) && p.partners.length) setPartners(p.partners as PartnerEqc[]);
        if (p.settings) setSettings((prev) => ({ ...prev, ...(p.settings as EqcSettings) }));
        if (p.priceAdj) setPriceAdj((prev) => ({ ...prev, ...(p.priceAdj as PriceAdjData) }));
        if (Array.isArray(p.commissions)) setCommissions(p.commissions as CommissionRow[]);
        if (p.perDetails) setPerDetails(p.perDetails as Record<string, PerDetail>);
        if (p.equDetails) setEquDetails(p.equDetails as Record<string, EquDetail>);
        if (typeof p.bidSecurityRate === "string") setBidSecurityRate(p.bidSecurityRate);
      } else {
        setPartners(migrateLegacyToPartners(p));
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
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_V3, JSON.stringify({
        contractor, partners, settings, priceAdj, commissions, perDetails, equDetails,
        bankGuarantee, declaration, siteData, personnel, equipment, boqRows, boqAdjustPct,
        bidForm, bidSecurityRate, letterheadMode, printMode, procurementTier, egp,
      }));
    } catch { /* quota */ }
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
        setSubscriptionLocked(st.expired || st.suspended);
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
        setPartners(vaultPartners);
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
    saveLocalProfile(p);
  }, []);

  // Letterhead identity edits flow back into the vault profile (debounced)
  // so the Master Vault never shows stale identity after a workspace edit.
  const identitySigRef = useRef<string>("");
  useEffect(() => {
    if (!profile || !vaultBootstrappedRef.current) return;
    const patch = contractorToProfilePatch(contractor);
    const sig = JSON.stringify(patch);
    if (sig === identitySigRef.current) return;
    identitySigRef.current = sig;
    const timer = setTimeout(() => {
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

  // Cloud auto-sync: debounced profile+partners push after bootstrap.
  // Skips the initial load (vaultBootstrappedRef) so login never overwrites
  // cloud data with stale local state. Demo stays local-only.
  useEffect(() => {
    if (!session || session.isDemo || !profile || !vaultBootstrappedRef.current) return;
    const sig = JSON.stringify({ p: profile, pt: partners });
    if (sig === vaultSyncedSigRef.current) return;
    if (vaultSyncTimerRef.current) clearTimeout(vaultSyncTimerRef.current);
    setVaultSyncState("syncing");
    vaultSyncTimerRef.current = setTimeout(async () => {
      try {
        const saved = await upsertProfile(profile);
        setProfile(saved);
        saveLocalProfile(saved);
        await syncPartners(saved.id, session.userId, partners);
        vaultSyncedSigRef.current = JSON.stringify({ p: saved, pt: partners });
        setVaultSyncState("synced");
      } catch {
        setVaultSyncState("error");
      }
    }, 1500);
    return () => {
      if (vaultSyncTimerRef.current) clearTimeout(vaultSyncTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, partners, session?.userId]);

  const handleSaveVault = useCallback(async () => {
    if (!profile || !session) return;
    setSavingVault(true);
    try {
      saveLocalProfile(profile);
      saveLocalPartners(partners);
      if (!session.isDemo) {
        const saved = await upsertProfile(profile);
        setProfile(saved);
        saveLocalProfile(saved);
        await syncPartners(saved.id, session.userId, partners);
        toast.success("Vault synced to cloud ☁️");
      } else {
        toast.success("Vault saved locally (Demo Sandbox) 💾");
      }
    } catch {
      toast.error("Cloud sync failed — data kept locally. Check connection and retry.");
    } finally {
      setSavingVault(false);
    }
  }, [profile, partners, session]);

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
    setActiveTenderId(t.id);
  }, []);

  const collectWorkspaceTender = useCallback((base: TenderRecord): TenderRecord => ({
    ...base,
    contractId: contractor.contractId,
    projectName: contractor.projectName,
    employerName: contractor.employerName,
    estimatedCost: contractor.estimatedCost,
    procurementTier,
    settings: { ...settings, includeFullEqc },
    bidForm, priceAdj, boqRows, boqAdjustPct, commissions,
    bankGuarantee, declaration, siteData, personnel, equipment,
    perDetails, equDetails, egp, bidSecurityRate, letterheadMode, printMode,
    includeFullEqc,
    updatedAt: new Date().toISOString(),
  }), [contractor, procurementTier, settings, includeFullEqc, bidForm, priceAdj, boqRows, boqAdjustPct, commissions, bankGuarantee, declaration, siteData, personnel, equipment, perDetails, equDetails, egp, bidSecurityRate, letterheadMode, printMode]);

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
      setPartners((prev) => [...prev, blankPartner(`p${prev.length + 1}`)]);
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
    toast.success(`Tender opened — vault data auto-synced: ${t.projectName}`);
  }, [tenders, applyTenderToWorkspace]);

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
    toast.success("Tender deleted.");
  }, [tenders, activeTenderId, session]);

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
          upsertTender(updated).catch(() => { /* local retained */ });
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

  const bidSecurityRateNum = parseFloat(bidSecurityRate) || 2.5;
  const bidSecurityCalc = (quotedBidNum * bidSecurityRateNum) / 100;
  const performanceSecurityCalc = estimatedCostNum > 0 && quotedBidNum > 0
    ? belowPct > 15 ? 0.05 * quotedBidNum + 0.5 * (0.85 * estimatedCostNum - quotedBidNum) : 0.05 * quotedBidNum
    : 0;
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

  const handleSignatureUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setUploadingSig(true);
    try {
      const result = await removeWhiteBackground(file);
      setContractor((prev) => ({ ...prev, signatureDataUrl: result.dataUrl }));
      toast.success(`Signature uploaded (${result.sizeKB} KB)`);
    } catch { toast.error("Failed to process signature image"); }
    finally { setUploadingSig(false); e.currentTarget.value = ""; }
  };
  const handleStampUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setUploadingStamp(true);
    try {
      const result = await removeWhiteBackground(file);
      setContractor((prev) => ({ ...prev, stampDataUrl: result.dataUrl }));
      toast.success(`Company stamp uploaded (${result.sizeKB} KB)`);
    } catch { toast.error("Failed to process stamp image"); }
    finally { setUploadingStamp(false); e.currentTarget.value = ""; }
  };
  const plan = profile ? planStatus(profile) : null;
  const isLocked = plan ? (plan.expired || plan.suspended) : false;

  const handlePrint = useCallback(() => {
    if (isLocked) {
      setRenewalModalOpen(true);
      return;
    }
    setIsPrinting(true);
    setTimeout(() => { window.print(); setIsPrinting(false); }, 100);
  }, [isLocked]);
  const handleBack = () => { window.location.href = "/"; };

  const handleExportExcel = useCallback(() => {
    if (isLocked) {
      setRenewalModalOpen(true);
      return;
    }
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
          performanceSecurity: performanceSecurityCalc, belowPct,
          tierLabel: TIER_LABELS[procurementTier], isJV, includeFullEqc,
          partners, settings, boqRows, boqAdjustPct, priceAdj,
          egpScore: egpBuilt.score, egpReady: egpBuilt.readyForScore, egpTotal: egpBuilt.totalForScore, egpRisk: egpBuilt.nonResponsiveRisk,
        });
        toast.success(includeFullEqc
          ? "Linked Excel exported — EQC_Gap_Summary, FIN1_FIN2_10Yr, FIN3_FIN4_FIN5_B, EXP_Running_LIT, Quoted_BoQ, Price_Adjustment (live formulas, fullCalcOnLoad)"
          : "Linked Excel exported (Core Forms Only) — EQC_Gap_Summary, Quoted_BoQ, Price_Adjustment (live formulas, fullCalcOnLoad)");
      } catch {
        toast.error("Failed to export Excel workbook");
      } finally { setIsExporting(false); }
    }, 100);
  }, [contractor, bidForm, partners, settings, priceAdj, boqRows, boqAdjustPct, procurementTier, isJV, includeFullEqc, estimatedCostNum, quotedBidNum, bidValidityDaysNum, bidSecurityValidityDaysNum, bidSecurityRateNum, performanceSecurityCalc, belowPct, egpBuilt, profile]);

  const printCtx: PrintCtx = {
    firmEn: contractor.firmNameEn, firmNp: contractor.firmNameNp, address: contractor.address,
    proprietor: contractor.proprietorName, designation: contractor.proprietorDesignation,
    phone: contractor.phone, email: contractor.email, panVat: contractor.panVatNo, regNo: contractor.registrationNo,
    employer: contractor.employerName, contractId: contractor.contractId, projectName: contractor.projectName,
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
    letterheadMode, printMode, signatureDataUrl: contractor.signatureDataUrl, stampDataUrl: contractor.stampDataUrl,
    procurementTier, includeFullEqc,
    egpScore: egpBuilt.score, egpReady: egpBuilt.readyForScore, egpTotal: egpBuilt.totalForScore, egpRisk: egpBuilt.nonResponsiveRisk,
    egpTechItems: egpBuilt.techItems, egpPriceItems: egpBuilt.priceItems, jvPartnerDocs: egp.jvPartnerDocs,
    belowPct, isLowBidDisqualified, performanceSecurityCalc, bidSecurityCalc, bidSecurityRate: bidSecurityRateNum,
    frontLoadingAdditional,
    lots: settings.lots.map((l) => ({ name: l.name, estimateV: l.estimateV, quoted: l.quoted })),
    commissions,
    methodStatement: siteData.methodStatement, mobilizationSchedule: siteData.mobilizationSchedule,
  };

  const letterheadComplete = !!(contractor.firmNameEn && contractor.firmNameNp && contractor.address && contractor.proprietorName && contractor.proprietorDesignation && contractor.phone && contractor.email && contractor.panVatNo && contractor.registrationNo && contractor.employerName && contractor.contractId && contractor.projectName && contractor.estimatedCost);
  const eqcDetail = `Combined AACT NRs. ${fmt(combined.combinedAact)} vs Req NRs. ${fmt(combined.requiredAact)} · Each (${eachPct}%) min NRs. ${fmt(minAact)} · One (${onePct}%) max NRs. ${fmt(combined.maxAact)} · EXP One NRs. ${fmt(combined.maxExpEscalated)} vs Req NRs. ${fmt(combined.expOneRequired)} · BidCap Combined NRs. ${fmt(combined.combinedBidCapacity)} vs Req NRs. ${fmt(combined.requiredBidCapacity)}`;

  if (!session) {
    return (
      <>
        <ProAuthGate onAuthenticated={handleAuthenticated} />
        <Toaster />
      </>
    );
  }

  const planBadge = profile
    ? plan!.expired
      ? <Badge className="bg-red-600 text-white border-0 rounded-full font-bold"><Crown className="h-3 w-3 mr-1" /> Pro Plan EXPIRED{plan!.daysLeft !== null ? ` · ${Math.abs(plan!.daysLeft)} day(s) ago` : ""}</Badge>
      : plan!.suspended
        ? <Badge className="bg-red-600 text-white border-0 rounded-full font-bold"><AlertTriangle className="h-3 w-3 mr-1" /> Account Suspended</Badge>
        : plan!.daysLeft !== null
          ? <Badge className="bg-amber-500 text-white border-0 rounded-full font-bold"><Crown className="h-3 w-3 mr-1" /> Annual Pro Plan — {plan!.daysLeft} day(s) left</Badge>
          : <Badge className="bg-amber-500 text-white border-0 rounded-full font-bold"><Crown className="h-3 w-3 mr-1" /> Annual Pro Plan</Badge>
    : <Badge className="bg-slate-200 text-slate-700 border-0 rounded-full font-bold">Trial Plan</Badge>;

  return (
    <div className="thekka-sathi min-h-screen bg-slate-50">
      <Toaster />
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0B1F3A] text-white flex items-center justify-center text-lg font-bold">TS</div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-normal">ठेक्का साथी <span className="text-amber-500">Pro</span> <span className="text-xs font-semibold text-slate-400">— Contractor Bid &amp; Compliance OS</span></h1>
              <p className="text-xs text-slate-500 font-medium">{TIER_LABELS[procurementTier]}</p>
              <p className="text-[11px] text-slate-400 font-medium">PPMO Standard Bidding Documents (Revised September 2026) · Section III EQC &amp; Section IV Forms</p>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                {planBadge}
                {!session.isDemo && (
                  vaultSyncState === "syncing"
                    ? <Badge variant="outline" className="rounded-full text-slate-600 border-slate-300 bg-slate-50"><Loader2 className="h-3 w-3 mr-1 animate-spin" /> Syncing to cloud…</Badge>
                    : vaultSyncState === "synced"
                      ? <Badge className="rounded-full bg-emerald-600 text-white border-0"><ShieldCheck className="h-3 w-3 mr-1" /> Saved to Cloud</Badge>
                      : vaultSyncState === "error"
                        ? <Badge className="rounded-full bg-red-600 text-white border-0"><AlertTriangle className="h-3 w-3 mr-1" /> Cloud sync failed — saved locally</Badge>
                        : <Badge variant="outline" className="rounded-full text-slate-500 border-slate-300 bg-slate-50">Cloud sync ready</Badge>
                )}
                {session.isDemo && <Badge variant="outline" className="rounded-full text-amber-700 border-amber-300 bg-amber-50">Demo Sandbox</Badge>}
                <span className="text-[11px] text-slate-400 font-medium">{session.email}</span>
                {session.isSuperAdmin && (
                  <Button size="sm" variant="outline" className="h-6 rounded-full border-violet-300 text-violet-700 hover:bg-violet-50 text-[11px] font-bold px-2.5" onClick={() => setAdminOpen(true)}>
                    <ShieldCheck className="h-3 w-3 mr-1" /> Super Admin
                  </Button>
                )}
                <Button size="sm" variant="ghost" className="h-6 rounded-full text-slate-500 hover:text-red-600 text-[11px] font-semibold px-2" onClick={handleLogout}>
                  <LogOut className="h-3 w-3 mr-1" /> Logout
                </Button>
              </div>
            </div>
          </div>
          <div className="flex flex-col lg:flex-row gap-3 w-full lg:w-auto">
            <div className="flex flex-col gap-1.5 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-semibold text-slate-700">Procurement Tier (PPMO Sep 2026):</span>
              <div className="flex flex-col sm:flex-row bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button variant={isTierA ? "default" : "outline"} size="sm" onClick={() => selectTier("tierA-sealed")} className={cn("px-3 text-xs font-medium whitespace-nowrap", isTierA && "bg-emerald-600 hover:bg-emerald-700 text-white")}>Tier A — Sealed Quotation (≤ NRs. 2M)</Button>
                <Button variant={isTierB ? "default" : "outline"} size="sm" onClick={() => selectTier("tierB-1s1e")} className={cn("px-3 text-xs font-medium whitespace-nowrap", isTierB && "bg-indigo-600 hover:bg-indigo-700 text-white")}>Tier B — NCB 1S1E (≤ NRs. 20M)</Button>
                <Button variant={isTierC ? "default" : "outline"} size="sm" onClick={() => selectTier("tierC-1s2e")} className={cn("px-3 text-xs font-medium whitespace-nowrap", isTierC && "bg-violet-600 hover:bg-violet-700 text-white")}>Tier C — NCB 1S2E (&gt; NRs. 20M)</Button>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-medium text-slate-600">Document Mode:</span>
              <div className="flex bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button variant={letterheadMode === "letterhead" ? "default" : "outline"} size="sm" onClick={() => setLetterheadMode("letterhead")} className="px-3 text-xs font-medium">With Contractor Letterhead</Button>
                <Button variant={letterheadMode === "blank" ? "default" : "outline"} size="sm" onClick={() => setLetterheadMode("blank")} className="px-3 text-xs font-medium">Blank Pad</Button>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-medium text-slate-600">Print Mode:</span>
              <div className="flex bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button variant={printMode === "with-sign-stamp" ? "default" : "outline"} size="sm" onClick={() => setPrintMode("with-sign-stamp")} className="px-3 text-xs font-medium">Print With Sign &amp; Stamp</Button>
                <Button variant={printMode === "without-sign-stamp" ? "default" : "outline"} size="sm" onClick={() => setPrintMode("without-sign-stamp")} className="px-3 text-xs font-medium">Print Without Sign &amp; Stamp</Button>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-xs font-medium text-slate-600">Print Bundle:</span>
              <div className="flex bg-white rounded-lg border border-slate-200 overflow-hidden">
                <Button variant={includeFullEqc ? "default" : "outline"} size="sm" onClick={() => handleSetIncludeFullEqc(true)} className="px-3 text-xs font-medium">Include Full EQC Forms</Button>
                <Button variant={!includeFullEqc ? "default" : "outline"} size="sm" onClick={() => handleSetIncludeFullEqc(false)} className="px-3 text-xs font-medium">Core Forms Only</Button>
              </div>
              <span className="text-[11px] text-slate-500 font-medium hidden xl:inline">{isTierC ? "NCB 1S2E: full EQC on by default" : isTierA ? "Sealed Quotation: core only by default" : "NCB 1S1E: core only by default"}</span>
            </div>
            <div className="flex gap-2">
              <Button onClick={handlePrint} disabled={isPrinting} title={isLocked ? "Subscription locked — click to renew" : undefined} className={cn("flex items-center gap-2 text-sm font-medium px-4 py-2", isLocked ? "bg-red-600 text-white hover:bg-red-700" : "bg-slate-900 text-white hover:bg-slate-800")}>{isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : isLocked ? <AlertTriangle className="w-4 h-4" /> : <Printer className="w-4 h-4" />} {isLocked ? "Print Locked — Renew" : "Print / Save PDF"}</Button>
              <Button onClick={handleExportExcel} disabled={isExporting} title={isLocked ? "Subscription locked — click to renew" : undefined} className={cn("flex items-center gap-2 text-sm font-medium px-4 py-2", isLocked ? "bg-red-600 text-white hover:bg-red-700" : "bg-green-600 text-white hover:bg-green-700")}>{isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : isLocked ? <AlertTriangle className="w-4 h-4" /> : <Download className="w-4 h-4" />} {isLocked ? "Export Locked — Renew" : "Export Linked Excel"}</Button>
              <Button onClick={handleBack} variant="outline" className="flex items-center gap-2 text-sm font-medium px-4 py-2"><ArrowLeft className="w-4 h-4" /> ← Back to Website</Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto py-6 px-4">
        <Tabs value={proTab} onValueChange={(v) => setProTab(v as ProTabId)}>
          <TabsList className="w-full flex-wrap h-auto">
            <TabsTrigger value="dashboard" className="flex-1"><div className="flex items-center gap-2"><LayoutDashboard className="w-4 h-4" /> Pro Dashboard</div></TabsTrigger>
            <TabsTrigger value="vault" className="flex-1"><div className="flex items-center gap-2"><Database className="w-4 h-4" /> Master Vault (6-Step)</div></TabsTrigger>
            <TabsTrigger value="letterhead" className="flex-1"><div className="flex items-center gap-2"><Building className="w-4 h-4" /> Letterhead &amp; Tender Setup</div></TabsTrigger>
            <TabsTrigger value="forms" className="w-full"><div className="flex items-center gap-2"><FileText className="w-4 h-4" /> Section IV Bidding Forms</div></TabsTrigger>
            <TabsTrigger value="evaluation" className="w-full"><div className="flex items-center gap-2"><Calculator className="w-4 h-4" /> Section III EQC Engine &amp; Gap Analysis</div></TabsTrigger>
            <TabsTrigger value="egp-checklist" className="w-full"><div className="flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> e-GP Submission Checklist (ITB 21.1 / 23.1){egpBuilt.nonResponsiveRisk ? <Badge variant="destructive" className="ml-1">RISK</Badge> : <Badge variant="success" className="ml-1">{egpBuilt.score}%</Badge>}</div></TabsTrigger>
            <TabsTrigger value="checklist" className="w-full"><div className="flex items-center gap-2"><ClipboardCheck className="w-4 h-4" /> Final Checklist</div></TabsTrigger>
          </TabsList>
          <TabsContent value="dashboard" className="mt-6">
            {profile ? (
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
              />
            ) : (
              <div className="flex items-center justify-center py-16 text-slate-500"><Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading your vault…</div>
            )}
          </TabsContent>
          <TabsContent value="vault" className="mt-6">
            {profile ? (
              <ProVault
                profile={profile}
                onProfileChange={persistProfileLocal}
                partners={partners}
                onPartnersChange={(next) => { setPartners(next); saveLocalPartners(next); }}
                onSave={handleSaveVault}
                saving={savingVault}
                syncState={vaultSyncState}
                userId={session.userId}
                isDemo={session.isDemo}
              />
            ) : (
              <div className="flex items-center justify-center py-16 text-slate-500"><Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading your vault…</div>
            )}
          </TabsContent>
          <TabsContent value="letterhead" className="mt-6">
            <LetterheadTab
              contractor={contractor} setContractor={setContractor}
              procurementTier={procurementTier} selectTier={selectTier}
              isTierA={isTierA} isTierB={isTierB} isTierC={isTierC}
              egp={egp} setEgp={setEgp} isJV={isJV}
              uploadingSig={uploadingSig} uploadingStamp={uploadingStamp}
              onSignatureUpload={handleSignatureUpload} onStampUpload={handleStampUpload}
            />
          </TabsContent>
          <TabsContent value="forms" className="mt-6">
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
              performanceSecurityCalc={performanceSecurityCalc} bidSecurityCalc={bidSecurityCalc}
              bidSecurityRate={bidSecurityRateNum} frontLoadingAdditional={frontLoadingAdditional}
              bidSecurityValidityPass={bidSecurityValidityPass} minBidSecurityValidity={minBidSecurityValidity}
              bidSecurityValidityDaysNum={bidSecurityValidityDaysNum}
              bgPass={bgPass} bgValidityOk={bgValidityOk}
              saturationPass={saturationPass} runningContractsNum={runningContractsNum}
              jvShareTotal={jvShareTotal} jvShareValid={jvShareValid}
              quotedBidNum={quotedBidNum} estimatedCostNum={estimatedCostNum}
            />
          </TabsContent>
          <TabsContent value="evaluation" className="mt-6">
            <EvaluationTab
              procurementTier={procurementTier} isTierA={isTierA} isTierB={isTierB} isTierC={isTierC}
              partners={partners} setPartners={setPartners}
              settings={settings} setSettings={setSettings}
              estimateV={estimatedCostNum} quotedBid={quotedBidNum}
              belowPct={belowPct} isLowBidDisqualified={isLowBidDisqualified} isJV={isJV}
              bidSecurityCalc={bidSecurityCalc} performanceSecurityCalc={performanceSecurityCalc}
              bidSecurityValidityPass={bidSecurityValidityPass} minBidSecurityValidity={minBidSecurityValidity}
              bidSecurityValidityDaysNum={bidSecurityValidityDaysNum} bidValidityDaysNum={bidValidityDaysNum}
              bidSecurityRate={bidSecurityRate} setBidSecurityRate={setBidSecurityRate}
            />
          </TabsContent>
          <TabsContent value="egp-checklist" className="mt-6">
            <EgpChecklistTab
              egp={egp} setEgp={setEgp} isJV={isJV}
              techItems={egpBuilt.techItems} priceItems={egpBuilt.priceItems}
              score={egpBuilt.score} readyForScore={egpBuilt.readyForScore} totalForScore={egpBuilt.totalForScore}
              nonResponsiveRisk={egpBuilt.nonResponsiveRisk} missingItems={egpBuilt.missingItems}
              jvMissingLabels={egpBuilt.jvMissingLabels} jvDocTotal={egpBuilt.jvDocTotal} jvDocReady={egpBuilt.jvDocReady}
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
          </TabsContent>
          <TabsContent value="checklist" className="mt-6">
            <ChecklistTab
              procurementTier={procurementTier} isTierA={isTierA} isTierB={isTierB} isTierC={isTierC}
              contractorComplete={letterheadComplete}
              hasSignature={!!contractor.signatureDataUrl} hasStamp={!!contractor.stampDataUrl}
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
            />
          </TabsContent>
        </Tabs>
        <p className="text-xs text-slate-400 mt-4">Active tab: {proTab} · EQC: {eqcAllPass ? "ALL PASS" : "CHECK GAPS"} · e-GP: {egpBuilt.score}%</p>
      </div>

      <ProAdminDrawer open={adminOpen} onOpenChange={setAdminOpen} />

      {/* Subscription Renewal Modal — shown when print/export is locked.
          Rendered ONLY while open: an always-mounted fixed overlay would
          intercept every click on the page behind it. */}
      {renewalModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Subscription locked">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md mx-4 p-6 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5 text-red-600" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Subscription Locked</h2>
            </div>
            <p className="text-slate-600 mb-6">
              {profile && planStatus(profile).suspended
                ? "Your account has been suspended by the Super Admin. Please contact support to reactivate."
                : "Your Annual Pro Plan has expired. Renew to unlock PDF printing, Excel export, and cloud sync."}
            </p>
            <div className="space-y-3 mb-6">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <p className="text-xs font-bold text-amber-900 mb-1">Renew Annual Subscription</p>
                <p className="text-xs text-amber-700">Contact Admin: <span className="font-mono text-amber-800">sudiphayu@gmail.com</span></p>
                <p className="text-xs text-amber-700">Payment: eSewa · Khalti · Bank Transfer</p>
                <p className="text-xs text-amber-700">Bank: Nabil Bank · A/C: 0123456789 · SWIFT: NARBNPKA</p>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <Button
                className="w-full bg-[#0B1F3A] hover:bg-[#12305c] text-white font-bold text-lg py-3"
                onClick={() => {
                  setRenewalModalOpen(false);
                  window.location.href = "mailto:sudiphayu@gmail.com?subject=Thekka%20Sathi%20Pro%20Renewal&body=Dear%20Admin,%20I%20would%20like%20to%20renew%20my%20Annual%20Pro%20subscription.%20My%20email:%20" + encodeURIComponent(profile?.email || "");
                }}
              >
                Contact Admin for Renewal
              </Button>
              <Button variant="outline" className="w-full text-slate-600 font-semibold" onClick={() => setRenewalModalOpen(false)}>
                Not Now — Keep Data Read-Only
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
          html, body { background: #fff !important; height: auto !important; }
          body * { visibility: hidden !important; }
          .print-root, .print-root * { visibility: visible !important; }
          .print-root { display: block !important; position: absolute !important; top: 0; left: 0; width: 100%; height: auto !important; background: #fff; }
          .thekka-sathi > *:not(.print-root) { display: none !important; }
          .print-layout { width: 100%; background: #fff; font-family: 'Inter', 'Noto Sans Devanagari', sans-serif; letter-spacing: normal; }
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
          .print-sign-block { margin-top: 5mm; page-break-inside: avoid; break-inside: avoid; }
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
        }
      `}</style>
    </div>
  );
}
