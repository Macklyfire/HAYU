import * as XLSX from "xlsx";
import { parseMoney, fmt } from "./types";
import { calcCombined, fin5EffectiveB } from "./calc";
import type { PartnerEqc, EqcSettings, PriceAdjData } from "./types";

// Force module detection for Vite
export {};

interface ExcelCtx {
  firmEn: string; firmNp: string; address: string; proprietor: string; designation: string;
  panVat: string; regNo: string; employer: string; contractId: string; projectName: string;
  estimate: number; quoted: number; bidValidity: number; bidSecurityValidity: number;
  bidSecurityAmount: number; bidSecurityRate: number; performanceSecurity: number;
  belowPct: number; tierLabel: string; isJV: boolean;
  /** Same bundle toggle as print: full EQC detail sheets only when true. */
  includeFullEqc?: boolean;
  /** Experience Required toggle — when false (default for Tier B NCB 1S1E),
   *  EXP-1, EXP-2(a), EXP-2(b) are omitted from the export. */
  experienceRequired?: boolean;
  partners: PartnerEqc[]; settings: EqcSettings;
  boqRows: { no: string; desc: string; unit: string; qty: string; rate: string }[];
  boqAdjustPct: string; priceAdj: PriceAdjData;
  egpScore: number; egpReady: number; egpTotal: number; egpRisk: boolean;
}

type Cell = string | number | { t: string; f: string };

