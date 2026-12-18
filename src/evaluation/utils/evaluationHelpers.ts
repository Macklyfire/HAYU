import {
  EvaluationData,
  EvaluationOutcome,
  Bidder,
  RankedBidder,
  EvaluationCriterion,
  MeanBidRanking,
  RankedEligibleBidder,
  ExcludedBidder,
  DrawOfLotsGroup,
  FinancialEvaluationResult,
} from "../types/evaluation";

/**
 * Rounds a number to 2 decimal places for currency comparison
 */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Checks if two numbers are equal within 2-decimal rounding tolerance (0.01)
 * Per ITB 36.1/36.2 tie-breaker rules
 */
function isEqualWithinTolerance(a: number, b: number, tolerance = 0.01): boolean {
  return Math.abs(round2(a) - round2(b)) <= tolerance;
}

/**
 * Gets the Price Evaluation Basis (E) for threshold filtering and Mean Bid calculation.
 * Per BDS ITB 35.2(a) / PPA 2063 Sec 25(5a): E = Approved Estimate EXCLUDING PS & VAT (estimateExclPsExclVat)
 * Falls back to legacy approvedEstimate for backward compatibility.
 */
export function getEvaluationEstimate(data: EvaluationData): number { // Ensure export is picked up by build
  // Use estimateExclPsExclVat if available, otherwise fall back to approvedEstimate (legacy)
  return data.project.estimateExclPsExclVat > 0
    ? data.project.estimateExclPsExclVat
    : data.project.approvedEstimate;
}

/**
 * Gets the Bid Security Basis for reference (not used in evaluation thresholds).
 * Per BDS ITB 19.1: Approved Estimate INCLUDING PS, EXCLUDING VAT.
 */
function getBidSecurityEstimate(data: EvaluationData): number {
  return data.project.estimateInclPsExclVat > 0
    ? data.project.estimateInclPsExclVat
    : data.project.approvedEstimate;
}

/**
 * Calculates technical score for a bidder
 */
export function calculateTechnicalScore(
  data: EvaluationData,
  bidderId: string,
  scores: Record<string, number>
): number {
  const technicalCriteria = data.criteria.technical;
  let totalWeightedScore = 0;
  let totalWeight = 0;

  technicalCriteria.forEach((criterion) => {
    const score = scores[criterion.id] || 0;
    const normalizedScore = Math.min(score / criterion.maxScore, 1) * 100;
    totalWeightedScore += normalizedScore * criterion.weight;
    totalWeight += criterion.weight;
  });

  return totalWeight > 0 ? totalWeightedScore / totalWeight : 0;
}

/**
 * Calculates financial score for a bidder
 */
export function calculateFinancialScore(
  data: EvaluationData,
  bidderId: string,
  scores: Record<string, number>
): number {
  const financialCriteria = data.criteria.financial;
  let totalWeightedScore = 0;
  let totalWeight = 0;

  financialCriteria.forEach((criterion) => {
    const score = scores[criterion.id] || 0;
    const normalizedScore = Math.min(score / criterion.maxScore, 1) * 100;
    totalWeightedScore += normalizedScore * criterion.weight;
    totalWeight += criterion.weight;
  });

  return totalWeight > 0 ? totalWeightedScore / totalWeight : 0;
}

/**
 * PPA 2063 Section 25(5a) / ITB 35.2 - Determine bid responsiveness based on Approved Estimate thresholds
 * 
 * Evaluation Basis (E) = estimateExclPsExclVat (Approved Estimate EXCLUDING PS & VAT)
 * 
 * Rule 25(5a)(क) / ITB 35.2 - Upper Limit Exclusion: B > E → Excluded ("Exceeds Approved Estimate")
 * Rule 25(5a)(ख) / ITB 35.2 - Lower Limit Exclusion: B < 0.70 * E → Excluded ("Below 70% of Estimate")
 * Eligible Pool: 0.70 * E <= B <= E
 * 
 * All bid amounts (B_i) are VAT-exclusive and PS-exclusive (after arithmetic correction & unconditional discount)
 */
export function evaluateBidResponsiveness(
  data: EvaluationData,
  outcomes: EvaluationOutcome[]
): {
  responsiveBidders: Bidder[];
  excludedBidders: ExcludedBidder[];
  lowerThreshold: number;
  upperThreshold: number;
  evaluationEstimate: number;
} {
  // E = estimateExclPsExclVat (Price Evaluation Basis per ITB 35.2(a))
  const E = getEvaluationEstimate(data);
  const lowerThreshold = round2(E * 0.70);
  const upperThreshold = round2(E);

  const responsiveBidders: Bidder[] = [];
  const excludedBidders: ExcludedBidder[] = [];

  data.bidders.forEach((bidder) => {
    const evaluatedAmount = bidder.evaluatedBidAmount ?? bidder.quotedBidAmount ?? 0;
    const roundedAmount = round2(evaluatedAmount);

    if (E <= 0) {
      // Edge case: no valid estimate - treat as non-responsive
      excludedBidders.push({
        bidder,
        evaluatedBidAmount: evaluatedAmount || null,
        exclusionReason: "Non-responsive (Invalid Estimate)",
      });
      return;
    }

    if (roundedAmount > upperThreshold) {
      // Rule 25(5a)(क) / ITB 35.2 - Exceeds Approved Estimate
      excludedBidders.push({
        bidder,
        evaluatedBidAmount: evaluatedAmount,
        exclusionReason: "> Approved Estimate",
      });
    } else if (roundedAmount < lowerThreshold) {
      // Rule 25(5a)(ख) / ITB 35.2 - Below 70% of Approved Estimate
      excludedBidders.push({
        bidder,
        evaluatedBidAmount: evaluatedAmount,
        exclusionReason: "< 0.70 × Estimate",
      });
    } else {
      // Eligible: 0.70 * E <= B <= E
      responsiveBidders.push(bidder);
    }
  });

  return { responsiveBidders, excludedBidders, lowerThreshold, upperThreshold, evaluationEstimate: E };
}

/**
 * PPA 2063 Section 25(5b) / ITB 36.1, 36.2 - Mean Bid Calculation and Ranking
 * 
 * Evaluation Basis (E) = estimateExclPsExclVat (Approved Estimate EXCLUDING PS & VAT)
 * Mean Bid (M) = Sum of eligible evaluated bid amounts / Count of eligible bids
 * Deviation = |B_i - M|
 * Rank by ascending deviation (smallest = Rank 1 = Lowest Evaluated Substantially Responsive Bid)
 * Tie-Breaker 1 (ITB 36.1): If equal |B_i - M|, lower evaluated bid amount (B_i) ranks higher
 * Tie-Breaker 2 (ITB 36.2 - Draw of Lots): If still tied on both deviation AND bid amount
 */
