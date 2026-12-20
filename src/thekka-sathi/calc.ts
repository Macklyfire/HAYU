import { parseMoney, CUTOFF_DATE, type PartnerEqc, type EqcSettings } from "./types";

export interface PartnerCalc {
  partner: PartnerEqc;
  netWorthLatest: number;
  netWorthPass: boolean;
  aact: number;
  escalated: number[];
  fin3Total: number;
  fin5B: number;
  bidCapacity: number;
  expBest: number;
  expBestEscalated: number;
  expEachBest: number;
  expEachBestEscalated: number;
  expRatePass: boolean;
  litTotal: number;
  litPct: number;
  litPass: boolean;
  activeRunning: number;
  runningPass: boolean;
  aValue: number;
}

export function partnerAact(p: PartnerEqc, bestK: number): { aact: number; escalated: number[] } {
  const escalated = p.fin2.map((y) => parseMoney(y.turnover) * (parseFloat(y.factor) || 1));
  const sorted = [...escalated].filter((v) => v > 0).sort((x, y) => y - x);
  const top = sorted.slice(0, bestK);
  const aact = top.length > 0 ? top.reduce((s, v) => s + v, 0) / bestK : 0;
  return { aact, escalated };
}

export function fin5EffectiveF(row: PartnerEqc["fin5"][number], invitationDate: string): number {
  let f = parseMoney(row.remainingMonths);
  const dur = parseMoney(row.durationMonths);
  const contractDate = row.contractDate ? new Date(row.contractDate + "T00:00:00").getTime() : NaN;
  const invDate = invitationDate ? new Date(invitationDate + "T00:00:00").getTime() : NaN;
  let periodRunOut = false;
  if (!isNaN(contractDate) && !isNaN(invDate) && dur > 0) {
    const end = contractDate + dur * 30.44 * 86400000;
    if (invDate > end) periodRunOut = true;
  }
  if (f < 12 || periodRunOut) f = 12;
  if (f <= 0) f = 12;
  return f;
}

// New: PPMO Sep 2026 bid security ~2.5% of estimate excl. VAT
export function calcBidSecurity(estimateExclVat: number, rate: number = 2.5): number {
  return (estimateExclVat * rate) / 100;
}

// PPMO Sep 2026 performance security: 5% of bid price; note if bid >15% below estimate
export function calcPerformanceSecurity(quotedBid: number, estimate: number, belowPct: number): { amount: number; note: string | null } {
  const baseAmount = 0.05 * quotedBid;
  let note: string | null = null;
  if (belowPct > 15) {
    note = `बोलेर अनुमानित लागतभन्दा ${belowPct.toFixed(1)}% तल — अतिरिक्त कार्यसम्पादन जमानत (5% कोटेशन + अन्तर पूरक) लागू हुन्छ।`;
  }
  return { amount: baseAmount, note };
}

export function fin5EffectiveB(row: PartnerEqc["fin5"][number], invitationDate: string): number {
  const share = parseMoney(row.sharePct) / 100;
  const outstandingM = parseMoney(row.outstandingM);
  const f = fin5EffectiveF(row, invitationDate);
  return share * (outstandingM / f) * 12 * 1000000;
}

export function calcPartner(p: PartnerEqc, settings: EqcSettings, bestK: number): PartnerCalc {
  const latest = Array.isArray(p.fin1) && p.fin1.length > 0 ? p.fin1[0] : undefined;
  const netWorthLatest = latest ? parseMoney(latest.totalAssets) - parseMoney(latest.totalLiabilities) : 0;
  const netWorthPass = netWorthLatest > 0;
  const { aact, escalated } = partnerAact(p, bestK);
  const fin3Total = parseMoney(p.fin3.liquidAssets) + parseMoney(p.fin3.unencumberedRealAssets) + parseMoney(p.fin3.lineOfCredit);
  const fin5B = p.fin5.reduce((s, r) => s + fin5EffectiveB(r, settings.invitationDate), 0);
  const aValue = p.aOverride.trim() !== "" ? parseMoney(p.aOverride) : aact;
  const bidCapacity = settings.bidCapacityFormula === "AN15-B"
    ? aValue * Math.max(1, parseMoney(settings.durationT) || 1) * 1.5 - fin5B
    : 5 * aValue - fin5B;
  let expBest = 0; let expBestEscalated = 0; let expEachBest = 0; let expEachBestEscalated = 0;
  p.exp.forEach((e) => {
    const amt = parseMoney(e.totalAmountExclVat);
    const part = parseMoney(e.participationPct) / 100;
    const esc = parseFloat(e.escalationFactor) || 1;
    const eff = amt * (part > 0 ? part : 1);
    const effEsc = eff * esc;
    if (eff > expBest) expBest = eff;
    if (effEsc > expBestEscalated) expBestEscalated = effEsc;
    if (eff > expEachBest) expEachBest = eff;
    if (effEsc > expEachBestEscalated) expEachBestEscalated = effEsc;
  });
  const expRatePass = p.exp.length === 0 ? true : p.exp.every((e) => {
    const req = parseMoney(e.requiredRate);
    const ach = parseMoney(e.achievedRate);
    if (req <= 0) return true;
    return ach >= 0.8 * req;
  });
  const litTotal = p.lit.filter((r) => r.status === "Pending").reduce((s, r) => s + parseMoney(r.claimAmount), 0);
  const litPct = netWorthLatest > 0 ? (litTotal / netWorthLatest) * 100 : litTotal > 0 ? 999 : 0;
  const litThreshold = parseMoney(settings.litThresholdPct) || 50;
  const litPass = litPct <= litThreshold;
  let activeRunning = 0;
  p.running.forEach((r) => {
    if (r.sourceFund === "DP") return;
    if (r.rule117Approved) return;
    if (r.loaDate && r.loaDate < CUTOFF_DATE) return;
    if (r.status === "Substantially completed") return;
    activeRunning++;
  });
  const runningPass = activeRunning < 5;
  return {
    partner: p, netWorthLatest, netWorthPass, aact, escalated, fin3Total, fin5B,
    bidCapacity, expBest, expBestEscalated, expEachBest, expEachBestEscalated,
    expRatePass, litTotal, litPct, litPass, activeRunning, runningPass, aValue,
  };
}