export function exportThekkaExcel(ctx: ExcelCtx): void {
  const wb = XLSX.utils.book_new();
  const includeFullEqc = ctx.includeFullEqc ?? ctx.settings.includeFullEqc ?? false;
  const experienceRequired = ctx.experienceRequired ?? false;
  const combined = calcCombined(ctx.partners, ctx.settings, ctx.estimate, ctx.quoted);
  const eachPct = (parseMoney(ctx.settings.eachPartnerPct) || 25) / 100;
  const onePct = (parseMoney(ctx.settings.onePartnerPct) || 40) / 100;
  const bestK = Math.min(10, Math.max(1, parseInt(ctx.settings.bestK, 10) || 3));
  const num = (v: string) => parseMoney(v) || 0;

  /* ── Sheet 1: EQC_Gap_Summary ── */
  const s1: Cell[][] = [
    ["Thekka Sathi — PPMO Section III EQC Gap Summary (पुग / अपुग)", "", "", "", "", ""],
    ["Firm (EN)", ctx.firmEn, "", "", "", ""],
    ["Firm (NP)", ctx.firmNp, "", "", "", ""],
    ["Address", ctx.address, "", "", "", ""],
    ["Proprietor / Signatory", ctx.proprietor, "", "", "", ""],
    ["Designation", ctx.designation, "", "", "", ""],
    ["PAN / VAT No.", ctx.panVat, "", "", "", ""],
    ["Registration No.", ctx.regNo, "", "", "", ""],
    ["Employer", ctx.employer, "", "", "", ""],
    ["Contract Identification No.", ctx.contractId, "", "", "", ""],
    ["Name of Contract / Project", ctx.projectName, "", "", "", ""],
    ["Procurement Tier", ctx.tierLabel, "", "", "", ""],
    ["Print Bundle", includeFullEqc ? "Full EQC Forms (LIT-1, FIN-1..5, EXP-1/2 included)" : "Core Forms Only (full EQC detail sheets excluded)", "", "", "", ""],
    ["Bidding Mode", ctx.isJV ? "Joint Venture (up to 3 partners)" : "Single Entity", "", "", "", ""],
    ["Estimated Cost V (NRs.)", ctx.estimate, "", "", "", ""],
    ["Quoted Bid Amount (NRs.)", ctx.quoted, "", "", "", ""],
    ["Bid Validity (days)", ctx.bidValidity, "", "", "", ""],
    ["Bid Security Validity (days)", ctx.bidSecurityValidity, "", "", "", ""],
    ["Min Bid Security Validity = Bid Validity + 30", "", { t: "n", f: "B17+30" }, "", '=IF(B18>=C19,"PASS","FAIL")', ""],
    ["Below % vs Estimate (ITB 32.2/35.2)", "", { t: "n", f: "IF(B15=0,0,(B15-B16)/B15*100)" }, 30, '=IF(C20>30,"DISQUALIFIED — >30% below","OK")', ""],
    ["Performance Security (NRs.)", "", { t: "n", f: "IF(C20<=15,0.05*B16,0.05*B16+0.5*((0.85*B15)-B16))" }, "", "", ""],
    ["Bid Security Calc (NRs.)", "", { t: "n", f: "B16*" + ctx.bidSecurityRate + "/100" }, "", "", ""],
    ["", "", "", "", "", ""],
    ["Criterion (Section III)", "Required (NRs.)", "Bidder Calculated (NRs.)", "Surplus पुग / Shortfall अपुग (NRs.)", "Status", "Rule"],
  ];
  const gapRows: [string, number, number, string][] = [
    ["2.3.2 AACT — Combined (100%)", combined.requiredAact, combined.combinedAact, "FIN-2"],
    ["2.3.2 AACT — Each Partner (" + Math.round(eachPct * 100) + "%)", combined.requiredAact * eachPct, combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0, "FIN-2"],
    ["2.3.2 AACT — One Partner (" + Math.round(onePct * 100) + "%)", combined.requiredAact * onePct, combined.maxAact, "FIN-2"],
    ["2.3.3 Cash Flow — Combined (100%)", combined.requiredCashFlow, combined.combinedFin3, "FIN-3"],
    ["2.3.3 Cash Flow — Each Partner (" + Math.round(eachPct * 100) + "%)", combined.requiredCashFlow * eachPct, combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.fin3Total)) : 0, "FIN-3"],
    ["2.3.3 Cash Flow — One Partner (" + Math.round(onePct * 100) + "%)", combined.requiredCashFlow * onePct, combined.maxFin3, "FIN-3"],
    ["2.3.4 Bid Capacity — Combined (100%)", combined.requiredBidCapacity, combined.combinedBidCapacity, "FIN-4/FIN-5"],
    ["2.3.4 Bid Capacity — Each Partner (" + Math.round(eachPct * 100) + "%)", combined.requiredBidCapacity * eachPct, combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.bidCapacity)) : 0, "FIN-4/FIN-5"],
    ["2.3.4 Bid Capacity — One Partner (" + Math.round(onePct * 100) + "%)", combined.requiredBidCapacity * onePct, combined.maxBidCapacity, "FIN-4/FIN-5"],
    ["2.4.2(a) Specific Experience — One Partner (" + combined.expOnePct * 100 + "%)", combined.expOneRequired, combined.maxExpEscalated, "EXP-2(a)"],
    ["2.4.2(a) Specific Experience — Each Partner 10% (Complex)", combined.expEachRequired, combined.minExpEachEscalated, "EXP-2(a)"],
    ["Bank Guarantee Amount (verification)", (ctx.quoted * ctx.bidSecurityRate) / 100, ctx.bidSecurityAmount, "Form 5 — actual BG vs required bid security (quoted x rate%)"],
  ];
  let r = 25;
  gapRows.forEach(([label, req, act, rule]) => {
    s1.push([label, req, act, { t: "n", f: "C" + r + "-B" + r }, '=IF(C' + r + '>=B' + r + ',"PASS","SHORTFALL")', rule]);
    r++;
  });
  s1.push(["", "", "", "", "", ""]);
  s1.push(["2.1.6 Running Contracts (ELI-3) — PASS if < 5 active GoN contracts", "", "", "", "", ""]);
  combined.perPartner.forEach((c, i) => {
    s1.push([`Partner ${i + 1}: ${c.partner.name || "(unnamed)"} — Active GoN Running`, c.activeRunning, "", "", c.runningPass ? "PASS (<5)" : "DISQUALIFIED (>=5)", "ELI-3"]);
  });
  s1.push(["2.3.1 Net Worth Latest Year > 0 (FIN-1)", "", "", "", "", ""]);
  combined.perPartner.forEach((c, i) => {
    const rr = s1.length + 1;
    s1.push([`Partner ${i + 1}: ${c.partner.name || "(unnamed)"} — Net Worth`, c.netWorthLatest, 0, { t: "n", f: "B" + rr }, '=IF(B' + rr + '>0,"PASS (>0)","FAIL (<=0)")', "FIN-1"]);
  });
  s1.push(["2.2.1 Pending Litigation % of Net Worth (LIT-1)", "", "", "", "", ""]);
  combined.perPartner.forEach((c, i) => {
    s1.push([`Partner ${i + 1}: ${c.partner.name || "(unnamed)"} — Pending %`, c.litPct, parseMoney(ctx.settings.litThresholdPct) || 50, "", c.litPass ? "PASS" : "FAIL", "LIT-1"]);
  });
  if (ctx.settings.multiLot) {
    s1.push(["", "", "", "", "", ""]);
    s1.push(["Multiple Contracts Aggregator (Section III 1.2)", "", "", "", "", ""]);
    const mlRows: [string, number, number][] = [
      ["Aggregated AACT Required (1.5 x SUM(Ni x Vi) / T)", combined.multiLotAactRequired, combined.combinedAact],
      ["Aggregated EXP 2.4.2(a) Required (N1xV1+N2xV2 rule)", combined.multiLotExpRequired, combined.maxExpEscalated],
      ["Aggregated Cash Flow Required", combined.multiLotCashRequired, combined.combinedFin3],
      ["Aggregated Bid Capacity Required", combined.multiLotBidCapRequired, combined.combinedBidCapacity],
    ];
    mlRows.forEach(([label, req, act]) => {
      const rr = s1.length + 1;
      s1.push([label, req, act, { t: "n", f: "C" + rr + "-B" + rr }, '=IF(C' + rr + '>=B' + rr + ',"PASS","SHORTFALL")', "1.2"]);
    });
  }
  s1.push(["", "", "", "", "", ""]);
  s1.push(["e-GP Readiness Score", ctx.egpScore + "% (" + ctx.egpReady + "/" + ctx.egpTotal + ")", "", "", ctx.egpRisk ? "NON-RESPONSIVE RISK" : "READY", ""]);
  const ws1 = XLSX.utils.aoa_to_sheet(s1);
  ws1["!cols"] = [{ wch: 52 }, { wch: 20 }, { wch: 22 }, { wch: 26 }, { wch: 18 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws1, "EQC_Gap_Summary");

  /* ── Sheet 2: FIN1_FIN2_10Yr (full EQC only) ── */
  if (includeFullEqc) {
  const s2: Cell[][] = [
    ["FIN-1 & FIN-2 — Historical Financial Performance & 10-Year Turnover (per partner)", "", "", "", "", "", "", ""],
    ["Best K years (FIN-2)", bestK, "", "", "", "", "", ""],
    ["Required AACT (NRs.)", combined.requiredAact, "", "", "", "", "", ""],
    ["", "", "", "", "", "", "", ""],
  ];
  ctx.partners.forEach((p, pi) => {
    const calc = combined.perPartner[pi];
    s2.push([`Partner ${pi + 1}: ${p.name || "(unnamed)"} — FIN-1 Balance Sheet & Income Statement`, "", "", "", "", "", "", ""]);
    s2.push(["Fiscal Year", "Total Assets", "Total Liabilities", "Net Worth = Assets - Liabilities", "Current Assets", "Current Liabilities", "Total Revenues", "Profit After Tax"]);
    const startRow = s2.length + 1;
    p.fin1.forEach((y) => {
      const rr = s2.length + 1;
      s2.push([y.fy, num(y.totalAssets), num(y.totalLiabilities), { t: "n", f: "B" + rr + "-C" + rr }, num(y.currentAssets), num(y.currentLiabilities), num(y.totalRevenues), num(y.profitAfterTax)]);
    });
    s2.push(["Latest Year Net Worth (row " + startRow + ")", "", "", { t: "n", f: "D" + startRow }, "", "", "", '=IF(D' + startRow + '>0,"PASS (>0)","FAIL")']);
    s2.push(["", "", "", "", "", "", "", ""]);
    s2.push([`Partner ${pi + 1} — FIN-2 10-Year Turnover (VAT-exclusive x NRB WPI Factor)`, "", "", "", "", "", "", ""]);
    s2.push(["Fiscal Year", "Raw Turnover (NRs.)", "Escalated = Raw x Factor", "NRB WPI Factor", "", "", "", ""]);
    const fin2Start = s2.length + 1;
    p.fin2.forEach((y) => {
      const rr = s2.length + 1;
      s2.push([y.fy, num(y.turnover), { t: "n", f: "B" + rr + "*D" + rr }, parseFloat(y.factor) || 1, "", "", "", ""]);
    });
    const fin2End = s2.length;
    const largeParts: string[] = [];
    for (let k = 1; k <= bestK; k++) largeParts.push("IFERROR(LARGE(C" + fin2Start + ":C" + fin2End + "," + k + "),0)");
    s2.push(["AACT = AVERAGE of top " + bestK + " escalated years", "", { t: "n", f: "AVERAGE(" + largeParts.join(",") + ")" }, "", "", "", "", ""]);
    s2.push(["Partner AACT (NRs.)", calc.aact, "", "", "", "", "", ""]);
    s2.push(["", "", "", "", "", "", "", ""]);
  });
  s2.push(["Combined AACT (100%)", combined.combinedAact, "", "", "", "", "", ""]);
  s2.push(["Required AACT", combined.requiredAact, "", "", "", "", "", ""]);
  const ws2 = XLSX.utils.aoa_to_sheet(s2);
  ws2["!cols"] = [{ wch: 34 }, { wch: 18 }, { wch: 20 }, { wch: 24 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, ws2, "FIN1_FIN2_10Yr");
  
    /* ── Sheet 3: FIN3_FIN4_FIN5_B (full EQC only) ── */
    const s3: Cell[][] = [
    ["FIN-3 Financial Resources, FIN-4 Bid Capacity & FIN-5 Outstanding Works (B)", "", "", "", "", "", "", "", "", ""],
    ["Bid Capacity Formula", ctx.settings.bidCapacityFormula === "AN15-B" ? "(A x N x 1.5) - B" : "(5 x A) - B", "", "", "", "", "", "", "", ""],
    ["Required Bid Capacity (NRs.)", combined.requiredBidCapacity, "", "", "", "", "", "", "", ""],
    ["Required Cash Flow (NRs.)", combined.requiredCashFlow, "", "", "", "", "", "", "", ""],
    ["", "", "", "", "", "", "", "", "", ""],
  ];
  ctx.partners.forEach((p, pi) => {
    const calc = combined.perPartner[pi];
    s3.push([`Partner ${pi + 1}: ${p.name || "(unnamed)"} — FIN-3`, "", "", "", "", "", "", "", "", ""]);
    s3.push(["Liquid Assets", num(p.fin3.liquidAssets), "", "", "", "", "", "", "", ""]);
    s3.push(["Unencumbered Real Assets", num(p.fin3.unencumberedRealAssets), "", "", "", "", "", "", "", ""]);
    s3.push(["Line of Credit (excl. advance payments)", num(p.fin3.lineOfCredit), "", "", "", "", "", "", "", ""]);
    const fin3Row = s3.length + 1;
    s3.push(["FIN-3 Total", "", { t: "n", f: "SUM(B" + (fin3Row - 3) + ":B" + (fin3Row - 1) + ")" }, "", "", "", "", "", "", ""]);
    s3.push(["", "", "", "", "", "", "", "", "", ""]);
    s3.push([`Partner ${pi + 1} — FIN-5 Outstanding Works (effective f = MAX(f,12); B = SUM((a x e / f) x 12))`, "", "", "", "", "", "", "", "", ""]);
    s3.push(["Contract Name", "Contractor", "Employer Contact", "Share % (a)", "Contract Amount M (b)", "Contract Date (c)", "Duration Months (d)", "Outstanding M (e)", "Remaining Months (f)", "Effective f", "B Contribution (NRs.)", "B Contribution (cached)"]);
    const fin5Start = s3.length + 1;
    p.fin5.forEach((row) => {
      const rr = s3.length + 1;
      const effB = fin5EffectiveB(row, ctx.settings.invitationDate);
      const inv = ctx.settings.invitationDate;
      const effFFormula = inv
        ? "IF(OR(I" + rr + "<12,F" + rr + "=\"\",G" + rr + "<=0,IFERROR(DATEVALUE(\"" + inv + "\")>DATEVALUE(F" + rr + ")+G" + rr + "*30.44,FALSE)),12,I" + rr + ")"
        : "IF(I" + rr + "<12,12,I" + rr + ")";
      s3.push([row.contractName, row.contractor, row.employerContact, num(row.sharePct), num(row.contractAmountM), row.contractDate, num(row.durationMonths), num(row.outstandingM), num(row.remainingMonths), { t: "n", f: effFFormula }, { t: "n", f: "(D" + rr + "/100)*(H" + rr + "/J" + rr + ")*12*1000000" }, effB]);
    });
    const fin5End = s3.length;
    s3.push(["B = SUM of contributions (NRs.)", "", "", "", "", "", "", "", "", "", fin5End >= fin5Start ? { t: "n", f: "SUM(K" + fin5Start + ":K" + fin5End + ")" } : 0]);
    s3.push(["A (Max Annual Turnover / AACT)", calc.aValue, "", "", "", "", "", "", "", ""]);
    s3.push(["Bid Capacity (NRs.)", calc.bidCapacity, "", "", "", "", "", "", "", ""]);
    s3.push(["", "", "", "", "", "", "", "", "", ""]);
  });
  s3.push(["Combined Bid Capacity (100%)", combined.combinedBidCapacity, "", "", "", "", "", "", "", ""]);
  s3.push(["Combined B (NRs.)", combined.combinedB, "", "", "", "", "", "", "", ""]);
  const ws3 = XLSX.utils.aoa_to_sheet(s3);
  ws3["!cols"] = [{ wch: 30 }, { wch: 18 }, { wch: 18 }, { wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 22 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, ws3, "FIN3_FIN4_FIN5_B");
    } // end includeFullEqc — Sheets 2 & 3 only when full EQC bundle enabled
  
    /* ── Sheet 4: EXP_Running_LIT (full EQC + Experience Required) ── */
  if (includeFullEqc && experienceRequired) {
  const s4: Cell[][] = [
    ["EXP-1/EXP-2 Experience, ELI-3 Running Contracts & LIT-1 Litigation (per partner)", "", "", "", "", "", "", ""],
    ["", "", "", "", "", "", "", ""],
  ];
  ctx.partners.forEach((p, pi) => {
    const calc = combined.perPartner[pi];
    s4.push([`Partner ${pi + 1}: ${p.name || "(unnamed)"} — EXP-2(a) Specific Experience`, "", "", "", "", "", "", ""]);
    s4.push(["Contract Name", "Employer", "Completion Date", "Total Amount excl. VAT", "Participation %", "NRB Factor", "Escalated Effective Value", "Key Activity Rate Check"]);
    p.exp.forEach((e) => {
      const amt = num(e.totalAmountExclVat);
      const part = num(e.participationPct) / 100 || 1;
      const esc = parseFloat(e.escalationFactor) || 1;
      const rr = s4.length + 1;
      s4.push([e.contractName, e.employer, e.completionDate, amt, num(e.participationPct), esc, { t: "n", f: "D" + rr + "*IF(E" + rr + "=0,1,E" + rr + "/100)*F" + rr }, `${e.keyActivity}: ${e.achievedRate} vs req ${e.requiredRate} (${parseMoney(e.achievedRate) >= 0.8 * parseMoney(e.requiredRate) ? "PASS >=80%" : "FAIL <80%"})`]);
    });
    s4.push(["Best Single Contract (escalated, participation-adjusted)", calc.expBestEscalated, "", "", "", "", "", ""]);
    s4.push(["Required One Partner (" + combined.expOnePct * 100 + "%)", combined.expOneRequired, "", "", "", "", "", ""]);
    s4.push(["", "", "", "", "", "", "", ""]);
    s4.push([`Partner ${pi + 1} — ELI-3 Running Contracts (exclude pre-2078-12-03, Rule 117 approved, DP-funded)`, "", "", "", "", "", "", ""]);
    s4.push(["Office Name", "Contract ID", "Source of Fund", "LoA Date", "Status", "Taking-Over Date", "Rule 117 Approved", "Counted?"]);
    p.running.forEach((r) => {
      const excluded = r.sourceFund === "DP" || r.rule117Approved || (r.loaDate !== "" && r.loaDate < "2022-03-17") || r.status === "Substantially completed";
      s4.push([r.officeName, r.contractId, r.sourceFund, r.loaDate, r.status, r.takingOverDate, r.rule117Approved ? "Yes" : "No", excluded ? "EXCLUDED" : "ACTIVE"]);
    });
    s4.push(["Active GoN Running Count", calc.activeRunning, "", "", "", "", "", calc.runningPass ? "PASS (<5)" : "DISQUALIFIED (>=5)"]);
    s4.push(["", "", "", "", "", "", "", ""]);
    s4.push([`Partner ${pi + 1} — LIT-1 Pending Litigation`, "", "", "", "", "", "", ""]);
    s4.push(["Case Ref", "Description", "Claim Amount (NRs.)", "Status", "", "", "", ""]);
    p.lit.forEach((l) => { s4.push([l.caseRef, l.description, num(l.claimAmount), l.status, "", "", "", ""]); });
    s4.push(["Total Pending Claims", calc.litTotal, "", "", "", "", "", ""]);
    s4.push(["Pending % of Net Worth", calc.litPct, "Threshold %", parseMoney(ctx.settings.litThresholdPct) || 50, "", "", "", calc.litPass ? "PASS" : "FAIL"]);
    s4.push(["", "", "", "", "", "", "", ""]);
  });
  const ws4 = XLSX.utils.aoa_to_sheet(s4);
  ws4["!cols"] = [{ wch: 28 }, { wch: 20 }, { wch: 16 }, { wch: 18 }, { wch: 14 }, { wch: 12 }, { wch: 22 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, ws4, "EXP_Running_LIT");
  } // end (includeFullEqc && experienceRequired) — EXP/LIT sheets only when both are true

  /* ── Sheet 5: Quoted_BoQ ── */
  const s5: Cell[][] = [
    ["Priced Bill of Quantities (BoQ) — PPMO SBD Sep 2026", "", "", "", "", ""],
    ["Item No.", "Description", "Unit", "Quantity", "Rate (NRs.)", "Amount (NRs.)"],
  ];
  ctx.boqRows.forEach((row, idx) => {
    const rr = idx + 3;
    s5.push([row.no, row.desc, row.unit, num(row.qty), num(row.rate), { t: "n", f: "D" + rr + "*E" + rr }]);
  });
  const firstRow = 3;
  const lastRow = ctx.boqRows.length + 2;
  const totalRow = lastRow + 1;
  const adjRow = totalRow + 1;
  const adjTotalRow = totalRow + 2;
  s5.push(["", "Total BoQ Amount", "", "", "", ctx.boqRows.length > 0 ? { t: "n", f: "SUM(F" + firstRow + ":F" + lastRow + ")" } : 0]);
  s5.push(["", "Below/Above % adjustment", "", "", parseFloat(ctx.boqAdjustPct) || 0, ""]);
  s5.push(["", "Adjusted Total", "", "", "", { t: "n", f: "F" + totalRow + "*(1+E" + adjRow + "/100)" }]);
  s5.push(["", "Estimated Cost (NRs.)", "", "", "", ctx.estimate]);
  s5.push(["", "Below % vs Estimate (ITB 32.2/35.2)", "", "", "", { t: "n", f: "IF(F" + (adjTotalRow + 1) + "=0,0,(F" + (adjTotalRow + 1) + "-F" + adjTotalRow + ")/F" + (adjTotalRow + 1) + "*100)" }]);
  s5.push(["", "30% Disqualification Alert", "", "", "", '=IF(F' + (adjTotalRow + 2) + '>30,"DISQUALIFIED — >30% below estimate","OK")']);
  s5.push(["", "Performance Security (NRs.)", "", "", "", { t: "n", f: "IF(F" + (adjTotalRow + 2) + "<=15,0.05*F" + adjTotalRow + ",0.05*F" + adjTotalRow + "+0.5*((0.85*F" + (adjTotalRow + 1) + ")-F" + adjTotalRow + "))" }]);
  const ws5 = XLSX.utils.aoa_to_sheet(s5);
  ws5["!cols"] = [{ wch: 10 }, { wch: 44 }, { wch: 10 }, { wch: 14 }, { wch: 16 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, ws5, "Quoted_BoQ");

  /* ── Sheet 6: Price_Adjustment ── */
  const pa = ctx.priceAdj;
  const s6: Cell[][] = [
    ["Table of Price Adjustment Data (GCC 53.1 & GCC 53.6)", "", "", ""],
    ["Component", "Coefficient", "Description / Cost Element", "Check"],
    ["Non-Adjustable (a)", parseFloat(pa.nonAdjustable) || 0.15, "Fixed portion", ""],
    ["Labor (b)", parseFloat(pa.labor) || 0, pa.laborDesc, ""],
    ["Materials (c)", parseFloat(pa.materials) || 0, pa.materialsDesc, ""],
    ["Equipment (d)", parseFloat(pa.equipment) || 0, pa.equipmentDesc, ""],
    ["TOTAL (a+b+c+d) must = 1.00", { t: "n", f: "SUM(B3:B6)" }, "", '=IF(ABS(B7-1)<0.0001,"PASS (=1.00)","FAIL — must sum to 1.00")'],
    ["", "", "", ""],
    ["Employer", ctx.employer, "", ""],
    ["Contract ID", ctx.contractId, "", ""],
    ["Project", ctx.projectName, "", ""],
  ];
  const ws6 = XLSX.utils.aoa_to_sheet(s6);
  ws6["!cols"] = [{ wch: 30 }, { wch: 16 }, { wch: 44 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, ws6, "Price_Adjustment");

  wb.Workbook = wb.Workbook || {};
  (wb.Workbook as unknown as { FullCalcOnLoad?: boolean }).FullCalcOnLoad = true;
  const safeId = (ctx.contractId || "ThekkaSathi").replace(/[^A-Za-z0-9_-]/g, "_");
  XLSX.writeFile(wb, "Thekka_Sathi_" + safeId + "_SectionIII_IV.xlsx");
  return;
}

export function fmtMoney(n: number): string { return fmt(n); }
