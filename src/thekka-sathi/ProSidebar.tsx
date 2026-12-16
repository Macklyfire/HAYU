import {
  Building2, Calculator, ClipboardCheck, Crown, Database, FileText,
  FolderOpen, Languages, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen,
  Plus, Printer, Radio, ShieldCheck, X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ContractorProfile, TenderRecord } from "./proTypes";
import { planStatus } from "./proTypes";
import type { TabId } from "./state";
import { useUiLang } from "./i18n";

export type ProTabId = TabId | "dashboard" | "vault" | "print-export" | "nepali-applications" | "live-egp";

export const WORKSPACE_TABS: { id: ProTabId; num: string; label: string; labelNp: string; icon: typeof Building2 }[] = [
  { id: "letterhead", num: "1", label: "Tender & Letterhead", labelNp: "ठेक्का र लेटरहेड", icon: Building2 },
  { id: "evaluation", num: "2", label: "EQC & JV Solver", labelNp: "योग्यता जाँच र JV सहयोगी", icon: Calculator },
  { id: "forms", num: "3", label: "Section IV Forms", labelNp: "Section IV फारमहरू", icon: FileText },
  { id: "egp-checklist", num: "4", label: "e-GP Audit Checklist", labelNp: "e-GP जाँच सूची", icon: ShieldCheck },
  { id: "nepali-applications", num: "5", label: "नेपाली निवेदन (Applications)", labelNp: "नेपाली निवेदनहरू", icon: Languages },
  { id: "print-export", num: "6", label: "Print & Export", labelNp: "छाप्ने र निकाल्ने", icon: Printer },
];

const WORKSPACE_IDS = WORKSPACE_TABS.map((t) => t.id);

interface Props {
  profile: ContractorProfile | null;
  sessionEmail: string;
  tenders: TenderRecord[];
  activeTenderId: string | null;
  proTab: ProTabId;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onGoDashboard: () => void;
  onGoVault: () => void;
  onSelectTab: (tab: ProTabId) => void;
  onOpenTender: (id: string) => void;
  onNewTender: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

function monogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "TS";
  const first = words[0].charAt(0).toUpperCase();
  const second = words.length > 1 ? words[1].charAt(0).toUpperCase() : "";
  return `${first}${second}`;
}