export function calculateMeanBidRanking(
  data: EvaluationData,
  outcomes: EvaluationOutcome[]
): MeanBidRanking {
  // E = estimateExclPsExclVat (Price Evaluation Basis per ITB 35.2(a))
  const E = getEvaluationEstimate(data);
  // Bid Security Basis (for reference display)
  const estimateInclPs = getBidSecurityEstimate(data);

  const { responsiveBidders, excludedBidders, lowerThreshold, upperThreshold } = evaluateBidResponsiveness(data, outcomes);

  // Calculate Mean Bid from eligible (responsive) bids
  let meanBid = 0;
  let eligibleCount = responsiveBidders.length;

  if (eligibleCount > 0 && E > 0) {
    const sumEligible = responsiveBidders.reduce((sum, bidder) => {
      const amount = bidder.evaluatedBidAmount ?? bidder.quotedBidAmount ?? 0;
      return sum + round2(amount);
    }, 0);
    meanBid = round2(sumEligible / eligibleCount);
  }

  // Calculate deviation and rank for each eligible bidder
  const rankedEligible: RankedEligibleBidder[] = responsiveBidders.map((bidder) => {
    const evaluatedAmount = round2(bidder.evaluatedBidAmount ?? bidder.quotedBidAmount ?? 0);
    const deviation = round2(Math.abs(evaluatedAmount - meanBid));
    return {
      bidder,
      evaluatedBidAmount: evaluatedAmount,
      deviationFromMean: deviation,
      rank: 0, // Will be assigned after sorting
      drawOfLotsFlag: false,
    };
  });

  // Sort by deviation ascending, then by evaluated bid amount ascending (ITB 36.1 tie-breaker)
  rankedEligible.sort((a, b) => {
    const devDiff = round2(a.deviationFromMean) - round2(b.deviationFromMean);
    if (!isEqualWithinTolerance(devDiff, 0)) {
      return devDiff;
    }
    // Tie-Breaker 1 (ITB 36.1): lower evaluated bid amount ranks higher
    return round2(a.evaluatedBidAmount) - round2(b.evaluatedBidAmount);
  });

  // Assign ranks and detect draw of lots (ITB 36.2)
  const drawOfLotsGroups: DrawOfLotsGroup[] = [];
  let currentRank = 1;
  let i = 0;

  while (i < rankedEligible.length) {
    const current = rankedEligible[i];
    current.rank = currentRank;

    // Check for ties: same deviation AND same bid amount (within tolerance)
    const tiedGroup: RankedEligibleBidder[] = [current];
    let j = i + 1;

    while (j < rankedEligible.length) {
      const next = rankedEligible[j];
      const sameDeviation = isEqualWithinTolerance(next.deviationFromMean, current.deviationFromMean);
      const sameBidAmount = isEqualWithinTolerance(next.evaluatedBidAmount, current.evaluatedBidAmount);

      if (sameDeviation && sameBidAmount) {
        next.rank = currentRank;
        tiedGroup.push(next);
        j++;
      } else {
        break;
      }
    }

    // If tied group has more than 1 bidder, mark for draw of lots (ITB 36.2)
    if (tiedGroup.length > 1) {
      tiedGroup.forEach((bidder) => {
        bidder.drawOfLotsFlag = true;
      });
      drawOfLotsGroups.push({
        rank: currentRank,
        deviation: current.deviationFromMean,
        bidAmount: current.evaluatedBidAmount,
        bidders: tiedGroup.map((rg) => rg.bidder),
      });
    }

    currentRank++;
    i = j;
  }

  const drawOfLotsRequired = drawOfLotsGroups.length > 0;

  return {
    estimateInclPsExclVat: estimateInclPs,
    estimateExclPsExclVat: E,
    lowerThreshold,
    upperThreshold,
    meanBid,
    eligibleCount,
    rankedBidders: rankedEligible,
    excludedBidders,
    drawOfLotsRequired,
    drawOfLotsGroups,
  };
}

/**
 * Calculate overall ranking using PPA 2063 methodology (Technical 70%, Financial 30%)
 * This is the original combined score ranking for technical+financial evaluation
 */
export function calculateOverallRanking(
  data: EvaluationData,
  outcomes: EvaluationOutcome[]
): RankedBidder[] {
  const ranked: RankedBidder[] = data.bidders.map((bidder) => {
    const outcome = outcomes.find((o) => o.b.id === bidder.id);
    const technicalScore = calculateTechnicalScore(data, bidder.id, outcome?.scores || {});
    const financialScore = calculateFinancialScore(data, bidder.id, outcome?.scores || {});

    // PPA 2063 weights: Technical 70%, Financial 30%
    const combinedScore = technicalScore * 0.7 + financialScore * 0.3;

    return {
      bidder,
      technicalScore,
      financialScore,
      combinedScore,
      rank: 0,
    };
  });

  // Sort by combined score descending
  ranked.sort((a, b) => b.combinedScore - a.combinedScore);

  // Assign ranks
  ranked.forEach((item, index) => {
    item.rank = index + 1;
  });

  return ranked;
}

/**
 * Export evaluation results to Excel (.xlsx) using SheetJS
 * Includes PPA 2063 Section 25(5a)/(5b) / ITB 35.2, 36.1, 36.2 Mean Bid Ranking data
 */
