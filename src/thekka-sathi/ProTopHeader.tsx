import { ChevronRight, ChevronDown, Cloud, CloudOff, Globe, Loader2, Menu, MoreHorizontal, Printer, AlertTriangle, Save, Download, CheckCircle2, FileText, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TenderRecord } from "./proTypes";
import type { StampPrintMode, ProcurementTier, LetterheadMode } from "./state";
import { TIER_LABELS, TIER_UI_LABELS } from "./state";
import type { UiLang } from "./i18n";
import { useState } from "react";

interface Props {
  breadcrumb: string;
  tenders: TenderRecord[];
  activeTenderId: string | null;
  onSelectTender: (id: string) => void;
  procurementTier: ProcurementTier;
  onSelectTier: (tier: ProcurementTier) => void;
  printMode: StampPrintMode;
    onPrintModeChange: (mode: StampPrintMode) => void;
  letterheadMode: LetterheadMode;
  onLetterheadModeChange: (mode: LetterheadMode) => void;
  syncState: "idle" | "syncing" | "synced" | "error";
  isDemo: boolean;
  isLocked: boolean;
  isPrinting: boolean;
  isExporting: boolean;
  onPrint: () => void;
  onExport: () => void;
  onOpenMobileSidebar: () => void;
  onInstallApp: () => void;
  uiLang: UiLang;
  onUiLangChange: (lang: UiLang) => void;
}

/** PPMO SBD Revised Dec 2026: All tiers visible — Primary pills shown together */
const TIER_PILL: { id: ProcurementTier; short: string; full: string }[] = [
  { id: "tierA-sealed", short: TIER_UI_LABELS["tierA-sealed"].short, full: TIER_LABELS["tierA-sealed"] },
  { id: "tierB-1s1e", short: TIER_UI_LABELS["tierB-1s1e"].short, full: TIER_LABELS["tierB-1s1e"] },
  { id: "tierC-1s2e", short: TIER_UI_LABELS["tierC-1s2e"].short, full: TIER_LABELS["tierC-1s2e"] },
];

