import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useUiLang } from "@/evaluation/i18n";
import {
  X,
  AlertTriangle,
  FileText,
  Calculator,
  ClipboardCheck,
  Award,
  Shield,
  Download,
  ChevronRight,
  LayoutDashboard,
  CheckCircle2,
  Gavel
} from "lucide-react";

export function EvaluationWorkspace() {
  const lang = useUiLang();
  const np = lang === "np";
  const [step, setStep] = useState(0);
  const [biddingProcedure, setBiddingProcedure] = useState("1S2E");

  // Compute effective steps based on bidding procedure mode
  const getEffectiveSteps = () => {
    if (biddingProcedure === "1S1E") {
      return [
        { id: 0, label: np ? "सिंहावलोकन" : "Overview", icon: LayoutDashboard },
        { id: 3, label: np ? "आर्थिक प्रस्ताव" : "Financial Bids", icon: Calculator },
        { id: 4, label: np ? "औसत कबोल अङ्क" : "Mean Bid Ranking", icon: Award },
        { id: 5, label: np ? "अनुमोदन" : "Approval", icon: Shield },
        { id: 6, label: np ? "निर्यात" : "Export", icon: Download },
      ];
    } else {
      return [
        { id: 0, label: np ? "सिंहावलोकन" : "Overview", icon: LayoutDashboard },
        { id: 1, label: np ? "प्राविधिक" : "Technical", icon: ClipboardCheck },
        { id: 2, label: np ? "प्राविधिक अङ्क" : "Financial Scores", icon: Calculator },
        { id: 3, label: np ? "आर्थिक प्रस्ताव" : "Financial Bids", icon: Calculator },
        { id: 4, label: np ? "औसत कबोल अङ्क" : "Mean Bid Ranking", icon: Award },
        { id: 5, label: np ? "अनुमोदन" : "Approval", icon: Shield },
        { id: 6, label: np ? "निर्यात" : "Export", icon: Download },
      ];
    }
  };

  const effectiveSteps = getEffectiveSteps();

  // Map effective step index to actual step number
  const getActualStep = (effectiveIndex: number): number => {
    return effectiveSteps[effectiveIndex]?.id ?? 0;
  };

  // Map actual step number to effective index
  const getEffectiveIndex = (actualStep: number): number => {
    return effectiveSteps.findIndex((s) => s.id === actualStep);
  };

  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [meanBidRanking, setMeanBidRanking] = useState<any>(null);

  // Mocked state to satisfy logic
  const hasLoadedBenchmark = false;

  return (
    <div>
      {/* Step Indicator */}
      <nav className="bg-white border-b border-gray-200 sticky top-16 z-30" aria-label="Evaluation steps">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ol className="flex items-center" role="list">
            {effectiveSteps.map((stepInfo, index) => (
              <li key={stepInfo.id} className="flex items-center">
                <button
                  onClick={() => setStep(getActualStep(index))}
                  disabled={index > getEffectiveIndex(step) + 1}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2 text-xs font-medium transition-colors",
                    index === getEffectiveIndex(step)
                      ? "text-blue-600 border-b-2 border-blue-600"
                      : index <= getEffectiveIndex(step)
                      ? "text-green-600 hover:text-green-700"
                      : "text-gray-400 cursor-not-allowed"
                  )}
                  aria-current={index === getEffectiveIndex(step) ? "step" : undefined}
                >
                  <stepInfo.icon className="w-3.5 h-3.5" />
                  <span>{stepInfo.label}</span>
                </button>
                {index < effectiveSteps.length - 1 && (
                  <div className={cn("w-10 h-0.5 mx-1", index < getEffectiveIndex(step) ? "bg-green-500" : "bg-gray-200")} />
                )}
              </li>
            ))}
          </ol>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between" role="alert">
            <span className="text-red-700">{error}</span>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Verified Benchmark Dataset — Compact 4-Column Summary */}
        {(hasLoadedBenchmark || data?.project?.description?.includes("Verified Dharakhola Benchmark")) && data?.project?.estimateInclPsExclVat > 0 && (
          <div className="mb-6 p-4 bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-xl" role="region" aria-label="Benchmark dataset summary">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-purple-800">Verified Benchmark Dataset — Dharakhola (GRM/SIN/WORKS/NCB/01/083/084)</p>
              <span className="text-xs font-medium px-2 py-1 bg-white/80 border border-purple-200 rounded-full text-purple-700">1S2E — Two-Envelope</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Bid Security Basis (Incl. PS, Excl. VAT)</p>
                <p className="text-base font-bold text-purple-700 tabular-nums">Rs. {data.project.estimateInclPsExclVat.toLocaleString()}</p>
              </div>
              <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Price Evaluation Basis E (Excl. PS & VAT)</p>
                <p className="text-base font-bold text-blue-700 tabular-nums">Rs. {data.project.estimateExclPsExclVat.toLocaleString()}</p>
              </div>
              <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">70% Threshold (0.70×E)</p>
                <p className="text-base font-bold text-orange-700 tabular-nums">Rs. {(data.project.estimateExclPsExclVat * 0.7).toLocaleString()}</p>
              </div>
              <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Mean Bid — Rank 1</p>
                <p className="text-base font-bold text-emerald-700 tabular-nums">Rs. 5,565,245.66 — Jayabal Construction</p>
              </div>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent" />
          </div>
        ) : (
          <>
            {/* Step 0: Overview */}
            {step === 0 && (
              <div className="space-y-6">
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  {/* Bidding Procedure Mode Selector */}
                  <div className="mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <p className="text-sm font-semibold text-slate-900 mb-3">Bidding Procedure Mode</p>
                    <div className="flex items-center gap-4 flex-wrap" role="radiogroup" aria-label="Select bidding procedure">
                      <label className="flex items-center gap-2 px-4 py-2 rounded-lg border-2 transition-all cursor-pointer bg-white border-slate-200 hover:border-blue-300 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 has-[:checked]:text-blue-700">
                        <input
                          type="radio"
                          name="biddingProcedure"
                          value="1S1E"
                          checked={biddingProcedure === "1S1E"}
                          onChange={() => setBiddingProcedure("1S1E")}
                          className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                        /> <span className="font-medium text-slate-900">1S1E — Single-Envelope</span> <span className="text-xs text-slate-500 hidden sm:inline">(Direct to Financial Bids)</span>
                      </label>
                      <label className="flex items-center gap-2 px-4 py-2 rounded-lg border-2 transition-all cursor-pointer bg-white border-slate-200 hover:border-blue-300 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 has-[:checked]:text-blue-700">
                        <input
                          type="radio"
                          name="biddingProcedure"
                          value="1S2E"
                          checked={biddingProcedure === "1S2E"}
                          onChange={() => setBiddingProcedure("1S2E")}
                          className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                        /> <span className="font-medium text-slate-900">1S2E — Two-Envelope</span> <span className="text-xs text-slate-500 hidden sm:inline">(Technical + Financial Scores)</span>
                      </label>
                    </div>
                  </div>
                  {/* End Bidding Procedure Mode Selector */}

                  {/* Selection Criteria */}
                  <div className="mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <p className="text-sm font-semibold text-slate-900 mb-3">Selection Criteria</p>
                    <ul className="list-disc list-inside space-y-2">
                      <li>
                        <p className="text-slate-700 text-sm">
                          <strong>Rule 25(5a)(क) / ITB 35.2:</strong> Bids &gt; E → Excluded ("Exceeds Approved Estimate") | <strong>Rule 25(5a)(ख) / ITB 35.2:</strong> Bids &lt; 0.70×E → Excluded ("Below 70% of Estimate") | Eligible: 0.70×E ≤ B ≤ E (VAT-exclusive & PS-exclusive basis)
                        </p>
                      </li>
                    </ul>
                  </div>
                  {/* End Selection Criteria */}

                  {/* Continue Button */}
                  <div className="flex justify-center pt-4">
                    <button
                      onClick={() => setStep(biddingProcedure === "1S1E" ? 3 : 1)}
                      className="group relative inline-flex items-center gap-2 px-8 py-4 bg-blue-600 text-white font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg hover:shadow-blue-500/20 active:scale-95"
                    >
                      <span>Continue to Workflow</span>
                      <ChevronRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
                    </button>
                  </div>

                  {/* Mean Bid Ranking */}
                  {meanBidRanking && (
                    <div className="space-y-4">
                      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                        <div className="flex items-center justify-between mb-6">
                          <div>
                            <p className="text-2xl font-bold text-red-600 font-mono">Rs. {meanBidRanking.upperThreshold.toLocaleString()}</p>
                            <p className="text-xs text-red-600">Bids &gt; this → Excluded</p>
                          </div>
                          <div>
                            <p className="text-2xl font-bold text-orange-600 font-mono">Rs. {meanBidRanking.lowerThreshold.toLocaleString()}</p>
                            <p className="text-xs text-orange-600">Bids &lt; this → Excluded</p>
                          </div>
                        </div>

                        {meanBidRanking.drawOfLotsRequired && (
                          <div className="bg-amber-50 border-2 border-amber-500 rounded-lg p-4 mb-6 flex items-start gap-3">
                            <AlertTriangle className="w-6 h-6 text-amber-600 mt-0.5 flex-shrink-0" />
                            <span>{np ? "लोटरी आवश्यक छ" : "Draw of lots required"}</span>
                          </div>
                        )}

                        <div className="bg-white border rounded-lg p-4">
                          <p className="text-sm text-slate-600">Total Bids: {meanBidRanking.totalBids}</p>
                          <p className="text-sm text-slate-600">Qualified Bids: {meanBidRanking.qualifiedBids}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 5: Recommendation */}
                  {false && (
                    <div className="mt-8 p-6 bg-slate-50 rounded-xl border border-slate-200">
                      <p className="text-sm font-medium text-slate-700">Evaluation Recommendation</p>
                      <p className="text-slate-800 mt-2">{np ? "सिफारिश: स्वीकार्य" : "Recommendation: Acceptable"}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default EvaluationWorkspace;