export function ProSidebar({
  profile, sessionEmail, tenders, activeTenderId, proTab,
  collapsed, mobileOpen, onToggleCollapse, onCloseMobile,
  onGoDashboard, onGoVault, onSelectTab, onOpenTender, onNewTender,
  onOpenAdmin, onLogout,
}: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const firmName = profile?.firmNameEn?.trim() || profile?.firmNameNp?.trim() || "Your Construction Co. Pvt. Ltd.";
  const address = profile?.address?.trim() || "Address not set — update in Firm Profile";
  const panVat = profile?.panVatNo?.trim() || "";
  const userName = profile?.proprietorName?.trim() || sessionEmail.split("@")[0] || "Contractor";
  const userRole = profile?.proprietorDesignation?.trim() || "Authorized Signatory";
  const isSuperAdmin = sessionEmail.toLowerCase() === "sudiphayu@gmail.com";
  const activeTender = tenders.find((t) => t.id === activeTenderId) || null;
  const inWorkspace = WORKSPACE_IDS.includes(proTab) || proTab === "checklist";

  const plan = profile ? planStatus(profile) : null;
  const subPill = !plan
    ? { label: np ? "निःशुल्क अभ्यास योजना" : "Trial Plan", cls: "bg-slate-100 text-slate-600 border-slate-200" }
    : plan.suspended
      ? { label: np ? "बन्द गरिएको" : "Suspended", cls: "bg-red-600 text-white border-red-600" }
      : plan.expired
        ? { label: np ? "Pro म्याद सकियो" : "Pro Expired", cls: "bg-red-600 text-white border-red-600" }
        : profile && (profile.plan === "annual_pro" || profile.plan === "pro")
          ? { label: np ? "Pro सक्रिय छ" : "Pro Active", cls: "bg-emerald-600 text-white border-emerald-600" }
          : { label: np ? "अभ्यास योजना सक्रिय" : "Trial Active", cls: "bg-amber-500 text-white border-amber-500" };

  const navBtn = (active: boolean) =>
    cn(
      "w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors",
      active ? "bg-[#0B1F3A] text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
      collapsed && "lg:justify-center lg:px-0",
    );

  /* Labels render on the mobile drawer (always expanded) and on desktop
     only when not collapsed — `collapsed` is a desktop-only state. */
  const showLabels = !collapsed || mobileOpen;

  const sectionLabel = (text: string) =>
    !showLabels ? null : (
      <div className="px-3 pt-4 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{text}</div>
    );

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
          "print:hidden fixed inset-y-0 left-0 z-50 flex flex-col bg-white border-r border-slate-200 transition-all duration-200",
          "lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0",
          collapsed ? "w-[260px] lg:w-[72px]" : "w-[260px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* ── White-label brand header ─────────────────────────────── */}
        <div className={cn("border-b border-slate-100 px-4 py-4", collapsed && "lg:px-2")}>
          <div className={cn("flex items-start gap-3", collapsed && "lg:justify-center")}>
            <div className="w-11 h-11 shrink-0 rounded-2xl bg-[#0B1F3A] text-white flex items-center justify-center text-sm font-extrabold tracking-wide shadow-sm">
              {monogram(firmName)}
            </div>
            {showLabels && (
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-extrabold leading-snug text-slate-900 truncate" title={firmName}>{firmName}</p>
                <p className="text-[11px] font-medium leading-snug text-slate-500 truncate" title={address}>{address}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className={cn("rounded-full text-[10px] font-bold px-2 py-0", panVat ? "border-indigo-200 bg-indigo-50 text-indigo-700" : "border-amber-200 bg-amber-50 text-amber-700")}>
                    {panVat ? `PAN/VAT ${panVat}` : "PAN/VAT not set"}
                  </Badge>
                  {profile?.licenseClass && (
                    <Badge variant="outline" className="rounded-full text-[10px] font-bold px-2 py-0 border-slate-200 bg-slate-50 text-slate-600">
                      {`Class ${profile.licenseClass}`}
                    </Badge>
                  )}
                </div>
              </div>
            )}
            <button
              type="button"
              aria-label="Close sidebar"
              onClick={onCloseMobile}
              className="lg:hidden shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {showLabels && (
            <button
              type="button"
              onClick={() => { onGoVault(); onCloseMobile(); }}
              className="mt-3 w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-500 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
            >
              <Building2 className="h-3.5 w-3.5" /> {np ? "फर्मको नाम/छाप मिलाउनुहोस्" : "Customize Firm Branding"}
            </button>
          )}
        </div>

        {/* ── Scrollable grouped navigation ────────────────────────── */}
        <div className="flex-1 overflow-y-auto px-3 pb-3">
          {sectionLabel(np ? "मुख्य पृष्ठ" : "Overview")}
          <button
            type="button"
            title={np ? "मुख्य ड्यासबोर्ड" : "Executive Dashboard"}
            onClick={() => { onGoDashboard(); onCloseMobile(); }}
            className={navBtn(proTab === "dashboard")}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            {showLabels && <span>{np ? "मुख्य ड्यासबोर्ड" : "Executive Dashboard"}</span>}
          </button>
          <button
            type="button"
            data-testid="nav-live-egp"
            title={np ? "लाइभ e-GP ठेक्काहरू" : "Live e-GP Tenders"}
            onClick={() => { onSelectTab("live-egp"); onCloseMobile(); }}
            className={navBtn(proTab === "live-egp")}
          >
            <Radio className="h-4 w-4 shrink-0" />
            {showLabels && (
              <span className="flex items-center gap-1.5">
                {np ? "लाइभ e-GP ठेक्काहरू" : "Live e-GP Tenders"}
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                </span>
              </span>
            )}
          </button>

          {sectionLabel(np ? "ठेक्का कार्यक्षेत्र" : "Tender Workspace")}

          {/* Tender Portfolio */}
          <div className={cn("flex items-center gap-2 px-3 pt-1 pb-1", collapsed && "lg:justify-center lg:px-0")}>
            <FolderOpen className="h-4 w-4 shrink-0 text-slate-400" />
            {showLabels && (
              <>
                <span className="text-[13px] font-semibold text-slate-700">{np ? "मेरा ठेक्काहरू" : "Tender Portfolio"}</span>
                <Badge variant="outline" className="ml-auto rounded-full text-[10px] font-bold border-slate-200 bg-slate-50 text-slate-600">{tenders.length}</Badge>
              </>
            )}
          </div>
          {showLabels && (
            <div className="max-h-44 overflow-y-auto space-y-0.5 px-1">
              {tenders.length === 0 && (
                <p className="px-2 py-1.5 text-[11px] font-medium text-slate-400">{np ? "अहिलेसम्म ठेक्का छैन।" : "No saved tenders yet."}</p>
              )}
              {tenders.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  title={`${t.projectName || "Untitled Tender"} · ${t.contractId}`}
                  onClick={() => { onOpenTender(t.id); onCloseMobile(); }}
                  className={cn(
                    "w-full text-left rounded-lg px-2.5 py-1.5 transition-colors",
                    t.id === activeTenderId ? "bg-indigo-50 border border-indigo-200" : "hover:bg-slate-50 border border-transparent",
                  )}
                >
                  <span className={cn("block truncate text-[12px] font-bold", t.id === activeTenderId ? "text-indigo-900" : "text-slate-700")}>
                    {t.projectName || "Untitled Tender"}
                  </span>
                  <span className="block truncate text-[10px] font-medium text-slate-400">{t.contractId || "No Contract ID"}</span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            title={np ? "नयाँ ठेक्का" : "New Tender"}
            onClick={() => { onNewTender(); onCloseMobile(); }}
            className={cn(
              "mt-1.5 w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-300 bg-emerald-50 px-3 py-2 text-[12px] font-bold text-emerald-700 hover:bg-emerald-100 transition-colors",
              collapsed && "lg:px-0",
            )}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            {showLabels && <span>{np ? "+ नयाँ ठेक्का" : "+ New Tender"}</span>}
          </button>

          {/* Active Tender Workspace sub-tabs */}
          <div className={cn("flex items-center gap-2 px-3 pt-3 pb-1", collapsed && "lg:justify-center lg:px-0")}>
            <ClipboardCheck className="h-4 w-4 shrink-0 text-slate-400" />
            {showLabels && <span className="text-[13px] font-semibold text-slate-700">{np ? "चलिरहेको ठेक्काको काम" : "Active Tender Workspace"}</span>}
          </div>
          {showLabels && (
            <p className="px-3 pb-1 text-[11px] font-medium text-slate-400 truncate" title={activeTender?.projectName || ""}>
              {activeTender ? `${activeTender.projectName || "Untitled Tender"} · ${activeTender.contractId}` : (np ? "ठेक्का छानिएको छैन — माथिबाट एउटा खोल्नुहोस्" : "No tender selected — open one from the portfolio")}
            </p>
          )}
          <div className="space-y-0.5">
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
                    "w-full flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
                    active ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                    collapsed && "lg:justify-center lg:px-0",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {showLabels && (
                    <>
                      <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold", active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500")}>{t.num}</span>
                      <span className="truncate">{np ? t.labelNp : t.label}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {sectionLabel(np ? "कम्पनीको मुख्य विवरण" : "Company Master Data")}
          <button
            type="button"
            title={np ? "फर्म प्रोफाइल र भल्ट" : "Firm Profile & 3-Step Vault"}
            onClick={() => { onGoVault(); onCloseMobile(); }}
            className={navBtn(proTab === "vault")}
          >
            <Database className="h-4 w-4 shrink-0" />
            {showLabels && <span>{np ? "फर्म प्रोफाइल र भल्ट" : "Firm Profile & 3-Step Vault"}</span>}
          </button>
          {showLabels && (
            <p className="px-3 pt-1 text-[10.5px] leading-relaxed font-medium text-slate-400">
              {np
                ? "इजाजतपत्र नवीकरण · कर चुक्ता/म्याद थप · अडिट विवरण · चलिरहेका ठेक्का (ELI-3) · पुरानो अनुभव (EXP-1/2) · मेसिन र कर्मचारी"
                : "License Renewal · Tax Clearance/Extension · Audited Financials · Running Contracts ELI-3 · Past Experience EXP-1/2 · Equipment & Personnel"}
            </p>
          )}

          {isSuperAdmin && (
            <>
              {sectionLabel("Super Admin")}
              <button
                type="button"
                title={np ? "ग्राहक र सदस्यता" : "SaaS Clients & Subscriptions"}
                onClick={() => { onOpenAdmin(); onCloseMobile(); }}
                className={cn(
                  "w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors text-violet-700 hover:bg-violet-50",
                  collapsed && "lg:justify-center lg:px-0",
                )}
              >
                <Crown className="h-4 w-4 shrink-0" />
                {showLabels && <span>{np ? "ग्राहक र सदस्यता" : "SaaS Clients & Subscriptions"}</span>}
              </button>
            </>
          )}
        </div>

        {/* ── Footer: user + subscription + sign out ───────────────── */}
        <div className="border-t border-slate-100 px-3 py-3 space-y-2.5">
          <div className={cn("flex items-center gap-2.5", collapsed && "lg:justify-center")}>
            <div className="w-9 h-9 shrink-0 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-extrabold">
              {monogram(userName)}
            </div>
            {showLabels && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-bold leading-tight text-slate-900" title={userName}>{userName}</p>
                <p className="truncate text-[11px] font-medium leading-tight text-slate-500" title={userRole}>{userRole}</p>
              </div>
            )}
          </div>
          {showLabels && (
            <Badge className={cn("w-full justify-center rounded-full border text-[11px] font-bold py-1", subPill.cls)}>
              <Crown className="h-3 w-3 mr-1.5" /> {subPill.label}
            </Badge>
          )}
          <div className={cn("flex items-center gap-1.5", collapsed && "lg:flex-col")}>
            <Button
              type="button"
              variant="outline"
              onClick={onLogout}
              title={np ? "बाहिर निस्कनुहोस्" : "Sign Out"}
              className={cn("flex-1 rounded-xl text-[12px] font-bold text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50", collapsed && "lg:px-0")}
            >
              <LogOut className="h-3.5 w-3.5 mr-1.5" />
              {showLabels && <span>{np ? "बाहिर निस्कनुहोस्" : "Sign Out"}</span>}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onToggleCollapse}
              title={collapsed ? (np ? "साइडबार खोल्नुहोस्" : "Expand sidebar") : (np ? "साइडबार बन्द गर्नुहोस्" : "Collapse sidebar")}
              className="hidden lg:inline-flex rounded-xl px-2 text-slate-500 hover:bg-slate-100"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onCloseMobile}
              title={np ? "मेनु बन्द गर्नुहोस्" : "Close menu"}
              className="lg:hidden rounded-xl px-2 text-slate-500 hover:bg-slate-100"
            >
              <Menu className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
}
