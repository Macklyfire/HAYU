import React, { useState, useEffect, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Home,
  FileText,
  CheckCircle,
  AlertCircle,
  Clock,
  Download,
  Upload,
  Printer,
  Settings,
  X,
  Edit,
  Save,
  Trash2,
  Eye,
  EyeOff,
  Filter,
  Search,
  MoreVertical,
  ArrowUp,
  ArrowDown,
  Copy,
  Mail,
  Phone,
  MapPin,
  Building2,
  Award,
  Shield,
  BarChart2,
  Calculator,
  ClipboardCheck,
  ClipboardX,
  Flag,
  Star,
  Lock,
  Unlock,
  Users,
  UserCheck,
  UserX,
  Archive,
  RotateCcw,
  RefreshCw,
  Menu,
  X as XIcon,
  ChevronDown,
  ChevronUp,
  Database,
  Zap,
  AlertTriangle,
  HelpCircle,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  calculateTechnicalScore,
  calculateFinancialScore,
  calculateOverallRanking,
  calculateMeanBidRanking,
  exportToExcel,
  generateReport,
  loadDharakholaBenchmark,
} from "./utils/evaluationHelpers";
import {
  Bidder,
  BiddingProcedure,
  EvaluationData,
  EvaluationOutcome,
  EvaluationStep,
  MeanBidRanking,
  RankedEligibleBidder,
  ExcludedBidder,
} from "./types/evaluation";
import { toast } from "sonner";