export function ProTopHeader({
  breadcrumb, tenders, activeTenderId, onSelectTender,
  procurementTier, onSelectTier, printMode, onPrintModeChange,
  letterheadMode, onLetterheadModeChange,
  syncState, isDemo, isLocked, isPrinting, isExporting,
  onPrint, onExport, onOpenMobileSidebar, onInstallApp, uiLang, onUiLangChange,
}: Props) {
  const np = uiLang === "np";

  // Clean sync status - just icon + subtle text
  const syncIndicator = isDemo ? (
    <Badge variant="outline" className="rounded-full text-amber-300 border-amber-900 bg-amber-900/30 text-[11px] font-medium whitespace-nowrap flex items-center gap-1">
      <CloudOff className="h-3 w-3" />
      {np ? "डेमो" : "Demo"}
    </Badge>
  ) : syncState === "syncing" ? (
    <Badge variant="outline" className="rounded-full text-slate-300 border-slate-700 bg-slate-800/50 text-[11px] font-medium whitespace-nowrap flex items-center gap-1">
      <Loader2 className="h-3 w-3 animate-spin" />
      {np ? "सिङ्क हुँदैछ" : "Syncing"}
    </Badge>
  ) : syncState === "error" ? (
    <Badge variant="outline" className="rounded-full text-red-300 border-red-900 bg-red-900/30 text-[11px] font-medium whitespace-nowrap flex items-center gap-1">
      <CloudOff className="h-3 w-3" />
      {np ? "अफल" : "Offline"}
    </Badge>
  ) : (
    <Badge variant="outline" className="rounded-full text-emerald-300 border-emerald-900 bg-emerald-900/30 text-[11px] font-medium whitespace-nowrap flex items-center gap-1">
      <Cloud className="h-3 w-3" />
      {np ? "सिङ्क भयो" : "Synced"}
    </Badge>
  );

  // Simple language toggle
  const langToggle = (
    <div className="flex items-center rounded-full border border-slate-700 bg-slate-800/50 p-0.5" role="group" aria-label={np ? "भाषा" : "Language"}>
      <button
        type="button"
        onClick={() => onUiLangChange("np")}
        aria-pressed={np}
        className={cn(
          "rounded-full px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors",
          np ? "bg-white/10 text-white shadow-sm" : "text-slate-400 hover:text-white hover:bg-slate-700/50",
        )}
      >
        नेपाली
      </button>
      <button
        type="button"
        onClick={() => onUiLangChange("en")}
        aria-pressed={!np}
        className={cn(
          "rounded-full px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors",
          !np ? "bg-white/10 text-white shadow-sm" : "text-slate-400 hover:text-white hover:bg-slate-700/50",
        )}
      >
        English
      </button>
    </div>
  );

  // Primary action button (Print/Save PDF) - always visible
  const primaryAction = (
    <Button
      type="button"
      onClick={onPrint}
      disabled={isPrinting}
      title={isLocked ? (np ? "सदस्यता बन्द — नवीकरण गर्नुहोस्" : "Subscription locked — renew") : (np ? "छाप्नुहोस् / PDF सेभ गर्नुहोस्" : "Print / Save PDF")}
      className={cn(
        "h-9 rounded-full px-4 text-[12px] font-bold whitespace-nowrap",
        isLocked ? "bg-red-600/80 text-white hover:bg-red-600" : "bg-white/10 text-white hover:bg-white/20 border border-white/10",
      )}
    >
      {isPrinting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Printer className="h-4 w-4 mr-2" />}
      {isLocked ? (np ? "बन्द छ" : "Locked") : (np ? "छाप्नुहोस्" : "Print / PDF")}
    </Button>
  );

  // More menu dropdown for secondary actions
    const [moreOpen, setMoreOpen] = useState(false);
  const [advancedTierOpen, setAdvancedTierOpen] = useState(false);
  
    return (
    <header className="print:hidden sticky top-0 z-30 bg-[#0f172a] border-b border-slate-800 backdrop-blur-sm">
      <div className="flex items-center justify-between h-16 px-4 md:px-6 flex-wrap gap-2 md:flex-nowrap md:h-16">
        {/* Left: Mobile menu + Active Tender Selector */}
        <div className="flex items-center gap-3 min-w-0 flex-1 md:flex-nowrap">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onOpenMobileSidebar}
            aria-label={uiLang === "np" ? "मेनु खोल्नुहोस्" : "Open menu"}
            className="lg:hidden rounded-xl p-2 text-slate-300 hover:bg-slate-800/50 hover:text-white shrink-0"
          >
            <Menu className="h-5 w-5" />
          </Button>

          {/* Active Tender Selector - clearly labeled */}
          <div className="relative hidden sm:block min-w-0 flex-1">
            <label htmlFor="active-tender-select" className="sr-only">{np ? "चलिरहेको ठेक्का" : "Active Tender"}</label>
            <span className="absolute -top-2 left-2 text-[10px] font-bold uppercase tracking-wide text-slate-500 whitespace-nowrap">
              {np ? "चलिरहेको ठेक्का:" : "Active Tender:"}
            </span>
            <div className="relative min-w-0">
              <select
                id="active-tender-select"
                value={activeTenderId || ""}
                onChange={(e) => { if (e.target.value) onSelectTender(e.target.value); }}
                aria-label={np ? "चलिरहेको ठेक्का छान्नुहोस्" : "Select active tender"}
                className="h-9 w-full max-w-[260px] rounded-full border border-slate-700 bg-slate-800/50 px-3 py-0 pl-8 pr-8 text-[12px] font-semibold text-white outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-900/30 appearance-none truncate"
              >
                {tenders.length === 0 && <option value="">{np ? "अहिलेसम्म ठेक्का छैन" : "No tenders yet"}</option>}
                {tenders.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.contractId ? `${t.contractId} — ${t.projectName || "Untitled"}` : t.projectName || "Untitled"}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            </div>
          </div>
        </div>

        {/* Right: Language + Sync + Primary Action + More Menu */}
        <div className="flex items-center gap-2 flex-wrap md:flex-nowrap">
          {/* Language Toggle */}
          <div className="hidden sm:block">{langToggle}</div>

          {/* Sync Status */}
          <div className="hidden sm:flex">{syncIndicator}</div>

          {/* Primary Action (Print/PDF) */}
          {primaryAction}

          {/* More Menu (⋯) - secondary actions */}
          <div className="relative">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMoreOpen(!moreOpen)}
              aria-expanded={moreOpen}
              aria-haspopup="true"
              className="h-9 w-9 rounded-full text-slate-400 hover:text-white hover:bg-slate-800/50 shrink-0"
            >
              <MoreHorizontal className="h-5 w-5" />
            </Button>

            {moreOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMoreOpen(false)} />
                <div className="absolute right-0 top-full mt-2 z-50 w-56 rounded-2xl border border-slate-700 bg-slate-900/95 backdrop-blur-sm shadow-lg overflow-hidden">
                  <div className="p-1 space-y-0.5">
                    {/* Export Excel */}
                    <button
                      type="button"
                      onClick={() => { onExport(); setMoreOpen(false); }}
                      disabled={isExporting}
                      title={isLocked ? (np ? "सदस्यता बन्द — नवीकरण गर्नुहोस्" : "Subscription locked — renew") : (np ? "Excel फाइल निकाल्नुहोस्" : "Export .xlsx")}
                      className={cn(
                        "w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-left transition-colors",
                        isLocked ? "text-red-400 hover:bg-red-900/20" : "text-slate-200 hover:bg-slate-800"
                      )}
                    >
                      {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      <span>{isLocked ? (np ? "निकास बन्द" : "Export Locked") : (np ? "Excel निकाल्नुहोस्" : "Export .xlsx")}</span>
                    </button>

                    {/* Print Mode Toggle */}
                    <div className="border-t border-slate-800 my-1" />
                    <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">{np ? "छापाई मोड" : "Print Mode"}</p>
                    <button
                      type="button"
                      onClick={() => { onPrintModeChange("with-sign-stamp"); setMoreOpen(false); }}
                      className={cn(
                        "w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-left transition-colors",
                        printMode === "with-sign-stamp" ? "bg-indigo-900/30 text-indigo-300" : "text-slate-200 hover:bg-slate-800"
                      )}
                    >
                      {printMode === "with-sign-stamp" && <span className="w-4 h-4 flex items-center justify-center"><CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" /></span>}
                      <span>{np ? "लेटरहेड र छापसहित" : "With Letterhead & Stamp"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { onPrintModeChange("without-sign-stamp"); setMoreOpen(false); }}
                      className={cn(
                        "w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-left transition-colors",
                        printMode === "without-sign-stamp" ? "bg-indigo-900/30 text-indigo-300" : "text-slate-200 hover:bg-slate-800"
                      )}
                    >
                      {printMode === "without-sign-stamp" && <span className="w-4 h-4 flex items-center justify-center"><CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" /></span>}
                      <span>{np ? "सादा (बिना लेटरहेड)" : "Plain (No Letterhead)"}</span>
                    </button>

                    {/* Tier Selector — Dec 2026 SBD: NCB 1S2E > 20M tucked
                        under an Advanced / २ करोडभन्दा माथि toggle */}
                    <div className="border-t border-slate-800 my-1" />
                    <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">{np ? "ठेक्काको स्तर" : "Procurement Tier"}</p>
                    {TIER_PILL.filter((t) => t.id !== "tierC-1s2e").map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        title={t.full}
                        onClick={() => { onSelectTier(t.id); setMoreOpen(false); }}
                        className={cn(
                          "w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-left transition-colors",
                          procurementTier === t.id ? "bg-indigo-900/30 text-indigo-300" : "text-slate-200 hover:bg-slate-800"
                        )}
                      >
                        {procurementTier === t.id && <span className="w-4 h-4 flex items-center justify-center"><CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" /></span>}
                        <span className="truncate">{t.short}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setAdvancedTierOpen((v) => !v)}
                      aria-expanded={advancedTierOpen}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12px] font-bold text-left transition-colors",
                        advancedTierOpen || procurementTier === "tierC-1s2e" ? "bg-slate-800/70 text-sky-300" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200",
                      )}
                    >
                      <span>{np ? "उन्नत — २ करोडभन्दा माथि" : "Advanced — Above NRs. 20M"}</span>
                      <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", advancedTierOpen && "rotate-180")} />
                    </button>
                    {advancedTierOpen && TIER_PILL.filter((t) => t.id === "tierC-1s2e").map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        title={t.full}
                        onClick={() => { onSelectTier(t.id); setMoreOpen(false); }}
                        className={cn(
                          "w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-left transition-colors",
                          procurementTier === t.id ? "bg-indigo-900/30 text-indigo-300" : "text-slate-200 hover:bg-slate-800"
                        )}
                      >
                        {procurementTier === t.id && <span className="w-4 h-4 flex items-center justify-center"><CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" /></span>}
                        <span className="truncate">{t.short}</span>
                      </button>
                    ))}

                    {/* Letterhead Toggle */}
                    <div className="border-t border-slate-800 my-1" />
                    <button
                      type="button"
                      onClick={() => { onLetterheadModeChange(letterheadMode === "letterhead" ? "blank" : "letterhead"); setMoreOpen(false); }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-200 hover:bg-slate-800 text-left transition-colors"
                    >
                      <FileText className="h-4 w-4" />
                      <span>{np ? (letterheadMode === "letterhead" ? "सादा मोडमा जानुहोस्" : "लेटरहेड मोडमा जानुहोस्") : (letterheadMode === "letterhead" ? "Switch to Plain Mode" : "Switch to Letterhead Mode")}</span>
                      <CheckCircle2 className="ml-auto h-4 w-4 text-slate-600" />
                    </button>

                    {/* Install App */}
                    <div className="border-t border-slate-800 my-1" />
                    <button
                      type="button"
                      onClick={() => { onInstallApp(); setMoreOpen(false); }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-200 hover:bg-slate-800 text-left transition-colors"
                    >
                      <Smartphone className="h-4 w-4" />
                      <span>{np ? "मोबाइल एप इन्स्टल गर्नुहोस्" : "Install Mobile App"}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile second row: language + sync + tier (hidden on md+) */}
      <div className="flex md:hidden flex-wrap items-center gap-2 px-4 pb-3 border-t border-slate-800 min-w-0">
        <div className="flex items-center gap-2 flex-1 min-w-0">{langToggle}{syncIndicator}</div>
        <div className="flex items-center rounded-full border border-slate-700 bg-slate-800/50 p-0.5 shrink-0" role="group" aria-label="Procurement Tier">
          {TIER_PILL.filter((t) => t.id !== "tierC-1s2e" || advancedTierOpen).map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.full}
              onClick={() => onSelectTier(t.id)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors",
                procurementTier === t.id ? "bg-white/10 text-white shadow-sm" : "text-slate-400 hover:text-white hover:bg-slate-700/50",
              )}
            >
              {t.short}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setAdvancedTierOpen((v) => !v)}
            aria-expanded={advancedTierOpen}
            className={cn(
              "rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors",
              advancedTierOpen || procurementTier === "tierC-1s2e" ? "bg-sky-500/20 text-sky-300" : "text-slate-400 hover:text-white hover:bg-slate-700/50",
            )}
          >
            {np ? "उन्नत" : "Advanced"}
          </button>
        </div>
      </div>
    </header>
  );
}
