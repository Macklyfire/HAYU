import {
  Building2, Calculator, ClipboardCheck, Crown, Database, FileText,
  FolderOpen, Languages, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen,
  Plus, Printer, Radio, ShieldCheck, X, Download, Smartphone, ChevronDown, ChevronRight,
  Search, Users, ClipboardList, FileEdit, Send, Trophy, Ban, TrendingUp, Landmark,
  Briefcase, Scale, CalendarClock, FolderLock, AlertTriangle, CheckCircle2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ContractorProfile, TenderRecord } from "./proTypes";
import { planStatus } from "./proTypes";
import { useUiLang } from "./i18n";
import { PwaInstallButton } from "./PwaInstallButton";

export type ProTabId =
  | "dashboard"
  | "vault"
  | "letterhead"
  | "evaluation"
  | "forms"
  | "egp-checklist"
  | "nepali-applications"
  | "print-export"
  | "live-egp"
  | "checklist";

export const WORKSPACE_TABS: { id: ProTabId; num: string; label: string; labelNp: string; icon: typeof Building2 }[] = [
  { id: "letterhead", num: "1", label: "Letterhead", labelNp: "लेटरहेड", icon: Building2 },
  { id: "evaluation", num: "2", label: "Qualification (EQC)", labelNp: "योग्यता (EQC)", icon: Calculator },
  { id: "forms", num: "3", label: "Bid Forms", labelNp: "बोलपत्र फारम", icon: FileText },
  { id: "egp-checklist", num: "4", label: "e-GP Checklist", labelNp: "e-GP जाँच", icon: ShieldCheck },
  { id: "print-export", num: "5", label: "Print & Download", labelNp: "छाप्ने र निकाल्ने", icon: Printer },
  { id: "nepali-applications", num: "6", label: "Nepali Applications", labelNp: "नेपाली निवेदन", icon: FileText },
];

const WORKSPACE_IDS = WORKSPACE_TABS.map((t) => t.id);

const NAV_SECTIONS = [
  {
    id: "overview",
    label: { np: "ड्यासबोर्ड", en: "Dashboard" },
    labelFull: { np: "ड्यासबोर्ड — अवलोकन र म्याद अलर्ट", en: "Dashboard — Overview & Deadline Alerts" },
    icon: LayoutDashboard,
    tabs: [],
  },
  {
    id: "find-tenders",
    label: { np: "नयाँ ठेक्का खोज्नुहोस्", en: "Live Bolpatra & Tracker" },
    labelFull: { np: "लाइभ बोलपत्रा र बिड ट्र्याकर — e-GP लिङ्कहरू र म्याद गणना", en: "Live e-GP & Bid Tracker — e-GP Links & Deadline Countdown" },
    icon: Radio,
    badge: "live",
    tabs: [],
  },
  {
    id: "prepare-bid",
    label: { np: "बोलपत्र कागजात बनाउनुहोस्", en: "Prepare Bid Documents" },
    labelFull: { np: "सक्रिय ठेक्काको क्रमिक चरणहरू: १ लेटरहेड, २ योग्यता, ३ फारमहरू, ४ जाँच सूची, ५ छाप्ने", en: "Active Tender Steps: 1 Letterhead, 2 Qualification, 3 Forms, 4 Checklist, 5 Print" },
    icon: ClipboardCheck,
    tabs: [
      { id: "letterhead", label: { np: "१. लेटरहेड", en: "1. Letterhead" }, icon: Building2 },
      { id: "evaluation", label: { np: "२. योग्यता (EQC)", en: "2. Qualification (EQC)" }, icon: Calculator },
      { id: "forms", label: { np: "३. बोलपत्र फारमहरू", en: "3. Bid Forms" }, icon: FileText },
      { id: "egp-checklist", label: { np: "४. e-GP जाँच सूची", en: "4. e-GP Checklist" }, icon: ShieldCheck },
      { id: "print-export", label: { np: "५. छाप्ने र निकाल्ने", en: "5. Print & Download" }, icon: Printer },
    ],
  },
  {
    id: "compliance-vault",
    label: { np: "अनुपालन भल्ट", en: "Compliance Vault" },
    labelFull: { np: "३-माइलस्टोन वार्षिक कागजात", en: "3-Milestone Annual Docs" },
    icon: FolderLock,
    tabs: [],
  },
  {
    id: "company-vault",
    label: { np: "कम्पनी प्रोफाइल", en: "Company Profile" },
    labelFull: { np: "कम्पनी विवरण, कर चुक्ता, इजाजतपत्र, अनुभव, कर्मचारी र मेसिन", en: "Company Info, Tax & Renewal, Financials, Experience, Running Works, Team & Equipment" },
    icon: Database,
    tabs: [],
  },
];