export default function EvaluationWorkspace() {
  const [data, setData] = useState<EvaluationData>({
      project: {
        id: "",
        name: "",
        description: "",
        budget: 0,
        deadline: "",
        status: "draft",
        estimateInclPsExclVat: 0,
              biddingProcedure: "1S2E",
              estimateExclPsExclVat: 0,
              approvedEstimate: 0,
      },
      bidders: [],
      criteria: {
        technical: [],
        financial: [],
      },
      evaluators: [],
    });
    const [selectedBidderId, setSelectedBidderId] = useState<string>("");
    const [step, setStep] = useState<EvaluationStep>(0);
    const [biddingProcedure, setBiddingProcedure] = useState<BiddingProcedure>("1S2E");
  const [outcomes, setOutcomes] = useState<EvaluationOutcome[]>([]);
  const focusedCardRef = useRef<HTMLDivElement | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [meanBidRanking, setMeanBidRanking] = useState<MeanBidRanking | null>(null);
  // Score state: bidderId -> criterionId -> score
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({});
  // Track if we've loaded benchmark data (to avoid overwriting user data)
  const [hasLoadedBenchmark, setHasLoadedBenchmark] = useState(false);

  const focusedBidderIndex = data.bidders.findIndex((b) => b.id === selectedBidderId);
    const focusedBidder = focusedBidderIndex >= 0 ? data.bidders[focusedBidderIndex] : undefined;
  
    // Compute effective steps based on bidding procedure mode
    const getEffectiveSteps = () => {
      if (biddingProcedure === "1S1E") {
        // 1S1E: Overview -> Financial Bids (direct) -> Mean Bid Ranking -> Approval -> Export
        // Skip Technical Evaluation (step 1) and Financial Scores (step 2)
        return [
          { id: 0, label: "Overview", icon: FileText },
          { id: 3, label: "Financial Bids", icon: BarChart2 },
          { id: 4, label: "Mean Bid Ranking", icon: Award },
          { id: 5, label: "Approval", icon: Shield },
          { id: 6, label: "Export", icon: Download },
        ];
      } else {
        // 1S2E: Full workflow
        return [
          { id: 0, label: "Overview", icon: FileText },
          { id: 1, label: "Technical", icon: ClipboardCheck },
          { id: 2, label: "Financial Scores", icon: Calculator },
          { id: 3, label: "Financial Bids", icon: BarChart2 },
          { id: 4, label: "Mean Bid Ranking", icon: Award },
          { id: 5, label: "Approval", icon: Shield },
          { id: 6, label: "Export", icon: Download },
        ];
      }
    };
  
    const effectiveSteps = getEffectiveSteps();
  
    // Map effective step index to actual step number
    const getEffectiveSteps = () => {
          return (effectiveSteps[effectiveIndex]?.id ?? 0) as EvaluationStep;
        };
  
    // Map actual step number to effective index
    const getEffectiveIndex = (actualStep: EvaluationStep): number => {
      return effectiveSteps.findIndex((s) => s.id === actualStep);
    };
  
    useEffect(() => {
    if (!data.bidders.length) return;
    if (focusedBidderIndex >= 0) return;
    const pending = outcomes.find((o) => o.overall === "Pending");
    setSelectedBidderId(pending ? pending.b.id : data.bidders[0]?.id || "");
  }, [data.bidders, focusedBidderIndex, outcomes]);

  const focusBidder = (id: string) => {
    setSelectedBidderId(id);
    window.setTimeout(() => focusedCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  const stepBidder = (delta: number) => {
    if (focusedBidderIndex < 0) return;
    const nextBidder = data.bidders[focusedBidderIndex + delta];
    if (nextBidder) setSelectedBidderId(nextBidder.id);
  };

  const handleHomeClick = () => {
    setStep(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const loadProjectData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Use maybeSingle() to handle empty results gracefully (fresh workspace)
      const { data: projectData, error: projectError } = await supabase
        .from("evaluation_projects")
        .select("*")
        .eq("status", "active")
        .maybeSingle();

      if (projectError) throw projectError;

      // If no active project exists, fall back to verified Dharakhola benchmark
      if (!projectData) {
        console.log("No active project found, loading verified Dharakhola benchmark");
        const benchmarkData = loadDharakholaBenchmark();
        setData(benchmarkData);
        const initialOutcomes: EvaluationOutcome[] = benchmarkData.bidders.map((bidder) => ({
          b: bidder,
          technical: "Complete",
          financial: "Complete",
          overall: "Complete",
          scores: {},
        }));
        setOutcomes(initialOutcomes);
        setSelectedBidderId(benchmarkData.bidders[0]?.id || "");
        setHasLoadedBenchmark(true);
        setIsLoading(false);
        return;
      }

      const { data: biddersData, error: biddersError } = await supabase
        .from("evaluation_bidders")
        .select("*")
        .eq("project_id", projectData.id);

      if (biddersError) throw biddersError;

      const { data: criteriaData, error: criteriaError } = await supabase
        .from("evaluation_criteria")
        .select("*")
        .eq("project_id", projectData.id);

      if (criteriaError) throw criteriaError;

      const { data: evaluatorsData, error: evaluatorsError } = await supabase
        .from("evaluation_evaluators")
        .select("*")
        .eq("project_id", projectData.id);

      if (evaluatorsError) throw evaluatorsError;

      setData({
        project: projectData,
        bidders: biddersData || [],
        criteria: {
          technical: criteriaData.filter((c) => c.type === "technical") || [],
          financial: criteriaData.filter((c) => c.type === "financial") || [],
        },
        evaluators: evaluatorsData || [],
      });

      const initialOutcomes: EvaluationOutcome[] = (biddersData || []).map((bidder) => ({
        b: bidder,
        technical: "Pending",
        financial: "Pending",
        overall: "Pending",
        scores: {},
      }));
      setOutcomes(initialOutcomes);
      if (biddersData && biddersData.length > 0) {
        setSelectedBidderId(biddersData[0].id);
      }
    } catch (err) {
      // Log the exact error for debugging
      console.error("Failed to load project data:", err);
      // Only show error banner for actual database/network exceptions, not empty results
      setError(err instanceof Error ? err.message : "Failed to load project data");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProjectData();
  }, []);

  const handleScoreChange = (bidderId: string, criterionId: string, value: number) => {
    setScores((prev) => ({
      ...prev,
      [bidderId]: {
        ...(prev[bidderId] || {}),
        [criterionId]: value,
      },
    }));
  };

  const handleSaveScores = async (bidderId: string) => {
    const bidderScores = scores[bidderId] || {};
    try {
      const { error } = await supabase
        .from("evaluation_scores")
        .upsert({
          project_id: data.project.id,
          bidder_id: bidderId,
          scores: bidderScores,
          updated_at: new Date().toISOString(),
        });
      if (error) throw error;
      toast.success("Scores saved successfully");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save scores");
    }
  };

  const handleFinancialBidAmountChange = (bidderId: string, amount: number) => {
    setData((prev) => ({
      ...prev,
      bidders: prev.bidders.map((b) => (b.id === bidderId ? { ...b, evaluatedBidAmount: amount } : b)),
    }));
  };

  const handleStepComplete = (stepName: EvaluationStep) => {
    setOutcomes((prev) =>
      prev.map((outcome) => {
        if (outcome.b.id !== selectedBidderId) return outcome;
        const updates: Partial<EvaluationOutcome> = {};
        if (stepName === 1) updates.technical = "Complete";
        if (stepName === 2) updates.financial = "Complete";
        if (stepName === 3) updates.overall = "Complete";
        return { ...outcome, ...updates };
      })
    );
  };

  const handleCalculateMeanBid = () => {
    const ranking = calculateMeanBidRanking(data, outcomes);
    // Division-by-zero guard: if no eligible bidders, meanBid is 0 and rankedBidders is empty
    // This is a valid PPA 2063 Sec 25(5b) outcome when all bids fall outside 0.70*E <= B <= E
    if (ranking.eligibleCount === 0) {
      toast.warning(
        "No eligible bidders for Mean Bid ranking. All bids were excluded by threshold rules (Sec 25(5a)). Mean Bid = 0."
      );
    }
    setMeanBidRanking(ranking);
    setStep(4); // Move to Mean Bid Ranking step
    toast.success("Mean Bid Ranking calculated successfully");
  };

  const handleLoadBenchmark = () => {
    const benchmarkData = loadDharakholaBenchmark();
    setData(benchmarkData);
    const initialOutcomes: EvaluationOutcome[] = benchmarkData.bidders.map((bidder) => ({
      b: bidder,
      technical: "Complete",
      financial: "Complete",
      overall: "Complete",
      scores: {},
    }));
    setOutcomes(initialOutcomes);
    setSelectedBidderId(benchmarkData.bidders[0]?.id || "");
    setStep(0);
    setHasLoadedBenchmark(true);
    setError(null);
    toast.success("Verified Dharakhola Benchmark loaded successfully");
  };

  const handleExportExcel = async () => {
    await exportToExcel(data, outcomes);
  };

  const handlePrintReport = () => {
    generateReport(data, outcomes, focusedBidder);
    window.print();
  };

  const filteredBiddersList = data.bidders.filter(
    (bidder) =>
      bidder.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      bidder.company.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Steps definition for the stepper
  const steps = [
      { id: 0, label: "Overview", icon: FileText },
      { id: 1, label: "Technical", icon: ClipboardCheck },
      { id: 2, label: "Financial Scores", icon: Calculator },
      { id: 1, label: "Technical", icon: ClipboardCheck },
      { id: 2, label: "Financial Scores", icon: Calculator },
      { id: 3, label: "Financial Bids", icon: BarChart2 },
      { id: 4, label: "Mean Bid Ranking", icon: Award },
      { id: 5, label: "Approval", icon: Shield },
      { id: 6, label: "Export", icon: Download },
    ];
  

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <button onClick={handleHomeClick} className="p-2 rounded-lg hover:bg-gray-100 transition-colors" aria-label="Home">
                <Home className="w-5 h-5 text-gray-600" />
              </button>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">{data.project.name || "Bid Evaluation Workspace"}</h1>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={handleLoadBenchmark} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors flex items-center gap-2" disabled={isLoading}>
                <Database className="w-4 h-4" />
                <span>Load Verified Benchmark</span>
              </button>
              <button onClick={handleExportExcel} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2" disabled={isLoading}>
                <Download className="w-4 h-4" />
                <span>Export to Excel</span>
              </button>
              <button onClick={handlePrintReport} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2" disabled={isLoading}>
                <Printer className="w-4 h-4" />
                <span>Print Report</span>
              </button>
              <button onClick={() => setShowSettings(!showSettings)} className="p-2 rounded-lg hover:bg-gray-100 transition-colors" aria-label="Settings">
                <Settings className="w-5 h-5 text-gray-600" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Step Indicator */}
      <nav className="bg-white border-b border-gray-200 sticky top-16 z-30" aria-label="Evaluation steps">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ol className="flex items-center" role="list">
            {steps.map((stepInfo, index) => (
              <li key={stepInfo.id} className="flex items-center">
                <button
                  onClick={() => setStep(index as EvaluationStep)}
                  disabled={index > step + 1 && index !== 3}
                  className={`flex items-center gap-2 px-3 py-2 text-xs font-medium transition-colors ${
                    index === step
                      ? "text-blue-600 border-b-2 border-blue-600"
                      : index <= getEffectiveIndex(step)
                      ? "text-green-600 hover:text-green-700"
                      : "text-gray-400 cursor-not-allowed"
                  }`}
                  aria-current={index === getEffectiveIndex(step) ? "step" : undefined}
                >
                  <stepInfo.icon className="w-3.5 h-3.5" />
                  <span>{stepInfo.label}</span>
                </button>
                {index < steps.length - 1 && (
                  <div className={`w-10 h-0.5 mx-1 ${index < step ? "bg-green-500" : "bg-gray-200"}`} />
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
        {(hasLoadedBenchmark || data.project.description?.includes("Verified Dharakhola Benchmark")) && data.project.estimateInclPsExclVat > 0 && (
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
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Price Evaluation Basis E (Excl. PS &amp; VAT)</p>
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
                        />
                        <span className="font-medium text-slate-900">1S1E — Single-Envelope</span>
                        <span className="text-xs text-slate-500 hidden sm:inline">(Direct to Financial Bids)</span>
                      </label>
                      <label className="flex items-center gap-2 px-4 py-2 rounded-lg border-2 transition-all cursor-pointer bg-white border-slate-200 hover:border-blue-300 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 has-[:checked]:text-blue-700">
                        <input
                          type="radio"
                          name="biddingProcedure"
                          value="1S2E"
                          checked={biddingProcedure === "1S2E"}
                          onChange={() => setBiddingProcedure("1S2E")}
                          className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                        />
                        <span className="font-medium text-slate-900">1S2E — Two-Envelope</span>
                        <span className="text-xs text-slate-500 hidden sm:inline">(Technical + Financial Scores)</span>
                      </label>
                    </div>
                  </div>
                  {/* End Bidding Procedure Mode Selector */}

                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-2xl font-bold text-gray-900">Project Overview</h2>
                    {data.project.estimateExclPsExclVat > 0 && (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-blue-800">Price Evaluation Basis E (Excl. PS &amp; VAT) [ITB 35.2(a)]:</span>
                          <span className="font-mono text-blue-900 bg-white px-2 py-1 rounded border">Rs. {data.project.estimateExclPsExclVat.toLocaleString()}</span>
                          <span className="font-medium text-orange-800">Upper Threshold E:</span>
                          <span className="font-mono text-orange-900 bg-white px-2 py-1 rounded border">Rs. {data.project.estimateExclPsExclVat.toLocaleString()}</span>
                          <span className="font-medium text-red-800">Lower Threshold 0.70×E:</span>
                          <span className="font-mono text-red-900 bg-white px-2 py-1 rounded border">Rs. {(data.project.estimateExclPsExclVat * 0.7).toLocaleString()}</span>
                        </div>
                        {data.project.estimateInclPsExclVat > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-medium text-purple-800">Bid Security Basis (Incl. PS, Excl. VAT) [ITB 19.1]:</span>
                            <span className="font-mono text-purple-900 bg-white px-2 py-1 rounded border">Rs. {data.project.estimateInclPsExclVat.toLocaleString()}</span>
                            <span className="font-medium text-gray-600">PS Amount:</span>
                            <span className="font-mono text-gray-900 bg-white px-2 py-1 rounded border">Rs. {(data.project.estimateInclPsExclVat - data.project.estimateExclPsExclVat).toLocaleString()}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {/* Project Overview KPI Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Project Name</p>
                      <p className="text-base font-bold text-slate-900">{data.project.name || "—"}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Budget</p>
                      <p className="text-base font-bold text-slate-900 tabular-nums">Rs. {data.project.budget?.toLocaleString() || "0"}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Price Evaluation Basis E (Excl. PS &amp; VAT)</p>
                      <p className="text-base font-bold text-blue-600 tabular-nums">Rs. {data.project.estimateExclPsExclVat?.toLocaleString() || "Not set"}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">70% Threshold 0.70×E</p>
                      <p className="text-base font-bold text-orange-600 tabular-nums">Rs. {(data.project.estimateExclPsExclVat * 0.7).toLocaleString() || "N/A"}</p>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm p-4">
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Deadline</p>
                      <p className="text-base font-bold text-slate-900">{data.project.deadline ? new Date(data.project.deadline).toLocaleDateString() : "Not set"}</p>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm p-4">
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Status</p>
                      <span className={`inline-flex px-3 py-1 text-sm font-medium rounded-full ${
                        data.project.status === "active" ? "bg-green-100 text-green-800" :
                        data.project.status === "completed" ? "bg-blue-100 text-blue-800" :
                        "bg-gray-100 text-gray-800"
                      }`}>
                        {data.project.status}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-2xl font-bold text-gray-900">Bidders ({data.bidders.length})</h2>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Search bidders..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent w-full sm:w-64"
                      />
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[3rem] whitespace-nowrap">#</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[10rem]">Bidder</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[10rem]">Company</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[8rem]">Contact</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[10rem] whitespace-nowrap">Quoted Bid</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[14rem] whitespace-nowrap">Evaluated Bid (Excl. VAT &amp; PS)</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[7rem] whitespace-nowrap">Technical</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[7rem] whitespace-nowrap">Financial</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[7rem] whitespace-nowrap">Overall</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[6rem] whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredBiddersList.map((bidder, index) => {
                          const outcome = outcomes.find((o) => o.b.id === bidder.id);
                          const evaluatedAmount = bidder.evaluatedBidAmount ?? bidder.quotedBidAmount ?? 0;
                          return (
                            <tr key={bidder.id} className="border-b border-gray-100 hover:bg-gray-50">
                              <td className="py-3 px-4 text-sm text-gray-900">{index + 1}</td>
                              <td className="py-3 px-4">
                                <p className="font-medium text-gray-900">{bidder.name}</p>
                                <p className="text-sm text-gray-500">{bidder.email}</p>
                              </td>
                              <td className="py-3 px-4 text-sm text-gray-900">{bidder.company}</td>
                              <td className="py-3 px-4 text-sm text-gray-900">{bidder.phone}</td>
                              <td className="py-3 px-4 text-sm text-gray-900 font-mono">
                                {bidder.quotedBidAmount ? "Rs. " + bidder.quotedBidAmount.toLocaleString() : "\u2014"}
                              </td>
                              <td className="py-3 px-4 text-sm text-gray-900 font-mono">
                                {evaluatedAmount ? "Rs. " + evaluatedAmount.toLocaleString() : "\u2014"}
                              </td>
                              <td className="py-3 px-4">
                                <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                                  outcome?.technical === "Complete" ? "bg-green-100 text-green-800" :
                                  outcome?.technical === "In Progress" ? "bg-yellow-100 text-yellow-800" :
                                  "bg-gray-100 text-gray-800"
                                }`}>
                                  {outcome?.technical || "Pending"}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                                  outcome?.financial === "Complete" ? "bg-green-100 text-green-800" :
                                  outcome?.financial === "In Progress" ? "bg-yellow-100 text-yellow-800" :
                                  "bg-gray-100 text-gray-800"
                                }`}>
                                  {outcome?.financial || "Pending"}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                                  outcome?.overall === "Complete" ? "bg-green-100 text-green-800" :
                                  outcome?.overall === "In Progress" ? "bg-yellow-100 text-yellow-800" :
                                  outcome?.overall === "Rejected" ? "bg-red-100 text-red-800" :
                                  "bg-gray-100 text-gray-800"
                                }`}>
                                  {outcome?.overall || "Pending"}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <button
                                  onClick={() => { focusBidder(bidder.id); setStep(1); }}
                                  className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                                >
                                  Evaluate
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Step 1: Technical Evaluation */}
            {step === 1 && focusedBidder && (
              <div className="space-y-6">
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900">Technical Evaluation</h2>
                      <p className="text-gray-500">{focusedBidder.name} - {focusedBidder.company}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => stepBidder(-1)} disabled={focusedBidderIndex === 0} className="p-2 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed">
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button onClick={() => stepBidder(1)} disabled={focusedBidderIndex >= data.bidders.length - 1} className="p-2 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed">
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
                    {data.criteria.technical.map((criterion, idx) => (
                      <div key={criterion.id} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex-1">
                            <label className="block text-sm font-medium text-gray-900 mb-1">{criterion.name}</label>
                            <p className="text-sm text-gray-500">{criterion.description}</p>
                            <p className="text-xs text-gray-400 mt-1">Weight: {criterion.weight}% | Max Score: {criterion.maxScore}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          {data.evaluators.map((evaluator) => (
                            <div key={evaluator.id} className="bg-gray-50 rounded-lg p-3">
                              <p className="text-xs text-gray-500 mb-1">{evaluator.name}</p>
                              <input
                                type="number"
                                min="0"
                                max={criterion.maxScore}
                                step="0.5"
                                placeholder="Score"
                                value={scores[focusedBidder.id]?.[criterion.id] || ""}
                                onChange={(e) => handleScoreChange(focusedBidder.id, criterion.id, parseFloat(e.target.value) || 0)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}

                    <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                      <button type="button" onClick={() => setStep(0)} className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors">
                        Back
                      </button>
                      <button type="submit" onClick={() => { handleStepComplete(1); setStep(2); }} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                        Next: Financial Scores
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* Step 2: Financial Scores Evaluation */}
            {step === 2 && focusedBidder && (
              <div className="space-y-6">
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900">Financial Scores Evaluation</h2>
                      <p className="text-gray-500">{focusedBidder.name} - {focusedBidder.company}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => stepBidder(-1)} disabled={focusedBidderIndex === 0} className="p-2 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed">
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button onClick={() => stepBidder(1)} disabled={focusedBidderIndex >= data.bidders.length - 1} className="p-2 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed">
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
                    {data.criteria.financial.map((criterion, idx) => (
                      <div key={criterion.id} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex-1">
                            <label className="block text-sm font-medium text-gray-900 mb-1">{criterion.name}</label>
                            <p className="text-sm text-gray-500">{criterion.description}</p>
                            <p className="text-xs text-gray-400 mt-1">Weight: {criterion.weight}% | Max Score: {criterion.maxScore}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          {data.evaluators.map((evaluator) => (
                            <div key={evaluator.id} className="bg-gray-50 rounded-lg p-3">
                              <p className="text-xs text-gray-500 mb-1">{evaluator.name}</p>
                              <input
                                type="number"
                                min="0"
                                max={criterion.maxScore}
                                step="0.5"
                                placeholder="Score"
                                value={scores[focusedBidder.id]?.[criterion.id] || ""}
                                onChange={(e) => handleScoreChange(focusedBidder.id, criterion.id, parseFloat(e.target.value) || 0)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}

                    <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                      <button type="button" onClick={() => setStep(1)} className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors">
                        Back
                      </button>
                      <button type="submit" onClick={() => { handleStepComplete(2); setStep(3); }} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                        Next: Financial Bids
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* Step 3: Financial Bid Amounts Entry (PPA 2063 Sec 25(5a) / ITB 35.2) */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">Financial Bid Amounts Entry</h2>
                  <p className="text-gray-500 mb-6">
                    Enter the evaluated/corrected bid amount for each bidder. These amounts will be used for
                    PPA 2063 Section 25(5a) / ITB 35.2 threshold filtering and Section 25(5b) / ITB 36.1, 36.2 Mean Bid ranking.
                    All amounts must be <strong>VAT-exclusive and PS-exclusive</strong> (after arithmetic correction & unconditional discount).
                  </p>

                  {/* Threshold Info Box */}
                  {data.project.estimateExclPsExclVat > 0 && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
                      <div className="flex flex-wrap items-center gap-4 text-sm">
                        <span className="font-medium text-blue-800">Price Evaluation Basis E (Excl. PS &amp; VAT) [ITB 35.2(a)]:</span>
                        <span className="font-mono text-blue-900 bg-white px-2 py-1 rounded border">Rs. {data.project.estimateExclPsExclVat.toLocaleString()}</span>
                        <span className="font-medium text-orange-800">Upper Threshold E [Sec 25(5a)(क)/ITB 35.2]:</span>
                        <span className="font-mono text-orange-900 bg-white px-2 py-1 rounded border">Rs. {data.project.estimateExclPsExclVat.toLocaleString()}</span>
                        <span className="font-medium text-red-800">Lower Threshold 0.70×E [Sec 25(5a)(ख)/ITB 35.2]:</span>
                        <span className="font-mono text-red-900 bg-white px-2 py-1 rounded border">Rs. {(data.project.estimateExclPsExclVat * 0.7).toLocaleString()}</span>
                      </div>
                      {data.project.estimateInclPsExclVat > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
                          <span className="font-medium text-purple-800">Bid Security Basis (Incl. PS, Excl. VAT) [ITB 19.1]:</span>
                          <span className="font-mono text-purple-900 bg-white px-2 py-1 rounded border">Rs. {data.project.estimateInclPsExclVat.toLocaleString()}</span>
                          <span className="font-medium text-gray-600">Provisional Sum (PS):</span>
                          <span className="font-mono text-gray-900 bg-white px-2 py-1 rounded border">Rs. {(data.project.estimateInclPsExclVat - data.project.estimateExclPsExclVat).toLocaleString()}</span>
                        </div>
                      )}
                      <p className="text-xs text-blue-700 mt-2">
                        <strong>Rule 25(5a)(क) / ITB 35.2:</strong> Bids &gt; E \u2192 Excluded (\u201cExceeds Approved Estimate\u201d) |
                        <strong>Rule 25(5a)(ख) / ITB 35.2:</strong> Bids &lt; 0.70\u00d7E \u2192 Excluded (\u201cBelow 70% of Estimate\u201d) |
                        Eligible: 0.70\u00d7E \u2264 B \u2264 E (VAT-exclusive &amp; PS-exclusive basis)
                      </p>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[3rem] whitespace-nowrap">#</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[10rem]">Bidder</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[10rem]">Company</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[12rem] whitespace-nowrap">Quoted Bid Amount</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[16rem] whitespace-nowrap">Evaluated/Corrected Bid Amount (Excl. VAT &amp; PS)</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[14rem] whitespace-nowrap">Status Preview</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.bidders.map((bidder, index) => {
                          const currentAmount = bidder.evaluatedBidAmount ?? bidder.quotedBidAmount ?? 0;
                          const E = data.project.estimateExclPsExclVat || 0;
                          const lowerThreshold = E * 0.7;
                          let statusPreview = "Enter amount";
                          let statusClass = "bg-gray-100 text-gray-800";

                          if (E > 0) {
                            if (currentAmount > E) {
                              statusPreview = "Excluded: > Approved Estimate [25(5a)(क)]";
                              statusClass = "bg-red-100 text-red-800";
                            } else if (currentAmount < lowerThreshold) {
                              statusPreview = "Excluded: < 0.70 \u00d7 Estimate [25(5a)(ख)]";
                              statusClass = "bg-red-100 text-red-800";
                            } else if (currentAmount > 0) {
                              statusPreview = "Eligible for Mean Bid [25(5b)]";
                              statusClass = "bg-green-100 text-green-800";
                            }
                          }

                          return (
                            <tr key={bidder.id} className="border-b border-gray-100 hover:bg-gray-50">
                              <td className="py-3 px-4 text-sm text-gray-900">{index + 1}</td>
                              <td className="py-3 px-4 font-medium text-gray-900">{bidder.name}</td>
                              <td className="py-3 px-4 text-sm text-gray-900">{bidder.company}</td>
                              <td className="py-3 px-4 text-sm text-gray-900 font-mono">
                                {bidder.quotedBidAmount ? "Rs. " + bidder.quotedBidAmount.toLocaleString() : "\u2014"}
                              </td>
                              <td className="py-3 px-4">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="Enter evaluated amount (Excl. VAT &amp; PS)"
                                  value={currentAmount || ""}
                                  onChange={(e) => handleFinancialBidAmountChange(bidder.id, parseFloat(e.target.value) || 0)}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm font-mono text-right"
                                />
                              </td>
                              <td className="py-3 px-4">
                                <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${statusClass}`}>
                                  {statusPreview}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end gap-3 pt-6 border-t border-gray-200">
                    <button onClick={() => setStep(2)} className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors">
                      Back
                    </button>
                    <button onClick={handleCalculateMeanBid} className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors flex items-center gap-2">
                      <Calculator className="w-4 h-4" />
                      <span>Calculate Mean Bid Ranking</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Step 4: Mean Bid Ranking (PPA 2063 Sec 25(5b) / ITB 36.1, 36.2) */}
            {step === 4 && meanBidRanking && (
              <div className="space-y-6">
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900">Mean Bid Ranking (PPA 2063 Section 25(5b) / ITB 36.1, 36.2)</h2>
                      <p className="text-gray-500">कुल औसत कबोल अङ्क - Mean Bid Calculation &amp; Ranking (VAT-exclusive &amp; PS-exclusive basis)</p>
                      <p className="text-xs text-blue-600 mt-1 font-mono">Formula Audit &amp; Verification Panel</p>
                    </div>
                  </div>

                  {/* Estimate Bases Display */}
                  <div className="bg-gray-50 rounded-lg p-4 mb-6">
                    <h3 className="font-medium text-gray-900 mb-3">Estimate Bases (BDS ITB 19.1 vs ITB 35.2(a))</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-white p-3 rounded border border-purple-200">
                        <p className="text-sm text-gray-500">Bid Security Basis [ITB 19.1]</p>
                        <p className="text-xl font-bold text-purple-600 font-mono">Rs. {meanBidRanking.estimateInclPsExclVat.toLocaleString()}</p>
                        <p className="text-xs text-purple-600">Incl. PS, Excl. VAT (for Bid Security 2%-3%)</p>
                      </div>
                      <div className="bg-white p-3 rounded border border-blue-200">
                        <p className="text-sm text-gray-500">Price Evaluation Basis E [ITB 35.2(a)]</p>
                        <p className="text-xl font-bold text-blue-600 font-mono">Rs. {meanBidRanking.estimateExclPsExclVat.toLocaleString()}</p>
                        <p className="text-xs text-blue-600">Excl. PS &amp; VAT (for Thresholds &amp; Mean Bid)</p>
                      </div>
                    </div>
                    {meanBidRanking.estimateInclPsExclVat > meanBidRanking.estimateExclPsExclVat && (
                      <p className="text-xs text-gray-600 mt-2">Provisional Sum (PS) = Rs. {(meanBidRanking.estimateInclPsExclVat - meanBidRanking.estimateExclPsExclVat).toLocaleString()}</p>
                    )}
                  </div>

                  {/* Threshold Summary */}
                  <div className="bg-gray-50 rounded-lg p-4 mb-6">
                    <h3 className="font-medium text-gray-900 mb-3">Threshold Summary (Section 25(5a) / ITB 35.2)</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="bg-white p-3 rounded border">
                        <p className="text-sm text-gray-500">Price Evaluation Basis E</p>
                        <p className="text-2xl font-bold text-gray-900 font-mono">Rs. {meanBidRanking.estimateExclPsExclVat.toLocaleString()}</p>
                      </div>
                      <div className="bg-white p-3 rounded border border-red-200">
                        <p className="text-sm text-gray-500">Upper Threshold E [25(5a)(क)]</p>
                        <p className="text-2xl font-bold text-red-600 font-mono">Rs. {meanBidRanking.upperThreshold.toLocaleString()}</p>
                        <p className="text-xs text-red-600">Bids &gt; this \u2192 Excluded</p>
                      </div>
                      <div className="bg-white p-3 rounded border border-orange-200">
                        <p className="text-sm text-gray-500">Lower Threshold 0.70\u00d7E [25(5a)(ख)]</p>
                        <p className="text-2xl font-bold text-orange-600 font-mono">Rs. {meanBidRanking.lowerThreshold.toLocaleString()}</p>
                        <p className="text-xs text-orange-600">Bids &lt; this \u2192 Excluded</p>
                      </div>
                    </div>
                  </div>

                  {/* Mean Bid Box */}
                  <div className="bg-gradient-to-r from-blue-600 to-blue-800 rounded-lg p-6 text-white mb-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <p className="text-blue-100 text-sm uppercase tracking-wide">Mean Bid M (Excl. VAT &amp; PS)</p>
                        <p className="text-3xl font-bold font-mono">
                          {meanBidRanking.eligibleCount > 0
                            ? `Rs. ${meanBidRanking.meanBid.toLocaleString()}`
                            : "N/A"}
                        </p>
                      </div>
                      <div>
                        <p className="text-blue-100 text-sm uppercase tracking-wide">Eligible Bidders (0.70\u00d7E \u2264 B \u2264 E)</p>
                        <p className="text-3xl font-bold">{meanBidRanking.eligibleCount}</p>
                      </div>
                      <div>
                        <p className="text-blue-100 text-sm uppercase tracking-wide">Excluded Bidders</p>
                        <p className="text-3xl font-bold">{meanBidRanking.excludedBidders.length}</p>
                      </div>
                    </div>
                    <p className="text-blue-100 text-sm mt-4">Formula: M = \u03a3(Eligible VAT-excl. &amp; PS-excl. Bid Amounts) / Count of Eligible Bids</p>
                  </div>

                  {/* Draw of Lots Warning */}
                  {meanBidRanking.drawOfLotsRequired && (
                    <div className="bg-amber-50 border-2 border-amber-500 rounded-lg p-4 mb-6 flex items-start gap-3">
                      <AlertTriangle className="w-6 h-6 text-amber-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <h3 className="font-bold text-amber-800">Draw of Lots Required (गोलाप्रथा) [ITB 36.2]</h3>
                        <p className="text-amber-700 mt-1">
                          {meanBidRanking.drawOfLotsGroups.length} group(s) of bidders are tied on both deviation from mean AND evaluated bid amount.
                          As per PPA 2063 Section 25(5b) / ITB 36.2, a draw of lots must be conducted to determine final ranking.
                        </p>
                        <div className="mt-2 space-y-1">
                          {meanBidRanking.drawOfLotsGroups.map((group, idx) => (
                            <p key={idx} className="text-sm text-amber-700">
                              Rank {group.rank}: {group.bidders.length} bidders tied at deviation Rs. {group.deviation.toLocaleString()}
                              with bid amount Rs. {group.bidAmount.toLocaleString()}
                            </p>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Eligible Bidders Ranking Table */}
                  <h3 className="font-medium text-gray-900 mb-3">Eligible Bidders - Ranked by |B - M| Deviation (VAT-exclusive &amp; PS-exclusive) [ITB 36.1]</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-max">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[4rem] whitespace-nowrap">Rank</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[10rem]">Bidder</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[10rem]">Company</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[14rem] whitespace-nowrap">Evaluated Bid (Excl. VAT &amp; PS)</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[15rem] whitespace-nowrap">|B - M| Deviation (Excl. VAT &amp; PS)</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[12rem] whitespace-nowrap">Draw of Lots [ITB 36.2]</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[7rem] whitespace-nowrap">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {meanBidRanking.rankedBidders.map((rb) => (
                          <tr key={rb.bidder.id} className={`border-b border-gray-100 hover:bg-gray-50 ${rb.drawOfLotsFlag ? "bg-amber-50" : ""}`}>
                            <td className={`py-3 px-4 text-sm font-bold text-gray-900 ${rb.rank === 1 ? "text-green-600" : ""}`}>#{rb.rank}</td>
                            <td className="py-3 px-4 font-medium text-gray-900">{rb.bidder.name}</td>
                            <td className="py-3 px-4 text-sm text-gray-900">{rb.bidder.company}</td>
                            <td className="py-3 px-4 text-sm text-gray-900 font-mono">Rs. {rb.evaluatedBidAmount.toLocaleString()}</td>
                            <td className="py-3 px-4 text-sm text-gray-900 font-mono text-blue-600">Rs. {rb.deviationFromMean.toLocaleString()}</td>
                            <td className="py-3 px-4">
                              {rb.drawOfLotsFlag ? (
                                <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-amber-100 text-amber-800">
                                  Yes (गोलाप्रथा)
                                </span>
                              ) : (
                                <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">
                                  No
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">
                                Eligible
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Excluded Bidders Table */}
                  {meanBidRanking.excludedBidders.length > 0 && (
                    <div className="mt-6">
                      <h3 className="font-medium text-gray-900 mb-3">Excluded Bidders (PPA 2063 Section 25(5a) / ITB 35.2) - VAT-exclusive &amp; PS-exclusive</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-max">
                          <thead>
                            <tr className="border-b border-gray-200">
                              <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[10rem]">Bidder</th>
                              <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[10rem]">Company</th>
                              <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[14rem] whitespace-nowrap">Evaluated Bid (Excl. VAT &amp; PS)</th>
                              <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[12rem] whitespace-nowrap">Exclusion Reason</th>
                              <th className="text-left py-3 px-4 text-sm font-medium text-gray-500 min-w-[14rem] whitespace-nowrap">Rule Reference</th>
                            </tr>
                          </thead>
                          <tbody>
                            {meanBidRanking.excludedBidders.map((eb) => (
                              <tr key={eb.bidder.id} className="border-b border-gray-100 hover:bg-gray-50 bg-red-50">
                                <td className="py-3 px-4 font-medium text-gray-900">{eb.bidder.name}</td>
                                <td className="py-3 px-4 text-sm text-gray-900">{eb.bidder.company}</td>
                                <td className="py-3 px-4 text-sm text-gray-900 font-mono">
                                  {eb.evaluatedBidAmount ? "Rs. " + eb.evaluatedBidAmount.toLocaleString() : "N/A"}
                                </td>
                                <td className="py-3 px-4">
                                  <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-red-100 text-red-800">
                                    {eb.exclusionReason}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-sm text-gray-600">
                                  {eb.exclusionReason === "> Approved Estimate" ? "25(5a)(क) / ITB 35.2" : "25(5a)(ख) / ITB 35.2"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-3 pt-6 border-t border-gray-200">
                    <button onClick={() => setStep(3)} className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors">
                      Back
                    </button>
                    <button onClick={() => setStep(5)} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                      Next: Approval
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Step 5: Approval */}
            {step === 5 && (
              <div className="space-y-6">
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <h2 className="text-2xl font-bold text-gray-900 mb-6">Super Admin Approval</h2>
                  <p className="text-gray-500 mb-6">Review the evaluation results and approve or reject each bidder.</p>

                  <div className="space-y-4">
                    {calculateOverallRanking(data, outcomes).map((ranked, index) => (
                      <div key={ranked.bidder.id} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-4">
                            <span className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-lg">#{index + 1}</span>
                            <div>
                              <p className="font-medium text-gray-900">{ranked.bidder.name}</p>
                              <p className="text-sm text-gray-500">{ranked.bidder.company} \u00b7 Combined: {ranked.combinedScore.toFixed(2)}</p>
                              {meanBidRanking && (
                                <p className="text-xs text-blue-600 mt-1">
                                  Mean Bid Rank: {meanBidRanking.rankedBidders.find(r => r.bidder.id === ranked.bidder.id)?.rank || "Excluded"}
                                  {meanBidRanking.rankedBidders.find(r => r.bidder.id === ranked.bidder.id)?.drawOfLotsFlag && " \u26a0 Draw of Lots"}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <select className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent">
                              <option value="pending">Pending</option>
                              <option value="approved">Approved</option>
                              <option value="rejected">Rejected</option>
                              <option value="conditional">Conditional</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end gap-3 pt-6 border-t border-gray-200">
                    <button onClick={() => setStep(4)} className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors">
                      Back
                    </button>
                    <button onClick={() => setStep(6)} className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors">
                      Next: Export
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Step 6: Export */}
            {step === 6 && (
              <div className="space-y-6">
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <h2 className="text-2xl font-bold text-gray-900 mb-6">Export Results</h2>
                  <p className="text-gray-500 mb-6">Download the complete evaluation report in various formats.</p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <button onClick={handleExportExcel} className="p-6 border border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-colors text-left">
                      <Download className="w-10 h-10 text-green-600 mb-3" />
                      <h3 className="font-semibold text-gray-900 mb-1">Export to Excel</h3>
                      <p className="text-sm text-gray-500">Complete evaluation data with Mean Bid Ranking, scores, and formulas</p>
                    </button>
                    <button onClick={handlePrintReport} className="p-6 border border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-colors text-left">
                      <FileText className="w-10 h-10 text-blue-600 mb-3" />
                      <h3 className="font-semibold text-gray-900 mb-1">PDF Report (A4)</h3>
                      <p className="text-sm text-gray-500">Formatted A4 report with PPA 2063 Sec 25(5a)/(5b) &amp; ITB 35.2, 36.1, 36.2 details</p>
                    </button>
                    <button className="p-6 border border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-colors text-left">
                      <ClipboardCheck className="w-10 h-10 text-purple-600 mb-3" />
                      <h3 className="font-semibold text-gray-900 mb-1">Summary Sheet</h3>
                      <p className="text-sm text-gray-500">One-page executive summary with key findings</p>
                    </button>
                  </div>

                  <div className="flex justify-end gap-3 pt-6 border-t border-gray-200">
                    <button onClick={() => setStep(5)} className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors">
                      Back
                    </button>
                    <button onClick={handleHomeClick} className="px-6 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors">
                      Finish
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Empty states for steps requiring focused bidder */}
            {(step === 1 || step === 2) && !focusedBidder && data.bidders.length > 0 && (
              <div className="text-center py-12">
                <AlertCircle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Select a bidder to continue</h3>
                <p className="text-gray-500 mb-4">Go to Overview and click "Evaluate" on a bidder to start their evaluation.</p>
                <button onClick={() => setStep(0)} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                  Go to Overview
                </button>
              </div>
            )}

            {(step === 1 || step === 2) && data.bidders.length === 0 && (
              <div className="text-center py-12">
                <Users className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No bidders found</h3>
                <p className="text-gray-500">Add bidders to the project to begin evaluation.</p>
              </div>
            )}

            {/* Step 4 empty state */}
            {step === 4 && !meanBidRanking && (
              <div className="text-center py-12">
                <Calculator className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Mean Bid Ranking not calculated</h3>
                <p className="text-gray-500 mb-4">Go to Financial Bids step, enter evaluated bid amounts, and click "Calculate Mean Bid Ranking".</p>
                <button onClick={() => setStep(3)} className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors">
                  Go to Financial Bids
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Settings Panel */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setShowSettings(false)} />
          <div className="relative w-full max-w-md bg-white rounded-t-2xl sm:rounded-xl shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Settings</h3>
              <button onClick={() => setShowSettings(false)} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
                <XIcon className="w-5 h-5 text-gray-600" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <h4 className="font-medium text-gray-900 mb-3">Evaluation Weights</h4>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm text-gray-700 mb-1">Technical Weight</label>
                    <input type="range" min="0" max="100" value={70} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600" />
                    <p className="text-sm text-gray-500 mt-1">70%</p>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-700 mb-1">Financial Weight</label>
                    <input type="range" min="0" max="100" value={30} className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600" />
                    <p className="text-sm text-gray-500 mt-1">30%</p>
                  </div>
                </div>
              </div>
              <div className="border-t border-gray-200 pt-4">
                <h4 className="font-medium text-gray-900 mb-3">Passing Thresholds</h4>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm text-gray-700 mb-1">Minimum Technical Score</label>
                    <input type="number" min="0" max="100" value={60} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-700 mb-1">Minimum Combined Score</label>
                    <input type="number" min="0" max="100" value={70} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent" />
                  </div>
                </div>
              </div>
              <div className="border-t border-gray-200 pt-4">
                <h4 className="font-medium text-gray-900 mb-3">PPA 2063 Section 25(5a)/(5b) / ITB 35.2, 36.1, 36.2</h4>
                <p className="text-sm text-gray-600">
                  This implementation follows the Public Procurement Act, 2063 (2006), Second Amendment, 2083 (2026),
                  Section 25(5a) for threshold filtering and Section 25(5b) for Mean Bid ranking of substantially responsive bids.
                  Standard Bidding Document (SBD) ITB 35.2 (Thresholds), ITB 36.1 (Ranking), ITB 36.2 (Draw of Lots).
                  All amounts are on a <strong>VAT-exclusive and PS-exclusive basis</strong> as required by ITB 35.2(a).
                  <br />
                  <strong>Bid Security Basis (ITB 19.1):</strong> Approved Estimate Incl. PS, Excl. VAT
                  <br />
                  <strong>Price Evaluation Basis (ITB 35.2(a)):</strong> Approved Estimate Excl. PS &amp; VAT
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}