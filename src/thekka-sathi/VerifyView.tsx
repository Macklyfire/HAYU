import { useEffect, useState } from "react";
import {
  AlertTriangle, ArrowRight, BadgeCheck, Building2, CalendarClock,
  FileCheck2, Landmark, ShieldAlert, ShieldCheck, Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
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
 */
export function VerifyView({ code, data }: { code: string; data: string | null }) {
  const [verdict, setVerdict] = useState<VerificationVerdict | null>(null);

  useEffect(() => {
    let cancelled = false;
    resolveVerification(code, data).then((v) => { if (!cancelled) setVerdict(v); });
    return () => { cancelled = true; };
  }, [code, data]);

  const goPortal = () => {
    const url = new URL("/thekka-sathi", window.location.origin);
    window.location.href = url.href;
  };

  const verified = verdict?.status === "verified";
  const payload = verdict?.payload ?? null;
  const quotedNum = payload ? Number(payload.q) || 0 : 0;

  const rows: Array<{ icon: typeof Building2; label: string; value: string }> = payload
    ? [
        { icon: Building2, label: "Firm Name (फर्म)", value: payload.f || "—" },
        { icon: FileCheck2, label: "PAN / VAT (प्यान)", value: payload.p || "—" },
        { icon: Landmark, label: "Contract ID (करार नं.)", value: payload.c || "—" },
        { icon: Building2, label: "Employer (नियोक्ता)", value: payload.e || "—" },
        { icon: Wallet, label: "Quoted Bid Amount (बोलपत्र रकम)", value: quotedNum > 0 ? `NRs. ${fmt(quotedNum)}` : "—" },
        {
          icon: ShieldCheck,
          label: "EQC Qualification (योग्यता)",
          value: payload.s === "PASS" ? "PASS — Qualified (उत्तीर्ण)" : "FAIL — Not Qualified (अनुत्तीर्ण)",
        },
        { icon: CalendarClock, label: "Generated (मिति)", value: formatTimestamp(payload.t) },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-xl">
        {/* Header */}
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1F3A] shadow-md">
            <ShieldCheck className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">ठेक्का साथी Pro</h1>
          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-slate-400">
            Document Verification · कागजात प्रमाणीकरण
          </p>
        </div>

        <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-lg">
          {/* Status banner */}
          <div
            className={cn(
              "px-5 py-4 text-center",
              !verdict && "bg-slate-100",
              verdict && verified && "bg-emerald-600",
              verdict && !verified && "bg-red-600",
            )}
          >
            {!verdict ? (
              <p className="text-sm font-bold text-slate-600">Verifying document… प्रमाणीकरण हुँदैछ…</p>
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
              Document Verification Certificate Card
            </CardTitle>
            <p className="text-center font-mono text-[11px] font-bold tracking-wide text-slate-500">
              {`Code: ${verdict?.code || code || "—"}`}
            </p>
          </CardHeader>

          <CardContent className="space-y-4 px-5 pb-6">
            {verdict && verified && payload ? (
              <>
                <div className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                  <QrCodeSvg value={buildVerifyUrl(verdict.code, payload)} size={72} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Verification Code</p>
                    <p className="break-all font-mono text-xs font-extrabold text-slate-900">{verdict.code}</p>
                    <p className="text-[11px] font-medium leading-snug text-slate-500">
                      {`Scan QR or visit sudiphayu.com.np/thekka-sathi?verify=${verdict.code}`}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {verdict.registered && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          ✓ Local Registry Match
                        </span>
                      )}
                      {verdict.remoteMatch && (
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
                  {rows.map((r) => {
                    const Icon = r.icon;
                    const isEqc = r.label.startsWith("EQC");
                    return (
                      <div key={r.label} className="flex items-center gap-3 px-4 py-3">
                        <span className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                          isEqc
                            ? (payload.s === "PASS" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700")
                            : "bg-indigo-50 text-indigo-600",
                        )}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{r.label}</dt>
                          <dd className={cn(
                            "truncate text-sm font-bold",
                            isEqc ? (payload.s === "PASS" ? "text-emerald-700" : "text-red-700") : "text-slate-900",
                          )}>
                            {r.value}
                          </dd>
                        </div>
                      </div>
                    );
                  })}
                </dl>

                <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[11px] font-medium leading-snug text-amber-800">
                  यो प्रमाणीकरणले छापिएको कागजातको विवरण (फर्म, PAN/VAT, करार नं., नियोक्ता, बोलपत्र रकम, EQC स्थिति) ठेक्का साथी Pro ले जारी गरेको मूल विवरणसँग मेल खान्छ भन्ने मात्र पुष्टि गर्छ। कुनै पनि विवरण परिवर्तन भएमा यो प्रमाणीकरण असफल हुन्छ।
                </p>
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
                {payload && (
                  <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                    {rows.map((r) => {
                      const Icon = r.icon;
                      return (
                        <div key={r.label} className="flex items-center gap-3 px-4 py-3 opacity-70">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{r.label}</dt>
                            <dd className="truncate text-sm font-bold text-slate-700">{r.value}</dd>
                          </div>
                        </div>
                      );
                    })}
                  </dl>
                )}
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
              className="h-12 w-full rounded-full bg-[#0B1F3A] text-sm font-bold text-white hover:bg-[#12305c]"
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

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-NP", {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }) + ` (${iso})`;
  } catch {
    return iso;
  }
}

function buildVerifyUrl(code: string, payload: { h: string }): string {
  // Rebuild a scannable URL from the current origin + code. The data param
  // is preserved by the caller via window.location when available.
  try {
    const params = new URLSearchParams(window.location.search);
    const data = params.get("data");
    const base = `${window.location.origin}/thekka-sathi?verify=${encodeURIComponent(code)}`;
    return data ? `${base}&data=${data}` : base;
  } catch {
    return `/thekka-sathi?verify=${encodeURIComponent(code)}`;
  }
}