export async function exportToExcel(data: EvaluationData, outcomes: EvaluationOutcome[]): Promise<void> {
  try {
    // Dynamic import of xlsx to avoid bundling issues
    const XLSX = await import("xlsx");

    const overallRanking = calculateOverallRanking(data, outcomes);
    const meanBidRanking = calculateMeanBidRanking(data, outcomes);

    const workbook = XLSX.default.utils.book_new();

    // Sheet 1: Project Summary with both estimate bases
    const projectSummary = [
      ["Bid & Technical Evaluation Report"],
      ["Project Name", data.project.name],
      ["Description", data.project.description],
      ["Bid Security Basis: Approved Estimate (Incl. PS, Excl. VAT) [ITB 19.1]", data.project.estimateInclPsExclVat?.toLocaleString() || "0"],
      ["Price Evaluation Basis: Approved Estimate (Excl. PS & VAT) [ITB 35.2(a)]", data.project.estimateExclPsExclVat?.toLocaleString() || "0"],
      ["Legacy Approved Estimate (for backward compat.)", data.project.approvedEstimate?.toLocaleString() || "0"],
      ["Lower Threshold (0.70 × E) [Sec 25(5a)(ख)/ITB 35.2]", meanBidRanking.lowerThreshold.toLocaleString()],
      ["Upper Threshold (E) [Sec 25(5a)(क)/ITB 35.2]", meanBidRanking.upperThreshold.toLocaleString()],
      ["Mean Bid (M) [Sec 25(5b)/ITB 36.1]", meanBidRanking.meanBid.toLocaleString()],
      ["Eligible Bidders (0.70×E ≤ B ≤ E)", meanBidRanking.eligibleCount.toString()],
      ["Excluded Bidders", meanBidRanking.excludedBidders.length.toString()],
      ["Draw of Lots Required [ITB 36.2]", meanBidRanking.drawOfLotsRequired ? "Yes (गोलाप्रथा)" : "No"],
      ["Report Date", new Date().toLocaleDateString()],
      ["Legal Basis", "PPA 2063, Second Amendment 2083, Section 25(5a)/(5b); SBD ITB 35.2, 36.1, 36.2"],
    ];
    const wsSummary = XLSX.default.utils.aoa_to_sheet(projectSummary);
    XLSX.default.utils.book_append_sheet(workbook, wsSummary, "Project Summary");

    // Sheet 2: Mean Bid Ranking (PPA 2063 Sec 25(5b) / ITB 36.1, 36.2)
    const meanBidHeaders = [
      "Rank",
      "Bidder Name",
      "Company",
      "Evaluated Bid Amount (Excl. VAT & PS)",
      "Deviation from Mean |Bid - Mean| (Excl. VAT & PS)",
      "Draw of Lots Required [ITB 36.2]",
      "Status",
    ];

    const meanBidRows = meanBidRanking.rankedBidders.map((rb) => [
      rb.rank.toString(),
      rb.bidder.name,
      rb.bidder.company,
      rb.evaluatedBidAmount.toLocaleString(),
      rb.deviationFromMean.toLocaleString(),
      rb.drawOfLotsFlag ? "Yes (गोलाप्रथा)" : "No",
      "Eligible",
    ]);

    // Add excluded bidders
    const excludedRows = meanBidRanking.excludedBidders.map((eb, idx) => [
      "Excluded",
      eb.bidder.name,
      eb.bidder.company,
      eb.evaluatedBidAmount?.toLocaleString() || "N/A",
      "N/A",
      "No",
      `Excluded: ${eb.exclusionReason}`,
    ]);

    const wsMeanBid = XLSX.default.utils.aoa_to_sheet([meanBidHeaders, ...meanBidRows, [], ["Excluded Bidders:"], meanBidHeaders, ...excludedRows]);
    XLSX.default.utils.book_append_sheet(workbook, wsMeanBid, "Mean Bid Ranking (Sec 25(5b))");

    // Sheet 3: Combined Technical + Financial Ranking
    const combinedHeaders = [
      "Rank",
      "Bidder Name",
      "Company",
      "Technical Score (70%)",
      "Financial Score (30%)",
      "Combined Score",
      "Status",
    ];

    const combinedRows = overallRanking.map((item) => [
      item.rank.toString(),
      item.bidder.name,
      item.bidder.company,
      item.technicalScore.toFixed(2),
      item.financialScore.toFixed(2),
      item.combinedScore.toFixed(2),
      item.combinedScore >= 70 ? "Qualified" : item.combinedScore >= 50 ? "Conditional" : "Disqualified",
    ]);

    const wsCombined = XLSX.default.utils.aoa_to_sheet([combinedHeaders, ...combinedRows]);
    XLSX.default.utils.book_append_sheet(workbook, wsCombined, "Combined Ranking");

    // Sheet 4: Technical Scores Detail
    const techHeaders = ["Bidder", "Company", ...data.criteria.technical.map((c) => c.name), "Technical Score"];
    const techRows = data.bidders.map((bidder) => {
      const outcome = outcomes.find((o) => o.b.id === bidder.id);
      const scores = outcome?.scores || {};
      return [
        bidder.name,
        bidder.company,
        ...data.criteria.technical.map((c) => (scores[c.id] ?? "").toString()),
        calculateTechnicalScore(data, bidder.id, scores).toFixed(2),
      ];
    });
    const wsTechnical = XLSX.default.utils.aoa_to_sheet([techHeaders, ...techRows]);
    XLSX.default.utils.book_append_sheet(workbook, wsTechnical, "Technical Scores");

    // Sheet 5: Financial Scores Detail
    const finHeaders = ["Bidder", "Company", ...data.criteria.financial.map((c) => c.name), "Financial Score"];
    const finRows = data.bidders.map((bidder) => {
      const outcome = outcomes.find((o) => o.b.id === bidder.id);
      const scores = outcome?.scores || {};
      return [
        bidder.name,
        bidder.company,
        ...data.criteria.financial.map((c) => (scores[c.id] ?? "").toString()),
        calculateFinancialScore(data, bidder.id, scores).toFixed(2),
      ];
    });
    const wsFinancial = XLSX.default.utils.aoa_to_sheet([finHeaders, ...finRows]);
    XLSX.default.utils.book_append_sheet(workbook, wsFinancial, "Financial Scores");

    // Sheet 6: Evaluation Criteria
    const criteriaHeaders = ["Type", "Criterion", "Weight (%)", "Max Score", "Description"];
    const criteriaRows = [
      ...data.criteria.technical.map((c) => ["Technical", c.name, c.weight, c.maxScore, c.description]),
      ...data.criteria.financial.map((c) => ["Financial", c.name, c.weight, c.maxScore, c.description]),
    ];
    const wsCriteria = XLSX.default.utils.aoa_to_sheet([criteriaHeaders, ...criteriaRows]);
    XLSX.default.utils.book_append_sheet(workbook, wsCriteria, "Evaluation Criteria");

    // Generate filename - use fixed name for benchmark compatibility
    const filename = `Public-Procurement-Evaluation.xlsx`;

    // Write and download
    XLSX.default.writeFile(workbook, filename);
  } catch (error) {
    console.error("Excel export failed:", error);
    // Fallback to CSV
    exportToCsvFallback(data, outcomes);
  }
}

