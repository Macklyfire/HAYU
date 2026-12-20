import { useState, useMemo } from "react";
import { ProSidebar, WORKSPACE_TABS, type ProTabId } from "./ProSidebar";
import { v4 as v4 } from "uuid";
import { usePathname, useSearchParams, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { useSnackbar } from "@/components/ui/use-toast";
import { useContractor } from "@/hooks/use-contractor";
import { usePartners } from "@/hooks/use-partners";
import { useVault } from "@/hooks/use-vault";
import { useNotification } from "@/hooks/use-notification";
import { onAuthStateChanged } from "firebase/auth";
import { onValue, ref as dbRef } from "firebase/database";
import { collection, addDoc, query, where, getDocs } from "firebase/firestore";
import { onAuthStateChanged as onAuthStateChanged_1 } from "firebase/auth";
import { projectAuth } from "@/lib/firebase";
import { supabase } from "@/lib/supabase";
import { formatNum as formatNumber } from "@/lib/format";
import { useUiLang } from "@/lib/ui-lang";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { LineChart, BarChart, PieChart, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, Legend, } from "react-chartjs-2";
import { LayoutDashboard, Edit, Trash2, Printer, Calendar, Search, Plus, FileText, Building2, ShieldCheck, FolderLock, Database, FileText as FileTextIcon, } from "lucide-react";
import { useForm } from "react-hook-form";
import { useNavigate as useNavigate_1 } from "react-router-dom";
import { useRef, useCallback } from "react";
import { HiOutlineSearch } from "react-icons/hi";
import { HiOutlineUser } from "react-icons/hi";
import { HiOutlineMail } from "react-icons/hi";
import { HiOutlinePhone } from "react-icons/hi";
import { HiOutlineMapPin } from "react-icons/hi";
import { HiOutlineClock } from "react-icons/hi";
import { HiOutlineSetting } from "react-icons/hi";
import { HiOutlineLogOut } from "react-icons/hi";
import { HiOutlineDashboard } from "react-icons/hi";
import { HiOutlineFileText } from "react-icons/hi";
import { HiOutlineLayoutDashboard } from "react-icons/hi";
import { HiOutlineCalendar } from "react-icons/hi";
import { HiOutlineTrash } from "react-icons/hi";
import { HiOutlinePrinter } from "react-icons/hi";
import { HiOutlineEye } from "react-icons/hi";
import { HiOutlinePlus } from "react-icons/hi";
import { HiOutlineEdit } from "react-icons/hi";
import { HiOutlineSearch as HiOutlineSearch_1 } from "react-icons/hi";
import { HiOutlineUser as HiOutlineUser_1 } from "react-icons/hi";
import { HiOutlineMail as HiOutlineMail_1 } from "react-icons/hi";
import { HiOutlinePhone as HiOutlinePhone_1 } from "react-icons/hi";
import { HiOutlineMapPin as HiOutlineMapPin_1 } from "react-icons/hi";
import { HiOutlineClock as HiOutlineClock_1 } from "react-icons/hi";
import { HiOutlineSetting as HiOutlineSetting_1 } from "react-icons/hi";
import { HiOutlineLogOut as HiOutlineLogOut_1 } from "react-icons/hi";
import { HiOutlineDashboard as HiOutlineDashboard_1 } from "react-icons/hi";
import { HiOutlineFileText as HiOutlineFileText_1 } from "react-icons/hi";
import { HiOutlineLayoutDashboard as HiOutlineLayoutDashboard_1 } from "react-icons/hi";
import { HiOutlineCalendar as HiOutlineCalendar_1 } from "react-icons/hi";
import { HiOutlineTrash as HiOutlineTrash_1 } from "react-icons/hi";
import { HiOutlinePrinter as HiOutlinePrinter_1 } from "react-icons/hi";
import { HiOutlineEye as HiOutlineEye_1 } from "react-icons/hi";
import { HiOutlinePlus as HiOutlinePlus_1 } from "react-icons/hi";
import { HiOutlineEdit as HiOutlineEdit_1 } from "react-icons/hi";
import { HiOutlineSearch as HiOutlineSearch_2 } from "react-icons/hi";
import { HiOutlineUser as HiOutlineUser_2 } from "react-icons/hi";
import { HiOutlineMail as HiOutlineMail_2 } from "react-icons/hi";
import { HiOutlinePhone as HiOutlinePhone_2 } from "react-icons/hi";
import { HiOutlineMapPin as HiOutlineMapPin_2 } from "react-icons/hi";
import { HiOutlineClock as HiOutlineClock_2 } from "react-icons/hi";
import { HiOutlineSetting as HiOutlineSetting_2 } from "react-icons/hi";
import { HiOutlineLogOut as HiOutlineLogOut_2 } from "react-icons/hi";
import { HiOutlineDashboard as HiOutlineDashboard_2 } from "react-icons/hi";
import { HiOutlineFileText as HiOutlineFileText_2 } from "react-icons/hi";
import { HiOutlineLayoutDashboard as HiOutlineLayoutDashboard_2 } from "react-icons/hi";
import { HiOutlineCalendar as HiOutlineCalendar_2 } from "react-icons/hi";
import { HiOutlineTrash as HiOutlineTrash_2 } from "react-icons/hi";
import { HiOutlinePrinter as HiOutlinePrinter_2 } from "react-icons/hi";
import { HiOutlineEye as HiOutlineEye_2 } from "react-icons/hi";
import { HiOutlinePlus as HiOutlinePlus_2 } from "react-icons/hi";
import { HiOutlineEdit as HiOutlineEdit_2 } from "react-icons/hi";
import { HiOutlineSearch as HiOutlineSearch_3 } from "react-icons/hi";
import { HiOutlineUser as HiOutlineUser_3 } from "react-icons/hi";
import { HiOutlineMail as HiOutlineMail_3 } from "react-icons/hi";
import { HiOutlinePhone as HiOutlinePhone_3 } from "react-icons/hi";
import { HiOutlineMapPin as HiOutlineMapPin_3 } from "react-icons/hi";
import { HiOutlineClock as HiOutlineClock_3 } from "react-icons/hi";
import { HiOutlineSetting as HiOutlineSetting_3 } from "react-icons/hi";
import { HiOutlineLogOut as HiOutlineLogOut_3 } from "react-icons/hi";
import { HiOutlineDashboard as HiOutlineDashboard_3 } from "react-icons/hi";
import { HiOutlineFileText as HiOutlineFileText_3 } from "react-icons/hi";
import { HiOutlineLayoutDashboard as HiOutlineLayoutDashboard_3 } from "react-icons/hi";
import { HiOutlineCalendar as HiOutlineCalendar_3 } from "react-icons/hi";
import { HiOutlineTrash as HiOutlineTrash_3 } from "react-icons/hi";
import { HiOutlinePrinter as HiOutlinePrinter_3 } from "react-icons/hi";
import { HiOutlineEye as HiOutlineEye_3 } from "react-icons/hi";
import { HiOutlinePlus as HiOutlinePlus_3 } from "react-icons/hi";
import { HiOutlineEdit as HiOutlineEdit_3 } from "react-icons/hi";
import { HiOutlineSearch as HiOutlineSearch_4 } from "react-icons/hi";
import { HiOutlineUser as HiOutlineUser_4 } from "react-icons/hi";
import { HiOutlineMail as HiOutlineMail_4 } from "react-icons/hi";
import { HiOutlinePhone as HiOutlinePhone_4 } from "react-icons/hi";
import { HiOutlineMapPin as HiOutlineMapPin_4 } from "react-icons/hi";
import { HiOutlineClock as HiOutlineClock_4 } from "react-icons/hi";
import { HiOutlineSetting as HiOutlineSetting_4 } from "react-icons/hi";
import { HiOutlineLogOut as HiOutlineLogOut_4 } from "react-icons/hi";
import { HiOutlineDashboard as HiOutlineDashboard_4 } from "react-icons/hi";
import { HiOutlineFileText as HiOutlineFileText_4 } from "react-icons/hi";
import { HiOutlineLayoutDashboard as HiOutlineLayoutDashboard_4 } from "react-icons/hi";
import { HiOutlineCalendar as HiOutlineCalendar_4 } from "react-icons/hi";
import { HiOutlineTrash as HiOutlineTrash_4 } from "react-icons/hi";
import { HiOutlinePrinter as HiOutlinePrinter_4 } from "react-icons/hi";
import { HiOutlineEye as HiOutlineEye_4 } from "react-icons/hi";
import { HiOutlinePlus as HiOutlinePlus_4 } from "react-icons/hi";
import { HiOutlineEdit as HiOutlineEdit_4 } from "react-icons/hi";
import {} from "react-router-dom";
import {} from "react-chartjs-2";
import {} from "lucide-react";
import type { TenderRecord, TenderStatus } from "./proTypes";
import type { ProTabId } from "./ProSidebar";

const MAX_UPLOAD_SIZE = 5 * 1024 * 1024;

const uiLang = useUiLang();

const { data: session } = useSupplierSession();

const { contractor, setContractor, procurementTier, selectTier, isTierA, isTierB, isTierC, isLocked, combined, vaultGate, planStatus, egpBuilt, renewalModalOpen, setRenewalModalOpen } = useContractor();

const { data: partners, saveLocalPartners, normalizePartners } = usePartners();

const { data: vaultDocs, vaultDocBlockers, taxDaysLeft, setVaultDocBlockers } = useVault();

const { data: renewalStatus, setRenewalStatus } = useNotification();

const navigate = useNavigate();

const [proTab, setProTab] = useState<ProTabId>("dashboard");

const { t } = useTranslation();

const [profile, setProfile] = useState<any>(null);

const [partnersList, setPartnersList] = useState<any[]>([]);

const [tenders, setTenders] = useState<TenderRecord[]>([]);

const [activeTenderId, setActiveTenderId] = useState<string | null>(null);

const [handleCreateTender] = useCallback((contractId: string, projectName: string, employerName: string, estimatedCost: string, mode: "single" | "jv", submissionDeadline?: string | null) => {
}, []);

const handleOpenTender = (id: string) => {
  setActiveTenderId(id);
};

const handleDeleteTender = (id: string) => {
  setDeletePendingId(id);
};

const handleUpdateTenderMeta = (id: string, patch: Partial<TenderRecord>) => {
  setEditingMetaId(id);
  setMetaDraft({ deadline: "", quoted: "", note: "" });
};

const [deletePendingId, setDeletePendingId] = useState<string | null>(null);

const [deletePendingTender, setDeletePendingTender] = useState<TenderRecord | null>(null);

const [editingMetaId, setEditingMetaId] = useState<string | null>(null);

const [metaDraft, setMetaDraft] = useState<{ deadline: string; quoted: string; note: string }>{ deadline: "", quoted: "", note: "" };

const [saveLocalTenders, setSaveLocalTenders] = useState<boolean>(false);

const [tenderOpenedRef, setTenderOpenedRef] = useState<boolean>(false);

const [saveLocal, setSaveLocal] = useState<boolean>(false);

const [vaultSyncState, setVaultSyncState] = useState<boolean>(false);

const [savingVault, setSavingVault] = useState<boolean>(false);

const [isTypingRef, setIsTypingRef] = useState<boolean>(false);

const [adminOpen, setAdminOpen] = useState<boolean>(false);

const [printMode, setPrintMode] = useState<boolean>(false);

const [printExportMode, setPrintExportMode] = useState<boolean>(false);

const [letterheadMode, setLetterheadMode] = useState<boolean>(false);

const [includeFullEqc, setIncludeFullEqc] = useState<boolean>(false);

const [verificationRecord, setVerificationRecord] = useState<any>(null);

const [showVerifyQr, setShowVerifyQr] = useState<boolean>(false);

const [bgAmount, setBgAmount] = useState<number>(0);

const [egcAllPass, setEgcAllPass] = useState<boolean>(false);

const [combined, setCombined] = useState<any>({});

const [procurementTier, setProcurementTier] = useState<any>(null);

const [letterheadComplete, setLetterheadComplete] = useState<boolean>(false);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

useEffect(() => {
}, []);

const handlePrintTender = (id: string) => {
};

const handleCreateBidDocs = (id: string) => {
};

const uiLang_1 = uiLang;

const lang = uiLang_1 === "np";

const np = lang === "np";

const plan = planStatus(profile);

const subPill = !plan
  ? { label: np ? "निःशुल्क अभ्यास योजना" : "Trial Plan", cls: "bg-slate-800 text-slate-300 border-slate-700" }
  : plan.suspended
    ? { label: np ? "बन्द गरिएको" : "Suspended", cls: "bg-red-900/50 text-red-300 border-red-900" }
    : plan.expired
      ? { label: np ? "Pro म्याद सकियो" : "Pro Expired", cls: "bg-red-900/50 text-red-300 border-red-900" }
      : profile && (profile.plan === "annual_pro" || profile.plan === "pro")
        ? { label: np ? "Pro सक्रिय छ" : "Pro Active", cls: "bg-emerald-900/50 text-emerald-300 border-emerald-900" }
        : { label: np ? "अभ्यास योजना सक्रिय" : "Trial Active", cls: "bg-amber-900/50 text-amber-300 border-amber-900" };

const navBtn = (active: boolean) =>
  cn(
    "w-full flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold transition-colors",
    active ? "bg-slate-800 text-white shadow-sm" : "text-slate-300 hover:bg-slate-800 hover:text-white",
    collapsed && "lg:justify-center lg:px-0",
  );

const showLabels = !collapsed || mobileOpen;

const sectionLabel = (text: string) =>
  !showLabels ? null : (
    <div className="px-3 pt-5 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{text}</div>
  );

const renderTabButton = (tab: { id: ProTabId; label: { np: string; en: string }; icon: typeof Building2; badge?: string }, active: boolean, onClick: () => void) => {
  const Icon = tab.icon;
  return (
    <button
      type="button"
      title={np ? tab.label.np : tab.label.en}
      onClick={onClick}
      className={navBtn(active)}
    >
      <Icon className="h-5 w-5 shrink-0" />
      {showLabels && (
        <span className="truncate flex items-center gap-2">
          {np ? tab.label.np : tab.label.en}
          {tab.badge === "live" && (
            <span className="relative flex h-2 w-2 ml-auto">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
            </span>
          )}
        </span>
      )}
    </button>
  );
};

return (
  <>
    {mobileOpen && (
      <button
        type="button"
        aria-label="Close sidebar"
        onClick={onCloseMobile}
        className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden print:hidden"
      />
    )}
    <aside
      aria-label="Thekka Sathi Pro navigation"
      className={cn(
        "print:hidden fixed inset-y-0 left-0 z-50 flex flex-col bg-[#0f172a] border-r border-slate-800 transition-all duration-200",
        "lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0",
        collapsed ? "w-[280px] lg:w-[72px]" : "w-[280px]",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
      )}
    >
      {/* ── Brand Header (clickable → Dashboard) ─────────────────── */}
      <div className={cn("border-b border-slate-800 px-4 py-4", collapsed && "lg:px-2")}>
        <button
          type="button"
          onClick={onGoDashboard}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onGoDashboard();
            }
          }}
          role="button"
          tabIndex={0}
          title="Go to Main Dashboard"
          className={cn(
            "w-full flex items-start gap-3 cursor-pointer transition-colors hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f172a] rounded-xl",
            collapsed && "lg:justify-center lg:px-0",
          )}
          style={{ textAlign: collapsed ? "center" : "left" }}
        >
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-white/10 text-white flex items-center justify-center text-sm font-extrabold tracking-wide shadow-sm border border-white/10">
            {monogram(firmName)}
          </div>
          {showLabels && (
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-extrabold leading-snug text-white truncate" title={firmName}>{firmName}</p>
              <p className="text-[11px] font-medium leading-snug text-slate-400 truncate" title={address}>{address}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className={cn("rounded-full text-[10px] font-bold px-2 py-0", panVat ? "border-indigo-900 bg-indigo-900/30 text-indigo-300" : "border-amber-900 bg-amber-900/30 text-amber-300")}>
                  {panVat ? `PAN/VAT ${panVat}` : "PAN/VAT not set"}
                </Badge>
                {profile?.licenseClass && (
                  <Badge variant="outline" className="rounded-full text-[10px] font-bold px-2 py-0 border-slate-700 bg-slate-800/50 text-slate-400">
                    {`Class ${profile.licenseClass}`}
                  </Badge>
                )}
              </div>
            </div>
          )}
        </button>
        {showLabels && (
          <button
            type="button"
            onClick={() => { onGoVault(); onCloseMobile(); }}
            className="mt-3 w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-700 px-3 py-1.5 text-[11px] font-bold text-slate-400 hover:border-indigo-900 hover:bg-indigo-900/20 hover:text-indigo-300 transition-colors"
          >
            <Building2 className="h-3.5 w-3.5" /> {np ? "फर्मको नाम/छाप मिलाउनुहोस्" : "Customize Firm Branding"}
          </button>
        )}
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={onCloseMobile}
          className="lg:hidden absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/50"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* ── Scrollable Grouped Navigation ───────────────────────── */}
      <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
        {NAV_SECTIONS.map((section) => {
          const SectionIcon = section.icon;
          const isSectionActive = section.tabs.some((t) => t.id === proTab) || (section.id === "overview" && proTab === "dashboard") || (section.id === "find-tenders" && proTab === "live-egp") || (section.id === "compliance-vault" && proTab === "vault") || (section.id === "company-vault" && proTab === "vault");
          const isClickableSection = section.id === "overview" || section.id === "find-tenders" || section.id === "compliance-vault" || section.id === "company-vault";

          return (
            <div key={section.id} className="space-y-1">
              {/* Section Header */}
              <button
                type="button"
                title={np ? section.labelFull.np : section.labelFull.en}
                onClick={isClickableSection
                  ? () => {
                      if (section.id === "overview") {
                        onSelectTab("dashboard");
                      } else if (section.id === "find-tenders") {
                        onSelectTab("live-egp");
                      } else if (section.id === "compliance-vault") {
                        onSelectTab("vault");
                      } else if (section.id === "company-vault") {
                        onGoVault();
                      }
                      onCloseMobile();
                    }
                  : undefined}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2.5 rounded-xl transition-colors",
                  collapsed && "lg:justify-center lg:px-0",
                  isClickableSection ? "hover:bg-slate-800/50" : "",
                  isSectionActive ? "bg-slate-800/50" : ""
                )}
                disabled={!isClickableSection}
              >
                <SectionIcon className={cn("h-5 w-5 shrink-0", isSectionActive ? "text-white" : "text-slate-500")} />
                {showLabels && (
                  <span className={cn("text-[13px] font-semibold truncate", isSectionActive ? "text-white" : "text-slate-300")}>
                    {np ? section.label.np : section.label.en}
                  </span>
                )}
                {showLabels && section.badge === "live" && (
                  <span className="relative flex h-2 w-2 ml-auto">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                  </span>
                )}
              </button>

              {/* Section Tabs */}
              <div className="space-y-0.5">
                {section.id === "overview" && (
                  <>
                    {section.tabs.map((tab) => {
                      const Icon = tab.icon;
                      const active = proTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          title={np ? tab.label.np : tab.label.en}
                          onClick={() => { onSelectTab(tab.id); onCloseMobile(); }}
                          className={navBtn(active)}
                        >
                          <Icon className="h-5 w-5 shrink-0" />
                          {showLabels && <span>{np ? tab.label.np : tab.label.en}</span>}
                        </button>
                      );
                    })}
                    {/* New Tender Quick Action */}
                    <button
                      type="button"
                      title={np ? "नयाँ ठेक्का" : "New Tender"}
                      onClick={() => { onNewTender(); onCloseMobile(); }}
                      className={cn(
                        "mt-1.5 w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-900 bg-emerald-900/20 px-3 py-2.5 text-[12px] font-bold text-emerald-300 hover:bg-emerald-900/30 transition-colors",
                        collapsed && "lg:px-0",
                      )}
                    >
                      <Plus className="h-4 w-4 shrink-0" />
                      {showLabels && <span>{np ? "नयाँ ठेक्का" : "New Tender"}</span>}
                    </button>
                  </>
                )}

                {section.id === "find-tenders" && (
                  <>
                    {section.tabs.map((tab) => {
                      const Icon = tab.icon;
                      const active = proTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          title={np ? tab.label.np : tab.label.en}
                          onClick={() => { onSelectTab(tab.id); onCloseMobile(); }}
                          className={navBtn(active)}
                        >
                          <Icon className="h-5 w-5 shrink-0" />
                          {showLabels && (
                            <span className="flex items-center gap-1.5">
                              {np ? tab.label.np : tab.label.en}
                              {tab.badge === "live" && (
                                <span className="relative flex h-2 w-2 ml-auto">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                                </span>
                              )}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </>
                )}

                {section.id === "prepare-bid" && (
                  <>
                    {/* Active Tender Context */}
                    {showLabels && (
                      <p className="px-3 pb-2 text-[11px] font-medium text-slate-500 truncate" title={activeTender?.projectName || ""}>
                        {activeTender
                          ? `${activeTender.projectName || "Untitled Tender"} · ${activeTender.contractId}`
                          : (np ? "ठेक्का छानिएको छैन — माथिबाट एउटा खोल्नुहोस्" : "No tender selected — open one from Dashboard")
                        }
                      </p>
                    )}
                    {WORKSPACE_TABS.map((t) => {
                      const Icon = t.icon;
                      const active = proTab === t.id || (t.id === "print-export" && proTab === "checklist");
                      return (
                        <button
                          key={t.id}
                          type="button"
                          title={`${t.num}. ${np ? t.labelNp : t.label}`}
                          onClick={() => { onSelectTab(t.id); onCloseMobile(); }}
                          className={cn(
                            "w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-[12.5px] font-semibold transition-colors",
                            active ? "bg-indigo-600/20 text-indigo-300 shadow-sm border border-indigo-900/30" : "text-slate-300 hover:bg-slate-800 hover:text-white",
                            collapsed && "lg:justify-center lg:px-0",
                          )}
                        >
                          <Icon className="h-5 w-5 shrink-0" />
                          {showLabels && (
                            <>
                              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold", active ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-500")}>{t.num}</span>
                              <span className="truncate">{np ? t.labelNp : t.label}</span>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </>
                )}

                {section.id === "compliance-vault" && (
                  <>
                    {/* Vault step hints */}
                    {showLabels && (
                      <p className="px-3 pt-2 text-[10.5px] leading-relaxed font-medium text-slate-500">
                        {np
                          ? "१. इजाजतपत्र नवीकरण (श्रावण)  २. कर चुक्ता/म्याद थप (आश्विन/पौष)  ३. अडिट गरिएको आर्थिक विवरण (अडिटपछि)"
                          : "1. License Renewal (Shrawan)  2. Tax Clearance/Extension (Ashoj/Poush)  3. Audited Financials (Post-Audit)"
                        }
                      </p>
                    )}
                  </>
                )}

                {section.id === "company-vault" && (
                  <>
                    {/* Vault step hints */}
                    {showLabels && (
                      <p className="px-3 pt-2 text-[10.5px] leading-relaxed font-medium text-slate-500">
                        {np
                          ? "१. कम्पनी विवरण  २. कर र नवीकरण  ३. आर्थिक विवरण  ४. अनुभव  ५. चलिरहेका ठेक्का  ६. कर्मचारी र मेसिन"
                          : "1. Company Info  2. Tax & Renewal  3. Financials  4. Experience  5. Running Works  6. Team & Equipment"
                        }
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}

        {/* Super Admin Section */}
        {isSuperAdmin && (
          <div className="pt-2 space-y-1 border-t border-slate-800">
            <div className={cn("flex items-center gap-2.5 px-3 py-2.5 rounded-xl transition-colors", collapsed && "lg:justify-center lg:px-0")}>
              <Crown className="h-5 w-5 shrink-0 text-violet-400" />
              {showLabels && <span className="text-[13px] font-semibold text-violet-300">Super Admin</span>}
            </div>
            <button
              type="button"
              title={np ? "ग्राहक र सदस्यता" : "SaaS Clients & Subscriptions"}
              onClick={() => { onOpenAdmin(); onCloseMobile(); }}
              className={cn(
                "w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors text-violet-300 hover:bg-violet-900/20",
                collapsed && "lg:justify-center lg:px-0",
              )}
            >
              <Users className="h-5 w-5 shrink-0" />
              {showLabels && <span>{np ? "ग्राहक र सदस्यता" : "SaaS Clients & Subscriptions"}</span>}
            </button>
          </div>
        )}

        {/* ── Footer: User + Subscription + Install App + Sign Out ───── */}
        <div className="border-t border-slate-800 px-3 py-3 space-y-3">
          {/* User Info */}
          <div className={cn("flex items-center gap-2.5", collapsed && "lg:justify-center")}>
            <div className="w-9 h-9 shrink-0 rounded-full bg-indigo-900/30 text-indigo-300 flex items-center justify-center text-xs font-extrabold">
              {monogram(userName)}
            </div>
            {showLabels && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-bold leading-tight text-white" title={userName}>{userName}</p>
                <p className="truncate text-[11px] font-medium leading-tight text-slate-400" title={userRole}>{userRole}</p>
              </div>
            )}
          </div>

          {/* Subscription Badge */}
          {showLabels && (
            <Badge className={cn("w-full justify-center rounded-full border text-[11px] font-bold py-1.5", subPill.cls)}>
              <CheckCircle2 className="h-3 w-3 mr-1.5" /> {subPill.label}
            </Badge>
          )}

          {/* CLOUD SYNCED • REALTIME */}
          {showLabels && (
            <div className="flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              <span className="flex items-center gap-1">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                </span>
                CLOUD SYNCED
              </span>
              <span className="text-slate-700">·</span>
              <span>REALTIME</span>
            </div>
          )}

          {/* Install Mobile App Banner */}
          <div className="rounded-xl border border-indigo-900/50 bg-indigo-900/20 p-3">
            <PwaInstallButton uiLang={lang} />
          </div>

          {/* Sign Out & Collapse Controls */}
          <div className={cn("flex items-center gap-1.5", collapsed && "lg:flex-col")}>
            <Button
              type="button"
              variant="outline"
              onClick={onLogout}
              title={np ? "बाहिर निस्कनुहोस्" : "Sign Out"}
              className={cn("flex-1 rounded-xl text-[12px] font-bold bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700", collapsed && "lg:px-0")}
            >
              <LogOut className="h-3.5 w-3.5 mr-1.5" />
              {showLabels && <span>{np ? "बाहिर निस्कनुहोस्" : "Sign Out"}</span>}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onToggleCollapse}
              title={collapsed ? (np ? "साइडबार खोल्नुहोस्" : "Expand sidebar") : (np ? "साइडबार बन्द गर्नुहोस्" : "Collapse sidebar")}
              className="hidden lg:inline-flex rounded-xl px-2 text-slate-500 hover:bg-slate-800/50 hover:text-white"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onCloseMobile}
              title={np ? "मेनु बन्द गर्नुहोस्" : "Close menu"}
              className="lg:hidden rounded-xl px-2 text-slate-500 hover:bg-slate-800/50 hover:text-white"
            >
              <Menu className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>
    </>

    <main className="flex-1 overflow-y-auto p-4 lg:p-8">
      {/* Dashboard Section */}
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
            onGoForms={() => setProTab("forms")}
            onGoNepaliApplications={() => setProTab("nepali-applications")}
            onPrintTender={handlePrintTender}
            userId={session?.userId}
            isDemo={session?.isDemo}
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
            userId={session?.userId}
            isDemo={session?.isDemo}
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
          userId={session?.userId} isDemo={session?.isDemo}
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
          bidSecurityValidityDaysNum={bidSecurityValidityDaysNum} bidValidityDaysNum={bidValidityDaysNum}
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
          userId={session?.userId}
          isDemo={session?.isDemo}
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
          netWorthPass={combined.perPartner.every((c) => c.netWorthPass)}
          netWorth={combined.perPartner.reduce((s, c) => s + c.netWorthLatest, 0)}
          netWorthRequired={0}
          aactPass={aactPass} aact={combined.combinedAact} aactRequired={combined.requiredAact}
          expPass={expPass} expValue={combined.maxExpEscalated} expThreshold={combined.expOneRequired}
          financialPass={financialPass} financialResources={combined.combinedFin3} requiredLiquid={combined.requiredCashFlow}
          bidCapacityPass={bidCapacityPass} bidCapacityVal={combined.combinedBidCapacity} quotedBidNum={combined.requiredBidCapacity}
          saturationPass={saturationPass} runningContractsNum={runningContractsNum}
          bgPass={bgPass} bgDetail={`${bankGuarantee.bankName || "—"} · ${bankGuarantee.guaranteeNo || "—"} · NRs. ${fmt(bgAmount)} · Valid to ${bankGuarantee.validityDate || "—"}`}
          isLowBidDisqualified={isLowBidDisqualified} belowPct={belowPct}
          bidValidityPass={bidValidityDaysNum >= (isTierA ? 45 : 90)} bidValidityDays={bidForm.bidValidityDays} tierValidityLabel={isTierA ? "45" : "90"}
          bidSecurityValidityPass={bidSecurityValidityPass} bidSecurityValidityDaysNum={bidSecurityValidityDaysNum} minBidSecurityValidity={minBidSecurityValidity}
          taxDocsPass={!!contractor.panVatNo && !!contractor.registrationNo}
          egpScore={egpBuilt.score} egpReady={egpBuilt.readyForScore} egpTotal={egpBuilt.totalForScore} egpRisk={egpBuilt.nonResponsiveRisk}
          eqcAllPass={eqcAllPass}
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
);