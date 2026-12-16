import { useEffect, useState } from "react";
import {
  AlertTriangle, ArrowRight, BadgeCheck, Building2, CalendarClock,
  FileCheck2, Landmark, ShieldAlert, ShieldCheck, Wallet, Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { fmt } from "./types";
import {
  resolveVerification, type VerificationVerdict,
} from "./verify";
import { QrCodeSvg } from "./QrCodeSvg";

/**
 * Public QR verification lookup view — shown BEFORE login whenever the URL
 * carries ?verify=... so an evaluating officer, bank or client scanning the
 * QR on a phone immediately sees an official Document Verification
 * Certificate Card. No account required.
 *
 * Calls supabase.rpc('get_verified_document', { p_code }) which is
 * SECURITY DEFINER and publicly accessible (no login required). Falls back
 * to the client-side payload verification when the RPC is unavailable.
 */
export function VerifyView({ code, data }: { code: string; data: string | null }) {
  const [verdict, setVerdict] = useState<VerificationVerdict | null>(null);
  const [officialRecord, setOfficialRecord] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [snapshotHtml, setSnapshotHtml] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchOfficialRecord() {
      try {
        // Call the public SECURITY DEFINER RPC — no auth required.
        const { data: rpcData, error } = await supabase.rpc(
          "get_verified_document",
          { p_code: code },
        );
        if (!error && rpcData) {
          setOfficialRecord(rpcData);
          // Build a printable HTML snapshot from the registered document.
          const html = buildSnapshotHtml(rpcData, verdict?.code || code);
          if (!cancelled) setSnapshotHtml(html);
        }
      } catch {
        /* RPC unavailable — fall back to client-side verification only */
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    // Always run client-side resolution too (payload integrity check).
    resolveVerification(code, data).then((v) => {
      if (!cancelled) setVerdict(v);
    });

    fetchOfficialRecord();
    return () => { cancelled = true; };
  }, [code, data]);

  const goPortal = () => {
    const url = new URL("/thekka-sathi", window.location.origin);
    window.location.href = url.href;
  };

  const openPdf = () => {
    if (!snapshotHtml) return;
    const win = window.open("", "_blank", "width=800,height=1100");
    if (!win) return;
    win.document.write(snapshotHtml);
    win.document.close();
    // Auto-print then close after print dialog
    win.onload = () => {
      win.print();
    };
  };

  const verified = verdict?.status === "verified";
  const payload = verdict?.payload ?? null;
  const official = officialRecord ?? null;
  const quotedNum = payload ? Number(payload.q) || 0 : 0;
  const officialQuoted = official?.quoted_amount ? Number(official.quoted_amount) : quotedNum;
  const officialTimestamp = official?.created_at ?? payload?.t ?? null;

  const getString = (val: unknown): string => (typeof val === "string" ? val : String(val ?? "—"));

  const displayRows: Array<{ icon: typeof Building2; label: string; value: string }> = [
    {
      icon: Building2,
      label: "Firm Name (फर्म)",
      value: getString(official?.firm_name_en ?? payload?.f),
    },
    {
      icon: Landmark,
      label: "Contract ID (करार नं.)",
      value: getString(official?.contract_id ?? payload?.c),
    },
    {
      icon: Building2,
      label: "Procuring Entity (नियोक्ता)",
      value: getString(official?.procuring_entity ?? payload?.e),
    },
    {
      icon: CalendarClock,
      label: "Project Name (परियोजना नाम)",
      value: getString(official?.project_title),
    },
    {
      icon: Wallet,
      label: "Quoted Amount (बोलपत्र रकम)",
      value: officialQuoted > 0 ? `NRs. ${fmt(officialQuoted)}` : "—",
    },
    {
      icon: FileCheck2,
      label: "PAN / VAT (प्यान)",
      value: getString(official?.pan_vat ?? payload?.p),
    },
    {
      icon: Wallet,
      label: "Reg. No. (दर्ता नं.)",
      value: getString(official?.reg_no),
    },
    {
      icon: CalendarClock,
      label: "Registered Timestamp (दर्ता मिति)",
      value: officialTimestamp ? new Date(String(officialTimestamp)).toLocaleString("en-NP", {
        year: "numeric", month: "short", day: "numeric",
        hour: "2-digit", minute: "2-digit",
      }) : "—",
    },
  ];

  const isOfficial = !!official;

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-2xl">
        {/* Header */}
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1F3A] shadow-md">
            <ShieldCheck className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">ठेक्का साथी Pro</h1>
          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-slate-400">
            Verified Bid Document Portal · प्रमाणित बोलपत्र कागजात पोर्टल
          </p>
        </div>

        <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-lg">
          {/* Status banner */}
          <div
            className={cn(
              "px-5 py-4 text-center",
              loading ? "bg-slate-100" : "",
              isOfficial && "bg-emerald-600",
              !isOfficial && verdict && verified && "bg-emerald-500",
              !isOfficial && verdict && !verified && "bg-red-600",
            )}
          >
            {loading ? (
              <p className="text-sm font-bold text-slate-600">
                Fetching official record… आधिकारिक रेकर्ड खोज्दैछ…
              </p>
            ) : isOfficial ? (
              <p className="flex items-center justify-center gap-2 text-base font-extrabold text-white sm:text-lg">
                <BadgeCheck className="h-6 w-6 shrink-0" />
                🟢 VERIFIED OFFICIAL RECORD (प्रमाणित आधिकारिक रेकर्ड)
              </p>
            ) : verified ? (
              <p className="flex items-center justify-center gap-2 text-base font-extrabold text-white sm:text-lg">
                <BadgeCheck className="h-6 w-6 shrink-0" />
                ✅ VERIFIED DOCUMENT (प्रमाणित कागजात)
              </p>
            ) : (
              <p className="flex items-center justify-center gap-2 text-base font-extrabold text-white sm:text-lg">
                <ShieldAlert className="h-6 w-6 shrink-0" />
                ⚠️ UNVERIFIED / INVALID CODE
              </p>
            )}
            {verdict && (
              <p className={cn("mt-1 text-[11px] font-semibold", verified ? "text-emerald-100" : "text-red-100")}>
                {verdict.reason}
              </p>
            )}
          </div>

          <CardHeader className="pb-2 pt-5">
            <CardTitle className="text-center text-sm font-bold text-slate-700">
              {isOfficial ? "Official Verified Record" : "Document Verification Certificate Card"}
            </CardTitle>
            <p className="text-center font-mono text-[11px] font-bold tracking-wide text-slate-500">
              {`Code: ${verdict?.code || code || "—"}`}
            </p>
          </CardHeader>

          <CardContent className="space-y-4 px-5 pb-6">
            {isOfficial || (verdict && verified && payload) ? (
              <>
                <div className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                  <QrCodeSvg
                    value={`${window.location.origin}/thekka-sathi?verify=${verdict?.code || code}`}
                    size={72}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Verification Code
                    </p>
                    <p className="break-all font-mono text-xs font-extrabold text-slate-900">
                      {verdict?.code || code}
                    </p>
                    <p className="text-[11px] font-medium leading-snug text-slate-500">
                      {`Scan QR or visit sudiphayu.com.np/thekka-sathi?verify=${verdict?.code || code}`}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {isOfficial && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          ✓ Registered in public.verified_documents
                        </span>
                      )}
                      {verdict?.registered && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          ✓ Local Registry Match
                        </span>
                      )}
                      {verdict?.remoteMatch && (
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                          ✓ contractor_tenders Match
                        </span>
                      )}
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        Tamper-Evident Payload ✓
                      </span>
                    </div>
                  </div>
                </div>

                <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                  {displayRows.map((r) => {
                    const Icon = r.icon;
                    return (
                      <div key={r.label} className="flex items-center gap-3 px-4 py-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            {r.label}
                          </dt>
                          <dd className="truncate text-sm font-bold text-slate-900">
                            {r.value}
                          </dd>
                        </div>
                      </div>
                    );
                  })}
                </dl>

                {/* Open & Download Official PDF Button */}
                <div className="pt-1">
                  <Button
                    onClick={openPdf}
                    disabled={!snapshotHtml}
                    className="h-12 w-full rounded-full bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <Printer className="h-4 w-4" />
                    {snapshotHtml ? "Open & Download Official PDF" : "Preparing PDF…"}
                  </Button>
                  <p className="text-center text-[10px] font-medium text-slate-400 mt-2">
                    {snapshotHtml
                      ? "Opens the registered A4 document snapshot — use browser Print / Save as PDF"
                      : "Snapshot being prepared from the official record…"}
                  </p>
                </div>

                {payload && !isOfficial && (
                  <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[11px] font-medium leading-snug text-amber-800">
                    यो प्रमाणीकरणले छापिएको कागजातको विवरण (फर्म, PAN/VAT, करार नं., नियोक्ता, बोलपत्र रकम, EQC स्थिति) ठेक्का साथी Pro ले जारी गरेको मूल विवरणसँग मेल खान्छ भन्ने मात्र पुष्टि गर्छ। कुनै पनि विवरण परिवर्तन भएमा यो प्रमाणीकरण असफल हुन्छ।
                  </p>
                )}
              </>
            ) : verdict && !verified ? (
              <div className="space-y-3">
                <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                  <div>
                    <p className="text-sm font-extrabold text-red-800">यो कोड प्रमाणित भएन।</p>
                    <p className="mt-1 text-xs font-medium leading-snug text-red-700">
                      {verdict.reason} कृपया मूल कागजातसँग मिलाउनुहोस् — रकम, फर्म नाम वा करार नं. परिवर्तन भएको हुन सक्छ। शंका लागेमा ठेक्का साथी Pro टोलीलाई सम्पर्क गर्नुहोस्।
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2 py-4">
                <div className="h-4 animate-pulse rounded-full bg-slate-200" />
                <div className="h-4 animate-pulse rounded-full bg-slate-200" />
                <div className="h-4 w-2/3 animate-pulse rounded-full bg-slate-200" />
              </div>
            )}

            <Button
              onClick={goPortal}
              className="h-12 w-full rounded-full bg-[#0B1F3A] text-sm font-bold text-white hover:bg-[#12305c] mt-3"
            >
              Go to ठेक्का साथी Pro Portal
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <p className="text-center text-[10px] font-medium text-slate-400">
              ठेक्का साथी Pro · sudiphayu.com.np/thekka-sathi · QR प्रमाणीकरण प्रणाली
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/**
 * Build a clean, printable A4 HTML snapshot from the registered verified_documents
 * record. Includes the firm/contract metadata and a snapshot_json payload summary.
 */