export interface CombinedCalc {
  perPartner: PartnerCalc[];
  combinedAact: number;
  combinedFin3: number;
  combinedBidCapacity: number;
  combinedB: number;
  maxAact: number;
  maxFin3: number;
  maxBidCapacity: number;
  maxExp: number;
  maxExpEscalated: number;
  minExpEach: number;
  minExpEachEscalated: number;
  requiredAact: number;
  requiredCashFlow: number;
  requiredBidCapacity: number;
  expOnePct: number;
  expOneRequired: number;
  expEachRequired: number;
  multiLotAactRequired: number;
  multiLotExpRequired: number;
  multiLotCashRequired: number;
  multiLotBidCapRequired: number;
}

export function calcCombined(
  partners: PartnerEqc[],
  settings: EqcSettings,
  estimateV: number,
  quotedBid: number,
): CombinedCalc {
  const bestK = Math.min(10, Math.max(1, parseInt(settings.bestK, 10) || 3));
  const perPartner = partners.map((p) => calcPartner(p, settings, bestK));
  const combinedAact = perPartner.reduce((s, c) => s + c.aact, 0);
  const combinedFin3 = perPartner.reduce((s, c) => s + c.fin3Total, 0);
  const combinedBidCapacity = perPartner.reduce((s, c) => s + c.bidCapacity, 0);
  const combinedB = perPartner.reduce((s, c) => s + c.fin5B, 0);
  const maxAact = perPartner.reduce((m, c) => Math.max(m, c.aact), 0);
  const maxFin3 = perPartner.reduce((m, c) => Math.max(m, c.fin3Total), 0);
  const maxBidCapacity = perPartner.reduce((m, c) => Math.max(m, c.bidCapacity), 0);
  const maxExp = perPartner.reduce((m, c) => Math.max(m, c.expBest), 0);
  const maxExpEscalated = perPartner.reduce((m, c) => Math.max(m, c.expBestEscalated), 0);
  const minExpEach = perPartner.length ? Math.min(...perPartner.map((c) => c.expEachBest)) : 0;
  const minExpEachEscalated = perPartner.length ? Math.min(...perPartner.map((c) => c.expEachBestEscalated)) : 0;
  const T = Math.max(1, parseMoney(settings.durationT) || 1);
  const requiredAact = settings.requiredAact.trim() !== ""
    ? parseMoney(settings.requiredAact)
    : estimateV > 0 ? (1.5 * estimateV) / T : 0;
  const requiredCashFlow = settings.requiredCashFlow.trim() !== ""
    ? parseMoney(settings.requiredCashFlow)
    : estimateV > 0 ? (estimateV < 250000000 ? (5 / 12) * estimateV : (3 / 12) * estimateV) : 0;
  const bidCapPct = parseMoney(settings.bidCapacityRequiredPct) || 100;
  const requiredBidCapacity = (bidCapPct / 100) * estimateV;
  const expOnePct = estimateV > 100000000 ? 0.6 : 0.4;
  const expOneRequired = expOnePct * estimateV;
  const expEachRequired = settings.complexWork ? 0.1 * estimateV : 0;
  let multiLotAactRequired = requiredAact;
  let multiLotExpRequired = expOneRequired;
  let multiLotCashRequired = requiredCashFlow;
  let multiLotBidCapRequired = requiredBidCapacity;
  if (settings.multiLot) {
    const lots = settings.lots.filter((l) => parseMoney(l.estimateV) > 0);
    if (lots.length > 0) {
      const sumV = lots.reduce((s, l) => s + parseMoney(l.estimateV), 0);
      const sumNV = lots.reduce((s, l) => s + (parseMoney(l.estimateV) * Math.max(1, parseMoney(l.durationT) || 1)), 0);
      multiLotAactRequired = (1.5 * sumNV) / T;
      multiLotExpRequired = lots.reduce((s, l) => {
        const v = parseMoney(l.estimateV);
        return s + (v > 100000000 ? 0.6 : 0.4) * v;
      }, 0);
      multiLotCashRequired = lots.reduce((s, l) => {
        const v = parseMoney(l.estimateV);
        return s + (v < 250000000 ? (5 / 12) * v : (3 / 12) * v);
      }, 0);
      multiLotBidCapRequired = (bidCapPct / 100) * sumV;
    }
  }
  void quotedBid;
  return {
    perPartner, combinedAact, combinedFin3, combinedBidCapacity, combinedB,
    maxAact, maxFin3, maxBidCapacity, maxExp, maxExpEscalated,
    minExpEach, minExpEachEscalated, requiredAact, requiredCashFlow,
    requiredBidCapacity, expOnePct, expOneRequired, expEachRequired,
    multiLotAactRequired, multiLotExpRequired, multiLotCashRequired, multiLotBidCapRequired,
  };
}

export function gapLabel(required: number, actual: number): { text: string; pass: boolean; gap: number } {
  const gap = actual - required;
  return { text: gap >= 0 ? `पुग ${fmtNum(gap)}` : `अपुग ${fmtNum(Math.abs(gap))}`, pass: gap >= 0, gap };
}
export function fmtNum(n: number): string {
  try {
    return n.toLocaleString("en-NP", { maximumFractionDigits: 2 });
  } catch {
    return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
}
