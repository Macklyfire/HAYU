import { ChevronRight, CloudUpload, Download, Loader2, Menu, Printer, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TenderRecord } from "./proTypes";
import type { PrintMode, ProcurementTier } from "./state";
import { TIER_LABELS } from "./state";
import type { UiLang } from "./i18n";
import { PwaInstallButton } from "./PwaInstallButton";

interface Props {
  breadcrumb: string;
  tenders: TenderRecord[];
  activeTenderId: string | null;
  onSelectTender: (id: string) => void;
  procurementTier: ProcurementTier;
  onSelectTier: (tier: ProcurementTier) => void;
  printMode: PrintMode;
  onPrintModeChange: (mode: PrintMode) => void;
  syncState: "idle" | "syncing" | "synced" | "error";
  isDemo: boolean;
  isLocked: boolean;
  isPrinting: boolean;
  isExporting: boolean;
  onPrint: () => void;
  onExport: () => void;
  onOpenMobileSidebar: () => void;
  uiLang: UiLang;
  onUiLangChange: (lang: UiLang) => void;
}

const TIER_PILL: { id: ProcurementTier; short: string; full: string }[] = [
  { id: "tierA-sealed", short: "SQ ≤ 2M", full: TIER_LABELS["tierA-sealed"] },
  { id: "tierB-1s1e", short: "NCB 1S1E ≤ 20M", full: TIER_LABELS["tierB-1s1e"] },
  { id: "tierC-1s2e", short: "NCB 1S2E > 20M", full: TIER_LABELS["tierC-1s2e"] },
];

