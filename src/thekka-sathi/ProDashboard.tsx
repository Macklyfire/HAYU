import { Fragment, useMemo, useState, type ChangeEvent } from "react";
import {
  AlertTriangle, Ban, CalendarClock, CheckCircle2, ChevronRight, Clock,
  FileEdit, FolderOpen, Handshake, Landmark, Plus, Printer,
  Search, Send, ShieldCheck, Trash2, TrendingDown, TrendingUp, Trophy,
  Upload, Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { ContractorProfile, TenderRecord, LicenseRenewalStatus, TaxEvidenceType, AuditStatus, TenderStatus } from "./proTypes";
import { complianceHealth, planStatus, isSubscriptionLocked, tenderDeadlineInfo, TENDER_STATUS_LABELS } from "./proTypes";
import type { PartnerEqc, EqcSettings } from "./types";
import { parseMoney, fmt } from "./types";
import { calcCombined } from "./calc";
import { uploadVaultDoc, validateDocFile, type VaultDocKey } from "./docStore";
import { TIER_LABELS } from "./state";
import { useUiLang } from "./i18n";
import { VerdictBanner } from "./VerdictBanner";
import { ExpiryAlertStrip, ReminderActions } from "./ExpiryAlertStrip";

interface Props {
  profile: ContractorProfile;
  onProfileChange: (p: ContractorProfile) => void;
  partners: PartnerEqc[];
  tenders: TenderRecord[];
  activeTenderId: string | null;
  onCreateTender: (contractId: string, projectName: string, employerName: string, estimatedCost: string, mode: "single" | "jv", submissionDeadline?: string | null) => void;
  onOpenTender: (id: string) => void;
  onDeleteTender: (id: string) => void;
  onUpdateTenderMeta: (id: string, patch: Partial<TenderRecord>) => void;
  onGoVault: () => void;
  onGoWorkspace: () => void;
  onPrintTender: (id: string) => void;
  userId: string | null;
  isDemo: boolean;
}

const TIER_SHORT: Record<string, string> = {
  "tierA-sealed": "SQ ≤ 2M",
  "tierB-1s1e": "NCB 1S1E ≤ 20M",
  "tierC-1s2e": "NCB 1S2E > 20M",
};

export function ProDashboard({
  profile, onProfileChange, partners, tenders, activeTenderId,
  onCreateTender, onOpenTender, onDeleteTender, onUpdateTenderMeta, onGoVault, onGoWorkspace,
  onPrintTender, userId, isDemo,
}: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const health = complianceHealth(profile);
  const planExpired = isSubscriptionLocked(profile);
  const [annualOpen, setAnnualOpen] = useState(false);
  const [draft, setDraft] = useState<ContractorProfile>(profile);
  const [newContractId, setNewContractId] = useState("");
  const [newProject, setNewProject] = useState("");
  const [newEmployer, setNewEmployer] = useState("");
  const [newEstimate, setNewEstimate] = useState("");
  const [newMode, setNewMode] = useState<"single" | "jv">("single");
  const [newDeadline, setNewDeadline] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<TenderStatus | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [metaDraft, setMetaDraft] = useState<{ deadline: string; quoted: string; note: string }>({ deadline: "", quoted: "", note: "" });
  const [uploadingKey, setUploadingKey] = useState<VaultDocKey | null>(null);

  const openAnnual = () => {
    setDraft(profile);
    setAnnualOpen(true);
  };

  const saveAnnual = () => {
    onProfileChange(draft);
    setAnnualOpen(false);
    toast.success(np ? "वार्षिक अनुपालन अपडेट भयो — ड्यासबोर्ड रिफ्रेस भयो!" : "Annual compliance updated — dashboard refreshed!");
  };

  const handleCreate = () => {
    if (planExpired) {
      toast.error(np ? "Pro योजना सकियो — नयाँ ठेक्का बनाउन नवीकरण गर्नुहोस्।" : "Pro plan expired — renew to create new tenders.");
      return;
    }
    if (!newContractId.trim() || !newProject.trim() || !newEmployer.trim()) {
      toast.error(np ? "Contract ID, Project Name र Employer Name अनिवार्य छन्।" : "Contract ID, Project Name and Employer Name are required.");
      return;
    }
    onCreateTender(newContractId.trim(), newProject.trim(), newEmployer.trim(), newEstimate.trim(), newMode, newDeadline || null);
    setNewContractId("");
    setNewProject("");
    setNewEmployer("");
    setNewEstimate("");
    setNewDeadline("");
    setCreateOpen(false);
    toast.success(np ? "ठेक्का बन्यो — Master Profile आफैं सिङ्क भयो!" : "Tender created — Master Profile auto-synced!");
  };

  const plan = planStatus(profile);
  const firmName = profile.firmNameEn?.trim() || profile.firmNameNp?.trim() || "Your Construction Co. Pvt. Ltd.";

  /* ── Executive KPI derivations (live vault data, no demo numbers) ── */
  const kpis = useMemo(() => {
    const settings: EqcSettings = {
      eachPartnerPct: "25", onePartnerPct: "40", complexWork: false,
      bestK: "3", requiredAact: "", durationT: "1",
      requiredCashFlow: "", litThresholdPct: "50",
      bidCapacityRequiredPct: "100", bidCapacityFormula: "5A-B",
      invitationDate: "", multiLot: false, lots: [],
    };
    const combined = calcCombined(partners, settings, 0, 0);
    const lead = combined.perPartner[0];
    const runningCount = lead ? lead.activeRunning : 0;
    const bidCapacity = lead ? lead.bidCapacity : 0;
    const aact = lead ? lead.aact : 0;
    const runningPct = Math.min(100, Math.round((runningCount / 5) * 100));
    const runningTone = runningCount >= 5 ? "bg-red-500" : runningCount >= 4 ? "bg-amber-500" : "bg-emerald-500";
    const runningLabel = runningCount >= 5 ? "Saturated — at the 5-contract cap" : runningCount >= 4 ? "Near cap — 1 slot left" : "Eligible to bid";
    const runningLabelNp = runningCount >= 5 ? "५ वटाको सीमा पुग्यो — नयाँ ठेक्का लिन मिल्दैन" : runningCount >= 4 ? "सीमा नजिक — १ वटा मात्र बाँकी" : "नयाँ ठेक्का लिन मिल्छ";
    return { runningCount, runningPct, runningTone, runningLabel, runningLabelNp, bidCapacity, aact };
  }, [partners]);

  const pipeline = useMemo(() => {
    const counts: Record<TenderStatus, number> = { draft: 0, submitted: 0, won: 0, lost: 0, cancelled: 0 };
    let pipelineValue = 0;
    let wonValue = 0;
    tenders.forEach((t) => {
      const s = (t.status || "draft") as TenderStatus;
      counts[s] = (counts[s] || 0) + 1;
      const v = parseMoney(t.quotedAmount) || parseMoney(t.estimatedCost);
      if (s === "draft" || s === "submitted") pipelineValue += v;
      if (s === "won") wonValue += v;
    });
    const decided = counts.won + counts.lost;
    const winRate = decided > 0 ? Math.round((counts.won / decided) * 100) : null;
    return { counts, pipelineValue, wonValue, winRate };
  }, [tenders]);

  const visibleTenders = tenders.filter((t) => {
    if (statusFilter !== "all" && (t.status || "draft") !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return [t.projectName, t.contractId, t.employerName].some((f) => (f || "").toLowerCase().includes(q));
  });

  const openMetaEditor = (t: TenderRecord) => {
    setEditingMetaId(t.id);
    setMetaDraft({ deadline: t.submissionDeadline || "", quoted: t.quotedAmount || "", note: t.resultNote || "" });
  };

  const saveMeta = (t: TenderRecord) => {
    onUpdateTenderMeta(t.id, {
      submissionDeadline: metaDraft.deadline || null,
      quotedAmount: metaDraft.quoted.trim(),
      resultNote: metaDraft.note.trim(),
    });
    setEditingMetaId(null);
    toast.success(np ? "ठेक्का अपडेट भयो।" : "Tender updated.");
  };

  /* Direct PDF upload from the compliance tracker (same docStore pipeline
     as the Vault — Supabase Storage for signed-in users, local fallback
     for demo). */
  const handleQuickUpload = async (e: ChangeEvent<HTMLInputElement>, docKey: VaultDocKey, docCategory: string, fiscalYear?: string) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const err = validateDocFile(file);
    if (err) { toast.error(err); return; }
    setUploadingKey(docKey);
    try {
      const doc = await uploadVaultDoc(file, { userId, isDemo, docKey, docCategory, fiscalYear });
      onProfileChange({ ...profile, [docKey]: doc });
      toast.success(doc.source === "storage" ? (np ? "PDF सुरक्षित भल्टमा अपलोड भयो ☁️" : "PDF uploaded to secure vault ☁️") : (np ? "PDF स्थानीय रूपमा सेभ भयो (Demo Sandbox) 💾" : "PDF saved locally (Demo Sandbox) 💾"));
    } catch (ex) {
      toast.error(ex instanceof Error ? ex.message : (np ? "अपलोड असफल — सानो PDF/JPG/PNG प्रयास गर्नुहोस्।" : "Upload failed — try a smaller PDF/JPG/PNG."));
    } finally {
      setUploadingKey(null);
    }
  };

  const statusPill = (status: string) => {
    if (status === "ok") return <Badge className="rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">{np ? "तयार छ" : "Ready"}</Badge>;
    if (status === "warn") return <Badge className="rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/40 text-[10px] font-bold">{np ? "ध्यान दिनुहोस्" : "Attention"}</Badge>;
    if (status === "expired") return <Badge className="rounded-full bg-red-600 text-white border-0 text-[10px] font-bold">{np ? "म्याद सकियो" : "Expired"}</Badge>;
    return <Badge className="rounded-full bg-slate-500/15 text-slate-300 border border-slate-500/40 text-[10px] font-bold">{np ? "छैन" : "Missing"}</Badge>;
  };

  /* तपाईंको ठेक्काको निचोड — verdict for the active tender (screen only). */
  const activeTender = tenders.find((t) => t.id === activeTenderId) || null;
  const verdict = useMemo(() => {
    if (!activeTender) return null;
    const q = tenderQualification(activeTender, partners, profile);
    const est = parseMoney(activeTender.estimatedCost);
    const quoted = parseMoney(activeTender.quotedAmount) || parseMoney(activeTender.bidForm?.quotedBidAmount);
    const below = est > 0 && quoted > 0 ? ((est - quoted) / est) * 100 : 0;
    const bidSecAmt = parseMoney(activeTender.bidForm?.bidSecurityAmount) || (quoted > 0 ? quoted * 0.025 : 0);
    const bidSecDays = parseInt(activeTender.bidForm?.bidSecurityValidityDays || "", 10) || 120;
    const perfAmt = parseMoney(activeTender.bidForm?.performanceSecurityAmount) || (quoted > 0 ? (below > 15 ? 0.05 * quoted + 0.5 * (0.85 * est - quoted) : 0.05 * quoted) : 0);
    const shortfallLabels: string[] = [];
    if (!q.allPass) {
      const settings: EqcSettings = activeTender.settings;
      const combined = calcCombined(partners, settings, est, 0);
      if (profile.licenseRenewalStatus !== "Renewed") shortfallLabels.push("License Renewal");
      if (!profile.taxClearanceFy) shortfallLabels.push("Tax Clearance");
      if (!combined.perPartner.every((c) => c.runningPass)) shortfallLabels.push("ELI-3 Running Contracts");
      if (!combined.perPartner.every((c) => c.netWorthPass)) shortfallLabels.push("FIN-1 Net Worth");
      if (!combined.perPartner.every((c) => c.litPass)) shortfallLabels.push("LIT-1 Litigation");
      if (combined.combinedAact < combined.requiredAact) shortfallLabels.push("AACT (FIN-2)");
      if (combined.combinedFin3 < combined.requiredCashFlow) shortfallLabels.push("Cash Flow (FIN-3)");
      if (combined.combinedBidCapacity < combined.requiredBidCapacity) shortfallLabels.push("Bid Capacity (FIN-5)");
      if (combined.maxExpEscalated < combined.expOneRequired) shortfallLabels.push("Specific Experience (EXP-1)");
    }
    return { qualified: q.allPass, shortfallLabels, bidSecurityAmount: bidSecAmt, bidSecurityValidityDays: bidSecDays, performanceSecurityAmount: perfAmt, belowPct: below };
  }, [activeTender, partners, profile]);

  return (
    <div className="space-y-5">
      <ExpiryAlertStrip
        profile={profile}
        onReminded={(channel) => onProfileChange({ ...profile, lastRemindedAt: new Date().toISOString(), lastReminderChannel: channel })}
      />
      {/* Subscription alerts (compact, high-contrast) */}
      {plan.expired && (
        <div className="rounded-2xl bg-red-600 text-white px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Your Annual Pro Plan has EXPIRED — renew to keep cloud sync, unlimited tenders and print/export. Vault data stays safe and read-only.
          </p>
          <Badge className="bg-white text-red-700 border-0 rounded-full font-bold">{plan.label}</Badge>
        </div>
      )}
      {plan.suspended && (
        <div className="rounded-2xl bg-red-600 text-white px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Your account has been SUSPENDED by the Super Admin — contact support to reactivate. Print/export is locked.
          </p>
          <Badge className="bg-white text-red-700 border-0 rounded-full font-bold">{plan.label}</Badge>
        </div>
      )}
      {!plan.expired && !plan.suspended && plan.daysLeft !== null && plan.daysLeft <= 30 && (
        <div className="rounded-2xl bg-amber-500 text-white px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold flex items-center gap-2">
            <CalendarClock className="h-4 w-4 shrink-0" />
            Pro Plan expires in {plan.daysLeft} day(s) ({profile.planExpiresAt?.slice(0, 10)}) — renew before it lapses.
          </p>
          <Badge className="bg-white text-amber-700 border-0 rounded-full font-bold">{plan.label}</Badge>
        </div>
      )}

      {/* ── Top Welcome Bar ─────────────────────────────────────────── */}
      <div className="rounded-2xl bg-[#1e293b]/90 border border-slate-700/80 shadow-sm px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-100 truncate" title={firmName}>
            {np ? `नमस्ते, ${firmName}` : `Welcome back, ${firmName}`}
          </h2>
          <p className="text-[13px] font-medium text-slate-400 mt-0.5">
            {np ? "तपाईंको कम्पनी पोर्टल — भल्ट, ठेक्काहरू र PPMO योग्यता एकै नजरमा।" : "Your company portal — vault, tenders and PPMO qualification at a glance."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            data-new-tender-cta
            className="rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
            onClick={() => setCreateOpen(true)}
            disabled={planExpired}
          >
            <Plus className="h-4 w-4 mr-1.5" /> {np ? "नयाँ ठेक्का हिसाब" : "New Tender Calculation"}
          </Button>
          <Button variant="outline" className="rounded-full font-bold border-slate-600 bg-[#0f172a] text-slate-200 hover:bg-slate-800 hover:text-white" onClick={openAnnual}>
            <Zap className="h-4 w-4 mr-1.5 text-amber-400" /> {np ? "वार्षिक भल्ट अपडेट (१ क्लिक)" : "1-Click Annual Vault Update"}
          </Button>
        </div>
      </div>

      {/* ── तपाईंको ठेक्काको निचोड (plain-Nepali verdict) ───────────── */}
      {verdict && <VerdictBanner data={verdict} />}

      {/* ── 4 Executive KPI Cards ───────────────────────────────────── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {/* 1. Running contracts ELI-3 */}
              <div className="rounded-2xl bg-[#1e293b]/90 border border-slate-700/80 shadow-sm p-4 border-t-4 border-sky-500">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 break-words leading-relaxed">{np ? "चलिरहेका सरकारी ठेक्का (ELI-3)" : "Running GoN Contracts (ELI-3)"}</p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                    <FolderOpen className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-100">{`${kpis.runningCount} / 5`}</p>
                <div className="mt-2.5 h-2 rounded-full bg-[#0f172a]/80 overflow-hidden" role="img" aria-label={`${kpis.runningCount} of 5 running contracts`}>
                  <div className={cn("h-full rounded-full transition-all", kpis.runningTone)} style={{ width: `${kpis.runningPct}%` }} />
                </div>
                <p className="mt-2 text-[12px] font-semibold text-slate-400 break-words leading-relaxed">{np ? kpis.runningLabelNp : kpis.runningLabel}</p>
              </div>

              {/* 2. Available bid capacity */}
              <div className="rounded-2xl bg-[#1e293b]/90 border border-slate-700/80 shadow-sm p-4 border-t-4 border-indigo-500">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 break-words leading-relaxed">{np ? "बोलपत्र क्षमता (Bid Capacity)" : "Available Bid Capacity"}</p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                    <Landmark className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-100 truncate" title={`NRs. ${fmt(kpis.bidCapacity)}`}>{`NRs. ${fmt(kpis.bidCapacity)}`}</p>
                <p className="mt-2 text-[12px] font-semibold text-slate-400 break-words leading-relaxed">{np ? "FIN-5 · (५ × A) − B तपाईंको भल्टबाट" : "FIN-5 · (5 × A) − B from your vault"}</p>
              </div>

              {/* 3. Best 3-yr turnover AACT */}
              <div className="rounded-2xl bg-[#1e293b]/90 border border-slate-700/80 shadow-sm p-4 border-t-4 border-amber-500">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 break-words leading-relaxed">{np ? "औसत वार्षिक कारोबार (AACT)" : "Best 3-Yr Turnover (AACT)"}</p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-100 truncate" title={`NRs. ${fmt(kpis.aact)}`}>{`NRs. ${fmt(kpis.aact)}`}</p>
                <p className="mt-2 text-[12px] font-semibold text-slate-400 break-words leading-relaxed">{np ? "FIN-2 · सबैभन्दा राम्रा ३ वर्षको औसत" : "FIN-2 · WPI-escalated best-3 average"}</p>
              </div>

              {/* 4. Annual compliance vault */}
              <div className="rounded-2xl bg-[#1e293b]/90 border border-slate-700/80 shadow-sm p-4 border-t-4 border-emerald-500">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 break-words leading-relaxed">{np ? "वार्षिक कागजात भल्ट" : "Annual Compliance Vault"}</p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-100">{np ? `${health.score}% तयार` : `${health.score}% Ready`}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {health.items.map((item) => (
                    <span key={item.key} className="inline-flex items-center gap-1">
                      <span className="text-[11px] font-bold text-slate-400 break-words leading-relaxed">{item.key === "license" ? (np ? "इजाजतपत्र" : "License") : item.key === "tax" ? (np ? "कर चुक्ता" : "Tax Clearance") : (np ? "अडिट" : "Audit")}</span>
                      {statusPill(item.status)}
                    </span>
                  ))}
                </div>
              </div>
            </div>

      {/* ── Middle Row: Compliance Tracker + Qualification Readiness ── */}
            <div className="grid lg:grid-cols-2 gap-5 items-start">
              {/* Left: Annual 3-Milestone Compliance Tracker */}
              <Card className="rounded-2xl border-slate-700/80 bg-[#1e293b]/90 shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base text-slate-100 break-words leading-relaxed">
                    <CalendarClock className="h-5 w-5 text-sky-400" /> {np ? "वार्षिक ३ चरणको कागजात ट्र्याकर" : "Annual 3-Milestone Compliance Tracker"}
                  </CardTitle>
                  <p className="text-xs font-medium text-slate-400">{np ? "वर्षमा ३ पटक मात्र अपडेट — श्रावण (इजाजतपत्र), आश्विन/पौष (कर), अडिटपछि (आर्थिक विवरण)।" : "Updated only 3× a year — Shrawan (license), Ashoj/Poush (tax), post-audit (financials)."}</p>
                </CardHeader>
                <CardContent className="space-y-3">
                  {health.items.map((item, idx) => {
                    const docKey: VaultDocKey = item.key === "license" ? "licenseRenewalDoc" : item.key === "tax" ? "taxDoc" : "auditDoc";
                    const docCategory = item.key === "license" ? "license_renewal" : item.key === "tax" ? "tax_clearance" : "audited_balance_sheet";
                    const fy = item.key === "license" ? profile.licenseRenewalFy : item.key === "tax" ? profile.taxClearanceFy : profile.auditFy;
                    const busy = uploadingKey === docKey;
                    return (
                      <div key={item.key} className="rounded-2xl border border-slate-700/80 bg-[#0f172a]/60 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[13px] font-bold text-slate-100 flex items-center gap-2 break-words leading-relaxed">
                            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-sky-500 text-slate-950 text-[11px] font-extrabold">{idx + 1}</span>
                            {item.key === "license" ? (np ? "व्यवसाय इजाजतपत्र नवीकरण" : "Business License Renewal") : item.key === "tax" ? (np ? "कर चुक्ता / म्याद थप" : "Tax Clearance / IRD Extension") : (np ? "अडिट गरिएको आर्थिक विवरण" : "Audited Financial Statements")}
                          </p>
                          {statusPill(item.status)}
                        </div>
                        <p className="mt-1.5 text-[12px] font-medium text-slate-400 break-words leading-relaxed">{item.detail}</p>
                        <p className="mt-0.5 text-[12px] font-medium text-slate-300 break-words leading-relaxed">{item.message}</p>
                        {item.docWarning && (
                          <p className="mt-2 text-[11px] font-bold text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-2 py-1 flex items-center gap-1.5 break-words leading-relaxed">
                            <AlertTriangle className="h-3 w-3 shrink-0" /> {item.docWarning}
                          </p>
                        )}
                        {item.hasDoc && (
                          <p className="mt-2 text-[11px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2 py-1 flex items-center gap-1.5 break-words leading-relaxed">
                            <CheckCircle2 className="h-3 w-3 shrink-0" /> {np ? "PDF अपलोड भयो — भल्टमा हेर्न मिल्छ" : "PDF uploaded & previewable in Vault"}
                          </p>
                        )}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {item.daysLeft !== null && (
                            <Badge className={cn("rounded-full border-0 text-[11px] font-bold", item.daysLeft < 0 ? "bg-red-600 text-white" : item.daysLeft <= 30 ? "bg-amber-500 text-white" : "bg-emerald-600 text-white")}>
                              <Clock className="h-3 w-3 mr-1" />
                              {item.daysLeft < 0 ? (np ? `${Math.abs(item.daysLeft)} दिन ढिलो भयो` : `${Math.abs(item.daysLeft)} days overdue`) : (np ? `${item.daysLeft} दिन बाँकी` : `${item.daysLeft} days remaining`)}
                            </Badge>
                          )}
                          <label className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors",
                            busy ? "bg-slate-700 text-slate-400" : "bg-sky-500 text-slate-950 hover:bg-sky-400",
                          )}>
                            <Upload className="h-3.5 w-3.5" />
                            {busy ? (np ? "अपलोड हुँदैछ…" : "Uploading…") : item.hasDoc ? (np ? "PDF बदल्नुहोस्" : "Replace PDF") : (np ? "PDF अपलोड गर्नुहोस्" : "Upload PDF")}
                            <input
                              type="file"
                              accept="application/pdf,image/jpeg,image/png,image/jpg,.pdf,.jpg,.jpeg,.png"
                              className="hidden"
                              disabled={busy}
                              onChange={(e) => handleQuickUpload(e, docKey, docCategory, fy || undefined)}
                            />
                          </label>
                          <Button size="sm" variant="ghost" className="rounded-full h-7 text-[11px] font-bold text-sky-300 hover:bg-sky-500/10 px-2.5" onClick={onGoVault}>
                            {np ? "भल्टमा खोल्नुहोस्" : "Open in Vault"} <ChevronRight className="h-3 w-3 ml-0.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  <ReminderActions
                    profile={profile}
                    onReminded={(channel) => onProfileChange({ ...profile, lastRemindedAt: new Date().toISOString(), lastReminderChannel: channel })}
                  />
                </CardContent>
              </Card>

        {/* Right: Active Tender Qualification Readiness */}
        <ActiveTenderReport
          profile={profile}
          partners={partners}
          tenders={tenders}
          activeTenderId={activeTenderId}
          onGoWorkspace={onGoWorkspace}
        />
      </div>

      {/* ── Pipeline strip (status filters) ─────────────────────────── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <button onClick={() => setStatusFilter("all")} className={cn("rounded-2xl border bg-[#0f172a] p-3.5 text-left shadow-sm transition-all", statusFilter === "all" ? "border-[#0B1F3A]" : "border-slate-700 hover:border-slate-800")}>
          <p className="text-[11px] font-bold text-slate-300 uppercase tracking-wide">{np ? "सबै ठेक्काहरू" : "All Tenders"}</p>
          <p className="text-xl font-extrabold text-slate-100 mt-1">{tenders.length}</p>
          <p className="text-[11px] font-medium text-slate-400 mt-0.5">{np ? `पाइपलाइन NRs. ${fmt(pipeline.pipelineValue)}` : `Pipeline NRs. ${fmt(pipeline.pipelineValue)}`}</p>
        </button>
        <button onClick={() => setStatusFilter("draft")} className={cn("rounded-2xl border bg-[#0f172a] p-3.5 text-left shadow-sm transition-all", statusFilter === "draft" ? "border-slate-500" : "border-slate-700 hover:border-slate-800")}>
          <p className="text-[11px] font-bold text-slate-300 uppercase tracking-wide flex items-center gap-1"><FileEdit className="h-3.5 w-3.5" /> {np ? "तयारीमा" : "Draft"}</p>
          <p className="text-xl font-extrabold text-slate-100 mt-1">{pipeline.counts.draft}</p>
          <p className="text-[11px] font-medium text-slate-400 mt-0.5">{np ? "तयारी हुँदैछ" : "In preparation"}</p>
        </button>
        <button onClick={() => setStatusFilter("submitted")} className={cn("rounded-2xl border bg-[#0f172a] p-3.5 text-left shadow-sm transition-all", statusFilter === "submitted" ? "border-indigo-500" : "border-slate-700 hover:border-slate-800")}>
          <p className="text-[11px] font-bold text-slate-300 uppercase tracking-wide flex items-center gap-1"><Send className="h-3.5 w-3.5" /> {np ? "पेस भयो" : "Submitted"}</p>
          <p className="text-xl font-extrabold text-indigo-300 mt-1">{pipeline.counts.submitted}</p>
          <p className="text-[11px] font-medium text-slate-400 mt-0.5">{np ? "नतिजा कुर्दै" : "Awaiting result"}</p>
        </button>
        <button onClick={() => setStatusFilter("won")} className={cn("rounded-2xl border bg-[#0f172a] p-3.5 text-left shadow-sm transition-all", statusFilter === "won" ? "border-emerald-500" : "border-slate-700 hover:border-slate-800")}>
          <p className="text-[11px] font-bold text-slate-300 uppercase tracking-wide flex items-center gap-1"><Trophy className="h-3.5 w-3.5" /> {np ? "जितियो" : "Won"}</p>
          <p className="text-xl font-extrabold text-emerald-300 mt-1">{pipeline.counts.won}</p>
          <p className="text-[11px] font-medium text-slate-400 mt-0.5">{np ? `NRs. ${fmt(pipeline.wonValue)}${pipeline.winRate !== null ? ` · ${pipeline.winRate}% जित दर` : ""}` : `NRs. ${fmt(pipeline.wonValue)}${pipeline.winRate !== null ? ` · ${pipeline.winRate}% win rate` : ""}`}</p>
        </button>
        <button onClick={() => setStatusFilter("lost")} className={cn("rounded-2xl border bg-[#0f172a] p-3.5 text-left shadow-sm transition-all", statusFilter === "lost" ? "border-red-400" : "border-slate-700 hover:border-slate-800")}>
          <p className="text-[11px] font-bold text-slate-300 uppercase tracking-wide flex items-center gap-1"><Ban className="h-3.5 w-3.5" /> {np ? "हारियो / रद्द" : "Lost / Cancelled"}</p>
          <p className="text-xl font-extrabold text-red-400 mt-1">{pipeline.counts.lost + pipeline.counts.cancelled}</p>
          <p className="text-[11px] font-medium text-slate-400 mt-0.5">{np ? `${pipeline.counts.lost} हारियो · ${pipeline.counts.cancelled} रद्द` : `${pipeline.counts.lost} lost · ${pipeline.counts.cancelled} cancelled`}</p>
        </button>
      </div>

      {/* ── Bottom Row: My Tenders Table ────────────────────────────── */}
      <Card className="rounded-2xl border-slate-700 shadow-sm overflow-hidden bg-[#1e293b]">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <CardTitle className="flex items-center gap-2 text-base text-slate-100 mr-auto">
              <FolderOpen className="h-5 w-5 text-indigo-400" />
              {np ? `मेरा ठेक्काहरू (${visibleTenders.length}${statusFilter !== "all" ? ` / ${tenders.length}` : ""})` : `My Tenders (${visibleTenders.length}${statusFilter !== "all" ? ` of ${tenders.length}` : ""})`}
            </CardTitle>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={np ? "प्रोजेक्ट, Contract ID वा रोजगारदाता खोज्नुहोस्…" : "Search project, contract ID or employer…"}
                className="rounded-full h-9 text-sm pl-9 bg-[#0f172a] border-slate-700 text-slate-100"
              />
            </div>
            <Button size="sm" className="rounded-full bg-[#0B1F3A] hover:bg-[#12305c] text-white font-bold" onClick={() => setCreateOpen(true)} disabled={planExpired}>
              <Plus className="h-3.5 w-3.5 mr-1" /> {np ? "नयाँ ठेक्का" : "New Tender"}
            </Button>
          </div>
          {statusFilter !== "all" && (
            <button className="text-xs font-semibold text-indigo-400 hover:underline w-fit" onClick={() => setStatusFilter("all")}>{np ? "सबै ठेक्काहरू देखाउनुहोस्" : "Show all tenders"}</button>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {tenders.length === 0 && (
            <div className="m-4 rounded-2xl border border-dashed border-slate-700 p-6 text-center text-sm font-medium text-slate-400">
              {np ? "अहिलेसम्म ठेक्का छैन। पहिलो ठेक्का बनाउनुहोस् — योग्यता तपाईंको भल्टबाट तुरुन्त जाँच हुन्छ।" : "No tenders yet. Create your first tender — qualification is evaluated instantly from your vault."}
            </div>
          )}
          {tenders.length > 0 && visibleTenders.length === 0 && (
            <div className="m-4 rounded-2xl border border-dashed border-slate-700 p-6 text-center text-sm font-medium text-slate-400">
              {searchQuery.trim()
                ? `No tenders match "${searchQuery.trim()}".`
                : `No tenders with status "${TENDER_STATUS_LABELS[statusFilter as TenderStatus]}" yet.`}
            </div>
          )}
          {visibleTenders.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead>
                  <tr className="bg-slate-800/50 text-left text-[11px] uppercase tracking-wide text-slate-400 border-y border-slate-700">
                    <th className="px-4 py-2.5 font-bold">{np ? "Contract ID" : "Contract ID"}</th>
                    <th className="px-4 py-2.5 font-bold">{np ? "रोजगारदाता" : "Employer"}</th>
                    <th className="px-4 py-2.5 font-bold text-right">{np ? "अनुमानित लागत (NRs.)" : "Estimate (NRs.)"}</th>
                    <th className="px-4 py-2.5 font-bold">{np ? "स्तर (Tier)" : "Tier"}</th>
                    <th className="px-4 py-2.5 font-bold">{np ? "योग्यता स्थिति" : "Qualification Status"}</th>
                    <th className="px-4 py-2.5 font-bold text-right">{np ? "कार्यहरू" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTenders.map((t) => {
                    const q = tenderQualification(t, partners, profile);
                    const dl = tenderDeadlineInfo(t);
                    const st = (t.status || "draft") as TenderStatus;
                    const isEditing = editingMetaId === t.id;
                    return (
                      <Fragment key={t.id}>
                        <tr
                          className={cn(
                            "border-b border-slate-700 transition-colors",
                            t.id === activeTenderId ? "bg-indigo-900/30" : "bg-[#1e293b] hover:bg-slate-800/50",
                          )}
                        >
                          <td className="px-4 py-3 align-top">
                            <p className="font-bold text-slate-100 truncate max-w-[220px]" title={t.projectName || "Untitled Tender"}>{t.projectName || "Untitled Tender"}</p>
                            <p className="text-[11px] font-semibold text-slate-400 truncate max-w-[220px]">{t.contractId}</p>
                            {t.id === activeTenderId && <Badge className="mt-1 rounded-full bg-[#0B1F3A] text-white text-[9px] font-bold">{np ? "चलिरहेको" : "ACTIVE"}</Badge>}
                          </td>
                          <td className="px-4 py-3 align-top text-slate-300 font-medium max-w-[200px]">
                            <span className="block truncate" title={t.employerName}>{t.employerName}</span>
                            {t.resultNote && <span className="block truncate text-[11px] text-slate-500 italic mt-0.5">{t.resultNote}</span>}
                          </td>
                          <td className="px-4 py-3 align-top text-right font-bold text-slate-200 whitespace-nowrap">
                            {t.estimatedCost ? fmt(parseMoney(t.estimatedCost)) : "—"}
                            {t.quotedAmount ? (
                              <span className="block text-[11px] font-semibold text-slate-400">{np ? `कबोल ${fmt(parseMoney(t.quotedAmount))}` : `Quoted ${fmt(parseMoney(t.quotedAmount))}`}</span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <Badge variant="outline" className="rounded-full text-[10px] font-bold border-slate-700 bg-slate-800/50 text-slate-300">
                              {TIER_SHORT[t.procurementTier] || TIER_LABELS[t.procurementTier]}
                            </Badge>
                            <Badge variant="outline" className="ml-1 rounded-full text-[10px] font-bold border-slate-700 bg-slate-800/50 text-slate-300">
                              {t.biddingMode === "jv" ? "JV" : (np ? "एक्लै" : "Single")}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {q.allPass ? (
                                <Badge className="rounded-full bg-emerald-600 text-white border-0 text-[10px] font-bold">{np ? "✓ योग्य छ" : "✓ QUALIFIED"}</Badge>
                              ) : (
                                <Badge className="rounded-full bg-red-900/50 text-red-300 border border-red-600 text-[10px] font-bold">{np ? `${q.passCount}/${q.total} · ${q.total - q.passCount} अपुग` : `${q.passCount}/${q.total} · ${q.total - q.passCount} short`}</Badge>
                              )}
                              <Badge className={cn("rounded-full border-0 text-[10px] font-bold",
                                st === "won" ? "bg-emerald-600 text-white" :
                                st === "submitted" ? "bg-indigo-600 text-white" :
                                st === "lost" ? "bg-red-900/50 text-red-300" :
                                st === "cancelled" ? "bg-slate-700 text-slate-300" :
                                "bg-slate-700 text-slate-300")}>
                                {TENDER_STATUS_LABELS[st]}
                              </Badge>
                              {dl.tone !== "none" && (
                                <Badge className={cn("rounded-full border-0 text-[10px] font-bold",
                                  dl.tone === "overdue" ? "bg-red-600 text-white" :
                                  dl.tone === "warn" ? "bg-amber-500 text-white" :
                                  "bg-emerald-900/50 text-emerald-300")}>
                                  <Clock className="h-3 w-3 mr-1" />{dl.label}
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                              <Button size="sm" className="rounded-full bg-[#0B1F3A] hover:bg-[#12305c] text-white font-bold h-8" onClick={() => onOpenTender(t.id)}>
                                {np ? "कार्यक्षेत्र खोल्नुहोस्" : "Open Workspace"} <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                title={np ? "यो ठेक्का छाप्नुहोस्" : "Print this tender"}
                                className="rounded-full h-8 px-2.5 font-bold text-slate-300 border-slate-700 hover:bg-slate-800/50"
                                onClick={() => onPrintTender(t.id)}
                              >
                                <Printer className="h-3.5 w-3.5 mr-1" /> {np ? "छाप्नुहोस्" : "Print"}
                              </Button>
                              <Button size="sm" variant="ghost" title={np ? "ठेक्का मेट्नुहोस्" : "Delete tender"} className="rounded-full h-8 px-2 text-red-500 hover:bg-red-50" onClick={() => onDeleteTender(t.id)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                        <tr key={`${t.id}-actions`} className={cn("border-b border-slate-100", t.id === activeTenderId ? "bg-indigo-50/60" : "bg-white")}>
                          <td colSpan={6} className="px-4 pb-3 pt-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mr-1">{np ? "स्थिति:" : "Status:"}</span>
                              {st !== "submitted" && st !== "won" && (
                                <button className="rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-3 py-1 flex items-center gap-1" onClick={() => { onUpdateTenderMeta(t.id, { status: "submitted" }); toast.success(np ? "पेस भयो भनेर चिन्ह लगाइयो।" : "Marked as Submitted."); }}>
                                  <Send className="h-3 w-3" /> {np ? "पेस भयो भनेर चिन्ह लगाउनुहोस्" : "Mark Submitted"}
                                </button>
                              )}
                              {st !== "won" && (
                                <button className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-3 py-1 flex items-center gap-1" onClick={() => { onUpdateTenderMeta(t.id, { status: "won" }); toast.success(np ? "बधाई छ — ठेक्का जितियो! 🏆" : "Congratulations — tender WON! 🏆"); }}>
                                  <Trophy className="h-3 w-3" /> {np ? "जितियो भनेर चिन्ह लगाउनुहोस्" : "Mark Won"}
                                </button>
                              )}
                              {st !== "lost" && (
                                <button className="rounded-full bg-white border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-bold px-3 py-1" onClick={() => { onUpdateTenderMeta(t.id, { status: "lost" }); toast.success(np ? "हारियो भनेर चिन्ह लगाइयो।" : "Marked as Lost."); }}>
                                  {np ? "हारियो भनेर चिन्ह लगाउनुहोस्" : "Mark Lost"}
                                </button>
                              )}
                              {st !== "draft" && (
                                <button className="rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold px-3 py-1" onClick={() => { onUpdateTenderMeta(t.id, { status: "draft" }); toast.success(np ? "तयारीमा फर्काइयो।" : "Moved back to Draft."); }}>
                                  {np ? "तयारीमा फर्काउनुहोस्" : "Back to Draft"}
                                </button>
                              )}
                              <button className="rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold px-3 py-1 ml-auto" onClick={() => (isEditing ? setEditingMetaId(null) : openMetaEditor(t))}>
                                {isEditing ? (np ? "बन्द गर्नुहोस्" : "Close") : (np ? "म्याद / कबोल / नोट" : "Deadline / Quote / Note")}
                              </button>
                            </div>
                            {isEditing && (
                              <div className="mt-2.5 rounded-2xl bg-slate-50 border border-slate-200 p-3 grid sm:grid-cols-3 gap-2.5">
                                <div className="space-y-1">
                                  <Label className="text-[11px] font-semibold text-slate-500">{np ? "पेस गर्ने अन्तिम म्याद" : "Submission Deadline"}</Label>
                                  <Input type="date" value={metaDraft.deadline} onChange={(e) => setMetaDraft({ ...metaDraft, deadline: e.target.value })} className="rounded-xl h-9 text-sm" />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[11px] font-semibold text-slate-500">{np ? "कबोल रकम (NRs.)" : "Quoted Amount (NRs.)"}</Label>
                                  <Input value={metaDraft.quoted} onChange={(e) => setMetaDraft({ ...metaDraft, quoted: e.target.value })} placeholder={np ? "जस्तै 42000000" : "e.g. 42000000"} className="rounded-xl h-9 text-sm" />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[11px] font-semibold text-slate-500">{np ? "नतिजा नोट" : "Result Note"}</Label>
                                  <Input value={metaDraft.note} onChange={(e) => setMetaDraft({ ...metaDraft, note: e.target.value })} placeholder={np ? "जस्तै L1 — LoA पर्खिरहेको" : "e.g. L1 — waiting LoA"} className="rounded-xl h-9 text-sm" />
                                </div>
                                <div className="sm:col-span-3 flex justify-end gap-2">
                                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => setEditingMetaId(null)}>{np ? "रद्द गर्नुहोस्" : "Cancel"}</Button>
                                  <Button size="sm" className="rounded-full bg-[#0B1F3A] hover:bg-[#12305c] text-white font-bold" onClick={() => saveMeta(t)}>{np ? "सेभ गर्नुहोस्" : "Save"}</Button>
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── New Tender Dialog ───────────────────────────────────────── */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="rounded-3xl max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Plus className="h-5 w-5 text-[#0B1F3A]" /> {np ? "नयाँ ठेक्का — भल्टबाट आफैं भरिन्छ" : "New Tender — Auto-Sync from Vault"}</DialogTitle>
            <DialogDescription>{np ? "३ वटा मात्र भर्नुहोस्। तपाईंको मुख्य विवरण (FIN, EXP, ELI-3, LIT-1) तुरुन्त आउँछ।" : "Enter just 3 fields. Your Master Profile (FIN, EXP, ELI-3, LIT-1) pulls in instantly."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">{np ? "Contract ID *" : "Contract ID *"}</Label>
              <Input value={newContractId} onChange={(e) => setNewContractId(e.target.value)} placeholder={np ? "जस्तै NCB/Works/2082-01" : "e.g. NCB/Works/2082-01"} className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">{np ? "प्रोजेक्टको नाम *" : "Project Name *"}</Label>
              <Input value={newProject} onChange={(e) => setNewProject(e.target.value)} placeholder={np ? "जस्तै Road Improvement, Pokhara" : "e.g. Road Improvement, Pokhara"} className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">{np ? "रोजगारदाताको नाम *" : "Employer Name *"}</Label>
              <Input value={newEmployer} onChange={(e) => setNewEmployer(e.target.value)} placeholder={np ? "जस्तै Department of Roads" : "e.g. Department of Roads"} className="rounded-xl" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-600">{np ? "अनुमानित लागत (NRs.)" : "Estimated Cost (NRs.)"}</Label>
                <Input value={newEstimate} onChange={(e) => setNewEstimate(e.target.value)} placeholder={np ? "जस्तै 45000000" : "e.g. 45000000"} className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-600">{np ? "पेस गर्ने अन्तिम म्याद (AD)" : "Submission Deadline (AD)"}</Label>
                <Input type="date" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} className="rounded-xl" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">{np ? "भाग लिने तरिका" : "Bidding Mode"}</Label>
              <div className="flex gap-2">
                <button
                  onClick={() => setNewMode("single")}
                  className={cn("flex-1 rounded-xl border py-2 text-xs font-bold", newMode === "single" ? "bg-[#0B1F3A] text-white border-[#0B1F3A]" : "bg-white text-slate-600 border-slate-200")}
                >
                  {np ? "एक्लै फर्म" : "Single Entity"}
                </button>
                <button
                  onClick={() => setNewMode("jv")}
                  className={cn("flex-1 rounded-xl border py-2 text-xs font-bold flex items-center justify-center gap-1", newMode === "jv" ? "bg-[#0B1F3A] text-white border-[#0B1F3A]" : "bg-white text-slate-600 border-slate-200")}
                >
                  <Handshake className="h-3.5 w-3.5" /> {np ? "JV (बढीमा ३)" : "JV (up to 3)"}
                </button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setCreateOpen(false)}>{np ? "रद्द गर्नुहोस्" : "Cancel"}</Button>
            <Button className="rounded-full bg-[#0B1F3A] hover:bg-[#12305c] text-white font-bold disabled:opacity-50" onClick={handleCreate} disabled={planExpired}>
              <Zap className="h-4 w-4 mr-2" /> {planExpired ? (np ? "योजना सकियो — नवीकरण गर्नुहोस्" : "Plan Expired — Renew to Create") : (np ? "बनाउनुहोस् र योग्यता जाँच्नुहोस्" : "Create & Auto-Evaluate")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 1-Click Annual Update Modal ─────────────────────────────── */}
      <Dialog open={annualOpen} onOpenChange={setAnnualOpen}>
        <DialogContent className="rounded-3xl max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-[#0B1F3A]" /> {np ? "वार्षिक भल्ट अपडेट (१ क्लिक)" : "1-Click Annual Update"}</DialogTitle>
            <DialogDescription>{np ? "वर्षमा ३ पटक मात्र छुनुहोस् — श्रावण (इजाजतपत्र), आश्विन/पौष (कर), अडिटपछि (आर्थिक विवरण)।" : "Touch this only 3 times a year — Shrawan (license), Ashoj/Poush (tax), post-audit (financials)."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <p className="font-bold text-sm text-[#0B1F3A]">{np ? "१ · इजाजतपत्र नवीकरण" : "1 · License Renewal"}</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">{np ? "आर्थिक वर्ष" : "Fiscal Year"}</Label>
                  <Input value={draft.licenseRenewalFy} onChange={(e) => setDraft({ ...draft, licenseRenewalFy: e.target.value })} placeholder="2082/83" className="rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Status</Label>
                  <select value={draft.licenseRenewalStatus} onChange={(e) => setDraft({ ...draft, licenseRenewalStatus: e.target.value as LicenseRenewalStatus })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                    <option>Renewed</option><option>Pending</option><option>Expired</option>
                  </select>
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label className="text-xs font-semibold text-slate-600">{np ? "इजाजतपत्र म्याद सकिने मिति (AD)" : "License Expiry Date (AD)"}</Label>
                  <Input type="date" value={draft.licenseExpiryDate} onChange={(e) => setDraft({ ...draft, licenseExpiryDate: e.target.value })} className="rounded-xl" />
                </div>
              </div>
              <p className="text-[11px] text-slate-400">{np ? "नवीकरण भएको इजाजतपत्र र नवीकरण रसिद PDF भल्ट चरण २ (Stage 1) मा अपलोड गर्नुहोस् — वास्तविक PDF भएपछि मात्र ट्र्याकर हरियो हुन्छ।" : "Upload the Renewed License & Renewal Receipt PDF in Vault Step 2 (Stage 1) — the tracker only turns green when the actual PDF is on file."}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <p className="font-bold text-sm text-[#0B1F3A]">{np ? "२ · कर चुक्ता / म्याद थप" : "2 · Tax Clearance / Extension"}</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">FY</Label>
                  <Input value={draft.taxClearanceFy} onChange={(e) => setDraft({ ...draft, taxClearanceFy: e.target.value })} placeholder="2081/82" className="rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Evidence</Label>
                  <select value={draft.taxEvidenceType} onChange={(e) => setDraft({ ...draft, taxEvidenceType: e.target.value as TaxEvidenceType })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                    <option>Tax Clearance Certificate</option>
                    <option>Tax Return Submission Evidence</option>
                    <option>IRD Time Extension (म्याद थप)</option>
                  </select>
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label className="text-xs font-semibold text-slate-600">{np ? "म्याद सकिने मिति (AD)" : "Expiry Date (AD)"}</Label>
                  <Input type="date" value={draft.taxExpiryDate} onChange={(e) => setDraft({ ...draft, taxExpiryDate: e.target.value })} className="rounded-xl" />
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <p className="font-bold text-sm text-[#0B1F3A]">{np ? "३ · वार्षिक अडिट" : "3 · Annual Audit"}</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">{np ? "पछिल्लो अडिट भएको आर्थिक वर्ष" : "Latest Audited FY"}</Label>
                  <Input value={draft.auditFy} onChange={(e) => setDraft({ ...draft, auditFy: e.target.value })} placeholder="2081/82" className="rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Status</Label>
                  <select value={draft.auditStatus} onChange={(e) => setDraft({ ...draft, auditStatus: e.target.value as AuditStatus })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                    <option>Audited &amp; Updated</option><option>Pending Audit</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setAnnualOpen(false)}>{np ? "रद्द गर्नुहोस्" : "Cancel"}</Button>
            <Button className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold" onClick={saveAnnual}>
              <CheckCircle2 className="h-4 w-4 mr-1.5" /> {np ? "कागजात अपडेट गर्नुहोस्" : "Update Compliance"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface Row {
  label: string;
  required: string;
  yours: string;
  pass: boolean;
  surplus?: number;
  shortfall?: number;
  solver?: string;
}

function tenderQualification(t: TenderRecord, partners: PartnerEqc[], profile: ContractorProfile): { passCount: number; total: number; allPass: boolean } {
  const settings: EqcSettings = t.settings;
  const est = parseMoney(t.estimatedCost);
  const combined = calcCombined(partners, settings, est, 0);
  const eachPct = parseMoney(settings.eachPartnerPct) || 25;
  const onePct = parseMoney(settings.onePartnerPct) || 40;
  const minAact = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0;
  const minFin3 = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.fin3Total)) : 0;
  const minBidCap = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.bidCapacity)) : 0;
  const checks: boolean[] = [
    profile.licenseRenewalStatus === "Renewed",
    !!profile.taxClearanceFy,
    combined.perPartner.every((c) => c.netWorthPass),
    combined.perPartner.every((c) => c.runningPass),
    combined.perPartner.every((c) => c.litPass),
    combined.combinedAact >= combined.requiredAact && minAact >= (combined.requiredAact * eachPct) / 100 && combined.maxAact >= (combined.requiredAact * onePct) / 100,
    combined.combinedFin3 >= combined.requiredCashFlow && minFin3 >= (combined.requiredCashFlow * eachPct) / 100 && combined.maxFin3 >= (combined.requiredCashFlow * onePct) / 100,
    combined.combinedBidCapacity >= combined.requiredBidCapacity && minBidCap >= (combined.requiredBidCapacity * eachPct) / 100 && combined.maxBidCapacity >= (combined.requiredBidCapacity * onePct) / 100,
    combined.maxExpEscalated >= combined.expOneRequired && combined.perPartner.every((c) => c.expRatePass),
  ];
  if (settings.complexWork) checks.push(combined.minExpEachEscalated >= combined.expEachRequired);
  if (settings.multiLot) {
    checks.push(
      combined.combinedAact >= combined.multiLotAactRequired &&
      combined.maxExpEscalated >= combined.multiLotExpRequired &&
      combined.combinedFin3 >= combined.multiLotCashRequired &&
      combined.combinedBidCapacity >= combined.multiLotBidCapRequired
    );
  }
  const passCount = checks.filter(Boolean).length;
  return { passCount, total: checks.length, allPass: passCount === checks.length };
}

function ActiveTenderReport({
  profile, partners, tenders, activeTenderId, onGoWorkspace,
}: {
  profile: ContractorProfile;
  partners: PartnerEqc[];
  tenders: TenderRecord[];
  activeTenderId: string | null;
  onGoWorkspace: () => void;
}) {
  const lang = useUiLang();
  const np = lang === "np";
  const tender = tenders.find((t) => t.id === activeTenderId) || null;

  const rows = useMemo<Row[]>(() => {
    if (!tender) return [];
    const settings: EqcSettings = tender.settings;
    const est = parseMoney(tender.estimatedCost);
    const combined = calcCombined(partners, settings, est, 0);
    const out: Row[] = [];

    const moneyRow = (label: string, required: number, yours: number, solverLabel: string) => {
      const diff = yours - required;
      out.push({
        label,
        required: fmt(required),
        yours: fmt(yours),
        pass: diff >= 0,
        surplus: diff >= 0 ? diff : undefined,
        shortfall: diff < 0 ? Math.abs(diff) : undefined,
        solver: diff < 0 ? (np ? `JV पार्टनरले यो अपुग पूरा गर्न कम्तीमा NRs. ${fmt(Math.abs(diff))} को ${solverLabel} ल्याउनुपर्छ।` : `JV partner needs ${solverLabel} of at least NRs. ${fmt(Math.abs(diff))} to cover the exact shortfall.`) : undefined,
      });
    };

    // Eligibility / compliance from profile
    out.push({
      label: np ? "इजाजतपत्र नवीकरण (हालको आर्थिक वर्ष)" : "License Renewal (FY current)",
      required: np ? "नवीकरण भएको" : "Renewed",
      yours: profile.licenseRenewalStatus === "Renewed" ? (np ? `नवीकरण भयो · FY ${profile.licenseRenewalFy}` : `Renewed · FY ${profile.licenseRenewalFy}`) : profile.licenseRenewalStatus,
      pass: profile.licenseRenewalStatus === "Renewed",
      solver: profile.licenseRenewalStatus !== "Renewed" ? (np ? "व्यवसाय इजाजतपत्र नवीकरण गर्नुहोस् (श्रावण/आश्विन समय) — JV पार्टनरले यो मिलाउन सक्दैन।" : "Renew your business license (Shrawan/Ashoj window) — JV partners cannot cure this.") : undefined,
    });
    const taxDays = profile.taxExpiryDate ? Math.round((new Date(profile.taxExpiryDate + "T00:00:00").getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000) : null;
    out.push({
      label: np ? "कर चुक्ता / म्याद थप" : "Tax Clearance / Extension (म्याद थप)",
      required: np ? "मान्य प्रमाण" : "Valid evidence",
      yours: `${profile.taxEvidenceType} · FY ${profile.taxClearanceFy}${taxDays !== null ? (np ? ` · ${taxDays} दिन बाँकी` : ` · ${taxDays}d left`) : ""}`,
      pass: !!profile.taxClearanceFy && (taxDays === null || taxDays >= 0),
      solver: !profile.taxClearanceFy ? (np ? "कर चुक्ता प्रमाणपत्र लिनुहोस् वा पुस मसान्तसम्म IRD म्याद थप लिनुहोस्।" : "Obtain Tax Clearance Certificate or IRD म्याद थप up to Poush end.") : undefined,
    });

    // Running contracts < 5 — per-partner (ELI-3 saturation is per firm)
    const runningPass = combined.perPartner.every((c) => c.runningPass);
    const runningDetail = combined.perPartner.map((c, i) => `P${i + 1}: ${c.activeRunning}`).join(" · ");
    out.push({
      label: np ? "चलिरहेका ठेक्का ५ भन्दा कम (ELI-3)" : "Running Contracts < 5 (ELI-3 saturation)",
      required: np ? "प्रत्येक पार्टनरसँग ५ भन्दा कम सक्रिय" : "< 5 active per partner",
      yours: runningDetail || "—",
      pass: runningPass,
      solver: !runningPass ? (np ? "चलिरहेका ठेक्का पूरा गर्नुहोस् वा हस्तान्तरण गर्नुहोस् — JV पार्टनरले ५ ठेक्काको सीमा मिलाउन सक्दैन।" : "Complete or hand over running contracts — JV partners cannot cure the 5-contract cap.") : undefined,
    });

    // Litigation — per-partner % of own net worth (LIT-1)
    const litPass = combined.perPartner.every((c) => c.litPass);
    const litDetail = combined.perPartner.map((c, i) => `P${i + 1}: ${c.litPct.toFixed(1)}%`).join(" · ");
    out.push({
      label: np ? "बाँकी मुद्दा सीमा भित्र (LIT-1)" : "Pending Litigation ≤ Limit (LIT-1)",
      required: np ? `प्रत्येक पार्टनरको Net Worth को ≤ ${settings.litThresholdPct || "50"}%` : `≤ ${settings.litThresholdPct || "50"}% of Net Worth (each partner)`,
      yours: litDetail || "—",
      pass: litPass,
      solver: !litPass ? (np ? "बाँकी दाबीहरू मिलाउनुहोस् वा सञ्चित नाफाबाट Net Worth बढाउनुहोस्।" : "Settle pending claims or increase Net Worth via retained earnings.") : undefined,
    });

    // Net worth positive — every partner (FIN-1)
    const nwPass = combined.perPartner.every((c) => c.netWorthPass);
    const nwDetail = combined.perPartner.map((c, i) => `P${i + 1}: ${fmt(c.netWorthLatest)}`).join(" · ");
    const worstNw = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.netWorthLatest)) : 0;
    out.push({
      label: np ? "सकारात्मक Net Worth (FIN-1)" : "Positive Net Worth (FIN-1)",
      required: np ? "> 0 (प्रत्येक पार्टनर)" : "> 0 (each partner)",
      yours: nwDetail || "—",
      pass: nwPass,
      surplus: nwPass ? worstNw : undefined,
      shortfall: !nwPass ? Math.abs(worstNw) + 1 : undefined,
      solver: !nwPass ? (np ? `JV पार्टनरको Net Worth NRs. ${fmt(Math.abs(worstNw) + 1)} भन्दा माथि हुनुपर्छ।` : `JV partner needs Net Worth above NRs. ${fmt(Math.abs(worstNw) + 1)}.`) : undefined,
    });

    // AACT / Cash flow / Bid capacity — combined + each% + one% (PPMO JV rules)
    const eachPct = parseMoney(settings.eachPartnerPct) || 25;
    const onePct = parseMoney(settings.onePartnerPct) || 40;
    const minOf = (vals: number[]) => (vals.length ? Math.min(...vals) : 0);
    const maxOf = (vals: number[]) => (vals.length ? Math.max(...vals) : 0);
    const jvRow = (label: string, required: number, combinedVal: number, perVals: number[], solverLabel: string) => {
      const minV = minOf(perVals);
      const maxV = maxOf(perVals);
      const eachReq = (required * eachPct) / 100;
      const oneReq = (required * onePct) / 100;
      const pass = combinedVal >= required && minV >= eachReq && maxV >= oneReq;
      const gaps: string[] = [];
      if (combinedVal < required) gaps.push(np ? `जम्मा NRs. ${fmt(required - combinedVal)} अपुग` : `combined short by NRs. ${fmt(required - combinedVal)}`);
      if (minV < eachReq) gaps.push(np ? `प्रत्येक पार्टनर (${eachPct}%) NRs. ${fmt(eachReq - minV)} अपुग` : `each-partner (${eachPct}%) short by NRs. ${fmt(eachReq - minV)}`);
      if (maxV < oneReq) gaps.push(np ? `एक पार्टनर (${onePct}%) NRs. ${fmt(oneReq - maxV)} अपुग` : `one-partner (${onePct}%) short by NRs. ${fmt(oneReq - maxV)}`);
      out.push({
        label,
        required: np ? `NRs. ${fmt(required)} · प्रत्येक ${eachPct}% NRs. ${fmt(eachReq)} · एक ${onePct}% NRs. ${fmt(oneReq)}` : `NRs. ${fmt(required)} · Each ${eachPct}% NRs. ${fmt(eachReq)} · One ${onePct}% NRs. ${fmt(oneReq)}`,
        yours: np ? `जम्मा NRs. ${fmt(combinedVal)} · न्यूनतम NRs. ${fmt(minV)} · अधिकतम NRs. ${fmt(maxV)}` : `Combined NRs. ${fmt(combinedVal)} · Min NRs. ${fmt(minV)} · Max NRs. ${fmt(maxV)}`,
        pass,
        surplus: pass ? combinedVal - required : undefined,
        shortfall: !pass ? Math.max(required - combinedVal, eachReq - minV, oneReq - maxV) : undefined,
        solver: !pass ? (np ? `JV पार्टनरले ${solverLabel} ल्याउनुपर्छ — ${gaps.join("; ")}।` : `JV partner needs ${solverLabel} — ${gaps.join("; ")}.`) : undefined,
      });
    };
    jvRow(np ? "१० वर्षको उत्कृष्ट ३ वर्षको AACT (FIN-2)" : "10-Year Best-3 AACT (FIN-2)", combined.requiredAact, combined.combinedAact, combined.perPartner.map((c) => c.aact), np ? "AACT (उत्कृष्ट ३ वर्षको औसत कारोबार)" : "AACT (best-3 average turnover)");
    jvRow(np ? "नगद प्रवाह / तरल सम्पत्ति (FIN-3)" : "Cash Flow / Liquid Assets (FIN-3)", combined.requiredCashFlow, combined.combinedFin3, combined.perPartner.map((c) => c.fin3Total), np ? "तरल सम्पत्ति + ऋण सीमा" : "liquid assets + credit line");
    jvRow(np ? "बोलपत्र क्षमता = (५×A) − B (FIN-5)" : "Bid Capacity = (5×A) − B (FIN-5)", combined.requiredBidCapacity, combined.combinedBidCapacity, combined.perPartner.map((c) => c.bidCapacity), np ? "बोलपत्र क्षमता (५×A − B)" : "bid capacity (5×A − B)");
    // Specific experience
    moneyRow(np ? "विशिष्ट अनुभव ४०%/६०% (EXP)" : "Specific Experience 40%/60% (EXP)", combined.expOneRequired, combined.maxExpEscalated, np ? "विशिष्ट अनुभव (सेयर अनुसार मिलाइएको)" : "specific experience (participation-adjusted)");
    // Complex work each partner 10%
    if (settings.complexWork) {
      const eachReq = combined.expEachRequired;
      const eachBest = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.expEachBestEscalated)) : 0;
      moneyRow(np ? "जटिल कार्य — प्रत्येक पार्टनर १०%" : "Complex Work — Each Partner 10%", eachReq, eachBest, np ? "प्रत्येक पार्टनरको विशिष्ट अनुभव" : "specific experience per partner");
    }
    // Key activities 80%
    const ratePass = combined.perPartner.every((c) => c.expRatePass);
    out.push({
      label: np ? "मुख्य कार्यहरू ≥ ८०% उत्पादन दर" : "Key Activities ≥ 80% Production Rate",
      required: "≥ 80%",
      yours: ratePass ? (np ? "पुग्यो (सबै ≥८०%)" : "PASS (all ≥80%)") : (np ? "अपुग (केही <८०%)" : "FAIL (some <80%)"),
      pass: ratePass,
      solver: !ratePass ? (np ? "EXP भल्टमा मुख्य कार्य उत्पादन ≥८०% भएको सम्पन्न ठेक्का थप्नुहोस्।" : "Add a completed contract with key-activity production ≥80% in your EXP vault.") : undefined,
    });
    // Personnel & equipment (presence check)
    const hasPersonnel = tender.personnel.some((r) => r.name?.trim() || r.role?.trim());
    const hasEquipment = tender.equipment.some((r) => r.item?.trim() || r.description?.trim());
    out.push({
      label: np ? "कर्मचारी र मेसिन (PER/EQU)" : "Personnel & Equipment (PER/EQU)",
      required: np ? "नामसहित कर्मचारी + मेसिन" : "Named staff + machinery",
      yours: np ? `${hasPersonnel ? "कर्मचारी ✓" : "कर्मचारी ✗"} · ${hasEquipment ? "मेसिन ✓" : "मेसिन ✗"}` : `${hasPersonnel ? "Staff ✓" : "Staff ✗"} · ${hasEquipment ? "Machinery ✓" : "Machinery ✗"}`,
      pass: hasPersonnel && hasEquipment,
      solver: !hasPersonnel || !hasEquipment ? (np ? "Forms ट्याबमा PER-1/PER-2 र EQU पूरा गर्नुहोस्।" : "Complete PER-1/PER-2 and EQU in the Forms tab.") : undefined,
    });

    return out;
  }, [tender, partners, profile, np]);

  if (!tender) {
    return (
      <Card className="rounded-2xl border-dashed border-slate-300 shadow-sm">
        <CardContent className="p-6 text-center text-sm font-medium text-slate-500">
          <ShieldCheck className="h-8 w-8 mx-auto mb-2 text-slate-300" />
          {np ? <>माथि ठेक्का खोल्नुहोस् र तुरुन्त <strong>के-के पुग्यो / के-के पुगेन</strong> योग्यता रिपोर्ट हेर्नुहोस्।</> : <>Open a tender above to see the instant <strong>के-के पुग्यो / के-के पुगेन</strong> Qualification &amp; Shortfall Report.</>}
        </CardContent>
      </Card>
    );
  }

  const passCount = rows.filter((r) => r.pass).length;
  const shortfalls = rows.filter((r) => !r.pass);
  const readinessPct = rows.length ? Math.round((passCount / rows.length) * 100) : 0;

  return (
      <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base text-slate-900 break-words leading-relaxed">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            {np ? "चलिरहेको ठेक्काको योग्यता रिपोर्ट" : "Active Tender Qualification Readiness"}
          </CardTitle>
          <p className="text-xs font-medium text-slate-500 truncate" title={`${tender.projectName} · ${tender.contractId} · ${tender.employerName}`}>
            {np ? `${tender.projectName} · ${tender.contractId} · ${tender.employerName} — तपाईंको मुख्य भल्टबाट आफैं जाँच गरिएको` : `${tender.projectName} · ${tender.contractId} · ${tender.employerName} — auto-evaluated from your Master Vault`}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Badge className={cn("rounded-full border-0 font-bold", shortfalls.length === 0 ? "bg-emerald-600 text-white" : "bg-red-600 text-white")}>
              {shortfalls.length === 0 ? (np ? `पूर्ण योग्य (${passCount}/${rows.length})` : `FULLY QUALIFIED (${passCount}/${rows.length})`) : (np ? `${passCount}/${rows.length} पुग्यो — ${shortfalls.length} अपुग` : `${passCount}/${rows.length} PASS — ${shortfalls.length} SHORTFALL(S)`)}
            </Badge>
            <Button size="sm" variant="outline" className="rounded-full font-bold border-slate-300 text-slate-700 hover:bg-slate-50" onClick={onGoWorkspace}>
              {np ? "पूर्ण कार्यक्षेत्र खोल्नुहोस्" : "Open Full Workspace"} <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
          <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden" role="img" aria-label={`${readinessPct}% qualification readiness`}>
            <div
              className={cn("h-full rounded-full transition-all", shortfalls.length === 0 ? "bg-emerald-500" : readinessPct >= 60 ? "bg-amber-500" : "bg-red-500")}
              style={{ width: `${readinessPct}%` }}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                    <table className="w-full text-sm min-w-[640px]">
              <thead className="sticky top-0">
                <tr className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 border-y border-slate-200">
                  <th className="px-4 py-2.5 font-bold break-words leading-relaxed">{np ? "PPMO Section III मापदण्ड" : "PPMO Section III Criterion"}</th>
                  <th className="px-4 py-2.5 font-bold">{np ? "आवश्यक" : "Required"}</th>
                  <th className="px-4 py-2.5 font-bold">{np ? "तपाईंको विवरण" : "Your Profile Value"}</th>
                  <th className="px-4 py-2.5 font-bold">{np ? "नतिजा" : "Result"}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={cn("border-b border-slate-100", r.pass ? "bg-white" : "bg-red-50/60")}>
                    <td className="px-4 py-2.5 font-semibold text-slate-800 break-words leading-relaxed">{r.label}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.required}</td>
                    <td className="px-4 py-2.5 text-slate-800 font-medium break-words leading-relaxed">{r.yours}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {r.pass ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-xs break-words leading-relaxed">
                          <TrendingUp className="h-3.5 w-3.5" /> पुग{r.surplus !== undefined ? ` +${fmt(r.surplus)}` : ""}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-700 font-bold text-xs break-words leading-relaxed">
                          <TrendingDown className="h-3.5 w-3.5" /> अपुग{r.shortfall !== undefined ? ` −${fmt(r.shortfall)}` : ""}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
  
          {shortfalls.length > 0 && (
            <div className="p-4 bg-amber-50 border-t border-amber-200">
              <h4 className="font-bold text-sm text-amber-900 flex items-center gap-2 mb-2 break-words leading-relaxed">
                <Handshake className="h-4 w-4" /> {np ? "JV पार्टनर अपुग समाधान — प्रत्येक अपुग मिलाउन चाहिने न्यूनतम रकम" : "JV Partner Gap Solver — exact minimums to cure each shortfall"}
              </h4>
              <ul className="space-y-1.5">
                {shortfalls.map((r, i) => (
                  <li key={i} className="text-sm text-amber-900 flex gap-2 break-words leading-relaxed">
                    <span className="font-bold shrink-0">{r.label}:</span>
                    <span>{r.solver || (np ? "विस्तारका लागि कार्यक्षेत्रको Evaluation ट्याब हेर्नुहोस्।" : "See workspace Evaluation tab for details.")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    );
}
