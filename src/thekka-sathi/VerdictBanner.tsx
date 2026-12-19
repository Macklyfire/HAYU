import { AlertTriangle, CheckCircle2, ShieldAlert, Calculator } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmt } from "./types";
import { useUiLang } from "./i18n";

/** तपाईंको ठेक्काको निचोड — plain-Nepali verdict banner.
 * Screen-only UI: never printed (printForms.tsx stays Official English).
 * Shown at the top of the Active Tender Workspace and the Dashboard.
 * Dark-navy executive theme: #1e293b/90 cards with high-contrast
 * emerald/amber accents. Printable documents stay white (print CSS).
 *
 * PPMO SBD Revised Dec 2026 — NCB Works up to NRs. 20 Million
 * (Without Qualification Requirement): when `withoutQualification` is true,
 * FIN-1 / AACT (FIN-2) / Cash Flow (FIN-3) / Bid Capacity (FIN-5) / EXP-1
 * warnings are suppressed — only statutory checks remain (ELI-3 < 5 running
 * contracts, valid registration, license renewal, PAN/VAT, tax clearance,
 * SSF no., 2%–3% Bid Security for 120 days).
 * When `estimateMissing` is true (estimate 0/empty), show a calm neutral
 * prompt instead of false shortfall alerts.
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
  /** PPMO Dec 2026: NCB Works <= 20M — Without Qualification Requirement. */
  withoutQualification?: boolean;
  /** Estimate is 0/empty — show a calm prompt, never false shortfalls. */
  estimateMissing?: boolean;
}