export function ProTopHeader({
  breadcrumb, tenders, activeTenderId, onSelectTender,
  procurementTier, onSelectTier, printMode, onPrintModeChange,
  syncState, isDemo, isLocked, isPrinting, isExporting,
  onPrint, onExport, onOpenMobileSidebar, uiLang, onUiLangChange,
}: Props) {
  const np = uiLang === "np";
  const syncBadge = isDemo ? (
    <Badge variant="outline" className="rounded-full text-amber-700 border-amber-300 bg-amber-50 text-[11px] font-bold whitespace-nowrap">
      {np ? "डेमो अभ्यास" : "Demo Sandbox"}
    </Badge>
  ) : syncState === "syncing" ? (
    <Badge variant="outline" className="rounded-full text-slate-600 border-slate-300 bg-slate-50 text-[11px] font-bold whitespace-nowrap">
      <Loader2 className="h-3 w-3 mr-1 animate-spin" /> {np ? "सेभ हुँदैछ…" : "Syncing…"}
    </Badge>
  ) : syncState === "error" ? (
    <Badge className="rounded-full bg-red-600 text-white border-0 text-[11px] font-bold whitespace-nowrap">
      <AlertTriangle className="h-3 w-3 mr-1" /> {np ? "सेभ भएन — यहीँ सुरक्षित छ" : "Sync failed — saved locally"}
    </Badge>
  ) : (
    <Badge className="rounded-full bg-emerald-600 text-white border-0 text-[11px] font-bold whitespace-nowrap">
      <CloudUpload className="h-3 w-3 mr-1" /> {np ? "क्लाउडमा सेभ भयो" : "Cloud Synced"}
    </Badge>
  );

  /* Language mode toggle — screen UI only. Printable Section IV forms
     (printForms.tsx) always stay in PPMO Official English. */
  const langToggle = (
    <div
      className="flex items-center rounded-full border-2 border-indigo-300 bg-indigo-50 p-0.5 shadow-sm"
      role="group"
      aria-label={np ? "भाषा मोड" : "Language Mode"}
      title={np ? "छापिने फारमहरू सधैं Official English मै छापिन्छन्" : "Printed forms always stay in Official English"}
    >
      <button
        type="button"
        onClick={() => onUiLangChange("np")}
        aria-pressed={np}
        className={cn(
          "rounded-full px-3 py-1 text-[12px] font-extrabold whitespace-nowrap transition-colors",
          np ? "bg-[#0B1F3A] text-white shadow-sm" : "text-indigo-700 hover:text-indigo-900",
        )}
      >
        नेपाली सहज मोड
      </button>
      <button
        type="button"
        onClick={() => onUiLangChange("en")}
        aria-pressed={!np}
        className={cn(
          "rounded-full px-3 py-1 text-[12px] font-extrabold whitespace-nowrap transition-colors",
          !np ? "bg-[#0B1F3A] text-white shadow-sm" : "text-indigo-700 hover:text-indigo-900",
        )}
      >
        English
      </button>
    </div>
  );

  return (
    <header className="print:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
        {/* Left: mobile menu + breadcrumb + tender selector + tier pill */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onOpenMobileSidebar}
            aria-label={uiLang === "np" ? "साइडबार खोल्नुहोस्" : "Open sidebar"}
            className="lg:hidden rounded-xl px-2 text-slate-600 hover:bg-slate-100 shrink-0"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[12px] font-semibold text-slate-500 min-w-0">
            <span className="hidden sm:inline text-slate-400">Thekka Sathi Pro</span>
            <ChevronRight className="hidden sm:block h-3.5 w-3.5 text-slate-300 shrink-0" />
            <span className="text-slate-900 truncate max-w-[180px] sm:max-w-[260px]" title={breadcrumb}>{breadcrumb}</span>
          </nav>

          <select
            value={activeTenderId || ""}
            onChange={(e) => { if (e.target.value) onSelectTender(e.target.value); }}
            aria-label={uiLang === "np" ? "चलिरहेको ठेक्का" : "Active tender"}
            title={uiLang === "np" ? "चलिरहेको ठेक्का" : "Active tender"}
            className="h-8 max-w-[190px] rounded-full border border-slate-200 bg-slate-50 px-2.5 text-[12px] font-bold text-slate-700 outline-none focus:border-indigo-300 focus:bg-white"
          >
            {tenders.length === 0 && <option value="">{uiLang === "np" ? "अहिलेसम्म ठेक्का छैन" : "No tenders yet"}</option>}
            {tenders.map((t) => (
              <option key={t.id} value={t.id}>
                {`${t.contractId || "Tender"} — ${t.projectName || "Untitled"}`}
              </option>
            ))}
          </select>

          <div className="hidden md:flex items-center rounded-full border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Procurement Tier">
            {TIER_PILL.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.full}
                onClick={() => onSelectTier(t.id)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors",
                  procurementTier === t.id ? "bg-[#0B1F3A] text-white shadow-sm" : "text-slate-500 hover:text-slate-900",
                )}
              >
                {t.short}
              </button>
            ))}
          </div>
        </div>

        {/* Right: language mode + sync + print mode + print/export */}
        <div className="flex items-center gap-2 ml-auto">
          <div className="hidden md:block">{langToggle}</div>
          {syncBadge}
          <PwaInstallButton uiLang={uiLang} />

          <div className="hidden sm:flex items-center rounded-full border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Print Mode">
            <button
              type="button"
              onClick={() => onPrintModeChange("with-sign-stamp")}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors",
                printMode === "with-sign-stamp" ? "bg-[#0B1F3A] text-white shadow-sm" : "text-slate-500 hover:text-slate-900",
              )}
            >
              {np ? "लेटरहेड र छापसहित" : "With Letterhead & Stamp"}
            </button>
            <button
              type="button"
              onClick={() => onPrintModeChange("without-sign-stamp")}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors",
                printMode === "without-sign-stamp" ? "bg-[#0B1F3A] text-white shadow-sm" : "text-slate-500 hover:text-slate-900",
              )}
            >
              {np ? "सादा" : "Plain"}
            </button>
          </div>

          <Button
            type="button"
            onClick={onPrint}
            disabled={isPrinting}
            title={isLocked ? (np ? "सदस्यता बन्द छ — नवीकरण गर्न क्लिक गर्नुहोस्" : "Subscription locked — click to renew") : (np ? "छाप्नुहोस् / PDF सेभ गर्नुहोस्" : "Print / Save PDF")}
            className={cn(
              "h-8 rounded-full px-3.5 text-[12px] font-bold whitespace-nowrap",
              isLocked ? "bg-red-600 text-white hover:bg-red-700" : "bg-[#0B1F3A] text-white hover:bg-[#12305c]",
            )}
          >
            {isPrinting ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : isLocked ? <AlertTriangle className="h-3.5 w-3.5 mr-1.5" /> : <Printer className="h-3.5 w-3.5 mr-1.5" />}
            {isLocked ? (np ? "छाप्न बन्द छ" : "Print Locked") : (np ? "छाप्नुहोस् / PDF" : "Print / Save PDF")}
          </Button>

          <Button
            type="button"
            onClick={onExport}
            disabled={isExporting}
            title={isLocked ? (np ? "सदस्यता बन्द छ — नवीकरण गर्न क्लिक गर्नुहोस्" : "Subscription locked — click to renew") : (np ? "Excel फाइल निकाल्नुहोस्" : "Export .xlsx")}
            className={cn(
              "h-8 rounded-full px-3.5 text-[12px] font-bold whitespace-nowrap",
              isLocked ? "bg-red-600 text-white hover:bg-red-700" : "bg-emerald-600 text-white hover:bg-emerald-700",
            )}
          >
            {isExporting ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : isLocked ? <AlertTriangle className="h-3.5 w-3.5 mr-1.5" /> : <Download className="h-3.5 w-3.5 mr-1.5" />}
            {isLocked ? (np ? "निकास बन्द छ" : "Export Locked") : (np ? "Excel निकाल्नुहोस्" : "Export .xlsx")}
          </Button>
        </div>
      </div>

      {/* Mobile second row: language mode + tier pill + print mode (hidden on md+) */}
      <div className="flex md:hidden flex-wrap items-center gap-2 px-4 pb-2.5">
        {langToggle}
        <div className="flex items-center rounded-full border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Procurement Tier">
          {TIER_PILL.map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.full}
              onClick={() => onSelectTier(t.id)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors",
                procurementTier === t.id ? "bg-[#0B1F3A] text-white shadow-sm" : "text-slate-500 hover:text-slate-900",
              )}
            >
              {t.short}
            </button>
          ))}
        </div>
        <div className="flex sm:hidden items-center rounded-full border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Print Mode">
          <button
            type="button"
            onClick={() => onPrintModeChange("with-sign-stamp")}
            className={cn(
              "rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors",
              printMode === "with-sign-stamp" ? "bg-[#0B1F3A] text-white shadow-sm" : "text-slate-500 hover:text-slate-900",
            )}
          >
            {np ? "लेटरहेड र छापसहित" : "With Letterhead & Stamp"}
          </button>
          <button
            type="button"
            onClick={() => onPrintModeChange("without-sign-stamp")}
            className={cn(
              "rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors",
              printMode === "without-sign-stamp" ? "bg-[#0B1F3A] text-white shadow-sm" : "text-slate-500 hover:text-slate-900",
            )}
          >
            {np ? "सादा" : "Plain"}
          </button>
        </div>
      </div>
    </header>
  );
}
