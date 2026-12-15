import {
  AlertTriangle, CheckCircle2, ClipboardCheck, Download, FileText, Loader2, Printer,
  ShieldCheck, XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { PrintMode } from "./state";

interface Props {
  printMode: PrintMode;
  onPrintModeChange: (mode: PrintMode) => void;
  letterheadMode: "letterhead" | "blank";
  onLetterheadModeChange: (mode: "letterhead" | "blank") => void;
  includeFullEqc: boolean;
  onIncludeFullEqcChange: (v: boolean) => void;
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
  includeFullEqc, onIncludeFullEqcChange, isTierA, isTierB, isTierC,
  isLocked, isPrinting, isExporting, onPrint, onExport,
  egpScore, egpReady, egpTotal, egpRisk, eqcAllPass, hasSignature, hasStamp, onOpenChecklist,
}: Props) {
  const bundleHint = isTierC
    ? "NCB 1S2E: full EQC on by default"
    : isTierA
      ? "Sealed Quotation: core only by default"
      : "NCB 1S1E: core only by default";

  const segBtn = (active: boolean) =>
    cn(
      "flex-1 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors",
      active ? "bg-[#0B1F3A] text-white border-[#0B1F3A]" : "bg-white text-slate-600 border-slate-200 hover:border-slate-400",
    );

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base text-slate-900">
            <Printer className="h-5 w-5 text-indigo-600" /> Print &amp; Export — Section IV Document Pack
          </CardTitle>
          <p className="text-xs font-medium text-slate-500">
            Clean A4 output only: sidebar, header and dashboard chrome are hidden in print. Core forms (Letter of Bid, ELI-1/2/3, PER, EQU, Method, BoQ, PoA, e-GP) always print.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Print mode */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Print Mode</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={() => onPrintModeChange("with-sign-stamp")} className={segBtn(printMode === "with-sign-stamp")}>
                With Letterhead &amp; Stamp
              </button>
              <button type="button" onClick={() => onPrintModeChange("without-sign-stamp")} className={segBtn(printMode === "without-sign-stamp")}>
                Plain (No Sign &amp; Stamp)
              </button>
            </div>
            <p className="text-[11px] font-medium text-slate-400">
              {printMode === "with-sign-stamp"
                ? "Signature and company stamp images print on every form."
                : "Signature/stamp suppressed — sign by hand after printing."}
            </p>
          </div>

          {/* Letterhead mode */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Document Mode</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={() => onLetterheadModeChange("letterhead")} className={segBtn(letterheadMode === "letterhead")}>
                With Contractor Letterhead
              </button>
              <button type="button" onClick={() => onLetterheadModeChange("blank")} className={segBtn(letterheadMode === "blank")}>
                Blank Pad
              </button>
            </div>
          </div>

          {/* Print bundle */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Print Bundle</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={() => onIncludeFullEqcChange(true)} className={segBtn(includeFullEqc)}>
                Include Full EQC Forms
              </button>
              <button type="button" onClick={() => onIncludeFullEqcChange(false)} className={segBtn(!includeFullEqc)}>
                Core Forms Only
              </button>
            </div>
            <p className="text-[11px] font-medium text-slate-400">
              {`${bundleHint} · Full EQC adds LIT-1, FIN-1..5 and EXP-1/2 to the print bundle and Excel workbook.`}
            </p>
          </div>

          {/* Readiness summary */}
          <div className="grid sm:grid-cols-3 gap-3">
            <div className={cn("rounded-2xl border p-3.5", eqcAllPass ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50")}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                {eqcAllPass ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <XCircle className="h-3.5 w-3.5 text-red-600" />}
                Section III EQC
              </p>
              <p className={cn("mt-1 text-sm font-extrabold", eqcAllPass ? "text-emerald-800" : "text-red-700")}>
                {eqcAllPass ? "ALL PASS" : "CHECK GAPS"}
              </p>
            </div>
            <div className={cn("rounded-2xl border p-3.5", egpRisk ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50")}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" /> e-GP Checklist
              </p>
              <p className={cn("mt-1 text-sm font-extrabold", egpRisk ? "text-red-700" : "text-emerald-800")}>
                {`${egpScore}% ready (${egpReady}/${egpTotal})`}
              </p>
            </div>
            <div className={cn("rounded-2xl border p-3.5", hasSignature && hasStamp ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50")}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-amber-600" /> Signature &amp; Stamp
              </p>
              <p className={cn("mt-1 text-sm font-extrabold", hasSignature && hasStamp ? "text-emerald-800" : "text-amber-800")}>
                {hasSignature && hasStamp ? "Both on file" : `${hasSignature ? "Signature ✓" : "Signature ✗"} · ${hasStamp ? "Stamp ✓" : "Stamp ✗"}`}
              </p>
            </div>
          </div>

          {isLocked && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Subscription locked — renew your Annual Pro Plan to unlock PDF printing and Excel export.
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
              )}
            >
              {isPrinting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : isLocked ? <AlertTriangle className="h-4 w-4 mr-2" /> : <Printer className="h-4 w-4 mr-2" />}
              {isLocked ? "Print Locked — Renew" : "Print / Save PDF"}
            </Button>
            <Button
              onClick={onExport}
              disabled={isExporting}
              className={cn(
                "flex-1 rounded-full h-11 font-bold text-sm",
                isLocked ? "bg-red-600 text-white hover:bg-red-700" : "bg-emerald-600 text-white hover:bg-emerald-700",
              )}
            >
              {isExporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : isLocked ? <AlertTriangle className="h-4 w-4 mr-2" /> : <Download className="h-4 w-4 mr-2" />}
              {isLocked ? "Export Locked — Renew" : "Export .xlsx"}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenChecklist}
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 transition-colors"
            >
              <ClipboardCheck className="h-3.5 w-3.5" /> Open Full Pre-Submission Checklist
            </button>
            <Badge variant="outline" className="rounded-full text-[11px] font-bold border-slate-200 bg-slate-50 text-slate-600">
              {`EQC: ${eqcAllPass ? "ALL PASS" : "CHECK GAPS"}`}
            </Badge>
            <Badge variant="outline" className="rounded-full text-[11px] font-bold border-slate-200 bg-slate-50 text-slate-600">
              {`e-GP: ${egpScore}%`}
            </Badge>
            <Badge variant="outline" className="rounded-full text-[11px] font-bold border-slate-200 bg-slate-50 text-slate-600">
              {includeFullEqc ? "Bundle: Full EQC" : "Bundle: Core Forms"}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
