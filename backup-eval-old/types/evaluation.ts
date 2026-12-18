export type BiddingProcedure = "1S1E" | "1S2E";

export interface Project {
  id: string;
  name: string;
  description: string;
  budget: number;
  deadline: string;
  status: "draft" | "active" | "completed" | "archived";
  // Bidding Procedure Mode: 1S1E (Single-Stage Single-Envelope) | 1S2E (Single-Stage Two-Envelope)
  biddingProcedure: BiddingProcedure;
  // Bid Security Basis (BDS ITB 19.1): Approved cost estimate excluding VAT & contingency, INCLUDING Provisional Sum (PS)
  // Used for Bid Security calculation (e.g., 2%-3% of this amount)
  estimateInclPsExclVat: number;
  // Price Evaluation Basis (BDS ITB 35.2(a)): Approved cost estimate EXCLUDING BOTH VAT and Provisional Sum (PS)
  // Used as "E" for threshold filtering (ITB 35.2, PPA 2063 Sec 25(5a)) and Mean Bid comparison (ITB 36.1, 36.2)
  estimateExclPsExclVat: number;
  // Legacy field for backward compatibility - maps to estimateExclPsExclVat
  approvedEstimate: number;
}

// ============================================================================
// 1S1E Bid Examination Types
// ============================================================================

/** Legal Examination Check Points (6 parameters auto-checked + 6 checklist items) */
export interface LegalExaminationChecks {
  // Auto-checked parameters (PPA 2063 Sec 25(5a) / ITB 35.2)
  bidSecurityValid: boolean;           // Bid security amount & validity per ITB 19.1
  bidSecurityAmountCorrect: boolean;   // Correct % of Estimate (Incl. PS, Excl. VAT)
  priceEvaluationBasisSet: boolean;    // E = estimateExclPsExclVat defined per ITB 35.2(a)
  bidWithinUpperThreshold: boolean;    // B <= E per Sec 25(5a)(क) / ITB 35.2
  bidAboveLowerThreshold: boolean;     // B >= 0.70*E per Sec 25(5a)(ख) / ITB 35.2
  arithmeticCorrectionDone: boolean;   // Arithmetic corrections applied per ITB 33.1

  // Manual checklist items (PPA 2063 / SBD)
  bidFormSigned: boolean;              // Bid form signed by authorized signatory
  powerOfAttorneyValid: boolean;       // Power of Attorney notarized & valid
  jointVentureAgreement: boolean;      // JV agreement if applicable (ITB 4.4)
  noConflictOfInterest: boolean;       // No conflict per ITB 4.3
  eligibleNationality: boolean;        // Eligible nationality per ITB 4.2
  taxClearanceValid: boolean;          // Tax clearance certificate valid
}

/** Completeness Examination Check Points (17 items for Legal-Pass bidders only) */
export interface CompletenessExaminationChecks {
  // General
  allFormsSubmitted: boolean;          // All required forms submitted
  allPagesSigned: boolean;             // All pages signed/initialed
  pageNumbersSequential: boolean;      // Page numbering sequential

  // Technical
  technicalProposalComplete: boolean;  // Technical proposal complete
  personnelScheduleComplete: boolean;  // Personnel schedule (Form PER-1, PER-2)
  equipmentScheduleComplete: boolean;  // Equipment schedule (Form EQU)
  methodologySubmitted: boolean;       // Construction methodology submitted
  workProgramSubmitted: boolean;       // Work program / schedule submitted

  // Financial
  billOfQuantitiesComplete: boolean;   // BOQ complete with all items priced
  bidPriceScheduleComplete: boolean;   // Bid price schedule complete
  unconditionalDiscountDeclared: boolean; // Unconditional discount declared (if any)
  arithmeticCorrectionsVerified: boolean; // Arithmetic corrections verified
  evaluatedAmountCalculated: boolean;  // Evaluated amount calculated

  // Documents
  bidSecurityOriginalSubmitted: boolean; // Original bid security submitted
  certificatesAttached: boolean;       // All certificates attached
  noMaterialDeviations: boolean;       // No material deviations/reservations
}

/** Combined examination result per bidder */
export interface BidExaminationResult {
  bidderId: string;
  legal: {
    passed: boolean;
    checks: LegalExaminationChecks;
    autoPassedCount: number;    // Out of 6 auto-checks
    manualPassedCount: number;  // Out of 6 manual checks
  };
  completeness: {
    passed: boolean;
    checks: CompletenessExaminationChecks;
    passedCount: number;        // Out of 17 checks
  };
  overallStatus: "Legal Fail" | "Completeness Pending" | "Completeness Fail" | "Pass";
}