interface Props {
  profile: ContractorProfile | null;
  sessionEmail: string;
  isSuperAdmin: boolean;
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
  onOpenAdmin, onLogout, isSuperAdmin,
}: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const firmName = profile?.firmNameEn?.trim() || profile?.firmNameNp?.trim() || "Your Construction Co. Pvt. Ltd.";
  const address = profile?.address?.trim() || "Address not set — update in Firm Profile";
  const panVat = profile?.panVatNo?.trim() || "";
  const userName = profile?.proprietorName?.trim() || sessionEmail.split("@")[0] || "Contractor";
  const userRole = profile?.proprietorDesignation?.trim() || "Authorized Signatory";
  const activeTender = tenders.find((t) => t.id === activeTenderId) || null;
  const inWorkspace = WORKSPACE_IDS.includes(proTab) || proTab === "checklist";

  const plan = profile ? planStatus(profile) : null;
  const subPill = !plan
    ? { label: np ? "निःशुल्क अभ्यास योजना" : "Trial Plan", cls: "bg-slate-900 text-slate-300 border-slate-700" }
    : plan.suspended
      ? { label: np ? "बन्द गरिएको" : "Suspended", cls: "bg-red-900/50 text-red-300 border-red-700" }
      : plan.expired
        ? { label: np ? "Pro म्याद सकियो" : "Pro Expired", cls: "bg-red-900/50 text-red-300 border-red-700" }
        : profile && (profile.plan === "annual_pro" || profile.plan === "pro")
          ? { label: np ? "Pro सक्रिय छ" : "Pro Active", cls: "bg-emerald-900/50 text-emerald-300 border-emerald-700" }
          : { label: np ? "अभ्यास योजना सक्रिय" : "Trial Active", cls: "bg-amber-900/50 text-amber-300 border-amber-700" };

  const navBtn = (active: boolean) =>
    cn(
      "w-full flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold transition-colors",
      active ? "bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-sm" : "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white",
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
            <div className="w-11 h-11 shrink-0 rounded-2xl bg-slate-800/50 text-white flex items-center justify-center text-sm font-extrabold tracking-wide shadow-sm border border-slate-700">
              {monogram(firmName)}
            </div>
            {showLabels && (
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-bold leading-snug text-slate-100 truncate" title={firmName}>{firmName}</p>
                  <p className="text-xs font-medium leading-snug text-slate-300 truncate" title={address}>{address}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className={cn("rounded-full text-[10px] font-bold px-2 py-0", panVat ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-200" : "border-amber-500/40 bg-amber-500/20 text-amber-200")}>
                      {panVat ? `PAN/VAT ${panVat}` : "PAN/VAT not set"}
                    </Badge>
                    {profile?.licenseClass && (
                      <Badge variant="outline" className="rounded-full text-[10px] font-bold px-2 py-0 border-slate-600 bg-slate-700/50 text-slate-200">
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
              className="mt-3 w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 hover:border-sky-400 transition-colors"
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
                    isSectionActive ? "bg-emerald-500/20 text-white border border-emerald-400" : "bg-slate-900 text-slate-300 border border-slate-700"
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
                          "mt-1.5 w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-700 bg-emerald-900/30 px-3 py-2.5 text-[12px] font-bold text-emerald-300 hover:bg-emerald-900/40 transition-colors",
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
                        <p className="px-3 pb-2 text-[11px] font-medium text-slate-400 truncate" title={activeTender?.projectName || ""}>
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
                              active ? "bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-sm" : "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white",
                              collapsed && "lg:justify-center lg:px-0",
                            )}
                          >
                            <Icon className="h-5 w-5 shrink-0" />
                            {showLabels && (
                              <>
                                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold", active ? "bg-emerald-400 text-slate-950" : "bg-slate-800 text-slate-500")}>{t.num}</span>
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
        </div>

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
              className={cn("flex-1 rounded-xl text-[12px] font-bold bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white", collapsed && "lg:px-0")}
            >
              <LogOut className="h-3.5 w-3.5 mr-1.5" />
              {showLabels && <span>{np ? "बाहिर निस्कनुहोस्" : "Sign Out"}</span>}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onToggleCollapse}
              title={collapsed ? (np ? "साइडबार खोल्नुहोस्" : "Expand sidebar") : (np ? "साइडबार बन्द गर्नुहोस्" : "Collapse sidebar")}
              className="hidden lg:inline-flex rounded-xl px-2 text-slate-500 hover:bg-slate-900 hover:text-white"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onCloseMobile}
              title={np ? "मेनु बन्द गर्नुहोस्" : "Close menu"}
              className="lg:hidden rounded-xl px-2 text-slate-500 hover:bg-slate-900 hover:text-white"
            >
              <Menu className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
}