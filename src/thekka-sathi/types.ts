export interface Fin1Year {
  fy: string; totalAssets: string; totalLiabilities: string;
  currentAssets: string; currentLiabilities: string;
  totalRevenues: string; profitBeforeTax: string; profitAfterTax: string;
}
export interface Fin2Year { fy: string; turnover: string; factor: string; }
export interface Fin3Data {
  liquidAssets: string; unencumberedRealAssets: string; lineOfCredit: string;
}
export interface Fin5Row {
  contractName: string; contractor: string; employerContact: string;
  sharePct: string; contractAmountM: string; contractDate: string;
  durationMonths: string; outstandingM: string; remainingMonths: string;
}
export interface ExpRow {
  contractName: string; employer: string; completionDate: string;
  totalAmountExclVat: string; participationPct: string; escalationFactor: string;
  keyActivity: string; requiredRate: string; achievedRate: string;
  status: string;
}
export interface RunningRow {
  officeName: string; contractId: string; sourceFund: string;
  loaDate: string; status: string; takingOverDate: string; rule117Approved: boolean;
}
export interface LitRow { caseRef: string; description: string; claimAmount: string; status: string; }
export interface PartnerEqc {
  id: string; name: string; share: string;
  fin1: Fin1Year[]; fin2: Fin2Year[]; fin3: Fin3Data;
  fin5: Fin5Row[]; exp: ExpRow[]; running: RunningRow[]; lit: LitRow[];
  aOverride: string;
}
export interface LotRow { id: string; name: string; estimateV: string; durationT: string; quoted: string; }
export interface EqcSettings {
  eachPartnerPct: string; onePartnerPct: string; complexWork: boolean;
  bestK: string; requiredAact: string; durationT: string;
  requiredCashFlow: string; litThresholdPct: string;
  bidCapacityRequiredPct: string; bidCapacityFormula: string;
  invitationDate: string; multiLot: boolean; lots: LotRow[];
  /** Print/Excel bundle toggle mirrored here so it persists inside the
   *  contractor_tenders.settings JSON (no dedicated column needed).
   *  True = include full Section III EQC forms (LIT-1, FIN-1..5, EXP-1/2). */
  includeFullEqc?: boolean;
  /** QR प्रमाणीकरण toggle mirrored here (default true). True = print the
   *  QR verification footer on every Section IV form. */
  showVerifyQr?: boolean;
}
export interface PriceAdjData {
  nonAdjustable: string; labor: string; materials: string; equipment: string;
  laborDesc: string; materialsDesc: string; equipmentDesc: string;
}
export interface PerDetail {
  dob: string; citizenshipNo: string; fatherName: string; address: string;
  education: string; employmentHistory: string; training: string; languages: string;
}
export interface EquDetail { ownership: string; makeModel: string; year: string; location: string; condition: string; }

export const CUTOFF_DATE = "2022-03-17"; // 2078-12-03 BS

export function blankFin1(): Fin1Year[] {
  return Array.from({ length: 5 }, (_, i) => ({
    fy: `FY ${2080 - i}/${String(81 - i).padStart(2, "0")}`,
    totalAssets: "", totalLiabilities: "", currentAssets: "", currentLiabilities: "",
    totalRevenues: "", profitBeforeTax: "", profitAfterTax: "",
  }));
}
export function blankFin2(): Fin2Year[] {
  return Array.from({ length: 10 }, (_, i) => ({
    fy: `FY ${2082 - i}/${String(83 - i).padStart(2, "0")}`,
    turnover: "", factor: "1.0",
  }));
}
export function blankPartner(id: string, name = ""): PartnerEqc {
  return {
    id, name, share: "", fin1: blankFin1(), fin2: blankFin2(),
    fin3: { liquidAssets: "", unencumberedRealAssets: "", lineOfCredit: "" },
    fin5: [], exp: [], running: [], lit: [], aOverride: "",
  };
}
export const DEFAULT_EQC_SETTINGS: EqcSettings = {
  eachPartnerPct: "25", onePartnerPct: "40", complexWork: false,
  bestK: "3", requiredAact: "", durationT: "1",
  requiredCashFlow: "", litThresholdPct: "50",
  bidCapacityRequiredPct: "100", bidCapacityFormula: "5A-B",
  invitationDate: "", multiLot: false, includeFullEqc: false, showVerifyQr: true,
  lots: [
    { id: "lot1", name: "Lot 1", estimateV: "", durationT: "1", quoted: "" },
    { id: "lot2", name: "Lot 2", estimateV: "", durationT: "1", quoted: "" },
  ],
};
export const DEFAULT_PRICE_ADJ: PriceAdjData = {
  nonAdjustable: "0.15", labor: "", materials: "", equipment: "",
  laborDesc: "", materialsDesc: "", equipmentDesc: "",
};
export function parseMoney(s: string): number {
  return parseFloat((s || "").replace(/,/g, "")) || 0;
}
export function fmt(n: number): string {
  return n.toLocaleString("en-NP", { maximumFractionDigits: 2 });
}
export function fmt0(n: number): string {
  return Math.round(n).toLocaleString("en-NP");
}
export function stripSoftHyphens(s: string): string {
  return (s || "").replace(/\u00AD/g, "");
}
export function amountInWords(amount: string): string {
  const n = parseFloat((amount || "").replace(/,/g, ""));
  if (isNaN(n)) return "शून्य रुपैयाँ मात्र";
  let whole = Math.floor(n);
  let paisa = Math.round((n - whole) * 100);
  if (paisa === 100) { whole += 1; paisa = 0; }
  const nepaliDigits = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];
  const toNepali = (num: number): string => num.toString().split("").map((d) => nepaliDigits[parseInt(d)]).join("");
  const units = ["", "हजार", "लाख", "करोड", "अर्ब", "खर्ब", "नील", "पद्म", "शंख"];
  let result = ""; let remaining = whole; let unitIndex = 0;
  while (remaining > 0) {
    if (unitIndex === 0) {
      const group = remaining % 1000;
      if (group > 0) result = toNepali(group) + (units[unitIndex] || "") + (result ? " " : "") + result;
      remaining = Math.floor(remaining / 1000);
    } else {
      const group = remaining % 100;
      if (group > 0) result = toNepali(group) + " " + units[unitIndex] + (result ? " " : "") + result;
      remaining = Math.floor(remaining / 100);
    }
    unitIndex++; if (unitIndex >= units.length) break;
  }
  if (!result) result = "शून्य";
  result += " रुपैयाँ";
  if (paisa > 0) result += " र " + toNepali(paisa) + " पैसा";
  result += " मात्र";
  return stripSoftHyphens(result);
}