export interface Bidder {
  id: string;
  project_id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  created_at: string;
  // PPA 2063 financial bid fields (all VAT-exclusive and PS-exclusive amounts)
  quotedBidAmount?: number;           // Original quoted bid amount (VAT-exclusive, PS-exclusive)
  evaluatedBidAmount?: number;        // Evaluated/corrected bid amount (VAT-exclusive, PS-exclusive, after arithmetic correction & discount)
  isResponsive?: boolean;             // Whether bid is substantially responsive
  exclusionReason?: string;           // Reason if excluded: "> Approved Estimate" | "< 70% of Estimate" | "Non-responsive"
}

export interface EvaluationCriterion {
  id: string;
  project_id: string;
  name: string;
  description: string;
  type: "technical" | "financial";
  weight: number;
  maxScore: number;
  order: number;
}

export interface Evaluator {
  id: string;
  project_id: string;
  name: string;
  email: string;
  role: string;
}

export interface EvaluationData {
  project: Project;
  bidders: Bidder[];
  criteria: {
    technical: EvaluationCriterion[];
    financial: EvaluationCriterion[];
  };
  evaluators: Evaluator[];
}

export interface EvaluationOutcome {
  b: Bidder;
  technical: "Pending" | "In Progress" | "Complete";
  financial: "Pending" | "In Progress" | "Complete";
  overall: "Pending" | "In Progress" | "Complete" | "Rejected" | "Approved" | "Conditional";
  scores: Record<string, number>;
}

export type EvaluationStep = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface RankedBidder {
  bidder: Bidder;
  technicalScore: number;
  financialScore: number;
  combinedScore: number;
  rank: number;
}

// PPA 2063 Section 25(5b) / ITB 36.1, 36.2 - Mean Bid Ranking types (all VAT-exclusive and PS-exclusive amounts)
export interface MeanBidRanking {
  // Bid Security Basis: Approved Estimate INCLUDING PS, EXCLUDING VAT (BDS ITB 19.1)
  estimateInclPsExclVat: number;
  // Price Evaluation Basis: Approved Estimate EXCLUDING PS & VAT (BDS ITB 35.2(a)) - this is "E" for thresholds
  estimateExclPsExclVat: number;
  // VAT-exclusive & PS-exclusive Lower Threshold (0.70 * E) per Sec 25(5a)(ख) / ITB 35.2
  lowerThreshold: number;
  // VAT-exclusive & PS-exclusive Upper Threshold (E) per Sec 25(5a)(क) / ITB 35.2
  upperThreshold: number;
  // VAT-exclusive & PS-exclusive Mean Bid (M) = Sum of eligible bids / Count of eligible bids
  meanBid: number;
  // Number of eligible bids (0.70*E <= B <= E)
  eligibleCount: number;
  // Eligible bidders ranked by |B - M| ascending (Rank 1 = closest to Mean = Lowest Evaluated Substantially Responsive Bid)
  rankedBidders: RankedEligibleBidder[];
  // Excluded bidders per Sec 25(5a) / ITB 35.2 with reasons
  excludedBidders: ExcludedBidder[];
  // True if any tie on both deviation AND bid amount (within 0.01 tolerance) - ITB 36.2
  drawOfLotsRequired: boolean;
  // Groups requiring draw of lots (गोलाप्रथा)
  drawOfLotsGroups: DrawOfLotsGroup[];
}

export interface RankedEligibleBidder {
  bidder: Bidder;
  // VAT-exclusive & PS-exclusive evaluated bid amount (B_i)
  evaluatedBidAmount: number;
  // Absolute deviation from Mean Bid: |B_i - M| (VAT-exclusive & PS-exclusive)
  deviationFromMean: number;
  // Rank (1 = smallest deviation = Lowest Evaluated Substantially Responsive Bid)
  rank: number;
  // True if this bidder is in a draw-of-lots group (tied on both deviation AND bid amount)
  drawOfLotsFlag: boolean;
}

export interface ExcludedBidder {
  bidder: Bidder;
  // VAT-exclusive & PS-exclusive evaluated bid amount (null if not available)
  evaluatedBidAmount: number | null;
  // Exclusion reason per Sec 25(5a) / ITB 35.2: "> Approved Estimate" | "< 70% of Estimate" | "Non-responsive"
  exclusionReason: string;
}

export interface DrawOfLotsGroup {
  // Rank where tie occurs
  rank: number;
  // Common deviation value (VAT-exclusive & PS-exclusive)
  deviation: number;
  // Common bid amount (VAT-exclusive & PS-exclusive)
  bidAmount: number;
  // Bidders tied at this rank
  bidders: Bidder[];
}

export interface FinancialEvaluationResult {
  bidderId: string;
  criterionScores: Record<string, number>;
  totalScore: number;
  // VAT-exclusive & PS-exclusive evaluated bid amount
  evaluatedBidAmount: number;
  arithmeticCorrections?: ArithmeticCorrection[];
}

export interface ArithmeticCorrection {
  item: string;
  quotedRate: number;
  quotedQuantity: number;
  quotedAmount: number;
  correctedRate: number;
  correctedQuantity: number;
  correctedAmount: number;
  difference: number;
}