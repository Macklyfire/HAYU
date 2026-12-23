import React, { useState, useCallback } from "react";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Folder } from "lucide-react";

// Step 1: Tender Parameters
const Step1TenderParams = ({ state, setState }: { state: any; setState: (data: any) => void }) => {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Tender Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="tenderName">Tender Name</Label>
            <Input
              id="tenderName"
              value={state.tenderName ?? ""}
              onChange={e => setState({ ...state, tenderName: e.target.value })}
              placeholder="Enter tender name"
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor="tenderReference">Tender Reference</Label>
            <Input
              id="tenderReference"
              value={state.tenderReference ?? ""}
              onChange={e => setState({ ...state, tenderReference: e.target.value })}
              placeholder="Enter reference number"
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor="estimateAmount">Estimate Amount (NPR)</Label>
            <Input
              id="estimateAmount"
              type="number"
              value={state.estimateAmount ?? 0}
              onChange={e => setState({ ...state, estimateAmount: parseFloat(e.target.value) || 0 })}
              placeholder="0"
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor="validityDays">Validity Days</Label>
            <Input
              id="validityDays"
              type="number"
              value={state.validityDays ?? 30}
              onChange={e => setState({ ...state, validityDays: parseInt(e.target.value) || 0 })}
              placeholder="30"
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor="publishingDate">Publishing Date</Label>
            <Input
              id="publishingDate"
              type="date"
              value={state.publishingDate ?? ""}
              onChange={e => setState({ ...state, publishingDate: e.target.value })}
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor="submissionDeadline">Submission Deadline</Label>
            <Input
              id="submissionDeadline"
              type="datetime-local"
              value={state.submissionDeadline ?? ""}
              onChange={e => setState({ ...state, submissionDeadline: e.target.value })}
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor="tenderType">Tender Type</Label>
            <Select
              value={state.tenderType ?? "open"}
              onValueChange={value => setState({ ...state, tenderType: value })}
            >
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="open">Open Tender</SelectItem>
                <SelectItem value="limited">Limited Tender</SelectItem>
                <SelectItem value="single">Single Stage</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="budgetSource">Budget Source</Label>
            <Select
              value={state.budgetSource ?? "government"}
              onValueChange={value => setState({ ...state, budgetSource: value })}
            >
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="government">Government</SelectItem>
                <SelectItem value="donor">Donor Funded</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

// Step 2: Legal and Completeness Examination
const Step2LegalCompliance = ({ state, setState, onNext }: { state: any; setState: (data: any) => void; onNext: () => void }) => {
  const completenessScore = state.documents?.length
    ? Math.round((state.documents.filter((d: any) => d.isValid).length / state.documents.length) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Document Checklist</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <Label>Submitted Documents</Label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                {state.documents?.map((doc: any, idx: number) => (
                  <div
                    key={doc.id}
                    className={`p-3 rounded border ${doc.isValid ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"} text-sm`}
                  >
                    <div className="font-medium">{doc.name}</div>
                    <div>{doc.isValid ? "✓ Valid" : "✗ Invalid/Missing"}</div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <Label>Legal Checklist</Label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                {state.legalChecklist?.map((item: any) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded border text-sm ${item.passed ? "bg-green-50 border-green-200" : "bg-amber-50 border-amber-200"}`}
                  >
                    <div className="font-medium">{item.name}</div>
                    <div>{item.passed ? "✓ Passed" : "✗ Failed"}</div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <Label>Technical Completeness</Label>
              <Progress value={completenessScore} className="h-3 w-full mb-3" />
              <div className="flex justify-between items-center">
                <span className="text-sm text-slate-600">{completenessScore}% Complete</span>
                <Select
                  value={state.is1S1EVal ?? "1S1E"}
                  onValueChange={value => setState({ ...state, is1S1EVal: value })}
                >
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1S1E">1S1E Mode (Sequential)</SelectItem>
                    <SelectItem value="1S2E">1S2E Mode (Parallel)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Button
        onClick={onNext}
        disabled={completenessScore < 80}
        className="w-full"
        variant={completenessScore < 80 ? "destructive" : "default"}
      >
        {completenessScore < 80
          ? `Complete ${completenessScore}% of document verification (80% required)`
          : "Continue to Rate Comparison"}
      </Button>
    </div>
  );
};

// Step 3: Rate Comparison Table
const Step3RateComparison = ({ state, setState, onNext }: { state: any; setState: (data: any) => void; onNext: () => void }) => {
  const calculateStats = () => {
    if (!state.rateTable?.length) return { mean: 0, threshold: 0 };

    const total = state.rateTable.reduce((sum: number, row: any) => sum + (row.rate || 0), 0);
    const mean = Number((total / state.rateTable.length).toFixed(2));
    const threshold = Math.max(mean * 0.7, 500000);

    return { mean, threshold };
  };

  const { mean, threshold } = calculateStats();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Rate Comparison</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {state.rateTable?.map((row: any) => (
              <div
                key={row.id}
                className="p-4 rounded border border-slate-200 bg-slate-50"
              >
                <div className="flex justify-between items-baseline">
                  <span className="font-medium">{row.description || "Item"}</span>
                  <span className="text-lg font-bold">NPR {row.rate?.toLocaleString() || "0"}</span>
                </div>
                <small className="text-sm text-slate-500">{row.unit || "per unit"}</small>
              </div>
            ))}

            {state.rateTable && state.rateTable.length > 0 && (
              <div className="mt-4 p-4 rounded bg-green-50 border border-green-200">
                <h4 className="font-medium mb-3">Evaluation Statistics</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="text-slate-600">Mean Bid</div>
                    <div className="font-mono text-lg">NPR {mean?.toLocaleString() || "0"}</div>
                  </div>
                  <div>
                    <div className="text-slate-600">70% Threshold</div>
                    <div className="font-mono text-lg">NPR {threshold?.toLocaleString() || "0"}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-3">
        <Button
          onClick={() => setState({
            ...state,
            comparisonResults: state.rateTable.map((r: any) => ({
              description: r.description,
              rate: r.rate,
              unit: r.unit
            }))
          })}
          disabled={!state.rateTable || state.rateTable.length === 0}
          variant="outline"
          className="flex-1"
        >
          Export Comparison
        </Button>
        <Button
          onClick={onNext}
          disabled={!state.rateTable || state.rateTable.length === 0}
          className="flex-1"
        >
          Continue to Evaluation
        </Button>
      </div>
    </div>
  );
};

// Step 4: Evaluation and Ranking
const Step4Evaluation = ({ state, setState, onNext }: { state: any; setState: (data: any) => void; onNext: () => void }) => {
  // Calculate scores for each bid (lower is better)
  const scoredBids = React.useMemo(() => {
    if (!state.evaluatedBids?.length) return [];

    return state.evaluatedBids.map((bid: any) => {
      const { rate, discount, qualityFactor = 1 } = bid;
      const baseScore = rate || 0;
      const discountAmount = discount || 0;
      const finalScore = Number(((baseScore * qualityFactor) - discountAmount).toFixed(2));

      return {
        id: bid.id,
        bidderName: bid.bidderName || `Bidder`,
        rate: baseScore,
        discount: discountAmount,
        qualityFactor,
        score: finalScore,
      };
    });
  }, [state.evaluatedBids]);

  // Sort and rank bids
  const rankedBids = React.useMemo(() => {
    if (!scoredBids.length) return [];
    const sorted = [...scoredBids].sort((a: any, b: any) => a.score - b.score);
    return sorted.map((bid: any, idx: number) => ({ ...bid, rank: idx + 1 }));
  }, [scoredBids]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Evaluation Results</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <Label htmlFor="evaluationCriteria">Evaluation Criteria</Label>
              <Select
                value={state.evaluationCriteria ?? "cost"}
                onValueChange={value => setState({ ...state, evaluationCriteria: value })}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cost">Cost-Based (L1)</SelectItem>
                  <SelectItem value="quality">Quality & Cost</SelectItem>
                  <SelectItem value="technical">Technical Compliance</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {rankedBids.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full border rounded-lg">
                  <thead>
                    <tr className="border-b bg-slate-50">
                      <th className="p-3 text-left">Bidder</th>
                      <th className="p-3 text-right">Evaluated Rate</th>
                      <th className="p-3 text-right">Discount</th>
                      <th className="p-3 text-right">Quality Factor</th>
                      <th className="p-3 text-right">Score</th>
                      <th className="p-3 text-center">Rank</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankedBids.map((bid: any, idx: number) => (
                      <tr key={bid.id} className="border-b last:border-0">
                        <td className="p-3 font-medium">{bid.bidderName || `Bidder ${idx + 1}`}</td>
                        <td className="p-3 text-right">NPR {bid.rate?.toLocaleString() || "0"}</td>
                        <td className="p-3 text-right">NPR {bid.discount?.toLocaleString() || "0"}</td>
                        <td className="p-3">
                          <Input
                            type="number"
                            value={bid.qualityFactor || 1}
                            onChange={e => {
                              const newBids = [...rankedBids];
                              const idx2 = newBids.findIndex((b: any) => b.id === bid.id);
                              if (idx2 !== -1) {
                                const newBid = { ...newBids[idx2], qualityFactor: parseFloat(e.target.value) || 1 };
                                newBids[idx2] = newBid;
                                const newScore = Number(((newBid.rate * newBid.qualityFactor) - newBid.discount).toFixed(2));
                                newBids[idx2] = { ...newBid, score: newScore };
                                setState({ ...state, evaluatedBids: newBids });
                              }
                            }}
                            min="0"
                            step="0.1"
                            className="w-20"
                          />
                        </td>
                        <td className="p-3 text-right font-mono">NPR {bid.score?.toLocaleString() || "0"}</td>
                        <td className="p-3 text-center">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${bid.rank === 1 ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-800"}`}
                          >
                            #{bid.rank}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {rankedBids.length === 0 && (
              <div className="text-center py-8 text-slate-500">
                No evaluation data yet. Enter bid rates first.
              </div>
            )}

            <Button
              onClick={onNext}
              disabled={rankedBids.length === 0}
              className="w-full"
            >
              Continue to Decision Notes
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

// Step 5: Decision Notes
const Step5DecisionNotes = ({ state, setState }: { state: any; setState: (data: any) => void }) => {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Decision Notes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="decisionNotes">Decision Notes</Label>
            <textarea
              id="decisionNotes"
              value={state.decisionNotes ?? ""}
              onChange={e => setState({ ...state, decisionNotes: e.target.value })}
              placeholder="Enter decision notes..."
              rows={4}
              className="w-full rounded-md border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors mt-2"
            />
          </div>

          <div>
            <Label htmlFor="evaluationResult">Evaluation Result</Label>
            <Select
              value={state.evaluationResult ?? "pending"}
              onValueChange={value => setState({ ...state, evaluationResult: value })}
            >
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="returned">Returned for Revision</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="technicalPass">Technical Pass</Label>
            <Select
              value={state.technicalPass ?? "pending"}
              onValueChange={value => setState({ ...state, technicalPass: value })}
            >
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pass">Pass</SelectItem>
                <SelectItem value="fail">Fail</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {state.legalPass !== undefined && (
            <>
              <Label htmlFor="legalPass">Legal Pass</Label>
              <Select
                value={state.legalPass ?? "pending"}
                onValueChange={value => setState({ ...state, legalPass: value })}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pass">Pass</SelectItem>
                  <SelectItem value="fail">Fail</SelectItem>
                </SelectContent>
              </Select>
            </>
          )}

          <div className="flex gap-3 pt-4">
            <Button
              variant="outline"
              onClick={() => {}}
              className="flex-1"
            >
              Generate Report
            </Button>
            <Button
              disabled={!state.decisionNotes}
              className="flex-1"
            >
              Download Report
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

// Step 6: Contract Forms
const Step6ContractForms = ({ state, setState, onNext }: { state: any; setState: (data: any) => void; onNext: () => void }) => {
  const formTypes = [
    { value: "form1", label: "Form 1 - Cover Letter" },
    { value: "form2", label: "Form 2 - Bid Form" },
    { value: "form3", label: "Form 3 - Bill of Quantities" },
    { value: "form4", label: "Form 4 - Performance Security" },
    { value: "form5", label: "Form 5 - Bank Guarantee" },
    { value: "form6", label: "Form 6 - Corruption Declaration" },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Section IX: Contract Forms</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {formTypes.map((form) => (
                              <div
                                key={form.value}
                                onClick={() => {
                                  const current = (state.contractForms || []) as string[];
                                  if (current.includes(form.value)) {
                                    setState({ ...state, contractForms: current.filter((f: string) => f !== form.value) });
                                  } else {
                                    setState({ ...state, contractForms: [...current, form.value] });
                                  }
                                }}
                  className={`p-4 rounded border cursor-pointer transition-all ${state.contractForms?.includes(form.value) ? "bg-blue-50 border-blue-500" : "border-slate-300 hover:bg-slate-50"}`}
                >
                  <div className="flex justify-between items-center">
                    <div className="font-medium">{form.label}</div>
                    {state.contractForms?.includes(form.value) ? (
                      <span className="text-blue-600 text-xl">✓</span>
                    ) : (
                      <span className="text-slate-300">○</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-sm text-slate-500 mt-2">
              Select all applicable contract forms for this tender. These correspond to
              Section IX of the standard bidding document (SBD).
            </p>
          </div>
        </CardContent>
      </Card>

      <Button
        onClick={onNext}
        disabled={!state.contractForms || state.contractForms.length === 0}
        className="w-full"
      >
        Process Complete
      </Button>
    </div>
  );
};

// Main Evaluation Workspace Component
const EvaluationWorkspace: React.FC = () => {
  const [step, setStep] = useState(1);
  const [state, setState] = useState({
    step1Data: {},
    step2Data: {
      documents: [],
      legalChecklist: [],
      is1S1EVal: "1S1E" as string,
    },
    step3Data: {
      rateTable: [],
    },
    step4Data: {
      evaluatedBids: [],
      evaluationCriteria: "cost" as string,
    },
    step5Data: {
      decisionNotes: "",
      evaluationResult: "pending" as string,
      technicalPass: "pending" as string,
      legalPass: "pending" as string,
    },
    step6Data: {
      contractForms: [] as string[],
    },
  });

  const goToStep = useCallback((stepNum: number) => {
    setStep(stepNum);
  }, []);

  const nextStep = useCallback(() => {
    if (step < 6) goToStep(step + 1);
  }, [step, goToStep]);

  const prevStep = useCallback(() => {
    if (step > 1) goToStep(step - 1);
  }, [step, goToStep]);

  const handleProcessComplete = () => {
    alert("Evaluation process completed successfully!");
  };

  const stepsMap: Record<number, () => ReactElement> = {
    1: () => (
      <Step1TenderParams
        state={state.step1Data || {}}
        setState={data => setState({ ...state, step1Data: data })}
      />
    ),
    2: () => (
      <Step2LegalCompliance
        state={state.step2Data || {}}
        setState={data => setState({ ...state, step2Data: data })}
        onNext={nextStep}
      />
    ),
    3: () => (
      <Step3RateComparison
        state={state.step3Data || {}}
        setState={data => setState({ ...state, step3Data: data })}
        onNext={nextStep}
      />
    ),
    4: () => (
      <Step4Evaluation
        state={state.step4Data || {}}
        setState={data => setState({ ...state, step4Data: data })}
        onNext={nextStep}
      />
    ),
    5: () => (
      <Step5DecisionNotes
        state={state.step5Data || {}}
        setState={data => setState({ ...state, step5Data: data })}
      />
    ),
    6: () => (
      <Step6ContractForms
        state={state.step6Data || {}}
        setState={data => setState({ ...state, step6Data: data })}
        onNext={handleProcessComplete}
      />
    ),
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header Bar */}
      <header className="bg-white shadow-sm border-b border-slate-200 px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-500/20 p-2 text-blue-600">
                          <Folder className="size-5" />
                        </div>
            <h1 className="text-xl font-bold text-slate-900">
              Bid & Technical Evaluation System
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {/* Step Progress */}
            <div className="flex gap-1">
              {["1", "2", "3", "4", "5", "6"].map((s) => (
                <Button
                  key={s}
                  variant={parseInt(s) <= step ? "default" : "outline"}
                  size="sm"
                  onClick={() => goToStep(parseInt(s))}
                  className="text-xs"
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Step Content */}
        <div className="mb-6">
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
        <div className="flex justify-between items-center pt-4">
          <Button
            variant="outline"
            onClick={prevStep}
            disabled={step === 1}
          >
            ← Previous
          </Button>
          <Button
            onClick={step === 6 ? handleProcessComplete : nextStep}
            disabled={step === 6}
          >
            {step === 6 ? "Process Complete" : "Next Step →"}
          </Button>
        </div>
      </main>
    </div>
  );
};

export default EvaluationWorkspace;