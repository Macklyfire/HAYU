import { useEffect, useState, useMemo, useCallback } from "react";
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
  ChevronLeft,
  LayoutDashboard,
  CheckCircle2,
  Gavel,
  Search,
  ClipboardList,
  Table as TableIcon,
  BarChart2,
  PenTool,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle,
  XCircle,
  HelpCircle,
  Info,
  ArrowUpDown,
  Minus,
  Plus,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  Edit,
  Flag,
  Users,
  Building2,
  ScrollText,
  Archive,
  Send,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

import {
  type Project,
  type Bidder,
  type LegalExaminationChecks,
  type CompletenessExaminationChecks,
  type BidExaminationResult,
  type EvaluationData,
  type MeanBidRanking,
  type RankedEligibleBidder,
  type ExcludedBidder,
  type EvaluationCriterion,
  type Evaluator,
  type EvaluationOutcome,
  type BiddingProcedure,
} from "./types/evaluation";

import {
  evaluateBidResponsiveness,
  calculateMeanBidRanking,
  calculateOverallRanking,
  calculateTechnicalScore,
  calculateFinancialScore,
  loadDharakholaBenchmark,
  exportToExcel,
  generateReport,
  getEvaluationEstimate,
} from "./utils/evaluationHelpers";

// ============================================================================
// Types for local state
// ============================================================================

interface LegalExamState {
  [bidderId: string]: LegalExaminationChecks;
}

interface CompletenessExamState {
  [bidderId: string]: CompletenessExaminationChecks;
}

interface FinancialBidEntry {
  [bidderId: string]: {
    quotedBidAmount: number;
    evaluatedBidAmount: number;
    arithmeticCorrections: Array<{
      item: string;
      quotedRate: number;
      quotedQuantity: number;
      quotedAmount: number;
      correctedRate: number;
      correctedQuantity: number;
      correctedAmount: number;
      difference: number;
    }>;
    unconditionalDiscountPercent: number;
  };
}

interface TechnicalScoreEntry {
  [bidderId: string]: Record<string, number>; // criterionId -> score
}

interface FinancialScoreEntry {
  [bidderId: string]: Record<string, number>; // criterionId -> score
}

interface StepCompletionState {
  legalExam: boolean;
  completenessExam: boolean;
  technicalExam: boolean;
  financialBids: boolean;
  boqAnalysis: boolean;
  meanBidRanking: boolean;
  approval: boolean;
}

// ============================================================================
// Helper Components
// ============================================================================