function buildSnapshotHtml(rec: Record<string, unknown>, code: string): string {
  const snapshot = (rec.snapshot_json as Record<string, unknown> | null) || {};
  const fmtMoney = (v: unknown): string => {
    const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v.replace(/,/g, "")) || 0 : 0;
    return n.toLocaleString("en-NP", { maximumFractionDigits: 2 });
  };
  const esc = (s: unknown): String =>
    String(s ?? "—").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const rows: string[] = [];
  if (snapshot.firmNameEn || snapshot.firmNameNp) {
    rows.push(`<tr><td><strong>Firm Name</strong></td><td>${esc(snapshot.firmNameEn)}${snapshot.firmNameNp ? ` (${esc(snapshot.firmNameNp)})` : ""}</td></tr>`);
  }
  if (snapshot.contractId) rows.push(`<tr><td><strong>Contract ID</strong></td><td>${esc(snapshot.contractId)}</td></tr>`);
  if (snapshot.projectName) rows.push(`<tr><td><strong>Project Name</strong></td><td>${esc(snapshot.projectName)}</td></tr>`);
  if (snapshot.employerName) rows.push(`<tr><td><strong>Procuring Entity</strong></td><td>${esc(snapshot.employerName)}</td></tr>`);
  if (snapshot.panVat) rows.push(`<tr><td><strong>PAN / VAT</strong></td><td>${esc(snapshot.panVat)}</td></tr>`);
  if (snapshot.regNo) rows.push(`<tr><td><strong>Registration No.</strong></td><td>${esc(snapshot.regNo)}</td></tr>`);
  if (snapshot.proprietor) rows.push(`<tr><td><strong>Proprietor</strong></td><td>${esc(snapshot.proprietor)}${snapshot.designation ? `, ${esc(snapshot.designation)}` : ""}</td></tr>`);
  if (snapshot.quoted !== undefined && snapshot.quoted !== null) {
    rows.push(`<tr><td><strong>Quoted Amount (NRs.)</strong></td><td>${fmtMoney(snapshot.quoted)}</td></tr>`);
  }
  if (snapshot.estimate !== undefined && snapshot.estimate !== null) {
    rows.push(`<tr><td><strong>Estimated Cost (NRs.)</strong></td><td>${fmtMoney(snapshot.estimate)}</td></tr>`);
  }
  if (snapshot.bidValidity) rows.push(`<tr><td><strong>Bid Validity</strong></td><td>${esc(snapshot.bidValidity)} days</td></tr>`);
  if (snapshot.printMode) rows.push(`<tr><td><strong>Print Mode</strong></td><td>${esc(snapshot.printMode)}</td></tr>`);
  if (snapshot.letterheadMode) rows.push(`<tr><td><strong>Document Mode</strong></td><td>${esc(snapshot.letterheadMode)}</td></tr>`);

  const bodyRows = rows.length ? `<table style="width:100%;border-collapse:collapse;font-size:10pt;margin-top:4mm;">${rows.map(r => r).join("")}</table>` : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Verified Document — ${esc(rec.verify_code || rec.contract_id)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&amp;display=swap" rel="stylesheet" />
<style>
  @page { size: A4 portrait; margin: 12mm 14mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body { font-family: 'Inter', sans-serif; color: #000; font-size: 10pt; line-height: 1.4; }
  .header { border-bottom: 2px solid #0B1F3A; padding-bottom: 3mm; margin-bottom: 5mm; text-align: center; }
  .firm-name { font-size: 15pt; font-weight: bold; letter-spacing: normal; }
  .firm-name-np { font-size: 12pt; font-weight: bold; color: #444; letter-spacing: normal; }
  .badge { display: inline-block; background: #047857; color: #fff; font-size: 8pt; font-weight: bold; padding: 1mm 3mm; border-radius: 2mm; margin-bottom: 3mm; }
  .meta-table { width: 100%; border-collapse: collapse; margin-top: 3mm; font-size: 9pt; }
  .meta-table td { border: 1px solid #000; padding: 1.2mm 1.5mm; text-align: left; vertical-align: top; }
  .meta-table td:first-child { width: 40%; background: #f0f0f0; font-weight: bold; }
  .section-title { font-size: 11pt; font-weight: bold; margin: 4mm 0 1.5mm 0; color: #0B1F3A; }
  .snapshot-note { font-size: 8pt; color: #6b7280; margin-top: 5mm; border-top: 1px solid #0B1F3A; padding-top: 2mm; }
  .page-break { page-break-before: always; }
</style>
</head>
<body>
  <div class="header">
    <div class="badge">VERIFIED OFFICIAL RECORD — ठेक्का साथी Pro</div>
    <div class="firm-name">${esc(rec.firm_name_en || snapshot.firmNameEn)}</div>
    ${rec.firm_name_np || snapshot.firmNameNp ? `<div class="firm-name-np">${esc(rec.firm_name_np || snapshot.firmNameNp)}</div>` : ""}
    <div style="font-size:8.5pt;color:#666;">Contract ID: ${esc(rec.contract_id || snapshot.contractId)} · Verification Code: ${esc(rec.verify_code || code)}</div>
  </div>

  <div class="section-title">Document Details</div>
  ${bodyRows}

  <div class="section-title">Registered Document Snapshot</div>
  <div style="border:1px solid #0B1F3A;border-radius:2mm;padding:3mm;background:#fafafa;font-size:8.5pt;">
    <pre style="white-space:pre-wrap;font-family:'Courier New',monospace;margin:0;">${esc(JSON.stringify(snapshot, null, 2))}</pre>
  </div>

  <div class="snapshot-note">
    This document is an official verified record registered in public.verified_documents
    under verification code ${esc(rec.verify_code || code)}. Generated at
    ${new Date().toLocaleString()}. Scan the QR code or visit
    sudiphayu.com.np/thekka-sathi?verify=${esc(rec.verify_code || code)}
    to verify authenticity.
  </div>
</body>
</html>`;
}