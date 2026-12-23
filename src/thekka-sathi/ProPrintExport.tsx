import {
  AlertTriangle, CheckCircle2, ClipboardCheck, Download, FileText, Loader2, Printer,
  QrCode, ShieldCheck, XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { StampPrintMode } from "./state";
import { useUiLang } from "./i18n";

interface Props {
  printMode: StampPrintMode;
  onPrintModeChange: (mode: StampPrintMode) => void;
  letterheadMode: "letterhead" | "blank";
  onLetterheadModeChange: (mode: "letterhead" | "blank") => void;
  includeFullEqc: boolean;
  onIncludeFullEqcChange: (v: boolean) => void;
  /** QR प्रमाणीकरण toggle — default true. */
  showVerifyQr: boolean;
  onShowVerifyQrChange: (v: boolean) => void;
  /** Opaque document reference shown in the toggle hint. */
  verificationCode?: string;
  isTierA: boolean;
  isTierB: boolean;
  isTierC: boolean;
  isLocked: boolean;
  isPrinting: boolean;
  isExporting: boolean;
  onPrint: () => void;
  onExport: () => void;
  egpScore: number;
  egpReady: number;
  egpTotal: number;
  egpRisk: boolean;
  eqcAllPass: boolean;
  hasSignature: boolean;
  hasStamp: boolean;
  onOpenChecklist: () => void;
}

const badgeActiveCls = "rounded-full border-emerald-500 bg-emerald-500 text-slate-950 font-bold shadow-sm";
const badgeInactiveCls = "rounded-full border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white";

export function ProPrintExport({
  printMode, onPrintModeChange, letterheadMode, onLetterheadModeChange,
  includeFullEqc, onIncludeFullEqcChange, showVerifyQr, onShowVerifyQrChange, verificationCode, isTierA, isTierB, isTierC,
  isLocked, isPrinting, isExporting, onPrint, onExport,
  egpScore, egpReady, egpTotal, egpRisk, eqcAllPass, hasSignature, hasStamp, onOpenChecklist,
}: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const bundleHint = isTierC
    ? (np ? "NCB 1S2E: पूर्ण EQC फारमहरू पूर्वनिर्धारित रूपमा खुला" : "NCB 1S2E: full EQC on by default")
    : isTierA
      ? (np ? "Sealed Quotation: पूर्वनिर्धारित रूपमा मुख्य फारमहरू मात्र" : "Sealed Quotation: core only by default")
      : (np ? "NCB 1S1E: पूर्वनिर्धारित रूपमा मुख्य फारमहरू मात्र" : "NCB 1S1E: core only by default");

  // Contrast sweep styles
  const segBtnActive = "flex-1 rounded-xl border-emerald-500 bg-emerald-500 text-slate-950 font-bold px-3 py-2.5 text-xs shadow-sm";
  const segBtnInactive = "flex-1 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 font-bold px-3 py-2.5 text-xs hover:bg-slate-800 hover:text-white";
  const infoBannerCls = "rounded-xl border border-sky-500/40 bg-sky-950/60 text-sky-200";
  const alertBannerCls = "rounded-xl border-2 border-red-600 bg-red-950/60 text-red-200";
  const warnBannerCls = "rounded-xl border-2 border-amber-500 bg-amber-950/60 text-amber-200";
  const okBannerCls = "rounded-xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-200";
  const badgeActiveCls = "rounded-full border-emerald-500 bg-emerald-500 text-slate-950 font-bold shadow-sm";
  const badgeInactiveCls = "rounded-full border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white";

  const segBtn = (active: boolean) =>
    active ? segBtnActive : segBtnInactive;

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl border border-slate-700 bg-slate-900/60 shadow-xl">
        <CardHeader className="pb-3 border-b border-slate-700">
          <CardTitle className="flex items-center gap-2 text-base text-slate-100">
            <Printer className="h-5 w-5 text-emerald-400" /> {np ? "छाप्ने र निकाल्ने — Section IV कागजात प्याक" : "Print & Export — Section IV Document Pack"}
          </CardTitle>
          <p className="text-xs font-medium text-slate-400">
            {np
              ? "छाप्दा सफा A4 मात्र आउँछ: साइडबार, हेडर र ड्यासबोर्ड लुक्छ। मुख्य फारमहरू (Letter of Bid, ELI-1/2/3, PER, EQU, Method, BoQ, PoA, e-GP) सधैं छापिन्छन्। छापिने फारमहरू सधैं Official English मै हुन्छन् — नेपाली सहज मोडले छापाइलाई असर गर्दैन।"
              : "Clean A4 output only: sidebar, header and dashboard chrome are hidden in print. Core forms always print."}
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Print mode */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{np ? "छाप्ने तरिका" : "Print Mode"}</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={() => onPrintModeChange("with-sign-stamp")} className={segBtn(printMode === "with-sign-stamp")}>
                {np ? "लेटरहेड र छापसहित" : "With Letterhead & Stamp"}
              </button>
              <button type="button" onClick={() => onPrintModeChange("without-sign-stamp")} className={segBtn(printMode === "without-sign-stamp")}>
                {np ? "सादा (छाप/सही बिना)" : "Plain (No Sign & Stamp)"}
              </button>
            </div>
            <p className="text-[11px] font-medium text-slate-400">
              {printMode === "with-sign-stamp"
                ? (np ? "सही र कम्पनी छापको तस्बिर हरेक फारममा छापिन्छ।" : "Signature and company stamp images print on every form.")
                : (np ? "सही/छाप लुकाइन्छ — छापिसकेपछि हातले सही गर्नुहोस्।" : "Signature/stamp suppressed — sign by hand after printing.")}
            </p>
          </div>

          {/* Letterhead mode */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{np ? "कागजको तरिका" : "Document Mode"}</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={() => onLetterheadModeChange("letterhead")} className={segBtn(letterheadMode === "letterhead")}>
                {np ? "कम्पनी लेटरहेडसहित" : "With Contractor Letterhead"}
              </button>
              <button type="button" onClick={() => onLetterheadModeChange("blank")} className={segBtn(letterheadMode === "blank")}>
                {np ? "खाली कागज" : "Blank Pad"}
              </button>
            </div>
          </div>

          {/* Print bundle */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{np ? "छाप्ने प्याक" : "Print Bundle"}</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={() => onIncludeFullEqcChange(true)} className={segBtn(includeFullEqc)}>
                {np ? "पूर्ण EQC फारमहरू समावेश" : "Include Full EQC Forms"}
              </button>
              <button type="button" onClick={() => onIncludeFullEqcChange(false)} className={segBtn(!includeFullEqc)}>
                {np ? "मुख्य फारमहरू मात्र" : "Core Forms Only"}
              </button>
            </div>
            <p className="text-[11px] font-medium text-slate-400">
              {np
                ? bundleHint + " · पूर्ण EQC ले LIT-1, FIN-1..5 र EXP-1/2 छाप्ने प्याक र Excel मा थप्छ।"
                : bundleHint + " · Full EQC adds LIT-1, FIN-1..5 and EXP-1/2 to the print bundle and Excel workbook."}
            </p>
          </div>

          {/* QR verification toggle */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5">
              <QrCode className="h-3.5 w-3.5 text-emerald-400" /> {np ? "QR प्रमाणीकरण (Verification QR)" : "QR Verification"}
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={() => onShowVerifyQrChange(true)} className={segBtn(showVerifyQr)}>
                {np ? "QR फुटर देखाउनुहोस् ✓" : "Show QR Footer ✓"}
              </button>
              <button type="button" onClick={() => onShowVerifyQrChange(false)} className={segBtn(!showVerifyQr)}>
                {np ? "QR फुटर लुकाउनुहोस्" : "Hide QR Footer"}
              </button>
            </div>
            <p className="text-[11px] font-medium text-slate-400">
              {np
                ? "खुला हुँदा बोलपत्र विवरण नराखिएको QR सन्दर्भ छापिन्छ। QR मात्रले प्रामाणिकता पुष्टि गर्दैन।" + (verificationCode ? " कोड: " + verificationCode : "")
                : "Include a QR reference without bid details. The reference alone does not authenticate the printed forms." + (verificationCode ? " Code: " + verificationCode : "")}
            </p>
          </div>

          {/* Readiness summary */}
          <div className="grid sm:grid-cols-3 gap-3">
            <div className={cn("rounded-2xl border p-3.5", eqcAllPass ? okBannerCls : alertBannerCls)}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 flex items-center gap-1.5">
                {eqcAllPass ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5 text-red-400" />}
                {np ? "योग्यता जाँच (Section III EQC)" : "Section III EQC"}
              </p>
              <p className={cn("mt-1 text-sm font-extrabold", eqcAllPass ? "text-emerald-300" : "text-red-300")}>
                {eqcAllPass ? (np ? "सबै पुग्यो ✓" : "ALL PASS") : (np ? "अपुग छ — जाँच्नुहोस्" : "CHECK GAPS")}
              </p>
            </div>
            <div className={cn("rounded-2xl border p-3.5", egpRisk ? alertBannerCls : okBannerCls)}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-400" /> {np ? "e-GP जाँच सूची" : "e-GP Checklist"}
              </p>
              <p className={cn("mt-1 text-sm font-extrabold", egpRisk ? "text-red-300" : "text-emerald-300")}>
                {np ? egpScore + "% तयार (" + egpReady + "/" + egpTotal + ")" : egpScore + "% ready (" + egpReady + "/" + egpTotal + ")"}
              </p>
            </div>
            <div className={cn("rounded-2xl border p-3.5", hasSignature && hasStamp ? okBannerCls : warnBannerCls)}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-amber-400" /> {np ? "सही र छाप" : "Signature & Stamp"}
              </p>
              <p className={cn("mt-1 text-sm font-extrabold", hasSignature && hasStamp ? "text-emerald-300" : "text-amber-300")}>
                {hasSignature && hasStamp
                  ? (np ? "दुवै भल्टमा छ" : "Both on file")
                  : np
                    ? ((hasSignature ? "सही ✓" : "सही ✗") + " · " + (hasStamp ? "छाप ✓" : "छाप ✗"))
                    : ((hasSignature ? "Signature ✓" : "Signature ✗") + " · " + (hasStamp ? "Stamp ✓" : "Stamp ✗"))}
              </p>
            </div>
          </div>

          {isLocked && (
            <div className={cn("rounded-2xl px-4 py-3 text-sm font-bold flex items-center gap-2", alertBannerCls)}>
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {np ? "सदस्यता बन्द छ — PDF छाप्ने र Excel निकाल्ने सुविधा खोल्न वार्षिक Pro योजना नवीकरण गर्नुहोस्।" : "Subscription locked — renew your Annual Pro Plan to unlock PDF printing and Excel export."}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <Button
              onClick={onPrint}
              disabled={isPrinting}
              className={cn(
                "flex-1 rounded-full h-11 font-bold text-sm",
                isLocked ? "bg-red-500 hover:bg-red-600 text-slate-950" : "bg-emerald-500 hover:bg-emerald-600 text-slate-950",
              )}
            >
              {isPrinting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : isLocked ? <AlertTriangle className="h-4 w-4 mr-2" /> : <Printer className="h-4 w-4 mr-2" />}
              {isLocked ? (np ? "छाप्न बन्द छ — नवीकरण गर्नुहोस्" : "Print Locked — Renew") : (np ? "छाप्नुहोस् / PDF सेभ गर्नुहोस्" : "Print / Save PDF")}
            </Button>
            <Button
              onClick={onExport}
              disabled={isExporting}
              className={cn(
                "flex-1 rounded-full h-11 font-bold text-sm",
                isLocked ? "bg-red-500 hover:bg-red-600 text-slate-950" : "bg-emerald-500 hover:bg-emerald-600 text-slate-950",
              )}
            >
              {isExporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : isLocked ? <AlertTriangle className="h-4 w-4 mr-2" /> : <Download className="h-4 w-4 mr-2" />}
              {isLocked ? (np ? "निकास बन्द छ — नवीकरण गर्नुहोस्" : "Export Locked — Renew") : (np ? "Excel निकाल्नुहोस्" : "Export .xlsx")}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenChecklist}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-sky-950/60 text-sky-200 px-3 py-1.5 text-[11px] font-bold hover:bg-sky-900/60 transition-colors"
            >
              <ClipboardCheck className="h-3.5 w-3.5" /> {np ? "पेस गर्नुअघिको पूर्ण जाँच सूची खोल्नुहोस्" : "Open Full Pre-Submission Checklist"}
            </button>
            <Badge variant="outline" className={cn("rounded-full text-[11px] font-bold", eqcAllPass ? badgeActiveCls : badgeInactiveCls)}>
              {np ? "EQC: " + (eqcAllPass ? "सबै पुग्यो" : "अपग छ") : "EQC: " + (eqcAllPass ? "ALL PASS" : "CHECK GAPS")}
            </Badge>
            <Badge variant="outline" className="rounded-full text-[11px] font-bold border-slate-700 bg-slate-900 text-slate-200">
              {"e-GP: " + egpScore + "%"}
            </Badge>
            <Badge variant="outline" className="rounded-full text-[11px] font-bold border-slate-700 bg-slate-900 text-slate-200">
              {includeFullEqc ? (np ? "प्याक: पूर्ण EQC" : "Bundle: Full EQC") : (np ? "प्याक: मुख्य फारमहरू" : "Bundle: Core Forms")}
            </Badge>
            <Badge variant="outline" className={cn("rounded-full text-[11px] font-bold", showVerifyQr ? badgeActiveCls : badgeInactiveCls)}>
              {showVerifyQr ? (np ? "QR प्रमाणीकरण: खुला" : "QR Verify: ON") : (np ? "QR प्रमाणीकरण: बन्द" : "QR Verify: OFF")}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}