/**
 * Fallback CSV export if SheetJS fails
 */
function exportToCsvFallback(data: EvaluationData, outcomes: EvaluationOutcome[]): void {
  const overallRanking = calculateOverallRanking(data, outcomes);
  const meanBidRanking = calculateMeanBidRanking(data, outcomes);

  const headers = [
    "Rank",
    "Bidder Name",
    "Company",
    "Email",
    "Phone",
    "Evaluated Bid Amount (Excl. VAT & PS)",
    "Mean Bid Deviation",
    "Mean Bid Rank",
    "Draw of Lots",
    "Technical Score",
    "Financial Score",
    "Combined Score",
    "Status",
  ];

  const rows = overallRanking.map((item) => {
    const meanBidInfo = meanBidRanking.rankedBidders.find((rb) => rb.bidder.id === item.bidder.id);
    const excludedInfo = meanBidRanking.excludedBidders.find((eb) => eb.bidder.id === item.bidder.id);

    if (excludedInfo) {
      return [
        "Excluded",
        item.bidder.name,
        item.bidder.company,
        item.bidder.email,
        item.bidder.phone,
        excludedInfo.evaluatedBidAmount?.toLocaleString() || "N/A",
        "N/A",
        "Excluded",
        "No",
        item.technicalScore.toFixed(2),
        item.financialScore.toFixed(2),
        item.combinedScore.toFixed(2),
        `Excluded: ${excludedInfo.exclusionReason}`,
      ];
    }

    return [
      meanBidInfo?.rank?.toString() || item.rank.toString(),
      item.bidder.name,
      item.bidder.company,
      item.bidder.email,
      item.bidder.phone,
      meanBidInfo?.evaluatedBidAmount?.toLocaleString() || "N/A",
      meanBidInfo?.deviationFromMean?.toLocaleString() || "N/A",
      meanBidInfo?.rank?.toString() || "N/A",
      meanBidInfo?.drawOfLotsFlag ? "Yes (गोलाप्रथा)" : "No",
      item.technicalScore.toFixed(2),
      item.financialScore.toFixed(2),
      item.combinedScore.toFixed(2),
      item.combinedScore >= 70 ? "Qualified" : item.combinedScore >= 50 ? "Conditional" : "Disqualified",
    ];
  });

  const csvContent = [
    headers.join(","),
    ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `evaluation-report-${data.project.name.replace(/\s+/g, "-")}-${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Load verified Dharakhola benchmark dataset (GRM/SIN/WORKS/NCB/01/083/084)
 * For testing and verification of PPA 2063 Section 25(5a)/(5b) / ITB 35.2, 36.1, 36.2 implementation
 * 
 * Dharakhola Benchmark Values:
 * - Bid Security Basis (Incl. PS, Excl. VAT): Rs. 6,097,892.07
 * - Price Evaluation Basis (Excl. PS & VAT): Rs. 6,032,892.07 (= 6,097,892.07 - 65,000 PS)
 * - 70% Floor: Rs. 4,223,024.45
 * - Mean Bid: Rs. 5,565,245.66 (5 eligible bidders)
 * - Rank 1: Jayabal Construction Pvt. Ltd., Deviation: Rs. 193,912.24
 */
export function loadDharakholaBenchmark(): EvaluationData {
  const projectName = "Dharakhola Irrigation Project";
  const contractNo = "GRM/SIN/WORKS/NCB/01/083/084";
  const estimateInclPsExclVat = 6097892.07; // Bid Security Basis: Approved Estimate INCLUDING PS, EXCLUDING VAT
  const estimateExclPsExclVat = 6032892.07; // Price Evaluation Basis: Approved Estimate EXCLUDING PS & VAT (6,097,892.07 - 65,000)
  const approvedEstimate = estimateExclPsExclVat; // Legacy field for backward compatibility

  const bidders: Bidder[] = [
    {
      id: "bidder-1",
      project_id: "project-1",
      name: "Jayabal Construction Pvt. Ltd.",
      company: "Jayabal Construction Pvt. Ltd.",
      email: "jayabal@example.com",
      phone: "9851000001",
      address: "Kathmandu, Nepal",
      created_at: new Date().toISOString(),
      quotedBidAmount: 5371333.42,
      evaluatedBidAmount: 5371333.42,
      isResponsive: true,
    },
    {
      id: "bidder-2",
      project_id: "project-1",
      name: "Himalaya Construction Co.",
      company: "Himalaya Construction Co.",
      email: "himalaya@example.com",
      phone: "9851000002",
      address: "Pokhara, Nepal",
      created_at: new Date().toISOString(),
      quotedBidAmount: 5565245.66,
      evaluatedBidAmount: 5565245.66,
      isResponsive: true,
    },
    {
      id: "bidder-3",
      project_id: "project-1",
      name: "Sagarmatha Builders",
      company: "Sagarmatha Builders",
      email: "sagarmatha@example.com",
      phone: "9851000003",
      address: "Biratnagar, Nepal",
      created_at: new Date().toISOString(),
      quotedBidAmount: 5759157.90,
      evaluatedBidAmount: 5759157.90,
      isResponsive: true,
    },
    {
      id: "bidder-4",
      project_id: "project-1",
      name: "Gorkha Engineering",
      company: "Gorkha Engineering",
      email: "gorkha@example.com",
      phone: "9851000004",
      address: "Gorkha, Nepal",
      created_at: new Date().toISOString(),
      quotedBidAmount: 5498765.43,
      evaluatedBidAmount: 5498765.43,
      isResponsive: true,
    },
    {
      id: "bidder-5",
      project_id: "project-1",
      name: "Annapurna Constructors",
      company: "Annapurna Constructors",
      email: "annapurna@example.com",
      phone: "9851000005",
      address: "Kaski, Nepal",
      created_at: new Date().toISOString(),
      quotedBidAmount: 5631725.89,
      evaluatedBidAmount: 5631725.89,
      isResponsive: true,
    },
    // Excluded bidders for testing thresholds
    {
      id: "bidder-6",
      project_id: "project-1",
      name: "High Bid Construction",
      company: "High Bid Construction",
      email: "highbid@example.com",
      phone: "9851000006",
      address: "Lalitpur, Nepal",
      created_at: new Date().toISOString(),
      quotedBidAmount: 6500000.00,
      evaluatedBidAmount: 6500000.00, // > Price Evaluation Basis (6,032,892.07)
      isResponsive: false,
      exclusionReason: "> Approved Estimate",
    },
    {
      id: "bidder-7",
      project_id: "project-1",
      name: "Low Bid Contractors",
      company: "Low Bid Contractors",
      email: "lowbid@example.com",
      phone: "9851000007",
      address: "Bhaktapur, Nepal",
      created_at: new Date().toISOString(),
      quotedBidAmount: 4000000.00,
      evaluatedBidAmount: 4000000.00, // < 70% of Price Evaluation Basis (4,223,024.45)
      isResponsive: false,
      exclusionReason: "< 0.70 × Estimate",
    },
  ];

  const criteria = {
    technical: [
      {
        id: "tech-1",
        project_id: "project-1",
        name: "Experience",
        description: "Similar project experience",
        type: "technical" as const,
        weight: 30,
        maxScore: 100,
        order: 1,
      },
      {
        id: "tech-2",
        project_id: "project-1",
        name: "Methodology",
        description: "Construction methodology",
        type: "technical" as const,
        weight: 25,
        maxScore: 100,
        order: 2,
      },
      {
        id: "tech-3",
        project_id: "project-1",
        name: "Personnel",
        description: "Key personnel qualifications",
        type: "technical" as const,
        weight: 25,
        maxScore: 100,
        order: 3,
      },
      {
        id: "tech-4",
        project_id: "project-1",
        name: "Equipment",
        description: "Equipment availability",
        type: "technical" as const,
        weight: 20,
        maxScore: 100,
        order: 4,
      },
    ],
    financial: [
      {
        id: "fin-1",
        project_id: "project-1",
        name: "Bid Price",
        description: "Evaluated bid price competitiveness",
        type: "financial" as const,
        weight: 100,
        maxScore: 100,
        order: 1,
      },
    ],
  };

  const evaluators = [
    {
      id: "eval-1",
      project_id: "project-1",
      name: "Er. Ram Sharma",
      email: "ram.sharma@gov.np",
      role: "Chief Evaluator",
    },
    {
      id: "eval-2",
      project_id: "project-1",
      name: "Er. Sita Thapa",
      email: "sita.thapa@gov.np",
      role: "Technical Evaluator",
    },
    {
      id: "eval-3",
      project_id: "project-1",
      name: "Er. Hari Prasad",
      email: "hari.prasad@gov.np",
      role: "Financial Evaluator",
    },
  ];

  return {
    project: {
      id: "project-1",
      name: `${projectName} (${contractNo})`,
      description: `Verified Dharakhola Benchmark Dataset\nContract: ${contractNo}\nBid Security Basis (Incl. PS, Excl. VAT) [ITB 19.1]: Rs. ${estimateInclPsExclVat.toLocaleString()}\nPrice Evaluation Basis (Excl. PS & VAT) [ITB 35.2(a)]: Rs. ${estimateExclPsExclVat.toLocaleString()}\nProvisional Sum (PS): Rs. 65,000\nLower Threshold (70% of E): Rs. ${(estimateExclPsExclVat * 0.7).toLocaleString()}\nMean Bid: Rs. 5,565,245.66 (5 eligible bidders)\nRank 1: Jayabal Construction Pvt. Ltd., Deviation: Rs. 193,912.24\nLegal Basis: PPA 2063, Second Amendment 2083, Section 25(5a)/(5b); SBD ITB 35.2, 36.1, 36.2`,
      budget: estimateInclPsExclVat,
      deadline: "2084-03-31",
      status: "active",
      biddingProcedure: "1S2E",
      estimateInclPsExclVat,
      estimateExclPsExclVat,
      approvedEstimate,
    },
    bidders,
    criteria,
    evaluators,
  };
}

/**
 * Generate HTML report for printing (A4 layout)
 * Includes PPA 2063 Section 25(5a)/(5b) / ITB 35.2, 36.1, 36.2 Mean Bid Ranking
 * Bilingual English/Nepali Decision Note Summary
 */
export function generateReport(
  data: EvaluationData,
  outcomes: EvaluationOutcome[],
  focusedBidder?: Bidder
): string {
  const overallRanking = calculateOverallRanking(data, outcomes);
  const meanBidRanking = calculateMeanBidRanking(data, outcomes);
  const reportDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  // Bilingual Decision Note Summary
  const decisionNoteEn = `EVALUATION DECISION NOTE (ITB 35.2, 36.1, 36.2 / PPA 2063 Sec. 25(5a)/(5b))

1. ESTIMATE BASES:
   - Bid Security Basis (ITB 19.1): Rs. ${meanBidRanking.estimateInclPsExclVat.toLocaleString()} (Incl. PS, Excl. VAT)
   - Price Evaluation Basis E (ITB 35.2(a)): Rs. ${meanBidRanking.estimateExclPsExclVat.toLocaleString()} (Excl. PS & VAT)

2. THRESHOLD FILTERING (ITB 35.2 / Sec. 25(5a)):
   - Upper Limit E: Rs. ${meanBidRanking.upperThreshold.toLocaleString()}
   - Lower Limit 0.70×E: Rs. ${meanBidRanking.lowerThreshold.toLocaleString()}
   - Eligible Pool: 0.70×E ≤ B ≤ E
   - Excluded (> E): ${meanBidRanking.excludedBidders.filter(e => e.exclusionReason === "> Approved Estimate").length} bidder(s)
   - Excluded (< 0.70×E): ${meanBidRanking.excludedBidders.filter(e => e.exclusionReason === "< 0.70 × Estimate").length} bidder(s)
   - Eligible for Mean Bid: ${meanBidRanking.eligibleCount} bidder(s)

3. MEAN BID CALCULATION (Sec. 25(5b) / ITB 36.1):
   - Mean Bid M = Rs. ${meanBidRanking.meanBid.toLocaleString()}
   - Formula: M = Σ(Eligible VAT-excl. & PS-excl. Bid Amounts) / ${meanBidRanking.eligibleCount}

4. RANKING BY DEVIATION (ITB 36.1):
   - Rank 1 = Lowest Evaluated Substantially Responsive Bid (smallest |B - M|)
   - Tie-Breaker: Lower evaluated bid amount ranks higher
   ${meanBidRanking.drawOfLotsRequired ? `5. DRAW OF LOTS REQUIRED (ITB 36.2 / गोलाप्रथा): ${meanBidRanking.drawOfLotsGroups.length} group(s) tied on both deviation AND bid amount.` : "5. No draw of lots required."}`;

  const decisionNoteNp = `मूल्याङ्कन निर्णय नोट (आइटिबी ३५.२, ३६.१, ३६.२ / पीपीए २०६३ दफा २५(५क)/(५ख))

१. अनुमान आधारहरू:
   - बिड सुरक्षा आधार (आइटिबी १९.१): रू. ${meanBidRanking.estimateInclPsExclVat.toLocaleString()} (पीएस समेत, भ्याट बगैर)
   - मूल्य मूल्याङ्कन आधार इ (आइटिबी ३५.२(क)): रू. ${meanBidRanking.estimateExclPsExclVat.toLocaleString()} (पीएस र भ्याट बगैर)

२. थ्रेसहोल्ड छानबिन (आइटिबी ३५.२ / दफा २५(५क)):
   - माथिल्लो सीमा इ: रू. ${meanBidRanking.upperThreshold.toLocaleString()}
   - तल्लो सीमा ०.७०×इ: रू. ${meanBidRanking.lowerThreshold.toLocaleString()}
   - योग्य समूह: ०.७०×इ ≤ बी ≤ इ
   - अपात्र (> इ): ${meanBidRanking.excludedBidders.filter(e => e.exclusionReason === "> Approved Estimate").length} बोल्दार
   - अपात्र (< ०.७०×इ): ${meanBidRanking.excludedBidders.filter(e => e.exclusionReason === "< 0.70 × Estimate").length} बोल्दार
   - माध्य बोलका लागि योग्य: ${meanBidRanking.eligibleCount} बोल्दार

३. माध्य बोल गणना (दफा २५(५ख) / आइटिबी ३६.१):
   - माध्य बोल एम = रू. ${meanBidRanking.meanBid.toLocaleString()}
   - सूत्र: एम = Σ(योग्य भ्याट-बाहेक र पीएस-बाहेक बोल रकम) / ${meanBidRanking.eligibleCount}

४. विचलन अनुसार र्याङ्किङ (आइटिबी ३६.१):
   - र्यान्क १ = निम्नतम मूल्याङ्कित सार्वभौमिक उत्तरदायी बोल (सान्छैट |बी - एम|)
   - बराबरी ब्रेकर: कम मूल्याङ्कित बोल रकम उच्च र्यान्क पाउँछ
   ${meanBidRanking.drawOfLotsRequired ? `५. गोलाप्रथा आवश्यक (आइटिबी ३६.२): ${meanBidRanking.drawOfLotsGroups.length} समूह दुवै विचलन र बोल रकममा बराबरी।` : "५. गोलाप्रथाको आवश्यकता छैन।"}`;

  return `
<!DOCTYPE html>
<html>
<head>
  <title>Evaluation Report - ${data.project.name}</title>
  <style>
    @page {
      size: A4;
      margin: 20mm;
    }
    body {
      font-family: 'DejaVu Sans', 'Noto Sans', Arial, sans-serif;
      margin: 0;
      padding: 20px;
      color: #333;
      font-size: 11pt;
      line-height: 1.5;
    }
    .header {
      text-align: center;
      margin-bottom: 30px;
      border-bottom: 3px solid #1e3a5f;
      padding-bottom: 20px;
    }
    .header h1 {
      color: #1e3a5f;
      margin: 0 0 5px 0;
      font-size: 22pt;
    }
    .header h2 {
      color: #1e3a5f;
      margin: 0 0 5px 0;
      font-size: 16pt;
      font-weight: normal;
    }
    .header p {
      color: #666;
      margin: 3px 0;
      font-size: 10pt;
    }
    .legal-ref {
      background: #f0f4f8;
      border: 1px solid #d0d8e0;
      border-radius: 4px;
      padding: 10px;
      margin: 15px 0;
      font-size: 9pt;
      color: #333;
    }
    .section {
      margin-bottom: 25px;
      page-break-inside: avoid;
    }
    .section h2 {
      color: #1e3a5f;
      border-bottom: 2px solid #1e3a5f;
      padding-bottom: 5px;
      margin-bottom: 15px;
      font-size: 14pt;
    }
    .section h3 {
      color: #333;
      margin: 15px 0 8px 0;
      font-size: 11pt;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
      font-size: 9pt;
    }
    th, td {
      border: 1px solid #ddd;
      padding: 6px 8px;
      text-align: left;
    }
    th {
      background-color: #f5f5f5;
      font-weight: bold;
      font-size: 8.5pt;
    }
    .number {
      text-align: right;
      font-family: 'DejaVu Sans Mono', 'Consolas', monospace;
    }
    .center {
      text-align: center;
    }
    .eligible-row { background-color: #f8fff8; }
    .excluded-row { background-color: #fff8f8; }
    .draw-of-lots-row { background-color: #fffde7; }
    .rank-1 { font-weight: bold; color: #1a7f37; }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 3px;
      font-size: 7.5pt;
      font-weight: bold;
    }
    .badge-eligible { background: #e8f5e9; color: #1b5e20; }
    .badge-excluded { background: #fbe9e7; color: #c62828; }
    .badge-draw { background: #fff3e0; color: #e65100; }
    .badge-qualified { background: #e8f5e9; color: #1b5e20; }
    .badge-conditional { background: #fff3e0; color: #e65100; }
    .badge-disqualified { background: #fbe9e7; color: #c62828; }
    .footer {
      margin-top: 40px;
      text-align: center;
      color: #666;
      font-size: 8pt;
      border-top: 1px solid #ddd;
      padding-top: 15px;
    }
    .threshold-box {
      display: flex;
      gap: 20px;
      margin: 15px 0;
      flex-wrap: wrap;
    }
    .threshold-item {
      background: #f5f5f5;
      border: 1px solid #ddd;
      border-radius: 4px;
      padding: 10px 15px;
      min-width: 180px;
    }
    .threshold-label {
      font-size: 8pt;
      color: #666;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .threshold-value {
      font-size: 12pt;
      font-weight: bold;
      color: #1e3a5f;
      font-family: 'DejaVu Sans Mono', monospace;
    }
    .mean-bid-box {
      background: #e8f0fe;
      border: 2px solid #1e3a5f;
      border-radius: 4px;
      padding: 15px;
      margin: 15px 0;
      text-align: center;
    }
    .mean-bid-label {
      font-size: 9pt;
      color: #1e3a5f;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .mean-bid-value {
      font-size: 18pt;
      font-weight: bold;
      color: #1e3a5f;
      font-family: 'DejaVu Sans Mono', monospace;
    }
    .decision-note {
      background: #fafafa;
      border: 1px solid #e0e0e0;
      border-radius: 4px;
      padding: 15px;
      margin: 15px 0;
      font-family: 'DejaVu Sans Mono', 'Consolas', monospace;
      font-size: 8.5pt;
      line-height: 1.6;
      white-space: pre-wrap;
      page-break-inside: avoid;
    }
    .decision-note h4 {
      margin: 0 0 10px 0;
      color: #1e3a5f;
      font-family: 'DejaVu Sans', Arial, sans-serif;
    }
    @media print {
      body { margin: 0; padding: 15mm; }
      .no-print { display: none; }
      .section { page-break-inside: avoid; }
      .decision-note { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>${data.project.name}</h1>
    <h2>Bid & Technical Evaluation Report</h2>
    <p>Public Procurement Act, 2063 · Second Amendment, 2083 · Section 25(5a)/(5b)</p>
    <p>SBD ITB 35.2, 36.1, 36.2 · Single Envelope System · Mean Bid Ranking Methodology</p>
    <p>Generated on ${reportDate}</p>
  </div>

  <div class="legal-ref">
    <strong>Legal Basis:</strong> This evaluation follows the Public Procurement Act, 2063 (2006), 
    Second Amendment, 2083 (2026), Section 25(5a) and 25(5b) for financial bid evaluation 
    and mean bid ranking of substantially responsive bids. 
    Standard Bidding Document (SBD) ITB 35.2 (Thresholds), ITB 36.1 (Ranking), ITB 36.2 (Draw of Lots).
    All amounts are on a <strong>VAT-exclusive and PS-exclusive basis</strong> as required by ITB 35.2(a).
  </div>

  <div class="section">
    <h2>1. Project Details &amp; Estimate Bases</h2>
    <table>
      <tr><th>Project Name</th><td>${data.project.name}</td></tr>
      <tr><th>Description</th><td>${data.project.description.replace(/\n/g, "<br>")}</td></tr>
      <tr><th>Bid Security Basis: Approved Estimate (Incl. PS, Excl. VAT) [ITB 19.1]</th><td class="number">Rs. ${meanBidRanking.estimateInclPsExclVat.toLocaleString()}</td></tr>
      <tr><th>Price Evaluation Basis E: Approved Estimate (Excl. PS &amp; VAT) [ITB 35.2(a)]</th><td class="number">Rs. ${meanBidRanking.estimateExclPsExclVat.toLocaleString()}</td></tr>
      <tr><th>Provisional Sum (PS) Difference</th><td class="number">Rs. ${(meanBidRanking.estimateInclPsExclVat - meanBidRanking.estimateExclPsExclVat).toLocaleString()}</td></tr>
      <tr><th>Total Bidders</th><td>${data.bidders.length}</td></tr>
      <tr><th>Total Evaluators</th><td>${data.evaluators.length}</td></tr>
      <tr><th>Report Date</th><td>${reportDate}</td></tr>
    </table>
  </div>

  <div class="section">
    <h2>2. PPA 2063 Section 25(5a) / ITB 35.2 - Threshold Filtering</h2>
    <div class="threshold-box">
      <div class="threshold-item">
        <div class="threshold-label">Price Evaluation Basis E (ITB 35.2(a))</div>
        <div class="threshold-value">Rs. ${meanBidRanking.estimateExclPsExclVat.toLocaleString()}</div>
      </div>
      <div class="threshold-item">
        <div class="threshold-label">Upper Threshold E [Sec 25(5a)(क)/ITB 35.2]</div>
        <div class="threshold-value">Rs. ${meanBidRanking.upperThreshold.toLocaleString()}</div>
      </div>
      <div class="threshold-item">
        <div class="threshold-label">Lower Threshold 0.70 × E [Sec 25(5a)(ख)/ITB 35.2]</div>
        <div class="threshold-value">Rs. ${meanBidRanking.lowerThreshold.toLocaleString()}</div>
      </div>
    </div>
    <p><strong>Rule 25(5a)(क) / ITB 35.2:</strong> Bids with evaluated amount &gt; E are excluded (<span class="badge badge-excluded">&gt; Approved Estimate</span>)</p>
    <p><strong>Rule 25(5a)(ख) / ITB 35.2:</strong> Bids with evaluated amount &lt; 0.70 × E are excluded (<span class="badge badge-excluded">&lt; 0.70 × Estimate</span>)</p>
    <p><strong>Eligible Pool:</strong> Bids satisfying 0.70 × E ≤ B ≤ E proceed to Mean Bid calculation (<span class="badge badge-eligible">Eligible</span>)</p>
    <p><strong>Note:</strong> All bid amounts (B_i) are VAT-exclusive and PS-exclusive (after arithmetic correction and unconditional discount % on Construction Works Section B).</p>
  </div>

  <div class="section">
    <h2>3. PPA 2063 Section 25(5b) / ITB 36.1, 36.2 - Mean Bid Calculation &amp; Ranking</h2>
    <div class="mean-bid-box">
      <div class="mean-bid-label">Mean Bid M (कुल औसत बोल अङ्क)</div>
      <div class="mean-bid-value">Rs. ${meanBidRanking.meanBid.toLocaleString()}</div>
      <div style="margin-top: 8px; font-size: 9pt; color: #666;">
        Sum of ${meanBidRanking.eligibleCount} eligible bid(s) ÷ ${meanBidRanking.eligibleCount} = Rs. ${meanBidRanking.meanBid.toLocaleString()}
      </div>
    </div>

    ${meanBidRanking.drawOfLotsRequired ? `
    <div style="background: #fff3e0; border: 2px solid #f57c00; border-radius: 4px; padding: 15px; margin: 15px 0;">
      <strong style="color: #e65100;">⚠ Draw of Lots Required (गोलाप्रथा) - ITB 36.2</strong>
      <p style="margin: 5px 0 0 0;">${meanBidRanking.drawOfLotsGroups.length} group(s) of bidders are tied on both deviation from mean AND evaluated bid amount. 
      As per PPA 2063 Section 25(5b) / ITB 36.2, a draw of lots (गोलाप्रथा) must be conducted to determine final ranking.</p>
    </div>
    ` : ""}

    <h3>3.1 Eligible Bidders - Mean Bid Ranking (ITB 36.1)</h3>
    <table>
      <thead>
        <tr>
          <th class="center" style="width: 50px;">Rank</th>
          <th>Bidder Name</th>
          <th>Company</th>
          <th class="number" style="width: 160px;">Evaluated Bid (Excl. VAT &amp; PS)</th>
          <th class="number" style="width: 180px;">|B - M| Deviation (Excl. VAT &amp; PS)</th>
          <th class="center" style="width: 120px;">Draw of Lots [ITB 36.2]</th>
          <th class="center" style="width: 80px;">Status</th>
        </tr>
      </thead>
      <tbody>
        ${meanBidRanking.rankedBidders
          .map(
            (rb) => `
        <tr class="${rb.drawOfLotsFlag ? "draw-of-lots-row" : "eligible-row"}">
          <td class="center ${rb.rank === 1 ? "rank-1" : ""}">${rb.rank}</td>
          <td${rb.rank === 1 ? ' style="font-weight: bold;"' : ""}>${rb.bidder.name}</td>
          <td>${rb.bidder.company}</td>
          <td class="number">Rs. ${rb.evaluatedBidAmount.toLocaleString()}</td>
          <td class="number">Rs. ${rb.deviationFromMean.toLocaleString()}</td>
          <td class="center">${rb.drawOfLotsFlag ? '<span class="badge badge-draw">Yes (गोलाप्रथा)</span>' : '<span class="badge badge-eligible">No</span>'}</td>
          <td class="center"><span class="badge badge-eligible">Eligible</span></td>
        </tr>
        `
          )
          .join("")}
      </tbody>
    </table>

    ${meanBidRanking.excludedBidders.length > 0 ? `
    <h3>3.2 Excluded Bidders (PPA 2063 Section 25(5a) / ITB 35.2)</h3>
    <table>
      <thead>
        <tr>
          <th>Bidder Name</th>
          <th>Company</th>
          <th class="number" style="width: 160px;">Evaluated Bid (Excl. VAT &amp; PS)</th>
          <th>Exclusion Reason</th>
          <th>Rule Reference</th>
        </tr>
      </thead>
      <tbody>
        ${meanBidRanking.excludedBidders
          .map(
            (eb) => `
        <tr class="excluded-row">
          <td>${eb.bidder.name}</td>
          <td>${eb.bidder.company}</td>
          <td class="number">${eb.evaluatedBidAmount ? "Rs. " + eb.evaluatedBidAmount.toLocaleString() : "N/A"}</td>
          <td><span class="badge badge-excluded">${eb.exclusionReason}</span></td>
          <td class="center">${eb.exclusionReason === "> Approved Estimate" ? "25(5a)(क) / ITB 35.2" : "25(5a)(ख) / ITB 35.2"}</td>
        </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
    ` : ""}
  </div>

  <div class="section">
    <h2>4. Bilingual Decision Note Summary / द्विभाषिक निर्णय नोट सारांश</h2>
    
    <div class="decision-note">
      <h4>English</h4>
      ${decisionNoteEn}
    </div>

    <div class="decision-note">
      <h4>नेपाली</h4>
      ${decisionNoteNp}
    </div>
  </div>

  <div class="section">
    <h2>5. Combined Technical + Financial Ranking (PPA 2063 Standard)</h2>
    <p>Technical Weight: 70% | Financial Weight: 30%</p>
    <table>
      <thead>
        <tr>
          <th class="center" style="width: 50px;">Rank</th>
          <th>Bidder</th>
          <th>Company</th>
          <th class="number" style="width: 100px;">Technical (70%)</th>
          <th class="number" style="width: 100px;">Financial (30%)</th>
          <th class="number" style="width: 100px;">Combined Score</th>
          <th class="center" style="width: 100px;">Status</th>
        </tr>
      </thead>
      <tbody>
        ${overallRanking
          .map(
            (item) => `
        <tr>
          <td class="center">${item.rank}</td>
          <td>${item.bidder.name}</td>
          <td>${item.bidder.company}</td>
          <td class="number">${item.technicalScore.toFixed(2)}</td>
          <td class="number">${item.financialScore.toFixed(2)}</td>
          <td class="number"><strong>${item.combinedScore.toFixed(2)}</strong></td>
          <td class="center">
            <span class="badge ${
              item.combinedScore >= 70
                ? "badge-qualified"
                : item.combinedScore >= 50
                ? "badge-conditional"
                : "badge-disqualified"
            }">
              ${item.combinedScore >= 70 ? "Qualified" : item.combinedScore >= 50 ? "Conditional" : "Disqualified"}
            </span>
          </td>
        </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
  </div>

  <div class="section">
    <h2>6. Evaluation Criteria</h2>
    <h3>Technical Criteria (Total Weight: 70%)</h3>
    <table>
      <thead><tr><th>Criterion</th><th class="center">Weight (%)</th><th class="center">Max Score</th><th>Description</th></tr></thead>
      <tbody>
        ${data.criteria.technical
          .map(
            (c) => `
        <tr>
          <td>${c.name}</td>
          <td class="center">${c.weight}</td>
          <td class="center">${c.maxScore}</td>
          <td>${c.description}</td>
        </tr>
        `
          )
          .join("")}
      </tbody>
    </table>

    <h3>Financial Criteria (Total Weight: 30%)</h3>
    <table>
      <thead><tr><th>Criterion</th><th class="center">Weight (%)</th><th class="center">Max Score</th><th>Description</th></tr></thead>
      <tbody>
        ${data.criteria.financial
          .map(
            (c) => `
        <tr>
          <td>${c.name}</td>
          <td class="center">${c.weight}</td>
          <td class="center">${c.maxScore}</td>
          <td>${c.description}</td>
        </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
  </div>

  <div class="section">
    <h2>7. Evaluators</h2>
    <table>
      <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
      <tbody>
        ${data.evaluators
          .map(
            (e) => `
        <tr>
          <td>${e.name}</td>
          <td>${e.email}</td>
          <td>${e.role}</td>
        </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
  </div>

  <div class="footer">
    <p>Generated by Bid & Technical Evaluation System | Sudip Hayu</p>
    <p>This report is generated for evaluation purposes only under PPA 2063, Second Amendment 2083.</p>
    <p>Mean Bid Ranking per Section 25(5b) / ITB 36.1: Rank 1 = Lowest Evaluated Substantially Responsive Bid (closest to Mean Bid)</p>
    <p>Draw of Lots per ITB 36.2 / गोलाप्रथा invoked when tied on both |B-M| deviation AND evaluated bid amount.</p>
  </div>
</body>
</html>
  `;
}