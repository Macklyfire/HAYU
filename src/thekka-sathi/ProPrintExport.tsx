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
  /** Deterministic verification code shown in the toggle hint. */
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

  const segBtn = (active: boolean) =>
    cn(
      "flex-1 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors",
      active ? "bg-emerald-500 text-slate-950 border-emerald-500" : "bg-slate-900/60 text-slate-300 border-slate-700 hover:border-slate-500",
    );

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl border-slate-700 shadow-sm bg-[#1e293b] text-slate-100">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base text-slate-100">
          <Printer className="h-5 w-5 text-indigo-600" /> {np ? "छाप्ने र निकाल्ने — Section IV कागजात प्याक" : "Print & Export — Section IV Document Pack"}
          </CardTitle>
          <p className="text-xs font-medium text-slate-300">
            {np
              ? "छाप्दा सफा A4 मात्र आउँछ: साइडबार, हेडर र ड्यासबोर्ड लुक्छ। मुख्य फारमहरू (Letter of Bid, ELI-1/2/3, PER, EQU, Method, BoQ, PoA, e-GP) सधैं छापिन्छन्। छापिने फारमहरू सधैं Official English मै हुन्छन् — नेपाली सहज मोडले छापाइलाई असर गर्दैन।"
              : "Clean A4 output only: sidebar, header and dashboard chrome are hidden in print. Core forms (Letter of Bid, ELI-1/2/3, PER, EQU, Method, BoQ, PoA, e-GP) always print."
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
                : (np ? "सही/छाप लुकाइन्छ — छापिसकेपछि हातले सही गर्नुहोस्।" : "Signature/stamp suppressed — sign by hand after printing.")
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
                ? `${bundleHint} · पूर्ण EQC ले LIT-1, FIN-1..5 र EXP-1/2 छाप्ने प्याक र Excel मा थप्छ।`
                : `${bundleHint} · Full EQC adds LIT-1, FIN-1..5 and EXP-1/2 to the print bundle and Excel workbook.`
          </p>
          </div>

          {/* QR verification toggle */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5">
              <QrCode className="h-3.5 w-3.5 text-indigo-600" /> {np ? "QR प्रमाणीकरण (Verification QR)" : "QR Verification"}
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
                ? `खुला हुँदा हरेक छापिएको Section IV फारममा 72px QR कोड र प्रमाणीकरण कोड छापिन्छ — मूल्याङ्कन अधिकारीले मोबाइलले स्क्यान गरेर प्रामाणिकता जाँच्न सक्छन्।${verificationCode ? ` कोड: ${verificationCode}` : ""}`
                : `When on, every printed Section IV form carries a 72px QR code + verification code — an evaluating officer can scan it on mobile to confirm authenticity.${verificationCode ? ` Code: ${verificationCode}` : ""}`
          </p>
          </div>

          {/* Readiness summary */}
          <div className="grid sm:grid-cols-3 gap-3">
            <div className={cn("rounded-2xl border p-3.5", eqcAllPass ? "border-emerald-700/70 bg-emerald-950/50" : "border-red-200 bg-red-50")}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 flex items-center gap-1.5">
                {eqcAllPass ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <XCircle className="h-3.5 w-3.5 text-red-600" />}
                {np ? "योग्यता जाँच (Section III EQC)" : "Section III EQC"}
              </p>
              <p className={cn("mt-1 text-sm font-extrabold", eqcAllPass ? "text-emerald-300" : "text-red-300")}>
                              {eqcAllPass ? (np ? "सबै पुग्यो ✓" : "ALL PASS") : (np ? "अपुग छ — जाँच्नुहोस्" : "CHECK GAPS")}
                        </p>
                          </div>
                          <div className={cn("rounded-2xl border p-3.5", egpRisk ? "border-red-700/70 bg-red-950/50" : "border-emerald-700/70 bg-emerald-950/50")}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" /> {np ? "e-GP जाँच सूची" : "e-GP Checklist"}
              </p>
              <p className={cn("mt-1 text-sm font-extrabold", egpRisk ? "text-red-300" : "text-emerald-300")}>
                {np ? `${egpScore}% तयार (${egpReady}/${egpTotal})` : `${egpScore}% ready (${egpReady}/${egpTotal})`}
          </p>
            </div>
            <div className={cn("rounded-2xl border p-3.5", hasSignature && hasStamp ? "border-emerald-700/70 bg-emerald-950/50" : "border-amber-700/70 bg-amber-950/50")}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-amber-600" /> {np ? "सही र छाप" : "Signature & Stamp"}
              </p>
              <p className={cn("mt-1 text-sm font-extrabold", hasSignature && hasStamp ? "text-emerald-300" : "text-amber-300")}>
                {hasSignature && hasStamp
                  ? (np ? "दुवै भल्टमा छ" : "Both on file")
                  : np
                    ? `${hasSignature ? "सही ✓" : "सही ✗"} · ${hasStamp ? "छाप ✓" : "छाप ✗"}`
                    : `${hasSignature ? "Signature ✓" : "Signature ✗"} · ${hasStamp ? "Stamp ✓" : "Stamp ✗"}`
          </p>
            </div>
          </div>

          {isLocked && (
            <div className="rounded-2xl border border-red-700/70 bg-red-950/50 px-4 py-3 text-sm font-bold text-red-300 flex items-center gap-2">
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
                isLocked ? "bg-red-600 text-white hover:bg-red-700" : "bg-[#0B1F3A] text-white hover:bg-[#12305c]",
            )}>
              {isPrinting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : isLocked ? <AlertTriangle className="h-4 w-4 mr-2" /> : <Printer className="h-4 w-4 mr-2" />}
              {isLocked ? (np ? "छाप्न बन्द छ — नवीकरण गर्नुहोस्" : "Print Locked — Renew") : (np ? "छाप्नुहोस् / PDF सेभ गर्नुहोस्" : "Print / Save PDF")}
            </Button>
            <Button
              onClick={onExport}
              disabled={isExporting}
              className={cn(
                "flex-1 rounded-full h-11 font-bold text-sm",
                isLocked ? "bg-red-600 text-white hover:bg-red-700" : "bg-emerald-600 text-white hover:bg-emerald-700",
            )}>
              {isExporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : isLocked ? <AlertTriangle className="h-4 w-4 mr-2" /> : <Download className="h-4 w-4 mr-2" />}
              {isLocked ? (np ? "निकास बन्द छ — नवीकरण गर्नुहोस्" : "Export Locked — Renew") : (np ? "Excel निकाल्नुहोस्" : "Export .xlsx")}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
                          type="button"
                          onClick={onOpenChecklist}
                          className="inline-flex items-center gap-1.5 rounded-full border border-indigo-700/70 bg-indigo-950/50 text-indigo-300 px-3 py-1.5 text-[11px] font-bold hover:bg-indigo-900/50 transition-colors"
                        >
              <ClipboardCheck className="h-3.5 w-3.5" /> {np ? "पेस गर्नुअघिको पूर्ण जाँच सूची खोल्नुहोस्" : "Open Full Pre-Submission Checklist"}
            </button>
            <Badge variant="outline" className="rounded-full text-[11px] font-bold border-slate-700 bg-slate-900/60 text-slate-300">
              {np ? `EQC: ${eqcAllPass ? "सबै पुग्यो" : "अपUGछ"}` : `EQC: ${eqcAllPass ? "ALL PASS" : "CHECK GAPS"}`
            </Badge>
            <Badge variant="outline" className="rounded-full text-[11px] font-bold border-slate-700 bg-slate-900/60 text-slate-300">
              {`e-GP: ${egpScore}%`}
            </Badge>
            <Badge variant="outline" className="rounded-full text-[11px] font-bold border-slate-700 bg-slate-900/60 text-slate-300">
              {includeFullEqc ? (np ? "प्याक: पूर्ण EQC" : "Bundle: Full EQC") : (np ? "प्याक: मुख्य फारमहरू" : "Bundle: Core Forms")
            </Badge>
            <Badge variant="outline" className={cn("rounded-full text-[11px] font-bold border-slate-200", showVerifyQr ? "bg-emerald-50 text-emerald-700" : "bg-slate-50 text-slate-600")}>
              {showVerifyQr ? (np ? "QR प्रमाणीकरण: खुला" : "QR Verify: ON") : (np ? "QR प्रमाणीकरण: बन्द" : "QR Verify: OFF")}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}