import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useStore, useToast, useRoute } from "@/evaluation/context";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Button,
  Alert,
  AlertTitle,
  AlertDescription,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  Progress,
  ProgressBar,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogContent,
  DialogFooter,
  FormLabel,
  FormControl,
} from "@/components/ui";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  trash,
  check,
  times,
  arrowRight,
  pencil,
  download,
  upload,
  folder,
  eye,
  search,
  info,
  cog,
  plus,
} from "lucide-react";
import { xlxsExport } from "@/evaluation/utils/evaluationHelpers";

export interface EvaluationStepData {
  step: number;
  title: string;
  description: string;
}

export interface AnswerGroup {
  id: string;
  name: string;
  questions: {
    id: string;
    text: string;
    type: "numeric" | "checkbox" | "radio";
    options?: string[];
    value?: number | string;
  }[];
}

export const EvaluationWorkspace: React.FC = () => {
  const { state, setState, setOffice } = useStore();
  const { addToast, setToast } = useToast();
  const { push } = useRoute();
  const router = useRouter();

  // Initialize state from context or defaults
    const { step, data, setData, selectedOption, setSelectedOption,
      officeId, setOffice: setOfficeStore,
      bidAmount, setBidAmount,
      legalPass, setLegalPass,
      technicalPass, setTechnicalPass,
      evaluationResult, setEvaluationResult,
      decisionNotes, setDecisionNotes,
      is1S1EVal, setIs1S1EVal,
      procedureStatus, setProcedureStatus,
      officeName, setOfficeName,
      contractForms, setContractForms,
      financialRanking, setFinancialRanking,
      technicalRanking, setTechnicalRanking,
      activeTab, setActiveTab
    } = useStore();
  
  // Sync office from store
  useEffect(() => {
    if (officeId && officeName) {
      setOfficeStore(officeId);
    }
  }, [officeId, officeName, setOfficeStore]);

  // Helper to safely get step data
  const getStepData = useCallback((stepNum: number) => {
    const step = state.steps.find((s: any) => s.step === stepNum);
    return step ? step.data : {};
  }, [state.steps]);

  // Navigation functions
  const goToStep = useCallback((stepNum: number) => {
    setState({ step: stepNum });
    addToast({ title: `Step ${stepNum} loaded`, variant: "default" });
  }, [setState, addToast]);

  const nextStep = useCallback(() => {
    if (step < 6) {
      goToStep(step + 1);
    }
  }, [step, goToStep]);

  const prevStep = useCallback(() => {
    if (step > 1) {
      goToStep(step - 1);
    }
  }, [step, goToStep]);

  // Initialize steps if not already set
  useEffect(() => {
    if (state.steps.length === 0) {
      const initialSteps: EvaluationStepData[] = [
        { step: 1, title: "१ बोलपत्र विवरण", description: " tender parameters" },
        { step: 2, title: "२ कानुलीय तथा पूर्णता परीक्षण", description: " Legal and completeness examination" },
        { step: 3, title: "३ दररेट तुलना तालिका", description: " Rate comparison table" },
        { step: 4, title: "४ मूल्याङ्कन तथा श्रेणीकरण", description: " Evaluation and ranking" },
        { step: 5, title: "५ निर्णय टिप्पणी तथा डाउनलोड", description: " Decision notes and download" },
        { step: 6, title: "६ Contract Forms · Section IX", description: " Contract forms section" },
      ];
      setState({ steps: initialSteps });
    }
  }, [state.steps.length, setState]);

  // Step 1: Tender Parameters
  const step1 = () => {
    const { tenderName, setTenderName, tenderReference, setTenderReference,
      estimateAmount, setEstimateAmount, validityDays, setValidityDays,
      publishingDate, setPublishingDate, submissionDeadline, setSubmissionDeadline,
      tenderType, setTenderType, budgetSource, setBudgetSource } = getStepData(1);

    return (
      <div className="space-y-4">
        <FormLabel>Tender Name</FormLabel>
        <Input
          value={tenderName ?? ""}
          onChange={e => setTenderName(e.target.value)}
          placeholder="Enter tender name"
        />
        <FormLabel>Tender Reference</FormLabel>
        <Input
          value={tenderReference ?? ""}
          onChange={e => setTenderReference(e.target.value)}
          placeholder="Enter reference number"
        />
        <FormLabel>Estimate Amount (NPR)</FormLabel>
        <Input
          type="number"
          value={estimateAmount ?? ""}
          onChange={e => setEstimateAmount(parseFloat(e.target.value) || 0)}
          placeholder="0"
        />
        <FormLabel>Validity Days</FormLabel>
        <Input
          type="number"
          value={validityDays ?? ""}
          onChange={e => setValidityDays(parseInt(e.target.value) || 0)}
          placeholder="30"
        />
        <FormLabel>Publishing Date</FormLabel>
        <Input
          type="date"
          value={publishingDate ?? ""}
          onChange={e => setPublishingDate(e.target.value)}
        />
        <FormLabel>Submission Deadline</FormLabel>
        <Input
          type="datetime-local"
          value={submissionDeadline ?? ""}
          onChange={e => setSubmissionDeadline(e.target.value)}
        />
        <FormLabel>Tender Type</FormLabel>
        <Select
          value={tenderType ?? "open"}
          onValueChange={setTenderType}
        >
          <SelectItem value="open">Open Tender</SelectItem>
          <SelectItem value="limited">Limited Tender</SelectItem>
          <SelectItem value="single">Single Stage</SelectItem>
        </Select>
        <FormLabel>Budget Source</FormLabel>
        <Select
          value={budgetSource ?? "government"}
          onValueChange={setBudgetSource}
        >
          <SelectItem value="government">Government</SelectItem>
          <SelectItem value="donor">Donor Funded</SelectItem>
        </Select>
      </div>
    );
  };

  // Step 2: Legal and Completeness Examination
  const step2 = () => {
    const { 
      documents, setDocuments,
      legalChecklist, setLegalChecklist,
      technicalCompleteness, setTechnicalCompleteness,
      is1S1EVal, setIs1S1EVal,
      financialRanking, setFinancialRanking,
      technicalRanking, setTechnicalRanking
    } = getStepData(2);

    // Calculate completeness score
    const completenessScore = documents?.length 
      ? Math.round((documents.filter(d => d.isValid).length / documents.length) * 100)
      : 0;

    return (
      <div className="space-y-4">
        <FormLabel>Submitted Documents</FormLabel>
        <div className="grid grid-cols-2 gap-2">
          {documents?.map((doc, idx) => (
            <div
              key={doc.id}
              className={`p-3 rounded ${doc.isValid ? "bg-green-100" : "bg-red-100"} text-sm`}
            >
              <div>{doc.name}</div>
              <div className="mt-1">{doc.isValid ? "✓ Valid" : "✗ Missing"}</div>
            </div>
          ))}
        </div>
        
        <FormLabel>Legal Checklist Completion</FormLabel>
        <div className="grid grid-cols-2 gap-2">
          {legalChecklist?.map((item, idx) => (
            <div
              key={item.id}
              className={`p-2 rounded ${item.passed ? "bg-green-100" : "bg-yellow-100"} text-sm`}
            >
              <div>{item.name}</div>
              <div className="mt-1">{item.passed ? "✓ Passed" : "✗ Failed"}</div>
            </div>
          ))}
        </div>

        <FormLabel>Technical Completeness</FormLabel>
        <ProgressBar
          value={completenessScore}
          className="h-2"
          aria-label={`${completenessScore}% complete`}
        >
          <span className="sr-only">{completenessScore}%</span>
        </ProgressBar>

        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600">
            {completenessScore}% Complete
          </span>
          <Select
            value={is1S1EVal ?? "1S1E"}
            onValueChange={setIs1S1EVal}
            className="w-32"
          >
            <SelectItem value="1S1E">1S1E Mode (Sequential)</SelectItem>
            <SelectItem value="1S2E">1S2E Mode (Parallel Financial Ranking)</SelectItem>
          </Select>
        </div>

        {/* Technical Envelope Examination Panel - Only in 1S1E mode */}
        {is1S1EVal === "1S1E" && (
          <div className="mt-4 p-3 rounded bg-blue-50 border border-blue-200">
            <h3 className="font-medium text-blue-800 mb-2">Technical Envelope Examination</h3>
            <p className="text-sm text-blue-700">
              In 1S1E mode, the technical envelope is examined first. Financial 
              rankings are revealed only after technical clearance.
            </p>
            <ul className="list-disc pl-5 space-y-1 text-sm text-blue-700">
              <li>All documents must be validated</li>
              <li>Legal compliance verified</li>
              <li>Technical specifications confirmed</li>
              <li>Cost reasonableness checked</li>
            </ul>
          </div>
        )}

        {/* Financial Ranking Panel - Only in 1S2E mode */}
        {is1S1EVal === "1S2E" && financialRanking && (
          <div className="mt-4 p-3 rounded bg-purple-50 border border-purple-200">
            <h3 className="font-medium text-purple-800 mb-2">Financial Ranking</h3>
            <p className="text-sm text-purple-700">
              In 1S2E mode, financial ranking is calculated alongside technical 
              evaluation.
            </p>
            <ul className="list-disc pl-5 space-y-1 text-sm text-purple-700">
              <li>Bids ranked by evaluated amount</li>
              <li>Lowest evaluated bid gets rank 1</li>
              <li>Rank displayed alongside technical pass/fail</li>
            </ul>
          </div>
        )}

        <Button
          onClick={nextStep}
          disabled={completenessScore < 80}
          className="w-full"
        >
          {completenessScore < 80 ? (
            <span className="text-red-600">
              Complete {completenessScore}% of document verification (80% required)
            </span>
          ) : (
            "Continue to Rate Comparison"
          )}
        </Button>
      </div>
    );
  };

  // Step 3: Rate Comparison Table
  const step3 = () => {
    const { 
      rateTable, setRateTable,
      comparisonResults, setComparisonResults,
      dharakholaBenchmark, setDharakholaBenchmark
    } = getStepData(3);

    // Calculate mean and threshold
    const calculateStats = useCallback(() => {
      if (!rateTable?.length) return { mean: 0, threshold: 0 };
      
      const total = rateTable.reduce((sum, row) => sum + (row.rate || 0), 0);
      const mean = Number((total / rateTable.length).toFixed(2));
      
      // 70% threshold floor per PPA 2063 Section 25(5a)/(5b)
      const threshold = Math.max(mean * 0.7, 500000);
      
      return { mean, threshold };
    }, [rateTable]);

    const { mean, threshold } = calculateStats();

    return (
      <div className="space-y-4">
        <FormLabel>Rate Comparison Table</FormLabel>
        
        {rateTable?.map((row, idx) => (
          <div
            key={row.id}
            className="p-3 rounded border border-gray-200 mb-2"
          >
            <div className="flex justify-between align-baseline">
              <span className="font-medium">{row.description || `Item ${idx + 1}`}</span>
              <span className="text-lg font-bold">₨{row.rate?.toLocaleString() || "0"}</span>
            </div>
            <small className="text-sm text-gray-500">
              {row.unit || "per unit"}
            </small>
          </div>
        ))}

        {rateTable && rateTable.length > 0 && (
          <div className="mt-4 p-3 rounded bg-green-50 border border-green-200">
            <h4 className="font-medium mb-2">Evaluation Statistics</h4>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <div>Mean Bid</div>
                <div className="font-mono">₨{mean?.toLocaleString() || "0"}</div>
              </div>
              <div>
                <div>70% Threshold</div>
                <div className="font-mono">₨{threshold?.toLocaleString() || "0"}</div>
              </div>
            </div>
          </div>
        )}

        {rateTable && rateTable.length > 0 && (
          <Button onClick={() => setComparisonResults(rateTable.map(r => ({
            description: r.description,
            rate: r.rate,
            unit: r.unit
          })))} className="w-full mt-2">
            Export Comparison Results
          </Button>
        )}

        <Button onClick={nextStep} disabled={!rateTable || rateTable.length === 0} className="w-full">
          {rateTable && rateTable.length > 0 ? "Continue to Evaluation" : "Enter Rate Data First"}
        </Button>
      </div>
    );
  };

  // Step 4: Evaluation and Ranking
  const step4 = () => {
    const { 
      evaluatedBids, setEvaluatedBids,
      rankingResults, setRankingResults,
      evaluationCriteria, setEvaluationCriteria
    } = getStepData(4);

    // Calculate evaluation scores
    const calculateScores = useCallback(() => {
      if (!evaluatedBids?.length) return [];
      
      return evaluatedBids.map(bid => {
        const { rate, discount, qualityFactor = 1 } = bid;
        const baseScore = rate || 0;
        const discountAmount = discount || 0;
        const finalScore = Number(((baseScore * qualityFactor) - discountAmount).toFixed(2));
        
        return {
          ...bid,
          score: finalScore,
          rank: 0 // Will be set below
        };
      });
    }, [evaluatedBids]);

    const scoredBids = useMemo(() => calculateScores(), [calculateScores]);

    // Rank bids (lowest score gets rank 1)
    useEffect(() => {
      if (!scoredBids?.length) return;
      
      const sorted = [...scoredBids].sort((a, b) => a.score - b.score);
      const ranked = sorted.map((bid, idx) => ({
        ...bid,
        rank: idx + 1
      }));
      
      setRankingResults(ranked);
    }, [scoredBids, setRankingResults]);

    return (
      <div className="space-y-4">
        <FormLabel>Evaluation Criteria</FormLabel>
        <Select
          value={evaluationCriteria ?? "cost"}
          onValueChange={setEvaluationCriteria}
        >
          <SelectItem value="cost">Cost-Based (L1)</SelectItem>
          <SelectItem value="quality">Quality & Cost</SelectItem>
          <SelectItem value="technical">Technical Compliance</SelectItem>
        </Select>

        {scoredBids?.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border rounded">
              <thead>
                <tr className="border-b">
                  <th className="p-2">Bidder</th>
                  <th className="p-2 text-right">Evaluated Rate</th>
                  <th className="p-2 text-right">Discount</th>
                  <th className="p-2 text-right">Quality Factor</th>
                  <th className="p-2 text-right">Score</th>
                  <th className="p-2 text-center">Rank</th>
                </tr>
              </thead>
              <tbody>
                {scoredBids.map((bid, idx) => (
                  <tr key={bid.id} className="border-b">
                    <td className="p-2 font-medium">{bid.bidderName || `Bidder ${idx + 1}`}</td>
                    <td className="p-2 text-right">₨{bid.rate?.toLocaleString() || "0"}</td>
                    <td className="p-2 text-right">₨{((bid.discount || 0)).toLocaleString()}</td>
                    <td className="p-2 text-right">
                      <Input
                        type="number"
                        value={bid.qualityFactor || 1}
                        onChange={e => {
                          const idx2 = scoredBids?.findIndex(b => b.id === bid.id);
                          if (idx2 !== undefined) {
                            const newBids = [...scoredBids!];
                            newBids[idx2].qualityFactor = parseFloat(e.target.value);
                            setEvaluatedBids(newBids);
                          }
                        }}
                        min="0"
                        step="0.1"
                      />
                    </td>
                    <td className="p-2 text-right font-mono">₨{bid.score?.toLocaleString() || "0"}</td>
                    <td className="p-2 text-center">
                      {bid.rank || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Button onClick={nextStep} disabled={!scoredBids?.length} className="w-full">
          {scoredBids?.length ? "Continue to Decision Notes" : "Enter Bids First"}
        </Button>
      </div>
    );
  };

  // Step 5: Decision Notes and Download
  const step5 = () => {
    const { 
      decisionNotes, setDecisionNotes,
      evaluationResult, setEvaluationResult,
      technicalPass, setTechnicalPass,
      legalPass, setLegalPass
    } = getStepData(5);

    return (
      <div className="space-y-4">
        <FormLabel>Decision Notes</FormLabel>
        <Textarea
          value={decisionNotes ?? ""}
          onChange={e => setDecisionNotes(e.target.value)}
          placeholder="Enter decision notes..."
          rows={4}
        />

        <FormLabel>Evaluation Result</FormLabel>
        <Select
          value={evaluationResult ?? "pending"}
          onValueChange={setEvaluationResult}
        >
          <SelectItem value="pending">Pending</SelectItem>
          <SelectItem value="approved">Approved</SelectItem>
          <SelectItem value="rejected">Rejected</SelectItem>
          <SelectItem value="returned">Returned for Revision</SelectItem>
        </Select>

        <FormLabel>Technical Pass</FormLabel>
        <Select
          value={technicalPass ?? "pending"}
          onValueChange={setTechnicalPass}
        >
          <SelectItem value="pass">Pass</SelectItem>
          <SelectItem value="fail">Fail</SelectItem>
        </Select>

        {legalPass !== undefined && (
                  <>
                    <FormLabel>Legal Pass</FormLabel>
                    <Select
                      value={legalPass ?? "pending"}
                      onValueChange={setLegalPass}
                    >
                      <SelectItem value="pass">Pass</SelectItem>
                      <SelectItem value="fail">Fail</SelectItem>
                    </Select>
                  </>
                )}

        <div className="mt-4">
          <Button onClick={() => addToast({ title: "Exporting...", variant: "default" })} className="me-2">
            Generate Report
          </Button>
          <Button
            onClick={() => {
              const reportData = {
                decisionNotes,
                evaluationResult,
                technicalPass,
                legalPass,
                timestamp: new Date().toISOString()
              };
              xlxsExport(reportData);
              addToast({ title: "Report exported successfully", variant: "default" });
            }}
            disabled={!decisionNotes}
            className="ml-2"
          >
            Download Report
          </Button>
        </div>
      </div>
    );
  };

  // Step 6: Contract Forms - Section IX
  const step6 = () => {
    const { 
      contractForms, setContractForms,
      selectedOption, setSelectedOption
    } = getStepData(6);

    // Contract form types
    const formTypes = [
      { value: "form1", label: "Form 1 - Cover Letter" },
      { value: "form2", label: "Form 2 - Bid Form" },
      { value: "form3", label: "Form 3 - Bill of Quantities" },
      { value: "form4", label: "Form 4 - Performance Security" },
      { value: "form5", label: "Form 5 - Bank Guarantee" },
      { value: "form6", label: "Form 6 - Corruption Declaration" },
    ];

    return (
      <div className="space-y-4">
        <FormLabel>Section IX: Contract Forms</FormLabel>

        <div className="grid grid-cols-2 gap-3">
          {formTypes.map((form, idx) => (
            <div
              key={form.value}
              className={`p-3 rounded border ${contractForms?.includes(form.value) ? "bg-blue-100 border-blue-500" : "border-gray-300"} cursor-pointer transition-colors`}
              onClick={() => setContractForms(prev => {
                if (prev.includes(form.value)) {
                  return prev.filter(f => f !== form.value);
                }
                return [...prev, form.value];
              })}
            >
              <div className="font-medium">{form.label}</div>
              <div className="text-sm text-gray-500">{form.description || ""}</div>
              <Check
                className="mt-2 absolute right-2 top-2"
                stroke={contractForms?.includes(form.value) ? "currentColor" : "gray-300"}
              />
            </div>
          ))}
        </div>

        <p className="text-sm text-gray-500">
          Select all applicable contract forms for this tender. These correspond to
          Section IX of the standard bidding document (SBD).
        </p>

        <Button onClick={nextStep} disabled={!contractForms?.length} className="w-full">
          {contractForms?.length ? "Process Complete" : "Select Contract Forms"}
        </Button>
      </div>
    );
  };

  // Render steps
  const stepsMap: Record<number, () => JSX.Element> = {
    1: step1,
    2: step2,
    3: step3,
    4: step4,
    5: step5,
    6: step6,
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header Bar */}
      <header className="bg-white shadow-sm border-b border-gray-200 p-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FontAwesomeIcon icon={folder} className="text-blue-600 size-5" />
            <h1 className="text-xl font-bold text-gray-900">
              Bid & Technical Evaluation System
            </h1>
          </div>

          <div className="flex items-center gap-4">
            {/* Language Toggle */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIs1S1EVal(!is1S1EVal)}
            >
              {is1S1EVal === "1S1E" ? "1S1E Mode" : "1S2E Mode"}
            </Button>

            {/* Step Progress */}
            <div className="flex gap-2">
              {["1", "2", "3", "4", "5", "6"].map((s, i) => (
                <Button
                  key={s}
                  variant={s <= step ? "default" : "outline"}
                  size="sm"
                  onClick={() => goToStep(parseInt(s))}
                >
                  {s}
                </Button>
              ))}
            </div>

            {/* User Menu */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/dashboard")}
            >
              <FontAwesomeIcon icon={cog} className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto p-4">
        {/* Step Content */}
        <div className="mt-6">
          {stepsMap[step] ? stepsMap[step]() : (
            <Alert variant="destructive">
              <AlertTitle>Step Not Found</AlertTitle>
              <AlertDescription>
                Step {step} is not configured. Please contact the system administrator.
              </AlertDescription>
            </Alert>
          )}
        </div>

        {/* Navigation Controls */}
        <div className="mt-6 flex justify-between items-center">
          <Button
            variant="outline"
            onClick={prevStep}
            disabled={step === 1}
          >
            ← Previous Step
          </Button>
          <Button
            onClick={nextStep}
            disabled={step === 6}
            className="bg-primary-600 hover:bg-primary-700"
          >
            {step === 6 ? "Process Complete" : "Next Step"}
          </Button>
        </div>
      </main>
    </div>
  );
};

/* Helper Components */

/* Textarea wrapper for decision notes */
const Textarea = React.forwardRef(({ value, onChange, ...props }, ref) => (
  <textarea
    value={value ?? ""}
    onChange={e => onChange(e.target.value)}
    ref={ref}
    className="w-full rounded border border-gray-300 p-2 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
    {...props}
  />
));

/* Check icon for form selection */
const Check = ({ stroke }: { stroke: string }) => (
  <svg
    width="1em"
    height="1em"
    viewBox="0 0 24 24"
    fill="none"
    strokeWidth={2}
    stroke={stroke}
    className="size-4"
  >
    <path d="M5 13l4 4L19 7" />
  </svg>
);