export function VerdictBanner({ data }: { data: VerdictData }) {
  const lang = useUiLang();
  const np = lang === "np";
  const {
    qualified, shortfallLabels, bidSecurityAmount, bidSecurityValidityDays,
    performanceSecurityAmount, belowPct, withoutQualification = false, estimateMissing = false,
  } = data;

  const verdictLine = qualified
    ? "✅ बधाई छ! तपाईंको फर्म यो ठेक्कामा एक्लै भाग लिन योग्य छ।"
    : withoutQualification
      ? "⚠️ केही अनिवार्य (statutory) कागजात/घोषणा पूरा भएको छैन — तल हेर्नुहोस्।"
      : "⚠️ योग्यता अपुग छ: कम्तीमा २५% सेयर भएको JV पार्टनर थप्नुहोस् (तल JV Solver हेर्नुहोस्) ।";

  const lowBidWarning =
    belowPct >= 30
      ? `घटी कबोल चेतावनी: तपाईंको बोलपत्र अनुमानित लागतभन्दा ${belowPct.toFixed(1)}% कम छ — ३०% वा सोभन्दा बढी कम भएमा बोलपत्र स्वतः अयोग्य (Disqualified) हुन्छ।`
      : belowPct > 15
        ? `घटी कबोल चेतावनी: तपाईंको बोलपत्र अनुमानित लागतभन्दा ${belowPct.toFixed(1)}% कम छ — १५% भन्दा बढी कम भएमा थप कार्यसम्पादन जमानत (Additional Performance Security) लाग्छ।`
        : null;

/* Estimate 0/empty → calm neutral prompt (never a red/amber shortfall). */
  if (estimateMissing) {
    return (
      <section
        aria-label={np ? "तपाईंको ठेक्काको निचोड" : "Your tender verdict"}
        className="print:hidden rounded-2xl border border-slate-700/80 bg-[#1e293b]/90 px-4 py-3.5 shadow-sm space-y-2.5"
      >
        <p className={cn("flex items-start gap-2 text-[15px] font-extrabold leading-snug", qualified ? "text-emerald-300" : "text-amber-300")}>
          <Calculator className="h-5 w-5 shrink-0 mt-0.5 text-sky-400" />
          <span>
            {np
              ? "हिसाब र कागजात तयार गर्न पहिले ठेक्काको लागत अनुमान रकम हाल्नुहोस्"
              : "To prepare the calculation and documents, first enter the tender's estimated cost."
            }
          </span>
        </p>
        <p className="text-[13px] font-semibold text-slate-300">
          {np
            ? "अनुमान रकम हालेपछि मात्र बोलपत्र जमानत (२%–३%), कार्यसम्पादन जमानत र योग्यता जाँच आफैं गणना हुन्छ।"
            : "Once the estimate is entered, Bid Security (2%–3%), Performance Security and qualification checks auto-calculate."
          }
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label={np ? "तपाईंको ठेक्काको निचोड" : "Your tender verdict"}
      className={cn(
        "print:hidden rounded-2xl border-2 px-4 py-3.5 shadow-sm space-y-2.5",
        qualified
          ? "border-emerald-500/60 bg-[#1e293b]/90"
          : "border-amber-500/60 bg-[#1e293b]/90",
      )}
    >
      <p className={cn("flex items-start gap-2 text-[15px] font-extrabold leading-snug", qualified ? "text-emerald-300" : "text-amber-300")}>
        {qualified ? <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-400" /> : <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-amber-400" />}
        <span>{np ? verdictLine : qualified ? "✅ Congratulations! Your firm is eligible to bid for this tender on its own." : withoutQualification ? "⚠️ Some mandatory (statutory) documents/declarations are incomplete — see below." : "⚠️ Not yet qualified: add a JV partner with at least 25% share (see the JV Solver below)."}</span>
      </p>

      {!qualified && shortfallLabels.length > 0 && (
        <p className="text-xs font-semibold text-amber-300">
          {np ? `अपुग भएका मापदण्ड: ${shortfallLabels.join(" · ")}` : `Shortfall criteria: ${shortfallLabels.join(" · ")}`}
        </p>
      )}

      {withoutQualification && (
        <p className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-[12.5px] font-semibold text-sky-200">
          {np
            ? "PPMO SBD (डिसेम्बर २०२६) — रु. २ करोडसम्मका NCB कार्य: योग्यता मापदण्ड (AACT / Cash Flow / Bid Capacity / EXP-1 / FIN-1) लागू हुँदैन। अनिवार्य: < 5 चलिरहेका ठेक्का (ELI-3), दर्ता प्रमाणपत्र, इजाजतपत्र नवीकरण, PAN/VAT, कर चुक्ता, SSF नं., र १२० दिन म्यादको २%–३% बोलपत्र जमानत। केवल यो प्रणाली बोलपत्र तयारीमा सहजीकरण गर्दछ; अन्तिम कानुनी सर्त (BDS/SBD) सम्बन्धित कार्यालयबाट लिनुपर्होला।"
            : "PPMO SBD (Dec 2026) — NCB Works up to NRs. 20M: qualification criteria (AACT / Cash Flow / Bid Capacity / EXP-1 / FIN-1) do NOT apply. Statutory only: < 5 running contracts (ELI-3), valid registration, license renewal, PAN/VAT, tax clearance, SSF no., and 2%–3% Bid Security valid 120 days. This system aids letter preparation; final legal requirements (BDS/SBD) must still be obtained from the relevant office."
          }
        </p>
      )}

      <div className="grid sm:grid-cols-2 gap-2 text-[13px] font-semibold">
        <p className="rounded-xl bg-[#0f172a]/70 border border-slate-700/80 px-3 py-2 text-slate-200">
          {np ? (
            <>
              <span className="font-extrabold text-slate-100">बोलपत्र जमानत (Bid Security):</span>
              {` NRs. ${fmt(bidSecurityAmount)} — ${bidSecurityValidityDays > 0 ? `${bidSecurityValidityDays} दिन म्याद भएको बैंक ग्यारेन्टी चाहिन्छ` : "म्याद दिनहरू भर्नुहोस्"}`}
            </>
          ) : (
            <>
              <span className="font-extrabold text-slate-100">Bid Security:</span>
              {` NRs. ${fmt(bidSecurityAmount)} — bank guarantee valid for ${bidSecurityValidityDays} days required`}
            </>
          )}
        </p>
        <p className="text-xs text-slate-400 mt-1">
          {np ? "सुरक्षापत्र: बैंक ग्यारेन्टी या पोस्टल ऑर्डर। रकम २%–३% होइनु Paryapt छ।" : "Bid Security: Bank guarantee or postal order. Amount should be 2%–3%."}
        </p>
        <p className="rounded-xl bg-[#0f172a]/70 border border-slate-700/80 px-3 py-2 text-slate-200">
          {np ? (
            <>
              <span className="font-extrabold text-slate-100">कार्यसम्पादन जमानत (Performance Security):</span>
              {` NRs. ${fmt(performanceSecurityAmount)}`}
            </>
          ) : (
            <>
              <span className="font-extrabold text-slate-100">Performance Security:</span>
              {` NRs. ${fmt(performanceSecurityAmount)}`}
            </>
          )}
        </p>
        <p className="text-xs text-slate-400 mt-1">
          {np ? "कार्यसम्पादन जमानत: प्रोजेक्ट सफलता आश्वासनको लागि आवश्यक। रकम progetto प्रकार अनुसार बदलिन्छ।" : "Performance Security: Required for project assurance. Amount varies by project type."}
        </p>
      </div>

      {lowBidWarning && (
        <p className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-[13px] font-bold text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{np ? lowBidWarning : belowPct >= 30 ? `Low-bid warning: your bid is ${belowPct.toFixed(1)}% below the estimate — at 30% or more below, the bid is automatically disqualified.` : `Low-bid warning: your bid is ${belowPct.toFixed(1)}% below the estimate — more than 15% below attracts additional performance security.`}</span>
        </p>
      )}

      <p className="flex items-start gap-2 text-xs font-bold text-amber-300">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          {np
            ? "सावधान: Technical Bid भित्र दररेट (BoQ) वा पैसा खुलेको कागज झुक्किएर पनि अपलोड नगर्नुहोला, नत्र बोलपत्र स्वतः रद्ध (Non-Responsive) हुनेछ।"
            : "Caution: never upload rate/BoQ or price-revealing documents inside the Technical Bid — the bid will be declared Non-Responsive."
          }
        </span>
      </p>
    </section>
  );
}