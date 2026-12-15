import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmt } from "./types";
import { useUiLang } from "./i18n";

/**
 * तपाईंको ठेक्काको निचोड — plain-Nepali verdict banner.
 * Screen-only UI: never printed (printForms.tsx stays Official English).
 * Shown at the top of the Active Tender Workspace and the Dashboard.
 */
export interface VerdictData {
  /** true = fully qualified on its own; false = shortfall (JV needed). */
  qualified: boolean;
  /** Shortfall labels (English PPMO names) for the JV hint line. */
  shortfallLabels: string[];
  bidSecurityAmount: number;
  bidSecurityValidityDays: number;
  performanceSecurityAmount: number;
  belowPct: number;
}

export function VerdictBanner({ data }: { data: VerdictData }) {
  const lang = useUiLang();
  const np = lang === "np";
  const { qualified, shortfallLabels, bidSecurityAmount, bidSecurityValidityDays, performanceSecurityAmount, belowPct } = data;

  const verdictLine = qualified
    ? "✅ बधाई छ! तपाईंको फर्म यो ठेक्कामा एक्लै भाग लिन योग्य छ।"
    : "⚠️ योग्यता अपुग छ: कम्तीमा २५% सेयर भएको JV पार्टनर थप्नुहोस् (तल JV Solver हेर्नुहोस्) ।";

  const lowBidWarning =
    belowPct >= 30
      ? `घटी कबोल चेतावनी: तपाईंको बोलपत्र अनुमानित लागतभन्दा ${belowPct.toFixed(1)}% कम छ — ३०% वा सोभन्दा बढी कम भएमा बोलपत्र स्वतः अयोग्य (Disqualified) हुन्छ।`
      : belowPct > 15
        ? `घटी कबोल चेतावनी: तपाईंको बोलपत्र अनुमानित लागतभन्दा ${belowPct.toFixed(1)}% कम छ — १५% भन्दा बढी कम भएमा थप कार्यसम्पादन जमानत (Additional Performance Security) लाग्छ।`
        : null;

  return (
    <section
      aria-label={np ? "तपाईंको ठेक्काको निचोड" : "Your tender verdict"}
      className={cn(
        "print:hidden rounded-2xl border-2 px-4 py-3.5 shadow-sm space-y-2.5",
        qualified ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-amber-50",
      )}
    >
      <p className={cn("flex items-start gap-2 text-[15px] font-extrabold leading-snug", qualified ? "text-emerald-900" : "text-amber-900")}>
        {qualified ? <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600" /> : <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-amber-600" />}
        <span>{np ? verdictLine : qualified ? "✅ Congratulations! Your firm is eligible to bid for this tender on its own." : "⚠️ Not yet qualified: add a JV partner with at least 25% share (see the JV Solver below)."}</span>
      </p>

      {!qualified && shortfallLabels.length > 0 && (
        <p className="text-xs font-semibold text-amber-900">
          {np ? `अपुग भएका मापदण्ड: ${shortfallLabels.join(" · ")}` : `Shortfall criteria: ${shortfallLabels.join(" · ")}`}
        </p>
      )}

      <div className="grid sm:grid-cols-2 gap-2 text-[13px] font-semibold">
        <p className="rounded-xl bg-white/80 border border-slate-200 px-3 py-2 text-slate-800">
          {np ? (
            <>
              <span className="font-extrabold text-slate-900">बोलपत्र जमानत (Bid Security):</span>
              {` NRs. ${fmt(bidSecurityAmount)} — ${bidSecurityValidityDays > 0 ? `${bidSecurityValidityDays} दिन म्याद भएको बैंक ग्यारेन्टी चाहिन्छ` : "म्याद दिनहरू भर्नुहोस्"}`}
            </>
          ) : (
            <>
              <span className="font-extrabold text-slate-900">Bid Security:</span>
              {` NRs. ${fmt(bidSecurityAmount)} — bank guarantee valid for ${bidSecurityValidityDays} days required`}
            </>
          )}
        </p>
        <p className="rounded-xl bg-white/80 border border-slate-200 px-3 py-2 text-slate-800">
          {np ? (
            <>
              <span className="font-extrabold text-slate-900">कार्यसम्पादन जमानत (Performance Security):</span>
              {` NRs. ${fmt(performanceSecurityAmount)}`}
            </>
          ) : (
            <>
              <span className="font-extrabold text-slate-900">Performance Security:</span>
              {` NRs. ${fmt(performanceSecurityAmount)}`}
            </>
          )}
        </p>
      </div>

      {lowBidWarning && (
        <p className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-[13px] font-bold text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{np ? lowBidWarning : belowPct >= 30 ? `Low-bid warning: your bid is ${belowPct.toFixed(1)}% below the estimate — at 30% or more below, the bid is automatically disqualified.` : `Low-bid warning: your bid is ${belowPct.toFixed(1)}% below the estimate — more than 15% below attracts additional performance security.`}</span>
        </p>
      )}

      <p className="flex items-start gap-2 text-xs font-bold text-red-800">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          {np
            ? "सावधान: Technical Bid भित्र दररेट (BoQ) वा पैसा खुलेको कागज झुक्किएर पनि अपलोड नगर्नुहोला, नत्र बोलपत्र स्वतः रद्ध (Non-Responsive) हुनेछ।"
            : "Caution: never upload rate/BoQ or price-revealing documents inside the Technical Bid — the bid will be declared Non-Responsive."}
        </span>
      </p>
    </section>
  );
}