function StepHeader({ title, description, icon: Icon }: { title: string; description?: string; icon: React.ComponentType<{ className?: string }> }) {
  const lang = useUiLang();
  const np = lang === "np";
  return (
    <div className="mb-6 flex items-start gap-4">
      <div className="p-3 bg-blue-50 rounded-xl text-blue-600">
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <h2 className="text-2xl font-bold text-slate-900">{title}</h2>
        {description && <p className="text-slate-600 mt-1">{description}</p>}
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon, title, description, action }: { icon: React.ComponentType<{ className?: string }>; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="text-center py-12">
      <div className="mx-auto mb-4 p-4 bg-slate-100 rounded-full w-16 h-16 flex items-center justify-center">
        <Icon className="w-8 h-8 text-slate-400" />
      </div>
      <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
      <p className="text-slate-500 mt-2 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

function LegalRequirementBadge({ label, met, mandatory = true }: { label: string; met: boolean; mandatory?: boolean }) {
  return (
    <Badge variant={met ? "default" : "destructive"} className="gap-1.5">
      {met ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
      <span>{label}</span>
      {mandatory && !met && <AlertCircle className="w-3 h-3" />}
    </Badge>
  );
}

function BidderSelector({ bidders, selectedBidderId, onSelect, label = "Select Bidder" }: { bidders: Bidder[]; selectedBidderId?: string; onSelect: (id: string) => void; label?: string }) {
  if (bidders.length === 0) {
    return <EmptyState icon={Users} title="No Bidders" description="Add bidders to the project before proceeding." />;
  }
  return (
    <Select value={selectedBidderId || ""} onValueChange={onSelect}>
      <SelectTrigger className="w-full max-w-md">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {bidders.map((bidder) => (
          <SelectItem key={bidder.id} value={bidder.id}>
            {bidder.name} — {bidder.company}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ============================================================================
// Step Components
// ============================================================================

function Step0Overview({
  project,
  biddingProcedure,
  setBiddingProcedure,
  onContinue,
  data,
  hasLoadedBenchmark,
  meanBidRanking,
  np,
}: {
  project: Project | null;
  biddingProcedure: BiddingProcedure;
  setBiddingProcedure: (v: BiddingProcedure) => void;
  onContinue: () => void;
  data: EvaluationData | null;
  hasLoadedBenchmark: boolean;
  meanBidRanking: MeanBidRanking | null;
  np: boolean;
}) {
  return (
    <div className="space-y-6">
      <Card className="bg-white border border-gray-200 shadow-sm">
        <CardContent className="p-6">
          {/* Bidding Procedure Mode Selector */}
          <div className="mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <p className="text-sm font-semibold text-slate-900 mb-3">{np ? "बोलिङ प्रक्रिया मोड" : "Bidding Procedure Mode"}</p>
            <div className="flex items-center gap-4 flex-wrap" role="radiogroup" aria-label={np ? "बोलिङ प्रक्रिया छान्नुहोस्" : "Select bidding procedure"}>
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
                <span className="text-xs text-slate-500 hidden sm:inline">({np ? "सीधै आर्थिक बोलमा" : "Direct to Financial Bids"})</span>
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
                <span className="text-xs text-slate-500 hidden sm:inline">({np ? "प्राविधिक + आर्थिक अङ्क" : "Technical + Financial Scores"})</span>
              </label>
            </div>
          </div>

          {/* Project Info */}
          {project && (
            <div className="mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
              <p className="text-sm font-semibold text-slate-900 mb-3">{np ? "परियोजना विवरण" : "Project Details"}</p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-slate-500">{np ? "नाम" : "Name"}</dt>
                  <dd className="font-medium text-slate-900">{project.name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{np ? "स्थिति" : "Status"}</dt>
                  <dd className="font-medium text-slate-900 capitalize">{project.status}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{np ? "बजेट" : "Budget"}</dt>
                  <dd className="font-medium text-slate-900">Rs. {project.budget.toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{np ? "मिति" : "Deadline"}</dt>
                  <dd className="font-medium text-slate-900">{project.deadline}</dd>
                </div>
              </dl>
            </div>
          )}

          {/* Estimate Bases */}
          {project && (
            <div className="mb-6 p-4 bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-xl">
              <p className="text-sm font-semibold text-purple-800 mb-3">{np ? "अनुमान आधारहरू" : "Estimate Bases"}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "बिड सुरक्षा आधार (PS समेत, VAT बगैर)" : "Bid Security Basis (Incl. PS, Excl. VAT)"}</p>
                  <p className="text-base font-bold text-purple-700 tabular-nums">Rs. {project.estimateInclPsExclVat.toLocaleString()}</p>
                </div>
                <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "मूल्य मूल्याङ्कन आधार E (PS र VAT बगैर)" : "Price Evaluation Basis E (Excl. PS & VAT)"}</p>
                  <p className="text-base font-bold text-blue-700 tabular-nums">Rs. {project.estimateExclPsExclVat.toLocaleString()}</p>
                </div>
                <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "७०% थ्रेसहोल्ड (०.७०×E)" : "70% Threshold (0.70×E)"}</p>
                  <p className="text-base font-bold text-orange-700 tabular-nums">Rs. {(project.estimateExclPsExclVat * 0.7).toLocaleString()}</p>
                </div>
              </div>
            </div>
          )}

          {/* Selection Criteria */}
          <div className="mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <p className="text-sm font-semibold text-slate-900 mb-3">{np ? "छानबिन मापदण्ड" : "Selection Criteria"}</p>
            <ul className="list-disc list-inside space-y-2 text-sm text-slate-700">
              <li>
                <strong>Rule 25(5a)(क) / ITB 35.2:</strong> Bids &gt; E → Excluded ("Exceeds Approved Estimate")
              </li>
              <li>
                <strong>Rule 25(5a)(ख) / ITB 35.2:</strong> Bids &lt; 0.70×E → Excluded ("Below 70% of Estimate")
              </li>
              <li>
                Eligible: 0.70×E ≤ B ≤ E (VAT-exclusive & PS-exclusive basis)
              </li>
            </ul>
          </div>

          {/* Continue Button */}
          <div className="flex justify-center pt-4">
            <Button
              onClick={onContinue}
              size="lg"
              className="group relative inline-flex items-center gap-2 px-8 py-4 bg-blue-600 text-white font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg hover:shadow-blue-500/20 active:scale-95"
            >
              <span>{np ? "कार्यप्रवाहमा जानुहोस्" : "Continue to Workflow"}</span>
              <ChevronRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
            </Button>
          </div>

          {/* Mean Bid Ranking Preview (if available) */}
          {meanBidRanking && (
            <div className="space-y-4 border-t pt-6">
              <h3 className="text-lg font-semibold text-slate-900">{np ? "औसत कबोल अङ्क पूर्वावलोकन" : "Mean Bid Ranking Preview"}</h3>
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-2xl font-bold text-red-600 font-mono">Rs. {meanBidRanking.upperThreshold.toLocaleString()}</p>
                      <p className="text-xs text-red-600">{np ? "यसभन्दा माथि बोल → अपात्र" : "Bids &gt; this → Excluded"}</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-orange-600 font-mono">Rs. {meanBidRanking.lowerThreshold.toLocaleString()}</p>
                      <p className="text-xs text-orange-600">{np ? "यसभन्दा तल बोल → अपात्र" : "Bids &lt; this → Excluded"}</p>
                    </div>
                  </div>

                  {meanBidRanking.drawOfLotsRequired && (
                    <div className="bg-amber-50 border-2 border-amber-500 rounded-lg p-4 mb-4 flex items-start gap-3">
                      <AlertTriangle className="w-6 h-6 text-amber-600 mt-0.5 flex-shrink-0" />
                      <span>{np ? "लोटरी आवश्यक छ" : "Draw of lots required"}</span>
                    </div>
                  )}

                  <div className="bg-white border rounded-lg p-4">
                    <p className="text-sm text-slate-600">{np ? "कुल बोल: " : "Total Bids: "}{meanBidRanking.eligibleCount + meanBidRanking.excludedBidders.length}</p>
                    <p className="text-sm text-slate-600">{np ? "योग्य बोल: " : "Qualified Bids: "}{meanBidRanking.eligibleCount}</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Step1LegalExamination({
  data,
  legalExamState,
  setLegalExamState,
  onComplete,
  isComplete,
  np,
  biddingProcedure,
}: {
  data: EvaluationData | null;
  legalExamState: LegalExamState;
  setLegalExamState: React.Dispatch<React.SetStateAction<LegalExamState>>;
  onComplete: () => void;
  isComplete: boolean;
  np: boolean;
  biddingProcedure: BiddingProcedure;
}) {
  if (!data) {
    return <EmptyState icon={ClipboardCheck} title={np ? "डेटा उपलब्ध छैन" : "No Data Available"} description={np ? "मूल्याङ्कन डेटा लोड गर्नुहोस्।" : "Load evaluation data to proceed."} />;
  }

  const bidders = data.bidders;
  const E = getEvaluationEstimate(data);
  const lowerThreshold = Math.round(E * 0.7 * 100) / 100;
  const upperThreshold = Math.round(E * 100) / 100;

  const handleAutoCheck = (bidderId: string, field: keyof LegalExaminationChecks, value: boolean) => {
    setLegalExamState((prev) => ({
      ...prev,
      [bidderId]: { ...prev[bidderId], [field]: value },
    }));
  };

  const handleManualCheck = (bidderId: string, field: keyof LegalExaminationChecks, value: boolean) => {
    setLegalExamState((prev) => ({
      ...prev,
      [bidderId]: { ...prev[bidderId], [field]: value },
    }));
  };

  const getBidderState = (bidderId: string): LegalExaminationChecks => {
    return legalExamState[bidderId] || {
      bidSecurityValid: false,
      bidSecurityAmountCorrect: false,
      priceEvaluationBasisSet: E > 0,
      bidWithinUpperThreshold: false,
      bidAboveLowerThreshold: false,
      arithmeticCorrectionDone: false,
      bidFormSigned: false,
      powerOfAttorneyValid: false,
      jointVentureAgreement: false,
      noConflictOfInterest: false,
      eligibleNationality: false,
      taxClearanceValid: false,
    };
  };

  const computeAutoPassed = (bidder: Bidder, checks: LegalExaminationChecks): number => {
    let count = 0;
    const evaluatedAmount = Math.round((bidder.evaluatedBidAmount ?? bidder.quotedBidAmount ?? 0) * 100) / 100;
    if (checks.bidSecurityValid) count++;
    if (checks.bidSecurityAmountCorrect) count++;
    if (checks.priceEvaluationBasisSet) count++;
    if (checks.bidWithinUpperThreshold || evaluatedAmount <= upperThreshold) count++;
    if (checks.bidAboveLowerThreshold || evaluatedAmount >= lowerThreshold) count++;
    if (checks.arithmeticCorrectionDone) count++;
    return count;
  };

  const computeManualPassed = (checks: LegalExaminationChecks): number => {
    let count = 0;
    if (checks.bidFormSigned) count++;
    if (checks.powerOfAttorneyValid) count++;
    if (checks.jointVentureAgreement) count++;
    if (checks.noConflictOfInterest) count++;
    if (checks.eligibleNationality) count++;
    if (checks.taxClearanceValid) count++;
    return count;
  };

  return (
    <div className="space-y-6">
      <StepHeader
        title={np ? "कानूनी परीक्षण" : "Legal Examination"}
        description={np ? "PPA 2063 दफा २५(५क) / ITB 35.2 अनुसार बोल्दारहरूको कानूनी योग्यता जाँच" : "Verify bidder legal eligibility per PPA 2063 Sec 25(5a) / ITB 35.2"}
        icon={Gavel}
      />

      <Card>
        <CardContent className="p-6">
          {/* Auto-checked Parameters */}
          <div className="mb-8">
            <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <Calculator className="w-5 h-5 text-blue-600" />
              {np ? "स्वचालित जाँच प्वाइन्टहरू (६)" : "Auto-Checked Parameters (6)"}
            </h3>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-48">{np ? "बोल्दार" : "Bidder"}</TableHead>
                    <TableHead>{np ? "बिड सुरक्षा मान्य" : "Bid Security Valid"}</TableHead>
                    <TableHead>{np ? "बिड सुरक्षा रकम सही" : "Bid Security Amount Correct"}</TableHead>
                    <TableHead>{np ? "मूल्य मूल्याङ्कन आधार E" : "Price Eval Basis E Set"}</TableHead>
                    <TableHead>{np ? "माथिल्लो थ्रेसहोल्ड (≤E)" : "Upper Threshold (≤E)"}</TableHead>
                    <TableHead>{np ? "तल्लो थ्रेसहोल्ड (≥0.7E)" : "Lower Threshold (≥0.7E)"}</TableHead>
                    <TableHead>{np ? "अंकगणित सुधार" : "Arithmetic Correction"}</TableHead>
                    <TableHead className="w-32">{np ? "पास/६" : "Pass/6"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bidders.map((bidder) => {
                    const checks = getBidderState(bidder.id);
                    const evaluatedAmount = Math.round((bidder.evaluatedBidAmount ?? bidder.quotedBidAmount ?? 0) * 100) / 100;
                    const autoPassed = computeAutoPassed(bidder, checks);
                    return (
                      <TableRow key={bidder.id}>
                        <TableCell className="font-medium">{bidder.name}</TableCell>
                        <TableCell className="text-center">
                          <Checkbox
                            checked={checks.bidSecurityValid}
                            onCheckedChange={(v) => handleAutoCheck(bidder.id, "bidSecurityValid", v as boolean)}
                            disabled={E <= 0}
                          />
                        </TableCell>
                        <TableCell className="text-center">
                          <Checkbox
                            checked={checks.bidSecurityAmountCorrect}
                            onCheckedChange={(v) => handleAutoCheck(bidder.id, "bidSecurityAmountCorrect", v as boolean)}
                            disabled={E <= 0}
                          />
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant={checks.priceEvaluationBasisSet ? "default" : "destructive"}>
                            {checks.priceEvaluationBasisSet ? "✓" : "✗"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant={evaluatedAmount <= upperThreshold ? "default" : "destructive"}>
                            {evaluatedAmount <= upperThreshold ? "✓" : "✗"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant={evaluatedAmount >= lowerThreshold ? "default" : "destructive"}>
                            {evaluatedAmount >= lowerThreshold ? "✓" : "✗"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Checkbox
                            checked={checks.arithmeticCorrectionDone}
                            onCheckedChange={(v) => handleAutoCheck(bidder.id, "arithmeticCorrectionDone", v as boolean)}
                          />
                        </TableCell>
                        <TableCell className="font-mono font-semibold">{autoPassed}/6</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Manual Checklist Items */}
          <div className="mb-8">
            <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-green-600" />
              {np ? "मैनुअल चेकलिस्ट (६)" : "Manual Checklist Items (6)"}
            </h3>
            <div className="space-y-4">
              {bidders.map((bidder) => {
                const checks = getBidderState(bidder.id);
                const manualPassed = computeManualPassed(checks);
                return (
                  <Card key={bidder.id} className="border-slate-200">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base font-medium">{bidder.name} — {bidder.company}</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {[
                          { key: "bidFormSigned", label: np ? "बिड फर्म हस्ताक्षरित" : "Bid Form Signed" },
                          { key: "powerOfAttorneyValid", label: np ? "पावर अटर्नी मान्य" : "Power of Attorney Valid" },
                          { key: "jointVentureAgreement", label: np ? "संयुक्त उद्यम सम्झौता" : "JV Agreement" },
                          { key: "noConflictOfInterest", label: np ? "हित टकराव छैन" : "No Conflict of Interest" },
                          { key: "eligibleNationality", label: np ? "योग्य राष्ट्रियता" : "Eligible Nationality" },
                          { key: "taxClearanceValid", label: np ? "कर निकासा मान्य" : "Tax Clearance Valid" },
                        ].map(({ key, label }) => (
                          <LegalRequirementBadge
                            key={key}
                            label={label}
                            met={checks[key as keyof LegalExaminationChecks]}
                            mandatory
                          />
                        ))}
                      </div>
                      <div className="mt-3 flex items-center gap-4 text-sm">
                        <span className={manualPassed === 6 ? "text-green-600 font-semibold" : "text-slate-600"}>
                          {np ? "मैनुअल पास: " : "Manual Pass: "}{manualPassed}/6
                        </span>
                        {manualPassed < 6 && (
                          <Badge variant="destructive">{np ? "अपूर्ण" : "Incomplete"}</Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Summary */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <h4 className="font-semibold text-slate-900 mb-3">{np ? "सारांश" : "Summary"}</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {bidders.map((bidder) => {
                const checks = getBidderState(bidder.id);
                const autoPassed = computeAutoPassed(bidder, checks);
                const manualPassed = computeManualPassed(checks);
                const legalPassed = autoPassed === 6 && manualPassed === 6;
                return (
                  <div className={`p-3 rounded-lg ${legalPassed ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"}`}>
                    <p className="font-medium">{bidder.name}</p>
                    <p className="text-sm text-slate-600">Auto: {autoPassed}/6 | Manual: {manualPassed}/6</p>
                    <Badge variant={legalPassed ? "default" : "destructive"} className="mt-2">
                      {legalPassed ? (np ? "कानूनी पास" : "Legal Pass") : (np ? "कानूनी असफल" : "Legal Fail")}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Complete Button */}
          <div className="flex justify-end pt-4 border-t">
            <Button
              onClick={onComplete}
              disabled={!isComplete}
              className="gap-2"
            >
              {np ? "पूर्ण गर्नुहोस्" : "Mark Complete"}
              <CheckCircle2 className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Step2CompletenessExamination({
  data,
  legalExamState,
  completenessExamState,
  setCompletenessExamState,
  onComplete,
  isComplete,
  np,
}: {
  data: EvaluationData | null;
  legalExamState: LegalExamState;
  completenessExamState: CompletenessExamState;
  setCompletenessExamState: React.Dispatch<React.SetStateAction<CompletenessExamState>>;
  onComplete: () => void;
  isComplete: boolean;
  np: boolean;
}) {
  if (!data) {
    return <EmptyState icon={ClipboardList} title={np ? "डेटा उपलब्ध छैन" : "No Data Available"} description={np ? "मूल्याङ्कन डेटा लोड गर्नुहोस्।" : "Load evaluation data to proceed."} />;
  }

  // Only show bidders who passed legal examination
  const legalPassedBidders = data.bidders.filter((bidder) => {
    const checks = legalExamState[bidder.id];
    if (!checks) return false;
    const autoPassed = Object.values(checks).filter((v, i) => i < 6 && v).length;
    const manualPassed = Object.values(checks).filter((v, i) => i >= 6 && v).length;
    return autoPassed === 6 && manualPassed === 6;
  });

  if (legalPassedBidders.length === 0) {
    return (
      <div className="space-y-6">
        <StepHeader
          title={np ? "पूर्णता परीक्षण" : "Completeness Examination"}
          description={np ? "कानूनी परीक्षण पास गरेका बोल्दारहरूको मात्र पूर्णता जाँचिनेछ" : "Only bidders who passed legal examination are checked for completeness"}
          icon={ClipboardList}
        />
        <Card>
          <CardContent className="p-12 text-center">
            <AlertCircle className="mx-auto mb-4 w-12 h-12 text-amber-500" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">{np ? "कुनै बोल्दार कानूनी परीक्षण पास गरिएको छैन" : "No Bidders Passed Legal Examination"}</h3>
            <p className="text-slate-600 mb-6 max-w-md mx-auto">
              {np ? "कृपया पहिले कानूनी परीक्षण चरण पूरा गर्नुहोस्।" : "Please complete the Legal Examination step first."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleCheck = (bidderId: string, field: keyof CompletenessExaminationChecks, value: boolean) => {
    setCompletenessExamState((prev) => ({
      ...prev,
      [bidderId]: { ...prev[bidderId], [field]: value },
    }));
  };

  const getBidderState = (bidderId: string): CompletenessExaminationChecks => {
    return completenessExamState[bidderId] || {
      allFormsSubmitted: false,
      allPagesSigned: false,
      pageNumbersSequential: false,
      technicalProposalComplete: false,
      personnelScheduleComplete: false,
      equipmentScheduleComplete: false,
      methodologySubmitted: false,
      workProgramSubmitted: false,
      billOfQuantitiesComplete: false,
      bidPriceScheduleComplete: false,
      unconditionalDiscountDeclared: false,
      arithmeticCorrectionsVerified: false,
      evaluatedAmountCalculated: false,
      bidSecurityOriginalSubmitted: false,
      certificatesAttached: false,
      noMaterialDeviations: false,
    };
  };

  const computePassed = (checks: CompletenessExaminationChecks): number => {
    return Object.values(checks).filter(Boolean).length;
  };

  const sections = [
    { title: np ? "सामान्य" : "General", keys: ["allFormsSubmitted", "allPagesSigned", "pageNumbersSequential"] as const },
    { title: np ? "प्राविधिक" : "Technical", keys: ["technicalProposalComplete", "personnelScheduleComplete", "equipmentScheduleComplete", "methodologySubmitted", "workProgramSubmitted"] as const },
    { title: np ? "आर्थिक" : "Financial", keys: ["billOfQuantitiesComplete", "bidPriceScheduleComplete", "unconditionalDiscountDeclared", "arithmeticCorrectionsVerified", "evaluatedAmountCalculated"] as const },
    { title: np ? "कागजात" : "Documents", keys: ["bidSecurityOriginalSubmitted", "certificatesAttached", "noMaterialDeviations"] as const },
  ];

  const labels: Record<keyof CompletenessExaminationChecks, string> = {
    allFormsSubmitted: np ? "सबै फारम पेश गरिएको" : "All Forms Submitted",
    allPagesSigned: np ? "सबै पृष्ठ हस्ताक्षरित" : "All Pages Signed",
    pageNumbersSequential: np ? "पृष्ठ नम्बर क्रमबद्ध" : "Page Numbers Sequential",
    technicalProposalComplete: np ? "प्राविधिक प्रस्ताव पूरा" : "Technical Proposal Complete",
    personnelScheduleComplete: np ? "कर्मचारी तालिका पूरा" : "Personnel Schedule Complete",
    equipmentScheduleComplete: np ? "उपकरण तालिका पूरा" : "Equipment Schedule Complete",
    methodologySubmitted: np ? "विधि पेश गरिएको" : "Methodology Submitted",
    workProgramSubmitted: np ? "कार्य कार्यक्रम पेश गरिएको" : "Work Program Submitted",
    billOfQuantitiesComplete: np ? "BOQ पूरा मूल्यसहित" : "BOQ Complete with Prices",
    bidPriceScheduleComplete: np ? "बिड मूल्य तालिका पूरा" : "Bid Price Schedule Complete",
    unconditionalDiscountDeclared: np ? "बिना सर्त छुट घोषणा" : "Unconditional Discount Declared",
    arithmeticCorrectionsVerified: np ? "अंकगणित सुधार सत्यापित" : "Arithmetic Corrections Verified",
    evaluatedAmountCalculated: np ? "मूल्याङ्कित रकम गणना" : "Evaluated Amount Calculated",
    bidSecurityOriginalSubmitted: np ? "मूल बिड सुरक्षा पेश" : "Bid Security Original Submitted",
    certificatesAttached: np ? "सबै प्रमाणपत्र संलग्न" : "All Certificates Attached",
    noMaterialDeviations: np ? "भौतिक विचलन छैन" : "No Material Deviations",
  };

  return (
    <div className="space-y-6">
      <StepHeader
        title={np ? "पूर्णता परीक्षण" : "Completeness Examination"}
        description={np ? "कानूनी परीक्षण पास गरेका १७ जाँच प्वाइन्टहरू" : "17 check points for legal-pass bidders only"}
        icon={ClipboardList}
      />

      <Card>
        <CardContent className="p-6">
          <div className="space-y-8">
            {legalPassedBidders.map((bidder) => {
              const checks = getBidderState(bidder.id);
              const passedCount = computePassed(checks);
              return (
                <div key={bidder.id} className="border rounded-xl overflow-hidden">
                  <div className="bg-slate-50 px-6 py-4 border-b flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Building2 className="w-5 h-5 text-slate-600" />
                      <div>
                        <p className="font-medium">{bidder.name}</p>
                        <p className="text-sm text-slate-500">{bidder.company}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={passedCount === 17 ? "default" : "secondary"} className="text-base px-3 py-1">
                        {passedCount}/17
                      </Badge>
                      {passedCount === 17 && <CheckCircle className="w-5 h-5 text-green-600" />}
                    </div>
                  </div>
                  <div className="p-6 space-y-6">
                    {sections.map((section) => (
                      <div key={section.title}>
                        <h5 className="font-medium text-slate-900 mb-3 pb-2 border-b">{section.title}</h5>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {section.keys.map((key) => (
                            <LegalRequirementBadge
                              key={key}
                              label={labels[key]}
                              met={checks[key]}
                              mandatory
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Complete Button */}
          <div className="flex justify-end pt-4 border-t mt-6">
            <Button
              onClick={onComplete}
              disabled={!isComplete}
              className="gap-2"
            >
              {np ? "पूर्ण गर्नुहोस्" : "Mark Complete"}
              <CheckCircle2 className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Step3FinancialBids({
  data,
  financialBidEntries,
  setFinancialBidEntries,
  legalExamState,
  completenessExamState,
  onComplete,
  isComplete,
  np,
  biddingProcedure,
}: {
  data: EvaluationData | null;
  financialBidEntries: FinancialBidEntry;
  setFinancialBidEntries: React.Dispatch<React.SetStateAction<FinancialBidEntry>>;
  legalExamState: LegalExamState;
  completenessExamState: CompletenessExamState;
  onComplete: () => void;
  isComplete: boolean;
  np: boolean;
  biddingProcedure: BiddingProcedure;
}) {
  if (!data) {
    return <EmptyState icon={Calculator} title={np ? "डेटा उपलब्ध छैन" : "No Data Available"} description={np ? "मूल्याङ्कन डेटा लोड गर्नुहोस्।" : "Load evaluation data to proceed."} />;
  }

  // Determine eligible bidders based on procedure
  let eligibleBidders: Bidder[];
  if (biddingProcedure === "1S1E") {
    // For 1S1E, bidders who passed both legal and completeness
    eligibleBidders = data.bidders.filter((bidder) => {
      const legal = legalExamState[bidder.id];
      const complete = completenessExamState[bidder.id];
      if (!legal || !complete) return false;
      const autoPassed = Object.values(legal).filter((v, i) => i < 6 && v).length;
      const manualPassed = Object.values(legal).filter((v, i) => i >= 6 && v).length;
      const completePassed = Object.values(complete).filter(Boolean).length;
      return autoPassed === 6 && manualPassed === 6 && completePassed === 17;
    });
  } else {
    // For 1S2E, all bidders (technical evaluation happens separately)
    eligibleBidders = data.bidders;
  }

  const handleAmountChange = (bidderId: string, field: "quotedBidAmount" | "evaluatedBidAmount", value: number) => {
    setFinancialBidEntries((prev) => ({
      ...prev,
      [bidderId]: { ...prev[bidderId], [field]: value },
    }));
  };

  const handleDiscountChange = (bidderId: string, value: number) => {
    setFinancialBidEntries((prev) => ({
      ...prev,
      [bidderId]: { ...prev[bidderId], unconditionalDiscountPercent: value },
    }));
  };

  const addCorrection = (bidderId: string) => {
    setFinancialBidEntries((prev) => ({
      ...prev,
      [bidderId]: {
        ...prev[bidderId],
        arithmeticCorrections: [
          ...(prev[bidderId]?.arithmeticCorrections || []),
          { item: "", quotedRate: 0, quotedQuantity: 0, quotedAmount: 0, correctedRate: 0, correctedQuantity: 0, correctedAmount: 0, difference: 0 },
        ],
      },
    }));
  };

  const updateCorrection = (bidderId: string, index: number, field: string, value: number | string) => {
    setFinancialBidEntries((prev) => {
      const corrections = [...(prev[bidderId]?.arithmeticCorrections || [])];
      corrections[index] = { ...corrections[index], [field]: value };
      // Recalculate difference only for numeric fields
      if (typeof value === "number" && (field === "correctedRate" || field === "correctedQuantity" || field === "correctedAmount")) {
        corrections[index].difference = corrections[index].correctedAmount - corrections[index].quotedAmount;
      }
      return { ...prev, [bidderId]: { ...prev[bidderId], arithmeticCorrections: corrections } };
    });
  };

  const removeCorrection = (bidderId: string, index: number) => {
    setFinancialBidEntries((prev) => ({
      ...prev,
      [bidderId]: {
        ...prev[bidderId],
        arithmeticCorrections: prev[bidderId]?.arithmeticCorrections.filter((_, i) => i !== index) || [],
      },
    }));
  };

  const getEntry = (bidderId: string) => financialBidEntries[bidderId] || {
    quotedBidAmount: 0,
    evaluatedBidAmount: 0,
    arithmeticCorrections: [],
    unconditionalDiscountPercent: 0,
  };

  const projectE = data.project.estimateExclPsExclVat > 0 ? data.project.estimateExclPsExclVat : data.project.approvedEstimate;
  const lowerThreshold = Math.round(projectE * 0.7 * 100) / 100;
  const upperThreshold = Math.round(projectE * 100) / 100;

  return (
    <div className="space-y-6">
      <StepHeader
        title={np ? "आर्थिक बोल प्रस्ताव" : "Financial Bid Proposal"}
        description={np ? "बोल्दारहरूको आर्थिक बोल रकम प्रविष्ट गर्नुहोस्" : "Enter financial bid amounts for each bidder"}
        icon={Calculator}
      />

      {/* Threshold Reference */}
      <Card className="bg-gradient-to-r from-purple-50 to-blue-50 border-purple-200">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{np ? "मूल्य मूल्याङ्कन आधार E" : "Price Evaluation Basis E"}</p>
              <p className="text-xl font-bold text-blue-700 tabular-nums">Rs. {projectE.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{np ? "माथिल्लो थ्रेसहोल्ड (E)" : "Upper Threshold (E)"}</p>
              <p className="text-xl font-bold text-red-600 tabular-nums">Rs. {upperThreshold.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{np ? "तल्लो थ्रेसहोल्ड (0.70×E)" : "Lower Threshold (0.70×E)"}</p>
              <p className="text-xl font-bold text-orange-600 tabular-nums">Rs. {lowerThreshold.toLocaleString()}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bid Entry Table */}
      <Card>
        <CardContent className="p-6">
          {eligibleBidders.length === 0 ? (
            <EmptyState
              icon={Users}
              title={np ? "योग्य बोल्दार छैनन्" : "No Eligible Bidders"}
              description={biddingProcedure === "1S1E"
                ? (np ? "कानूनी र पूर्णता परीक्षण पास गरेका बोल्दारहरू खोज्न सकिएन।" : "No bidders found who passed both legal and completeness examinations.")
                : (np ? "कुनै बोल्दार थपिएका छैनन्।" : "No bidders have been added.")
              }
            />
          ) : (
            <div className="space-y-6">
              {eligibleBidders.map((bidder) => {
                const entry = getEntry(bidder.id);
                const evaluatedAmount = entry.evaluatedBidAmount || entry.quotedBidAmount;
                const isAboveUpper = evaluatedAmount > upperThreshold;
                const isBelowLower = evaluatedAmount < lowerThreshold && evaluatedAmount > 0;
                const isEligible = evaluatedAmount >= lowerThreshold && evaluatedAmount <= upperThreshold && evaluatedAmount > 0;
                return (
                  <div key={bidder.id} className="border rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-6 py-4 border-b flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Building2 className="w-5 h-5 text-slate-600" />
                        <div>
                          <p className="font-medium">{bidder.name}</p>
                          <p className="text-sm text-slate-500">{bidder.company}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {isAboveUpper && <Badge variant="destructive">{np ? "माथिल्लो थ्रेसहोल्ड उल्लंघन" : "Exceeds Upper Threshold"}</Badge>}
                        {isBelowLower && <Badge variant="destructive">{np ? "तल्लो थ्रेसहोल्ड तल" : "Below Lower Threshold"}</Badge>}
                        {isEligible && <Badge variant="default">{np ? "योग्य" : "Eligible"}</Badge>}
                        {!evaluatedAmount && <Badge variant="secondary">{np ? "रकम प्रविष्ट नभएको" : "Amount Not Entered"}</Badge>}
                      </div>
                    </div>
                    <div className="p-6 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <Label className="block text-sm font-medium text-slate-700 mb-1">{np ? "कोटेड बोल रकम (VAT/PS बगैर)" : "Quoted Bid Amount (Excl. VAT/PS)"}</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={entry.quotedBidAmount}
                            onChange={(e) => handleAmountChange(bidder.id, "quotedBidAmount", parseFloat(e.target.value) || 0)}
                            className="text-right font-mono"
                            placeholder="0.00"
                          />
                        </div>
                        <div>
                          <Label className="block text-sm font-medium text-slate-700 mb-1">{np ? "मूल्याङ्कित बोल रकम" : "Evaluated Bid Amount"}</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={entry.evaluatedBidAmount}
                            onChange={(e) => handleAmountChange(bidder.id, "evaluatedBidAmount", parseFloat(e.target.value) || 0)}
                            className="text-right font-mono"
                            placeholder="0.00"
                          />
                        </div>
                        <div>
                          <Label className="block text-sm font-medium text-slate-700 mb-1">{np ? "बिना सर्त छुट %" : "Unconditional Discount %"}</Label>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            value={entry.unconditionalDiscountPercent}
                            onChange={(e) => handleDiscountChange(bidder.id, parseFloat(e.target.value) || 0)}
                            className="text-right font-mono"
                            placeholder="0.00"
                          />
                        </div>
                      </div>

                      {/* Arithmetic Corrections */}
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <h5 className="font-medium text-slate-900">{np ? "अंकगणित सुधारहरू" : "Arithmetic Corrections"}</h5>
                          <Button variant="outline" size="sm" onClick={() => addCorrection(bidder.id)}>
                            <Plus className="w-4 h-4 mr-1" /> {np ? "थप्नुहोस्" : "Add"}
                          </Button>
                        </div>
                        {entry.arithmeticCorrections.length === 0 ? (
                          <p className="text-sm text-slate-500">{np ? "कुनै अंकगणित सुधार थपिएको छैन।" : "No arithmetic corrections added."}</p>
                        ) : (
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>{np ? "आइटम" : "Item"}</TableHead>
                                  <TableHead>{np ? "कोटेड दर" : "Quoted Rate"}</TableHead>
                                  <TableHead>{np ? "कोटेड मात्रा" : "Quoted Qty"}</TableHead>
                                  <TableHead>{np ? "कोटेड रकम" : "Quoted Amt"}</TableHead>
                                  <TableHead>{np ? "सुधारिएको दर" : "Corrected Rate"}</TableHead>
                                  <TableHead>{np ? "सुधारिएको मात्रा" : "Corrected Qty"}</TableHead>
                                  <TableHead>{np ? "सुधारिएको रकम" : "Corrected Amt"}</TableHead>
                                  <TableHead>{np ? "अन्तर" : "Diff"}</TableHead>
                                  <TableHead className="w-12"></TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {entry.arithmeticCorrections.map((corr, idx) => (
                                  <TableRow key={idx}>
                                    <TableCell>
                                      <Input
                                        value={corr.item}
                                        onChange={(e) => updateCorrection(bidder.id, idx, "item", e.target.value)}
                                        placeholder={np ? "आइटम नाम" : "Item name"}
                                        className="w-full"
                                      />
                                    </TableCell>
                                    <TableCell>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        value={corr.quotedRate}
                                        onChange={(e) => updateCorrection(bidder.id, idx, "quotedRate", parseFloat(e.target.value) || 0)}
                                        className="text-right w-full font-mono"
                                      />
                                    </TableCell>
                                    <TableCell>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        value={corr.quotedQuantity}
                                        onChange={(e) => updateCorrection(bidder.id, idx, "quotedQuantity", parseFloat(e.target.value) || 0)}
                                        className="text-right w-full font-mono"
                                      />
                                    </TableCell>
                                    <TableCell className="font-mono text-right">Rs. {corr.quotedAmount.toLocaleString()}</TableCell>
                                    <TableCell>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        value={corr.correctedRate}
                                        onChange={(e) => updateCorrection(bidder.id, idx, "correctedRate", parseFloat(e.target.value) || 0)}
                                        className="text-right w-full font-mono"
                                      />
                                    </TableCell>
                                    <TableCell>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        value={corr.correctedQuantity}
                                        onChange={(e) => updateCorrection(bidder.id, idx, "correctedQuantity", parseFloat(e.target.value) || 0)}
                                        className="text-right w-full font-mono"
                                      />
                                    </TableCell>
                                    <TableCell className="font-mono text-right">Rs. {corr.correctedAmount.toLocaleString()}</TableCell>
                                    <TableCell className="font-mono text-right">{corr.difference >= 0 ? "+" : ""}Rs. {corr.difference.toLocaleString()}</TableCell>
                                    <TableCell>
                                      <Button variant="ghost" size="icon" onClick={() => removeCorrection(bidder.id, idx)} className="text-red-600 hover:text-red-700">
                                        <Trash2 className="w-4 h-4" />
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Complete Button */}
          <div className="flex justify-end pt-4 border-t mt-6">
            <Button
              onClick={onComplete}
              disabled={!isComplete}
              className="gap-2"
            >
              {np ? "पूर्ण गर्नुहोस्" : "Mark Complete"}
              <CheckCircle2 className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Step4BOQAnalysis({
  data,
  financialBidEntries,
  np,
  biddingProcedure,
}: {
  data: EvaluationData | null;
  financialBidEntries: FinancialBidEntry;
  np: boolean;
  biddingProcedure: BiddingProcedure;
}) {
  if (!data) {
    return <EmptyState icon={Table} title={np ? "डेटा उपलब्ध छैन" : "No Data Available"} description={np ? "मूल्याङ्कन डेटा लोड गर्नुहोस्।" : "Load evaluation data to proceed."} />;
  }

  // Get bidders with financial entries
  const biddersWithEntries = data.bidders.filter((b) => financialBidEntries[b.id] && (financialBidEntries[b.id].quotedBidAmount > 0 || financialBidEntries[b.id].evaluatedBidAmount > 0));

  if (biddersWithEntries.length === 0) {
return (
  <div className="space-y-6">
    <StepHeader title={np ? "BOQ दर तुलना" : "BOQ Rate Comparison"} description={np ? "बोल्दारहरूको BOQ दरहरूको तुलनात्मक विश्लेषण" : "Comparative analysis of BOQ rates across bidders"} icon={TableIcon} />
    <Card>
      <CardContent className="p-12 text-center">
        <TableIcon className="mx-auto mb-4 w-12 h-12 text-slate-400" />
        <h3 className="text-lg font-semibold text-slate-900 mb-2">{np ? "कुनै आर्थिक बोल प्रविष्ट नभएको" : "No Financial Bids Entered"}</h3>
        <p className="text-slate-600 mb-6 max-w-md mx-auto">{np ? "कृपया पहिले आर्थिक बोल प्रस्ताव चरणमा बोल रकमहरू प्रविष्ट गर्नुहोस्।" : "Please enter bid amounts in the Financial Bid Proposal step first."}</p>
      </CardContent>
    </Card>
  </div>
);
  }

  // For now, show a comparative table of bid amounts
  // In a real implementation, this would show item-by-item BOQ comparison
  return (
    <div className="space-y-6">
      <StepHeader
        title={np ? "BOQ दर तुलनात्मक विश्लेषण" : "Comparative BOQ Rate Analysis"}
        description={np ? "बोल्दारहरूको दरहरूको तुलनात्मक विश्लेषण र असामान्य दरहरूको पहिचान" : "Comparative analysis of bidder rates and identification of abnormal rates"}
        icon={TableIcon}
      />

      <Card>
        <CardHeader>
          <CardTitle>{np ? "बोल रकम तुलना" : "Bid Amount Comparison"}</CardTitle>
          <CardDescription>{np ? "सबै बोल्दारहरूको कोटेड र मूल्याङ्कित बोल रकम" : "Quoted and evaluated bid amounts for all bidders"}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{np ? "बोल्दार" : "Bidder"}</TableHead>
                  <TableHead>{np ? "कम्पनी" : "Company"}</TableHead>
                  <TableHead className="text-right">{np ? "कोटेड रकम" : "Quoted Amount"}</TableHead>
                  <TableHead className="text-right">{np ? "मूल्याङ्कित रकम" : "Evaluated Amount"}</TableHead>
                  <TableHead className="text-right">{np ? "छुट %" : "Discount %"}</TableHead>
                  <TableHead className="text-right">{np ? "कुल सुधार" : "Total Corrections"}</TableHead>
                  <TableHead>{np ? "स्थिति" : "Status"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {biddersWithEntries.map((bidder) => {
                  const entry = financialBidEntries[bidder.id];
                  const totalCorrections = entry.arithmeticCorrections.reduce((sum, c) => sum + c.difference, 0);
                  const evaluatedAmount = entry.evaluatedBidAmount || entry.quotedBidAmount;
                  const projectE = data.project.estimateExclPsExclVat > 0 ? data.project.estimateExclPsExclVat : data.project.approvedEstimate;
                  const lowerThreshold = Math.round(projectE * 0.7 * 100) / 100;
                  const upperThreshold = Math.round(projectE * 100) / 100;
                  const isAboveUpper = evaluatedAmount > upperThreshold;
                  const isBelowLower = evaluatedAmount < lowerThreshold && evaluatedAmount > 0;
                  const isEligible = evaluatedAmount >= lowerThreshold && evaluatedAmount <= upperThreshold && evaluatedAmount > 0;
                  return (
                    <TableRow key={bidder.id}>
                      <TableCell className="font-medium">{bidder.name}</TableCell>
                      <TableCell>{bidder.company}</TableCell>
                      <TableCell className="text-right font-mono">Rs. {entry.quotedBidAmount.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">Rs. {evaluatedAmount.toLocaleString()}</TableCell>
                      <TableCell className="text-right">{entry.unconditionalDiscountPercent}%</TableCell>
                      <TableCell className="text-right font-mono">{totalCorrections >= 0 ? "+" : ""}Rs. {totalCorrections.toLocaleString()}</TableCell>
                      <TableCell>
                        {isAboveUpper && <Badge variant="destructive">{np ? "> E" : "> E"}</Badge>}
                        {isBelowLower && <Badge variant="destructive">{np ? "< 0.7E" : "< 0.7E"}</Badge>}
                        {isEligible && <Badge variant="default">{np ? "योग्य" : "Eligible"}</Badge>}
                        {!evaluatedAmount && <Badge variant="secondary">{np ? "रकम नभएको" : "No Amount"}</Badge>}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Note about detailed BOQ comparison */}
      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="p-4 flex items-start gap-3">
          <Info className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-medium text-amber-800">{np ? "नोट: विस्तृत BOQ आइटम-दर-आइटम तुलना" : "Note: Detailed BOQ Item-by-Item Comparison"}</p>
            <p className="text-sm text-amber-700 mt-1">
              {np ? "यस संस्करणमा केवल बोल रकमको तुलना देखाइएको छ। विस्तृत BOQ दर तुलना (आइटम-दर-आइटम) को लागि BOQ डेटा प्रविष्ट गर्न आवश्यक पर्छ।" : "This version shows bid amount comparison only. Detailed BOQ rate comparison (item-by-item) requires BOQ data entry."}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Step5MeanBidRanking({
  data,
  financialBidEntries,
  legalExamState,
  completenessExamState,
  setMeanBidRanking,
  onComplete,
  isComplete,
  np,
  biddingProcedure,
}: {
  data: EvaluationData | null;
  financialBidEntries: FinancialBidEntry;
  legalExamState: LegalExamState;
  completenessExamState: CompletenessExamState;
  setMeanBidRanking: (ranking: MeanBidRanking | null) => void;
  onComplete: () => void;
  isComplete: boolean;
  np: boolean;
  biddingProcedure: BiddingProcedure;
}) {
  if (!data) {
    return <EmptyState icon={Award} title={np ? "डेटा उपलब्ध छैन" : "No Data Available"} description={np ? "मूल्याङ्कन डेटा लोड गर्नुहोस्।" : "Load evaluation data to proceed."} />;
  }

  const [ranking, setRanking] = useState<MeanBidRanking | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  const calculateRanking = useCallback(() => {
    if (!data) return;

    setIsCalculating(true);
    try {
      // Build EvaluationOutcome array from financial entries
      const outcomes: EvaluationOutcome[] = data.bidders.map((bidder) => {
        const entry = financialBidEntries[bidder.id];
        const evaluatedAmount = entry?.evaluatedBidAmount ?? entry?.quotedBidAmount ?? 0;
        return {
          b: { ...bidder, evaluatedBidAmount: evaluatedAmount },
          technical: "Complete" as const,
          financial: "Complete" as const,
          overall: "Pending" as const,
          scores: {},
        };
      });

      const result = calculateMeanBidRanking(data, outcomes);
      setRanking(result);
      setMeanBidRanking(result);
    } catch (error) {
      console.error("Mean bid ranking calculation failed:", error);
      toast.error(np ? "औसत कबोल गणना असफल" : "Mean bid calculation failed");
    } finally {
      setIsCalculating(false);
    }
  }, [data, financialBidEntries, setMeanBidRanking, np]);

  useEffect(() => {
    calculateRanking();
  }, [calculateRanking]);

  const projectE = data.project.estimateExclPsExclVat > 0 ? data.project.estimateExclPsExclVat : data.project.approvedEstimate;
  const estimateInclPs = data.project.estimateInclPsExclVat > 0 ? data.project.estimateInclPsExclVat : data.project.approvedEstimate;

  if (!ranking) {
    return (
      <div className="space-y-6">
        <StepHeader title={np ? "औसत कबोल र्याङ्किङ" : "Mean Bid Ranking"} description={np ? "PPA 2063 दफा २५(५ख) / ITB 36.1, 36.2 अनुसार औसत कबोल गणना र र्याङ्किङ" : "Mean bid calculation and ranking per PPA 2063 Sec 25(5b) / ITB 36.1, 36.2"} icon={Award} />
        <Card>
          <CardContent className="p-12 text-center">
            {isCalculating ? (
              <>
                <Loader2 className="mx-auto mb-4 w-12 h-12 animate-spin text-blue-600" />
                <p className="text-slate-600">{np ? "गणना गर्दै..." : "Calculating..."}</p>
              </>
            ) : (
              <>
                <AlertCircle className="mx-auto mb-4 w-12 h-12 text-amber-500" />
                <h3 className="text-lg font-semibold text-slate-900 mb-2">{np ? "गणना तयार" : "Ready to Calculate"}</h3>
                <p className="text-slate-600 mb-6 max-w-md mx-auto">{np ? "तलको बटन दबाई औसत कबोल र र्याङ्किङ गणना गर्नुहोस्।" : "Click the button below to calculate mean bid and ranking."}</p>
                <Button onClick={calculateRanking} className="gap-2">
                  <Calculator className="w-4 h-4" />
                  {np ? "गणना गर्नुहोस्" : "Calculate"}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <StepHeader
        title={np ? "औसत कबोल र्याङ्किङ" : "Mean Bid Ranking"}
        description={np ? "PPA 2063 दफा २५(५ख) / ITB 36.1, 36.2 अनुसार परिणाम" : "Results per PPA 2063 Sec 25(5b) / ITB 36.1, 36.2"}
        icon={Award}
      />

      {/* Threshold Summary */}
      <Card className="bg-gradient-to-r from-purple-50 to-blue-50 border-purple-200">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "बिड सुरक्षा आधार (PS समेत)" : "Bid Security Basis (Incl. PS)"}</p>
              <p className="text-base font-bold text-purple-700 tabular-nums">Rs. {estimateInclPs.toLocaleString()}</p>
            </div>
            <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "मूल्य मूल्याङ्कन आधार E" : "Price Evaluation Basis E"}</p>
              <p className="text-base font-bold text-blue-700 tabular-nums">Rs. {projectE.toLocaleString()}</p>
            </div>
            <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "तल्लो थ्रेसहोल्ड (0.70×E)" : "Lower Threshold (0.70×E)"}</p>
              <p className="text-base font-bold text-orange-700 tabular-nums">Rs. {ranking.lowerThreshold.toLocaleString()}</p>
            </div>
            <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "औसत कबोल M" : "Mean Bid M"}</p>
              <p className="text-base font-bold text-emerald-700 tabular-nums">Rs. {ranking.meanBid.toLocaleString()}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Draw of Lots Alert */}
      {ranking.drawOfLotsRequired && (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-semibold text-amber-800">{np ? "गोलाप्रथा आवश्यक (ITB 36.2)" : "Draw of Lots Required (ITB 36.2)"}</p>
              <p className="text-sm text-amber-700 mt-1">
                {ranking.drawOfLotsGroups.length} {np ? "समूहहरू दुवै विचलन र बोल रकममा बराबर छन्।" : "group(s) tied on both deviation AND bid amount."}
              </p>
              <div className="mt-2 space-y-1">
                {ranking.drawOfLotsGroups.map((group, idx) => (
                  <p key={idx} className="text-sm text-amber-700">
                    {np ? "र्याङ्क " : "Rank "}{group.rank}: {group.bidders.map((b) => b.name).join(", ")} — {np ? "विचलन" : "Deviation"}: Rs. {group.deviation.toLocaleString()}, {np ? "बोल रकम" : "Bid Amount"}: Rs. {group.bidAmount.toLocaleString()}
                  </p>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Eligible Bidders Ranking */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="w-5 h-5" />
            {np ? "योग्य बोल्दारहरूको र्याङ्किङ (ITB 36.1)" : "Eligible Bidders Ranking (ITB 36.1)"}
          </CardTitle>
          <CardDescription>{np ? "र्याङ्क १ = निम्नतम मूल्याङ्कित सार्वभौमिक उत्तरदायी बोल (सान्छैट |B-M|)" : "Rank 1 = Lowest Evaluated Substantially Responsive Bid (smallest |B-M|)"}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16 text-center">{np ? "र्याङ्क" : "Rank"}</TableHead>
                  <TableHead>{np ? "बोल्दार" : "Bidder"}</TableHead>
                  <TableHead>{np ? "कम्पनी" : "Company"}</TableHead>
                  <TableHead className="text-right">{np ? "मूल्याङ्कित बोल (VAT/PS बगैर)" : "Evaluated Bid (Excl. VAT/PS)"}</TableHead>
                  <TableHead className="text-right">{np ? "विचलन |B-M|" : "Deviation |B-M|"}</TableHead>
                  <TableHead className="text-center">{np ? "गोलाप्रथा" : "Draw of Lots"}</TableHead>
                  <TableHead className="text-center">{np ? "स्थिति" : "Status"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ranking.rankedBidders.map((rb) => (
                  <TableRow key={rb.bidder.id} className={rb.drawOfLotsFlag ? "bg-amber-50" : ""}>
                    <TableCell className="text-center font-bold text-lg">{rb.rank}</TableCell>
                    <TableCell className="font-medium">{rb.bidder.name}</TableCell>
                    <TableCell>{rb.bidder.company}</TableCell>
                    <TableCell className="text-right font-mono">Rs. {rb.evaluatedBidAmount.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-mono">Rs. {rb.deviationFromMean.toLocaleString()}</TableCell>
                    <TableCell className="text-center">
                      {rb.drawOfLotsFlag ? (
                        <Badge variant="secondary" className="gap-1">
                          <Flag className="w-3 h-3" />
                          {np ? "हो" : "Yes"}
                        </Badge>
                      ) : (
                        <Badge variant="outline">{np ? "होइन" : "No"}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="default">{np ? "योग्य" : "Eligible"}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Excluded Bidders */}
      {ranking.excludedBidders.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <XCircle className="w-5 h-5 text-red-600" />
              {np ? "अपात्र बोल्दारहरू (PPA 2063 दफा २५(५क) / ITB 35.2)" : "Excluded Bidders (PPA 2063 Sec 25(5a) / ITB 35.2)"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{np ? "बोल्दार" : "Bidder"}</TableHead>
                    <TableHead>{np ? "कम्पनी" : "Company"}</TableHead>
                    <TableHead className="text-right">{np ? "मूल्याङ्कित बोल" : "Evaluated Bid"}</TableHead>
                    <TableHead>{np ? "अपात्रता कारण" : "Exclusion Reason"}</TableHead>
                    <TableHead className="text-center">{np ? "नियम सन्दर्भ" : "Rule Reference"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ranking.excludedBidders.map((eb, idx) => (
                    <TableRow key={idx} className="bg-red-50">
                      <TableCell className="font-medium">{eb.bidder.name}</TableCell>
                      <TableCell>{eb.bidder.company}</TableCell>
                      <TableCell className="text-right font-mono">
                        {eb.evaluatedBidAmount ? `Rs. ${eb.evaluatedBidAmount.toLocaleString()}` : "N/A"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="destructive">{eb.exclusionReason}</Badge>
                      </TableCell>
                      <TableCell className="text-center text-sm text-slate-600">
                        {eb.exclusionReason === "> Approved Estimate" ? "25(5a)(क) / ITB 35.2" : "25(5a)(ख) / ITB 35.2"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Complete Button */}
      <div className="flex justify-end pt-4">
        <Button
          onClick={onComplete}
          disabled={!isComplete || isCalculating}
          className="gap-2"
        >
          {isCalculating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {np ? "गणना गर्दै..." : "Calculating..."}
            </>
          ) : (
            <>
              {np ? "पूर्ण गर्नुहोस्" : "Mark Complete"}
              <CheckCircle2 className="w-4 h-4" />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

function Step6Approval({
  data,
  meanBidRanking,
  np,
}: {
  data: EvaluationData | null;
  meanBidRanking: MeanBidRanking | null;
  np: boolean;
}) {
  if (!data) {
    return <EmptyState icon={Shield} title={np ? "डेटा उपलब्ध छैन" : "No Data Available"} description={np ? "मूल्याङ्कन डेटा लोड गर्नुहोस्।" : "Load evaluation data to proceed."} />;
  }

  if (!meanBidRanking) {
    return (
      <div className="space-y-6">
        <StepHeader title={np ? "अनुमोदन / निर्णय मिनिट" : "Approval / Decision Minute"} description={np ? "मूल्याङ्कन परिणामको अनुमोदन र निर्णय मिनिट तयार पार्नुहोस्" : "Approve evaluation results and prepare decision minute"} icon={Shield} />
        <Card>
          <CardContent className="p-12 text-center">
            <AlertCircle className="mx-auto mb-4 w-12 h-12 text-amber-500" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">{np ? "औसत कबोल र्याङ्किङ अपूर्ण" : "Mean Bid Ranking Incomplete"}</h3>
            <p className="text-slate-600 mb-6 max-w-md mx-auto">{np ? "कृपया पहिले औसत कबोल र्याङ्किङ चरण पूरा गर्नुहोस्।" : "Please complete the Mean Bid Ranking step first."}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const topRanked = meanBidRanking.rankedBidders[0];
  const hasDrawOfLots = meanBidRanking.drawOfLotsRequired;

  return (
    <div className="space-y-6">
      <StepHeader
        title={np ? "अनुमोदन र निर्णय मिनिट" : "Approval & Decision Minute"}
        description={np ? "मूल्याङ्कन समितिको सिफारिस र अनुमोदन" : "Evaluation committee recommendation and approval"}
        icon={Shield}
      />

      {/* Recommendation Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-green-600" />
            {np ? "मूल्याङ्कन समितिको सिफारिस" : "Evaluation Committee Recommendation"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 bg-green-50 border border-green-200 rounded-xl">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-green-100 rounded-xl">
                <Award className="w-6 h-6 text-green-700" />
              </div>
              <div>
                <p className="font-semibold text-slate-900">{np ? "निम्नतम मूल्याङ्कित सार्वभौमिक उत्तरदायी बोल (LERB):" : "Lowest Evaluated Responsive Bid (LERB):"}</p>
                <p className="text-lg font-bold text-green-700">{topRanked?.bidder.name} — {topRanked?.bidder.company}</p>
                <p className="text-sm text-slate-600">{np ? "मूल्याङ्कित रकम: " : "Evaluated Amount: "}Rs. {topRanked?.evaluatedBidAmount.toLocaleString()}</p>
                <p className="text-sm text-slate-600">{np ? "औसत कबोलबाट विचलन: " : "Deviation from Mean: "}Rs. {topRanked?.deviationFromMean.toLocaleString()}</p>
              </div>
            </div>
          </div>

          {hasDrawOfLots && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-amber-800">{np ? "गोलाप्रथा आवश्यक" : "Draw of Lots Required"}</p>
                  <p className="text-sm text-amber-700 mt-1">
                    {meanBidRanking.drawOfLotsGroups.length} {np ? "समूहहरूमा गोलाप्रथा गर्न आवश्यक छ निर्णय मिनिटमा उल्लेख गर्नुहोस्।" : "group(s) require draw of lots. Document in decision minute."}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h4 className="font-medium text-slate-900">{np ? "निर्णय मिनिट सामग्री:" : "Decision Minute Contents:"}</h4>
            <ul className="list-disc list-inside space-y-2 text-sm text-slate-700">
              <li>{np ? "परियोजना नाम र सन्दर्भ नम्बर" : "Project name and reference number"}</li>
              <li>{np ? "बोलिङ प्रक्रिया प्रकार (1S1E / 1S2E)" : "Bidding procedure type (1S1E / 1S2E)"}</li>
              <li>{np ? "मूल्याङ्कन आधारहरू (E, 0.70×E)" : "Evaluation bases (E, 0.70×E)"}</li>
              <li>{np ? "थ्रेसहोल्ड छानबिन परिणाम" : "Threshold screening results"}</li>
              <li>{np ? "औसत कबोल गणना (M)" : "Mean bid calculation (M)"}</li>
              <li>{np ? "र्याङ्किङ तालिका (ITB 36.1)" : "Ranking table (ITB 36.1)"}</li>
              <li>{hasDrawOfLots ? (np ? "गोलाप्रथा परिणाम (ITB 36.2)" : "Draw of lots results (ITB 36.2)") : (np ? "गोलाप्रथाको आवश्यकता नभएको" : "No draw of lots required")}</li>
              <li>{np ? "सिफारिस: स्वीकार्य / अस्वीकार्य / सशर्त" : "Recommendation: Accept / Reject / Conditional"}</li>
              <li>{np ? "मूल्याङ्कन समिति सदस्यहरूको हस्ताक्षर" : "Evaluation committee member signatures"}</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Decision Form */}
      <Card>
        <CardHeader>
          <CardTitle>{np ? "निर्णय दर्ता गर्नुहोस्" : "Record Decision"}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <Label className="block text-sm font-medium mb-1">{np ? "निर्णय" : "Decision"}</Label>
              <Select>
                <SelectTrigger>
                  <SelectValue placeholder={np ? "छान्नुहोस्" : "Select decision"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="accept">{np ? "स्वीकार्य (Accept)" : "Accept"}</SelectItem>
                  <SelectItem value="conditional">{np ? "सशर्त स्वीकार्य (Conditional Accept)" : "Conditional Accept"}</SelectItem>
                  <SelectItem value="reject">{np ? "अस्वीकार्य (Reject)" : "Reject"}</SelectItem>
                  <SelectItem value="re-evaluate">{np ? "पुनर्मूल्याङ्कन (Re-evaluate)" : "Re-evaluate"}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="block text-sm font-medium mb-1">{np ? "टिप्पणी / औचित्य" : "Comments / Justification"}</Label>
              <Textarea
                placeholder={np ? "निर्णयको औचित्य लेख्नुहोस्..." : "Enter justification for decision..."}
                rows={4}
                className="font-mono text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label className="block text-sm font-medium">{np ? "अध्यक्ष" : "Chairperson"}</Label>
                <Input placeholder={np ? "नाम" : "Name"} />
              </div>
              <div className="space-y-1">
                <Label className="block text-sm font-medium">{np ? "सदस्य सचिव" : "Member Secretary"}</Label>
                <Input placeholder={np ? "नाम" : "Name"} />
              </div>
              <div className="space-y-1">
                <Label className="block text-sm font-medium">{np ? "मिति" : "Date"}</Label>
                <Input type="date" defaultValue={new Date().toISOString().split("T")[0]} />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Step7Export({
  data,
  meanBidRanking,
  np,
}: {
  data: EvaluationData | null;
  meanBidRanking: MeanBidRanking | null;
  np: boolean;
}) {
  if (!data) {
    return <EmptyState icon={Download} title={np ? "डेटा उपलब्ध छैन" : "No Data Available"} description={np ? "मूल्याङ्कन डेटा लोड गर्नुहोस्।" : "Load evaluation data to proceed."} />;
  }

  const [isExporting, setIsExporting] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  const handleExcelExport = async () => {
    if (!data || !meanBidRanking) return;
    setIsExporting(true);
    try {
      // Build outcomes for export
      const outcomes: EvaluationOutcome[] = data.bidders.map((bidder) => ({
        b: bidder,
        technical: "Complete" as const,
        financial: "Complete" as const,
        overall: "Pending" as const,
        scores: {},
      }));
      await exportToExcel(data, outcomes);
      toast.success(np ? "Excel निर्यात सफल" : "Excel export successful");
    } catch (error) {
      console.error("Export failed:", error);
      toast.error(np ? "निर्यात असफल" : "Export failed");
    } finally {
      setIsExporting(false);
    }
  };

  const handleReportGenerate = async () => {
    if (!data || !meanBidRanking) return;
    setIsGeneratingReport(true);
    try {
      const outcomes: EvaluationOutcome[] = data.bidders.map((bidder) => ({
        b: bidder,
        technical: "Complete" as const,
        financial: "Complete" as const,
        overall: "Pending" as const,
        scores: {},
      }));
      const html = generateReport(data, outcomes);
      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `evaluation-report-${data.project.name.replace(/\s+/g, "-")}-${new Date().toISOString().split("T")[0]}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(np ? "प्रतिवेदन उत्पन्न भयो" : "Report generated");
    } catch (error) {
      console.error("Report generation failed:", error);
      toast.error(np ? "प्रतिवेदन उत्पन्न असफल" : "Report generation failed");
    } finally {
      setIsGeneratingReport(false);
    }
  };

  return (
    <div className="space-y-6">
      <StepHeader
        title={np ? "निर्यात र प्रतिवेदन" : "Export & Reports"}
        description={np ? "मूल्याङ्कन परिणामहरूको Excel र HTML प्रतिवेदन डाउनलोड गर्नुहोस्" : "Download Excel and HTML reports of evaluation results"}
        icon={Download}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Excel Export */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-green-600" />
              {np ? "Excel स्प्रेडसिट (.xlsx)" : "Excel Spreadsheet (.xlsx)"}
            </CardTitle>
            <CardDescription>{np ? "सम्पूर्ण मूल्याङ्कन डेटा बहु-पत्रक Excel फाइलमा" : "Complete evaluation data in multi-sheet Excel file"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="list-disc list-inside space-y-2 text-sm text-slate-700">
              <li>{np ? "परियोजना सारांश दुई अनुमान आधारसहित" : "Project summary with both estimate bases"}</li>
              <li>{np ? "औसत कबोल र्याङ्किङ (दफा २५(५ख) / ITB 36.1, 36.2)" : "Mean Bid Ranking (Sec 25(5b) / ITB 36.1, 36.2)"}</li>
              <li>{np ? "संयुक्त प्राविधिक + आर्थिक र्याङ्किङ" : "Combined Technical + Financial Ranking"}</li>
              <li>{np ? "प्राविधिक अङ्क विवरण" : "Technical Scores Detail"}</li>
              <li>{np ? "आर्थिक अङ्क विवरण" : "Financial Scores Detail"}</li>
              <li>{np ? "मूल्याङ्कन मापदण्डहरू" : "Evaluation Criteria"}</li>
              <li>{np ? "मूल्याङ्कनकर्ताहरू" : "Evaluators"}</li>
            </ul>
            <Button
              onClick={handleExcelExport}
              disabled={isExporting || !meanBidRanking}
              className="w-full gap-2"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {np ? "तयार पार्दै..." : "Preparing..."}
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  {np ? "Excel डाउनलोड गर्नुहोस्" : "Download Excel"}
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* HTML Report */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ScrollText className="w-5 h-5 text-blue-600" />
              {np ? "HTML प्रतिवेदन (A4 प्रिन्ट लेआउट)" : "HTML Report (A4 Print Layout)"}
            </CardTitle>
            <CardDescription>{np ? "द्विभाषिक (अङ्ग्रेजी/नेपाली) निर्णय नोट सहित" : "Bilingual (English/Nepali) with Decision Note"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="list-disc list-inside space-y-2 text-sm text-slate-700">
              <li>{np ? "A4 पृष्ठ लेआउट, प्रिन्ट-तयार" : "A4 page layout, print-ready"}</li>
              <li>{np ? "कानूनी आधार सन्दर्भ (PPA 2063, ITB)" : "Legal basis references (PPA 2063, ITB)"}</li>
              <li>{np ? "थ्रेसहोल्ड बक्सहरू र औसत कबोल बक्स" : "Threshold boxes & Mean Bid box"}</li>
              <li>{np ? "योग्य/अपात्र बोल्दार तालिका" : "Eligible/Excluded bidder tables"}</li>
              <li>{np ? "गोलाप्रथा सूचना (यसर्थ)" : "Draw of lots notice (if applicable)"}</li>
              <li>{np ? "द्विभाषिक निर्णय नोट सारांश" : "Bilingual Decision Note Summary"}</li>
              <li>{np ? "संयुक्त र्याङ्किङ र मापदण्डहरू" : "Combined ranking & criteria"}</li>
            </ul>
            <Button
              onClick={handleReportGenerate}
              disabled={isGeneratingReport || !meanBidRanking}
              variant="outline"
              className="w-full gap-2"
            >
              {isGeneratingReport ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {np ? "उत्पन्न गर्दै..." : "Generating..."}
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  {np ? "HTML प्रतिवेदन डाउनलोड गर्नुहोस्" : "Download HTML Report"}
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Benchmark Verification */}
      {data.project.description?.includes("Verified Dharakhola Benchmark") && (
        <Card className="border-purple-300 bg-purple-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-purple-600" />
              {np ? "धाराखोला बेन्चमार्क सत्यापन" : "Dharakhola Benchmark Verification"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-purple-800 mb-3">{np ? "यस परियोजनाले सत्यापित धाराखोला बेन्चमार्क डेटासेट प्रयोग गर्दछ।" : "This project uses the verified Dharakhola benchmark dataset."}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div className="bg-white p-3 rounded border">
                <p className="text-purple-600 font-medium">{np ? "अपेक्षित औसत कबोल" : "Expected Mean Bid"}</p>
                <p className="font-bold text-purple-800">Rs. 5,565,245.66</p>
              </div>
              <div className="bg-white p-3 rounded border">
                <p className="text-purple-600 font-medium">{np ? "र्याङ्क १ बोल्दार" : "Rank 1 Bidder"}</p>
                <p className="font-bold text-purple-800">Jayabal Construction</p>
              </div>
              <div className="bg-white p-3 rounded border">
                <p className="text-purple-600 font-medium">{np ? "अपेक्षित विचलन" : "Expected Deviation"}</p>
                <p className="font-bold text-purple-800">Rs. 193,912.24</p>
              </div>
              <div className="bg-white p-3 rounded border">
                <p className="text-purple-600 font-medium">{np ? "स्थिति" : "Status"}</p>
                <Badge variant={meanBidRanking?.meanBid === 5565245.66 ? "default" : "secondary"}>
                  {meanBidRanking?.meanBid === 5565245.66 ? (np ? "मेल खाएको" : "MATCH") : (np ? "जाँच गर्नुहोस्" : "VERIFY")}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============================================================================
// 1S2E Technical Examination Step
// ============================================================================

function Step1TechnicalExamination({
  data,
  technicalScores,
  setTechnicalScores,
  onComplete,
  isComplete,
  np,
}: {
  data: EvaluationData | null;
  technicalScores: TechnicalScoreEntry;
  setTechnicalScores: React.Dispatch<React.SetStateAction<TechnicalScoreEntry>>;
  onComplete: () => void;
  isComplete: boolean;
  np: boolean;
}) {
  if (!data) {
    return <EmptyState icon={ClipboardCheck} title={np ? "डेटा उपलब्ध छैन" : "No Data Available"} description={np ? "मूल्याङ्कन डेटा लोड गर्नुहोस्।" : "Load evaluation data to proceed."} />;
  }

  const technicalCriteria = data.criteria.technical;
  const evaluators = data.evaluators;

  if (technicalCriteria.length === 0) {
    return (
      <div className="space-y-6">
        <StepHeader title={np ? "प्राविधिक परीक्षण" : "Technical Examination"} description={np ? "प्राविधिक मापदण्डहरू अनुसार बोल्दारहरूको मूल्याङ्कन" : "Evaluate bidders against technical criteria"} icon={ClipboardCheck} />
        <Card>
          <CardContent className="p-12 text-center">
            <AlertCircle className="mx-auto mb-4 w-12 h-12 text-amber-500" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">{np ? "कुनै प्राविधिक मापदण्ड थपिएको छैन" : "No Technical Criteria Defined"}</h3>
            <p className="text-slate-600 mb-6 max-w-md mx-auto">{np ? "कृपया परियोजना सेटअपमा प्राविधिक मापदण्डहरू थप्नुहोस्।" : "Please add technical criteria in project setup."}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleScoreChange = (bidderId: string, criterionId: string, value: number) => {
    setTechnicalScores((prev) => ({
      ...prev,
      [bidderId]: { ...prev[bidderId], [criterionId]: Math.max(0, Math.min(value, technicalCriteria.find((c) => c.id === criterionId)?.maxScore || 100)) },
    }));
  };

  const getScore = (bidderId: string, criterionId: string): number => {
    return technicalScores[bidderId]?.[criterionId] ?? 0;
  };

  const getTotalScore = (bidderId: string): number => {
    return calculateTechnicalScore(data, bidderId, technicalScores[bidderId] || {});
  };

  return (
    <div className="space-y-6">
      <StepHeader
        title={np ? "प्राविधिक परीक्षण" : "Technical Examination"}
        description={np ? "प्राविधिक मापदण्डहरू अनुसार बोल्दारहरूको अङ्क मूल्याङ्कन (७०% वजन)" : "Score bidders against technical criteria (70% weight)"}
        icon={ClipboardCheck}
      />

      {/* Criteria Reference */}
      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{np ? "मापदण्ड" : "Criterion"}</TableHead>
                  <TableHead className="text-center">{np ? "वजन %" : "Weight %"}</TableHead>
                  <TableHead className="text-center">{np ? "अधिकतम अङ्क" : "Max Score"}</TableHead>
                  <TableHead>{np ? "विवरण" : "Description"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {technicalCriteria.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-center">{c.weight}%</TableCell>
                    <TableCell className="text-center">{c.maxScore}</TableCell>
                    <TableCell className="text-sm text-slate-600">{c.description}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Scoring Matrix */}
      <Card>
        <CardHeader>
          <CardTitle>{np ? "प्राविधिक अङ्क प्रविष्टि" : "Technical Score Entry"}</CardTitle>
          <CardDescription>{np ? "प्रत्येक बोल्दारको लागि हरेक मापदण्डमा अङ्क प्रविष्ट गर्नुहोस्" : "Enter scores for each bidder on each criterion"}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-48">{np ? "बोल्दार" : "Bidder"}</TableHead>
                  {technicalCriteria.map((c) => (
                    <TableHead key={c.id} className="text-center w-24">
                      <div className="whitespace-nowrap">{c.name}</div>
                      <div className="text-xs text-slate-500">/ {c.maxScore}</div>
                    </TableHead>
                  ))}
                  <TableHead className="text-center w-28">{np ? "कुल अङ्क (७०%)" : "Total (70%)"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.bidders.map((bidder) => (
                  <TableRow key={bidder.id}>
                    <TableCell className="font-medium">{bidder.name}</TableCell>
                    {technicalCriteria.map((c) => (
                      <TableCell key={c.id} className="text-center">
                        <Input
                          type="number"
                          min={0}
                          max={c.maxScore}
                          step={1}
                          value={getScore(bidder.id, c.id)}
                          onChange={(e) => handleScoreChange(bidder.id, c.id, parseInt(e.target.value) || 0)}
                          className="w-20 text-center font-mono mx-auto"
                        />
                      </TableCell>
                    ))}
                    <TableCell className="text-center font-bold text-lg text-blue-700">
                      {getTotalScore(bidder.id).toFixed(2)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Responsiveness Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-600" />
            {np ? "प्राविधिक उत्तरदायित्व सारांश" : "Technical Responsiveness Summary"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{np ? "बोल्दार" : "Bidder"}</TableHead>
                  <TableHead className="text-center">{np ? "कुल प्राविधिक अङ्क" : "Total Technical Score"}</TableHead>
                  <TableHead className="text-center">{np ? "स्थिति" : "Status"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.bidders.map((bidder) => {
                  const totalScore = getTotalScore(bidder.id);
                  const isResponsive = totalScore >= 70; // Typical passing threshold
                  return (
                    <TableRow key={bidder.id}>
                      <TableCell className="font-medium">{bidder.name}</TableCell>
                      <TableCell className="text-center font-mono font-semibold">{totalScore.toFixed(2)}%</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={isResponsive ? "default" : "destructive"}>
                          {isResponsive ? (np ? "उत्तरदायी" : "Responsive") : (np ? "अनउत्तरदायी" : "Non-Responsive")}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Complete Button */}
      <div className="flex justify-end pt-4">
        <Button
          onClick={onComplete}
          disabled={!isComplete}
          className="gap-2"
        >
          {np ? "पूर्ण गर्नुहोस्" : "Mark Complete"}
          <CheckCircle2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

// ============================================================================
// 1S2E Financial Score Step
// ============================================================================

function Step2FinancialScores({
  data,
  financialScores,
  setFinancialScores,
  onComplete,
  isComplete,
  np,
}: {
  data: EvaluationData | null;
  financialScores: FinancialScoreEntry;
  setFinancialScores: React.Dispatch<React.SetStateAction<FinancialScoreEntry>>;
  onComplete: () => void;
  isComplete: boolean;
  np: boolean;
}) {
  if (!data) {
    return <EmptyState icon={Calculator} title={np ? "डेटा उपलब्ध छैन" : "No Data Available"} description={np ? "मूल्याङ्कन डेटा लोड गर्नुहोस्।" : "Load evaluation data to proceed."} />;
  }

  const financialCriteria = data.criteria.financial;

  if (financialCriteria.length === 0) {
    return (
      <div className="space-y-6">
        <StepHeader title={np ? "आर्थिक अङ्क" : "Financial Scores"} description={np ? "आर्थिक मापदण्डहरू अनुसार बोल्दारहरूको अङ्क मूल्याङ्कन" : "Score bidders against financial criteria"} icon={Calculator} />
        <Card>
          <CardContent className="p-12 text-center">
            <AlertCircle className="mx-auto mb-4 w-12 h-12 text-amber-500" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">{np ? "कुनै आर्थिक मापदण्ड थपिएको छैन" : "No Financial Criteria Defined"}</h3>
            <p className="text-slate-600 mb-6 max-w-md mx-auto">{np ? "कृपया परियोजना सेटअपमा आर्थिक मापदण्डहरू थप्नुहोस्।" : "Please add financial criteria in project setup."}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleScoreChange = (bidderId: string, criterionId: string, value: number) => {
    setFinancialScores((prev) => ({
      ...prev,
      [bidderId]: { ...prev[bidderId], [criterionId]: Math.max(0, Math.min(value, financialCriteria.find((c) => c.id === criterionId)?.maxScore || 100)) },
    }));
  };

  const getScore = (bidderId: string, criterionId: string): number => {
    return financialScores[bidderId]?.[criterionId] ?? 0;
  };

  const getTotalScore = (bidderId: string): number => {
    return calculateFinancialScore(data, bidderId, financialScores[bidderId] || {});
  };

  return (
    <div className="space-y-6">
      <StepHeader
        title={np ? "आर्थिक अङ्क मूल्याङ्कन" : "Financial Score Evaluation"}
        description={np ? "आर्थिक मापदण्डहरू अनुसार बोल्दारहरूको अङ्क मूल्याङ्कन (३०% वजन)" : "Score bidders against financial criteria (30% weight)"}
        icon={Calculator}
      />

      {/* Criteria Reference */}
      <Card className="bg-green-50 border-green-200">
        <CardContent className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{np ? "मापदण्ड" : "Criterion"}</TableHead>
                  <TableHead className="text-center">{np ? "वजन %" : "Weight %"}</TableHead>
                  <TableHead className="text-center">{np ? "अधिकतम अङ्क" : "Max Score"}</TableHead>
                  <TableHead>{np ? "विवरण" : "Description"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {financialCriteria.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-center">{c.weight}%</TableCell>
                    <TableCell className="text-center">{c.maxScore}</TableCell>
                    <TableCell className="text-sm text-slate-600">{c.description}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Scoring Matrix */}
      <Card>
        <CardHeader>
          <CardTitle>{np ? "आर्थिक अङ्क प्रविष्टि" : "Financial Score Entry"}</CardTitle>
          <CardDescription>{np ? "प्रत्येक बोल्दारको लागि हरेक आर्थिक मापदण्डमा अङ्क प्रविष्ट गर्नुहोस्" : "Enter scores for each bidder on each financial criterion"}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-48">{np ? "बोल्दार" : "Bidder"}</TableHead>
                  {financialCriteria.map((c) => (
                    <TableHead key={c.id} className="text-center w-24">
                      <div className="whitespace-nowrap">{c.name}</div>
                      <div className="text-xs text-slate-500">/ {c.maxScore}</div>
                    </TableHead>
                  ))}
                  <TableHead className="text-center w-28">{np ? "कुल अङ्क (३०%)" : "Total (30%)"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.bidders.map((bidder) => (
                  <TableRow key={bidder.id}>
                    <TableCell className="font-medium">{bidder.name}</TableCell>
                    {financialCriteria.map((c) => (
                      <TableCell key={c.id} className="text-center">
                        <Input
                          type="number"
                          min={0}
                          max={c.maxScore}
                          step={1}
                          value={getScore(bidder.id, c.id)}
                          onChange={(e) => handleScoreChange(bidder.id, c.id, parseInt(e.target.value) || 0)}
                          className="w-20 text-center font-mono mx-auto"
                        />
                      </TableCell>
                    ))}
                    <TableCell className="text-center font-bold text-lg text-green-700">
                      {getTotalScore(bidder.id).toFixed(2)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Complete Button */}
      <div className="flex justify-end pt-4">
        <Button
          onClick={onComplete}
          disabled={!isComplete}
          className="gap-2"
        >
          {np ? "पूर्ण गर्नुहोस्" : "Mark Complete"}
          <CheckCircle2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

// ============================================================================
// Main EvaluationWorkspace Component
// ============================================================================

export function EvaluationWorkspace() {
  const lang = useUiLang();
  const np = lang === "np";

  // Core state
  const [step, setStep] = useState(0);
  const [biddingProcedure, setBiddingProcedure] = useState<BiddingProcedure>("1S2E");
  const [data, setData] = useState<EvaluationData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Examination states
  const [legalExamState, setLegalExamState] = useState<LegalExamState>({});
  const [completenessExamState, setCompletenessExamState] = useState<CompletenessExamState>({});
  const [financialBidEntries, setFinancialBidEntries] = useState<FinancialBidEntry>({});
  const [technicalScores, setTechnicalScores] = useState<TechnicalScoreEntry>({});
  const [financialScores, setFinancialScores] = useState<FinancialScoreEntry>({});
  const [meanBidRanking, setMeanBidRanking] = useState<MeanBidRanking | null>(null);
  const [hasLoadedBenchmark, setHasLoadedBenchmark] = useState(false);

  // Step completion tracking
  const [stepCompletion, setStepCompletion] = useState<StepCompletionState>({
    legalExam: false,
    completenessExam: false,
    technicalExam: false,
    financialBids: false,
    boqAnalysis: false,
    meanBidRanking: false,
    approval: false,
  });

  // ============================================================================
  // Effective Steps Definition
  // ============================================================================

  const effectiveSteps = useMemo(() => {
    if (biddingProcedure === "1S1E") {
      return [
        { id: 0, label: np ? "सिंहावलोकन" : "Overview", icon: LayoutDashboard },
        { id: 1, label: np ? "कानूनी परीक्षण" : "Legal Exam", icon: Gavel },
        { id: 2, label: np ? "पूर्णता परीक्षण" : "Completeness", icon: ClipboardList },
        { id: 3, label: np ? "आर्थिक बोल" : "Financial Bids", icon: Calculator },
        { id: 4, label: np ? "BOQ तुलना" : "BOQ Analysis", icon: TableIcon },
        { id: 5, label: np ? "औसत कबोल" : "Mean Bid", icon: Award },
        { id: 6, label: np ? "अनुमोदन" : "Approval", icon: Shield },
        { id: 7, label: np ? "निर्यात" : "Export", icon: Download },
      ];
    } else {
      return [
        { id: 0, label: np ? "सिंहावलोकन" : "Overview", icon: LayoutDashboard },
        { id: 1, label: np ? "प्राविधिक परीक्षण" : "Technical Exam", icon: ClipboardCheck },
        { id: 2, label: np ? "आर्थिक अङ्क" : "Financial Scores", icon: Calculator },
        { id: 3, label: np ? "आर्थिक बोल" : "Financial Bids", icon: Calculator },
        { id: 4, label: np ? "BOQ तुलना" : "BOQ Analysis", icon: TableIcon },
        { id: 5, label: np ? "औसत कबोल" : "Mean Bid", icon: Award },
        { id: 6, label: np ? "अनुमोदन" : "Approval", icon: Shield },
        { id: 7, label: np ? "निर्यात" : "Export", icon: Download },
      ];
    }
  }, [biddingProcedure, np]);

  // ============================================================================
  // Step Mapping Helpers
  // ============================================================================

  const getActualStep = useCallback((effectiveIndex: number): number => {
    return effectiveSteps[effectiveIndex]?.id ?? 0;
  }, [effectiveSteps]);

  const getEffectiveIndex = useCallback((actualStep: number): number => {
    return effectiveSteps.findIndex((s) => s.id === actualStep);
  }, [effectiveSteps]);

  const currentEffectiveIndex = getEffectiveIndex(step);

  // ============================================================================
  // Procedure Switch Safety
  // ============================================================================

  const handleProcedureChange = useCallback((newProcedure: BiddingProcedure) => {
    setBiddingProcedure(newProcedure);
    // Reset to first valid step for new procedure
    const newSteps = newProcedure === "1S1E"
      ? [0, 1, 2, 3, 4, 5, 6, 7]
      : [0, 1, 2, 3, 4, 5, 6, 7];
    // Find the first step that exists in both or default to 0
    setStep(0);
    // Reset completion states that are procedure-specific
    setStepCompletion((prev) => ({
      ...prev,
      technicalExam: false,
      legalExam: false,
      completenessExam: false,
    }));
    // Clear mean bid ranking as it needs recalculation
    setMeanBidRanking(null);
  }, []);

  // ============================================================================
  // Navigation Helpers
  // ============================================================================

  const canAdvance = useCallback((fromStep: number): boolean => {
    const completion = stepCompletion;
    switch (fromStep) {
      case 0: return true; // Overview always completable
      case 1:
        if (biddingProcedure === "1S1E") return completion.legalExam;
        return completion.technicalExam; // 1S2E Technical Exam
      case 2:
        if (biddingProcedure === "1S1E") return completion.completenessExam;
        return completion.financialBids; // 1S2E Financial Scores (treated as financialBids for simplicity)
      case 3: return completion.financialBids;
      case 4: return completion.boqAnalysis;
      case 5: return completion.meanBidRanking;
      case 6: return completion.approval;
      default: return true;
    }
  }, [stepCompletion, biddingProcedure]);

  const handleNext = useCallback(() => {
    if (currentEffectiveIndex < effectiveSteps.length - 1) {
      const nextActualStep = getActualStep(currentEffectiveIndex + 1);
      if (canAdvance(step)) {
        setStep(nextActualStep);
      } else {
        toast.warning(np ? "अघि बढ्नका लागि चरण पूरा गर्नुहोस्" : "Complete current step to proceed");
      }
    }
  }, [currentEffectiveIndex, effectiveSteps, getActualStep, step, canAdvance, np]);

  const handlePrevious = useCallback(() => {
    if (currentEffectiveIndex > 0) {
      const prevActualStep = getActualStep(currentEffectiveIndex - 1);
      setStep(prevActualStep);
    }
  }, [currentEffectiveIndex, getActualStep]);

  const handleStepClick = useCallback((effectiveIndex: number) => {
    const targetActualStep = getActualStep(effectiveIndex);
    // Allow clicking on current or previous steps, or next step if current is complete
    if (effectiveIndex <= currentEffectiveIndex || (effectiveIndex === currentEffectiveIndex + 1 && canAdvance(step))) {
      setStep(targetActualStep);
    }
  }, [getActualStep, currentEffectiveIndex, step, canAdvance]);

  // ============================================================================
  // Step Completion Handlers
  // ============================================================================

  const markStepComplete = useCallback((stepName: keyof StepCompletionState) => {
    setStepCompletion((prev) => ({ ...prev, [stepName]: true }));
  }, []);

  // ============================================================================
  // Load Benchmark Data
  // ============================================================================

  const loadBenchmark = useCallback(() => {
    setIsLoading(true);
    try {
      const benchmarkData = loadDharakholaBenchmark();
      setData(benchmarkData);
      setBiddingProcedure("1S2E");
      setStep(0);
      setHasLoadedBenchmark(true);
      setLegalExamState({});
      setCompletenessExamState({});
      setFinancialBidEntries({});
      setTechnicalScores({});
      setFinancialScores({});
      setMeanBidRanking(null);
      setStepCompletion({
        legalExam: false,
        completenessExam: false,
        technicalExam: false,
        financialBids: false,
        boqAnalysis: false,
        meanBidRanking: false,
        approval: false,
      });
      toast.success(np ? "धाराखोला बेन्चमार्क डेटा लोड भयो" : "Dharakhola benchmark data loaded");
    } catch (error) {
      console.error("Failed to load benchmark:", error);
      toast.error(np ? "बेन्चमार्क लोड असफल" : "Failed to load benchmark");
    } finally {
      setIsLoading(false);
    }
  }, [np]);

  // ============================================================================
  // Render Step Content
  // ============================================================================

  const renderStepContent = () => {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-12 w-12 animate-spin text-blue-600" />
        </div>
      );
    }

    if (!data) {
      return (
        <div className="text-center py-12">
          <Card className="max-w-md mx-auto">
            <CardContent className="p-8">
              <LayoutDashboard className="mx-auto mb-4 w-12 h-12 text-slate-400" />
              <h3 className="text-lg font-semibold text-slate-900 mb-2">{np ? "कुनै परियोजना डेटा लोड नभएको" : "No Project Data Loaded"}</h3>
              <p className="text-slate-600 mb-6">{np ? "कृपया बेन्चमार्क डेटा लोड गर्नुहोस् वा परियोजना सेटअप गर्नुहोस्।" : "Please load benchmark data or set up a project."}</p>
              <Button onClick={loadBenchmark} className="gap-2">
                <Download className="w-4 h-4" />
                {np ? "धाराखोला बेन्चमार्क लोड गर्नुहोस्" : "Load Dharakhola Benchmark"}
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    // Step 0: Overview
    if (step === 0) {
      return (
        <Step0Overview
          project={data.project}
          biddingProcedure={biddingProcedure}
          setBiddingProcedure={handleProcedureChange}
          onContinue={() => setStep(biddingProcedure === "1S1E" ? 1 : 1)}
          data={data}
          hasLoadedBenchmark={hasLoadedBenchmark}
          meanBidRanking={meanBidRanking}
          np={np}
        />
      );
    }

    // Step 1: Legal Exam (1S1E) or Technical Exam (1S2E)
    if (step === 1) {
      if (biddingProcedure === "1S1E") {
        return (
          <Step1LegalExamination
            data={data}
            legalExamState={legalExamState}
            setLegalExamState={setLegalExamState}
            onComplete={() => markStepComplete("legalExam")}
            isComplete={stepCompletion.legalExam}
            np={np}
            biddingProcedure={biddingProcedure}
          />
        );
      } else {
        return (
          <Step1TechnicalExamination
            data={data}
            technicalScores={technicalScores}
            setTechnicalScores={setTechnicalScores}
            onComplete={() => markStepComplete("technicalExam")}
            isComplete={stepCompletion.technicalExam}
            np={np}
          />
        );
      }
    }

    // Step 2: Completeness Exam (1S1E) or Financial Scores (1S2E)
    if (step === 2) {
      if (biddingProcedure === "1S1E") {
        return (
          <Step2CompletenessExamination
            data={data}
            legalExamState={legalExamState}
            completenessExamState={completenessExamState}
            setCompletenessExamState={setCompletenessExamState}
            onComplete={() => markStepComplete("completenessExam")}
            isComplete={stepCompletion.completenessExam}
            np={np}
          />
        );
      } else {
        return (
          <Step2FinancialScores
            data={data}
            financialScores={financialScores}
            setFinancialScores={setFinancialScores}
            onComplete={() => markStepComplete("financialBids")}
            isComplete={stepCompletion.financialBids}
            np={np}
          />
        );
      }
    }

    // Step 3: Financial Bids (both)
    if (step === 3) {
      return (
        <Step3FinancialBids
          data={data}
          financialBidEntries={financialBidEntries}
          setFinancialBidEntries={setFinancialBidEntries}
          legalExamState={legalExamState}
          completenessExamState={completenessExamState}
          onComplete={() => markStepComplete("financialBids")}
          isComplete={stepCompletion.financialBids}
          np={np}
          biddingProcedure={biddingProcedure}
        />
      );
    }

    // Step 4: BOQ Analysis (both)
    if (step === 4) {
      return (
        <Step4BOQAnalysis
          data={data}
          financialBidEntries={financialBidEntries}
          np={np}
          biddingProcedure={biddingProcedure}
        />
      );
    }

    // Step 5: Mean Bid Ranking (both)
    if (step === 5) {
      return (
        <Step5MeanBidRanking
          data={data}
          financialBidEntries={financialBidEntries}
          legalExamState={legalExamState}
          completenessExamState={completenessExamState}
          setMeanBidRanking={setMeanBidRanking}
          onComplete={() => markStepComplete("meanBidRanking")}
          isComplete={stepCompletion.meanBidRanking}
          np={np}
          biddingProcedure={biddingProcedure}
        />
      );
    }

    // Step 6: Approval (both)
    if (step === 6) {
      return (
        <Step6Approval
          data={data}
          meanBidRanking={meanBidRanking}
          np={np}
        />
      );
    }

    // Step 7: Export (both)
    if (step === 7) {
      return (
        <Step7Export
          data={data}
          meanBidRanking={meanBidRanking}
          np={np}
        />
      );
    }

    return null;
  };

  // ============================================================================
  // Render
  // ============================================================================

  return (
    <div className="min-h-screen bg-[#f3f7f8]">
      {/* Step Indicator */}
      <nav className="bg-white border-b border-gray-200 sticky top-16 z-30" aria-label="Evaluation steps">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ol className="flex items-center flex-wrap" role="list">
            {effectiveSteps.map((stepInfo, index) => (
              <li key={stepInfo.id} className="flex items-center shrink-0">
                <button
                  onClick={() => handleStepClick(index)}
                  disabled={index > currentEffectiveIndex + 1 && index !== currentEffectiveIndex}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap",
                    index === currentEffectiveIndex
                      ? "text-blue-600 border-b-2 border-blue-600"
                      : index <= currentEffectiveIndex
                      ? "text-green-600 hover:text-green-700"
                      : "text-gray-400 cursor-not-allowed"
                  )}
                  aria-current={index === currentEffectiveIndex ? "step" : undefined}
                  title={stepInfo.label}
                >
                  <stepInfo.icon className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="hidden sm:inline">{stepInfo.label}</span>
                </button>
                {index < effectiveSteps.length - 1 && (
                  <div className={cn("w-8 h-0.5 mx-1 flex-shrink-0", index < currentEffectiveIndex ? "bg-green-500" : "bg-gray-200")} />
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

        {/* Benchmark Summary Banner */}
        {(hasLoadedBenchmark || data?.project?.description?.includes("Verified Dharakhola Benchmark")) && data?.project?.estimateInclPsExclVat > 0 && (
          <div className="mb-6 p-4 bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-xl" role="region" aria-label="Benchmark dataset summary">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-purple-800">Verified Benchmark Dataset — Dharakhola (GRM/SIN/WORKS/NCB/01/083/084)</p>
              <span className="text-xs font-medium px-2 py-1 bg-white/80 border border-purple-200 rounded-full text-purple-700">{biddingProcedure} — {np ? "दुई लिफाफा" : "Two-Envelope"}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "बिड सुरक्षा आधार (PS समेत, VAT बगैर)" : "Bid Security Basis (Incl. PS, Excl. VAT)"}</p>
                <p className="text-base font-bold text-purple-700 tabular-nums">Rs. {data.project.estimateInclPsExclVat.toLocaleString()}</p>
              </div>
              <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "मूल्य मूल्याङ्कन आधार E (PS र VAT बगैर)" : "Price Evaluation Basis E (Excl. PS & VAT)"}</p>
                <p className="text-base font-bold text-blue-700 tabular-nums">Rs. {data.project.estimateExclPsExclVat.toLocaleString()}</p>
              </div>
              <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "७०% थ्रेसहोल्ड (0.70×E)" : "70% Threshold (0.70×E)"}</p>
                <p className="text-base font-bold text-orange-700 tabular-nums">Rs. {(data.project.estimateExclPsExclVat * 0.7).toLocaleString()}</p>
              </div>
              <div className="bg-white/90 border border-purple-100 rounded-lg p-3">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{np ? "औसत कबोल — र्याङ्क १" : "Mean Bid — Rank 1"}</p>
                <p className="text-base font-bold text-emerald-700 tabular-nums">Rs. 5,565,245.66 — Jayabal Construction</p>
              </div>
            </div>
          </div>
        )}

        {/* Step Content */}
        {renderStepContent()}

        {/* Navigation Buttons */}
        {(step !== 0 || currentEffectiveIndex > 0) && (
          <div className="mt-8 flex items-center justify-between pt-6 border-t">
            <Button
              variant="outline"
              onClick={handlePrevious}
              disabled={currentEffectiveIndex === 0}
              className="gap-2"
            >
              <ChevronLeft className="w-4 h-4" />
              {np ? "अघिल्लो" : "Previous"}
            </Button>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              {np ? "चरण" : "Step"} {currentEffectiveIndex + 1} / {effectiveSteps.length}
            </div>
            <Button
              onClick={handleNext}
              disabled={currentEffectiveIndex === effectiveSteps.length - 1 || !canAdvance(step)}
              className="gap-2"
            >
              {np ? "अर्को" : "Next"}
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}

export default EvaluationWorkspace;