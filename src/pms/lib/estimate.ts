/**
 * Shared logic for the Detailed Measurement / Estimate Sheet and the
 * Abstract of Cost (AOC). Pure helpers — no React, no state.
 *
 * Measurement rows use the classic Nepali estimate-sheet convention:
 *   Row Qty = No × (L || 1) × (B || 1) × (H || 1)
 * when at least one dimension is entered; deduction rows subtract.
 * Rebar rows (Norms 20.9) use the bar-bending formula:
 *   Weight (Tonne) = (No × Length × (Dia² / 162)) / 1000
 */

import { STATUTORY, EXECUTION_MODE_CONFIG, executionModeConfig } from "@/pms/lib/constants";

export type MeasureRow = {
  id: string;
  description: string;
  no: number;
  length: number;
  breadth: number;
  height: number;
  deduction: boolean;
  /** Free-text remarks column (Excel column H in the grid). */
  remarks?: string;
  /** Original arithmetic expressions typed into No/L/B/H cells (e.g. "=2*4.5+0.6"). */
  noExpr?: string;
  lengthExpr?: string;
  breadthExpr?: string;
  heightExpr?: string;
  /** Raw Excel-style R-reference formulas (e.g. "=R1", "=R1.L-0.30"). Stored
   *  alongside the evaluated numeric value above in workspace_state. */
  formulaNo?: string;
  formulaL?: string;
  formulaB?: string;
  formulaH?: string;
  /** Rebar helper fields — only used when the parent item is Norms 20.9. */
  rebar?: boolean;
  dia?: number;
  bars?: number;
  cutLength?: number;
};

/* ------------------------------------------------------------------ */
/* Road Cross-Section (Average End Area Method)                        */
/* ------------------------------------------------------------------ */

/** One chainage station of a road cross-section calculation. */
export type CrossSectionRow = {
  id: string;
  /** Chainage in metres (e.g. 0, 20, 40 …). Displayed as 0+000 style. */
  chainage: number;
  /** Cutting area at this station (Sqm). */
  cutArea: number;
  /** Filling area at this station (Sqm). */
  fillArea: number;
  /** Interval length to the previous station (m). Auto = chainage − prev chainage; editable override. */
  interval?: number;
  /** Raw expressions typed into the area cells (e.g. "=0.5*(2.4+1.2)*1.5"). */
  cutExpr?: string;
  fillExpr?: string;
};

/** Per-BOQ-item cross-section data (road items only). */
export type CrossSectionData = {
  rows: CrossSectionRow[];
  /** Which volume feeds the BOQ quantity: "cut" | "fill". */
  linkTo: "cut" | "fill";
};

export type CrossSectionComputedRow = {
  row: CrossSectionRow;
  interval: number;
  meanCut: number;
  cutVol: number;
  meanFill: number;
  fillVol: number;
};

/** Format a chainage in metres as 0+000 style (e.g. 20 → "0+020", 1234.5 → "1+234.5"). */
export const formatChainage = (m: number): string => {
  const n = Number(m);
  const v = Number.isFinite(n) ? n : 0;
  const km = Math.floor(Math.abs(v) / 1000);
  const rem = Math.abs(v) - km * 1000;
  const remStr = Number.isInteger(rem) ? String(rem).padStart(3, "0") : rem.toFixed(1).padStart(5, "0");
  return `${v < 0 ? "-" : ""}${km}+${remStr}`;
};

/** Parse a chainage typed as "0+020", "1+234.5" or plain metres "20". Returns NaN when invalid. */
export const parseChainage = (raw: string): number => {
  const s = String(raw ?? "").trim().replace(/,/g, "");
  if (!s) return NaN;
  const m = s.match(/^(\d+)\s*\+\s*(\d+(?:\.\d+)?)$/);
  if (m) return Number(m[1]) * 1000 + Number(m[2]);
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
};

/**
 * Compute interval / mean areas / volumes for every station using the
 * Average End Area method. First row: interval 0, means 0, volumes 0.
 * Interval = row.interval override when set, else chainage − prev chainage.
 */
export const computeCrossSection = (rows: CrossSectionRow[] | undefined): CrossSectionComputedRow[] => {
  const list = Array.isArray(rows) ? rows.filter((r) => !!r && typeof r === "object") : [];
  return list.map((row, i) => {
    if (i === 0) return { row, interval: 0, meanCut: 0, cutVol: 0, meanFill: 0, fillVol: 0 };
    const prev = list[i - 1];
    const auto = (Number(row.chainage) || 0) - (Number(prev.chainage) || 0);
    const interval = row.interval !== undefined && row.interval !== null && Number.isFinite(Number(row.interval)) ? Number(row.interval) : auto;
    const meanCut = ((Number(prev.cutArea) || 0) + (Number(row.cutArea) || 0)) / 2;
    const meanFill = ((Number(prev.fillArea) || 0) + (Number(row.fillArea) || 0)) / 2;
    return { row, interval, meanCut, cutVol: meanCut * interval, meanFill, fillVol: meanFill * interval };
  });
};

/** Total cutting / filling volumes (Cum) for a cross-section. */
export const crossSectionTotals = (rows: CrossSectionRow[] | undefined): { cut: number; fill: number } => {
  const computed = computeCrossSection(rows);
  return {
    cut: computed.reduce((s, c) => s + c.cutVol, 0),
    fill: computed.reduce((s, c) => s + c.fillVol, 0),
  };
};

/** The volume (Cum) that should feed the BOQ quantity for a cross-section block. */
export const crossSectionLinkedQty = (data: CrossSectionData | undefined): number => {
  if (!data || !Array.isArray(data.rows) || !data.rows.length) return 0;
  const t = crossSectionTotals(data.rows);
  return data.linkTo === "fill" ? t.fill : t.cut;
};

/** True when a cross-section has at least one non-zero volume. */
export const hasCrossSection = (data: CrossSectionData | undefined): boolean => {
  if (!data || !Array.isArray(data.rows) || !data.rows.length) return false;
  const t = crossSectionTotals(data.rows);
  return t.cut !== 0 || t.fill !== 0;
};

/** Generate chainage stations from start to end at a fixed interval (inclusive). */
export const generateChainages = (start: number, end: number, interval: number): number[] => {
  const s0 = Number(start);
  const e0 = Number(end);
  const iv = Number(interval);
  const step = Number.isFinite(iv) && iv > 0 ? iv : 20;
  const out: number[] = [];
  if (!Number.isFinite(s0) || !Number.isFinite(e0)) return out;
  const startN = s0;
  const endN = e0;
  const dir = endN >= startN ? 1 : -1;
  let v = startN;
  let guard = 0;
  while (guard++ < 10000) {
    out.push(Math.round(v * 1000) / 1000);
    if (dir > 0 ? v >= endN : v <= endN) break;
    v += step * dir;
    if (dir > 0 ? v > endN + 1e-9 : v < endN - 1e-9) {
      out.push(endN);
      break;
    }
  }
  return out;
};

export type PastedCrossSectionRow = { chainage: number; cutArea: number; fillArea: number };

/**
 * Parse tab-separated text copied from Excel / Google Sheets.
 * Expected columns: Chainage | Cutting Area | Filling Area (header row tolerated).
 */
export const parsePastedCrossSections = (text: string): PastedCrossSectionRow[] => {
  const lines = String(text ?? "").split(/\r?\n/).filter((l) => l.trim() !== "");
  const out: PastedCrossSectionRow[] = [];
  for (const line of lines) {
    const cells = line.includes("\t") ? line.split("\t") : line.split(/[,;]/);
    const trimmed = cells.map((c) => String(c ?? "").trim());
    const joined = trimmed.join(" ").toLowerCase();
    if (/chainage/.test(joined) && /(cut|fill)/.test(joined)) continue;
    const [chRaw = "", cutRaw = "", fillRaw = ""] = trimmed;
    const chainage = parseChainage(chRaw);
    if (!Number.isFinite(chainage)) continue;
    out.push({ chainage, cutArea: parseCellNumber(cutRaw), fillArea: parseCellNumber(fillRaw) });
  }
  return out;
};

export type AocSettings = {
  /** Physical contingency percentage (editable, default 0). */
  contingencyPct: number;
  /** Provisional Sum in NRs. (editable, default 0). */
  provisionalSum: number;
  /** Optional note shown next to the PS line (Insurance / Lab Test / Signboard…). */
  provisionalNote: string;
  /** Legacy stored UC public contribution % — kept for backward
      compatibility only; the live value is auto-derived
      (Total Cost − Net Grant) and never user-edited. */
  publicContributionPct: number;
};

export const DEFAULT_AOC: AocSettings = { contingencyPct: STATUTORY.CONTINGENCY_DEFAULT_PCT, provisionalSum: 0, provisionalNote: "", publicContributionPct: STATUTORY.PUBLIC_CONTRIBUTION_DEFAULT_PCT };

/* ------------------------------------------------------------------ */
/* Project Detail (Tab 1 — योजना विवरण)                                */
/* ------------------------------------------------------------------ */

/** Editable project-detail fields shown in Tab 1 (Project Detail). */
export type ProjectDetail = {
  /** Budget head & expense code (बजेट शीर्षक र खर्च कोड), e.g. "31112 — Building Construction". */
  budgetHead: string;
  /** Tole / settlement name (टोल/बस्ती). */
  tole: string;
  /** User Committee / Contractor name (उपभोक्ता समिति / निर्माण व्यवसायीको नाम). */
  committeeOrContractor: string;
  /** Agreement date (सम्झौता मिति), DD/MM/YYYY free text. */
  agreementDate: string;
  /** Start date (सुरु मिति), DD/MM/YYYY free text. */
  startDate: string;
  /** Completion date (सम्पन्न मिति), DD/MM/YYYY free text. */
  completionDate: string;
  /** Project scope / work description (कार्य विवरण). */
  scope: string;
  /** Progress photos as Base64 data URLs ("" = none). */
  photos: { pre: string; mid: string; final: string };
  /* ---- Contract (ठेक्का) mode fields — shown only in contract mode ---- */
  /** Name of Contractor / Construction Firm (निर्माण व्यवसायीको नाम). */
  contractorName: string;
  /** Contract / Agreement No. (सम्झौता नं.). */
  contractAgreementNo: string;
  /** Agreement Amount in NRs. (सम्झौता रकम). */
  agreementAmount: number;
  /** Intended Completion Date (सम्पन्न गर्नुपर्ने मिति), DD/MM/YYYY free text. */
  intendedCompletionDate: string;
  /** Performance Bond / Insurance Info (जमानत / बीमा विवरण). */
  performanceBondInfo: string;
  /* ---- User Committee (उपभोक्ता समिति) mode fields — shown only in UC mode ---- */
  /** User Committee name (उपभोक्ता समितिको नाम). */
  ucName: string;
  /** Chairperson / Treasurer name (अध्यक्ष / कोषाध्यक्षको नाम). */
  ucChairTreasurer: string;
};

export const DEFAULT_PROJECT_DETAIL: ProjectDetail = {
  budgetHead: "",
  tole: "",
  committeeOrContractor: "",
  agreementDate: "",
  startDate: "",
  completionDate: "",
  scope: "",
  photos: { pre: "", mid: "", final: "" },
  contractorName: "",
  contractAgreementNo: "",
  agreementAmount: 0,
  intendedCompletionDate: "",
  performanceBondInfo: "",
  ucName: "",
  ucChairTreasurer: "",
};

/** Coerce any persisted/cloud payload into a safe ProjectDetail. */
export const normalizeProjectDetail = (v: unknown): ProjectDetail => {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const ph = o.photos && typeof o.photos === "object" ? (o.photos as Record<string, unknown>) : {};
  const str = (x: unknown): string => (typeof x === "string" ? x : "");
  const num = (x: unknown): number => {
    const n = Number(x);
    return Number.isFinite(n) ? n : 0;
  };
  return {
    budgetHead: str(o.budgetHead),
    tole: str(o.tole),
    committeeOrContractor: str(o.committeeOrContractor),
    agreementDate: str(o.agreementDate),
    startDate: str(o.startDate),
    completionDate: str(o.completionDate),
    scope: str(o.scope),
    photos: { pre: str(ph.pre), mid: str(ph.mid), final: str(ph.final) },
    contractorName: str(o.contractorName),
    contractAgreementNo: str(o.contractAgreementNo),
    agreementAmount: num(o.agreementAmount),
    intendedCompletionDate: str(o.intendedCompletionDate),
    performanceBondInfo: str(o.performanceBondInfo),
    ucName: str(o.ucName),
    ucChairTreasurer: str(o.ucChairTreasurer),
  };
};

/** Clamp a contingency percentage to a sane 0–20% band. */
export const clampContingencyPct = (pct: number): number => {
  const v = Number(pct);
  const n = Number.isFinite(v) ? v : STATUTORY.CONTINGENCY_DEFAULT_PCT;
  return Math.min(20, Math.max(0, n));
};

/* ------------------------------------------------------------------ */
/* Summary of Cost (लागत सारांश) — Grant vs Public Participation split */
/* ------------------------------------------------------------------ */

export type SummaryOfCost = {
  /** Total Direct Estimate Cost (Sub-Total) (NRs.). */
  directSubtotal: number;
  /** Contingency % applied (editable, e.g. 4%). */
  contingencyPct: number;
  /** Contingency amount (NRs.) — from the AOC engine (on Direct + T&P + Overhead). */
  contingencyAmount: number;
  /** Total Project Abstract of Cost (100.00%) (NRs.). */
  totalProjectCost: number;
  /** Allocated Budget (विनियोजित बजेट) effectively used (NRs.). */
  allocatedBudget: number;
  /** Net Rural Municipality Grant (गाउँपालिका अनुदान) = Allocated − Contingency (NRs.). */
  netGrant: number;
  /** Net Grant share of Total Project Cost (%). */
  netGrantPct: number;
  /** Public Participation / UCP (जनसहभागिता) = Total − Net Grant (NRs.). */
  publicParticipation: number;
  /** Public Participation share of Total Project Cost (%) — shown live in the sticky ribbon. */
  publicParticipationPct: number;
};

/**
 * Official Summary of Cost funding split.
 * - Total Project Cost = AOC grand total (Direct + T&P + Overhead + Contingency + PS + VAT).
 * - Allocated Budget = project allocated budget when set, otherwise the Total Project Cost.
 * - User Committee: Net Grant = Allocated − Contingency; Public = Total − Net Grant.
 * - Contract (ठेक्का): the municipality bears the full cost — Net Grant = Total, Public = 0.
 */
export const computeSummaryOfCost = (args: {
  direct: number;
  contingencyAmount: number;
  contingencyPct: number;
  totalProjectCost: number;
  allocatedBudget: number;
  executionMode?: ExecutionMode;
}): SummaryOfCost => {
  const a = args || ({} as typeof args);
  const directSubtotal = Number.isFinite(Number(a.direct)) ? Number(a.direct) : 0;
  const contingencyPct = clampContingencyPct(a.contingencyPct);
  const contingencyAmount = Number.isFinite(Number(a.contingencyAmount)) ? Number(a.contingencyAmount) : 0;
  const totalProjectCost = Number.isFinite(Number(a.totalProjectCost)) ? Number(a.totalProjectCost) : 0;
  const rawAllocated = Number.isFinite(Number(a.allocatedBudget)) ? Number(a.allocatedBudget) : 0;
  const allocatedBudget = rawAllocated > 0 ? rawAllocated : totalProjectCost;
  let netGrant: number;
  let publicParticipation: number;
  if (!executionModeConfig(a.executionMode).isUserCommittee) {
    netGrant = totalProjectCost;
    publicParticipation = 0;
  } else {
    netGrant = Math.max(0, allocatedBudget - contingencyAmount);
    publicParticipation = Math.max(0, totalProjectCost - netGrant);
  }
  const pctOf = (n: number): number => (totalProjectCost > 0 ? (n / totalProjectCost) * 100 : 0);
  return {
    directSubtotal,
    contingencyPct,
    contingencyAmount,
    totalProjectCost,
    allocatedBudget,
    netGrant,
    netGrantPct: pctOf(netGrant),
    publicParticipation,
    publicParticipationPct: pctOf(publicParticipation),
  };
};

/* ------------------------------------------------------------------ */
/* Execution Mode (कार्यान्वयन विधि) — User Committee vs Contract       */
/* ------------------------------------------------------------------ */

/** How the work is executed: by a User Committee (उपभोक्ता समिति) or by a contractor (ठेक्का). */
export type ExecutionMode = "user_committee" | "contract";

export const EXECUTION_MODE_LABELS: Record<ExecutionMode, { en: string; ne: string; full: string }> = {
  user_committee: { en: "User Committee", ne: "उपभोक्ता समिति", full: "उपभोक्ता समिति" },
  contract: { en: "Contract / Tender", ne: "ठेक्का", full: "ठेक्का" },
};

/** Clamp a public-contribution percentage to the statutory 0–30% band. */
export const clampPublicContributionPct = (pct: number): number => {
  const v = Number(pct);
  const n = Number.isFinite(v) ? v : STATUTORY.PUBLIC_CONTRIBUTION_DEFAULT_PCT;
  return Math.min(STATUTORY.PUBLIC_CONTRIBUTION_MAX, Math.max(STATUTORY.PUBLIC_CONTRIBUTION_MIN, n));
};

/**
 * Detect the execution mode from free text (e.g. an uploaded Excel workbook's
 * header rows). Returns undefined when nothing conclusive is found.
 */
export const detectExecutionMode = (text: string): ExecutionMode | undefined => {
  const s = String(text ?? "").toLowerCase();
  if (/उपभोक्ता|user\s*committee|upabhokta/.test(s)) return "user_committee";
  if (/ठेक्का|contractor|tender|thekka/.test(s)) return "contract";
  return undefined;
};

/** Statutory IPC deduction defaults for a mode (Retention / TDS %). */
export const ipcDeductionsForMode = (mode: ExecutionMode): { retentionPct: number; tdsPct: number } => ({
  retentionPct: EXECUTION_MODE_CONFIG[mode].retentionPct,
  tdsPct: EXECUTION_MODE_CONFIG[mode].tdsPct,
});

export const REBAR_DIAS = [8, 10, 12, 16, 20, 25] as const;

/** True when the norm description is the HYSD bar reinforcement item (Norms 20.9). */
export const isRebarNorm = (desc: string | undefined | null): boolean =>
  !!desc && /norms\s+20\.9\b/i.test(desc);

/** Quantity contributed by a single measurement row (signed: deductions are negative). */
export const rowQty = (r: MeasureRow): number => {
  if (!r || typeof r !== "object") return 0;
  if (r.rebar) {
    const dia = Number(r.dia) || 0;
    const bars = Number(r.bars) || 0;
    const len = Number(r.cutLength) || 0;
    const w = (bars * len * ((dia * dia) / 162)) / 1000;
    return r.deduction ? -w : w;
  }
  const L = Number(r.length) || 0;
  const B = Number(r.breadth) || 0;
  const H = Number(r.height) || 0;
  if (L === 0 && B === 0 && H === 0) return 0;
  // Blank/0 dimensions count as 1 (Sqm = L×B, Rm = L, Cum = L×B×H) and a
  // blank No. also counts as 1 — so clearing No. never zeroes the row.
  const q = (Number(r.no) || 1) * (L || 1) * (B || 1) * (H || 1);
  return r.deduction ? -q : q;
};

/** Unsigned magnitude of a row (for display in the Row Qty column). */
export const rowQtyAbs = (r: MeasureRow): number => Math.abs(rowQty(r));

/** Total measured quantity for one BOQ item (sum of signed row quantities). */
export const measuredTotal = (rows: MeasureRow[] | undefined): number =>
  (Array.isArray(rows) ? rows : []).reduce((sum, r) => sum + rowQty(r), 0);

/** True when an item has at least one measurement row with a non-zero quantity. */
export const hasMeasurements = (rows: MeasureRow[] | undefined): boolean =>
  Array.isArray(rows) && rows.some((r) => rowQty(r) !== 0);

/**
 * One contributing Tab 2 (Quantity Estimate) entry behind a consolidated
 * AoC / BOQ line — preserved during consolidation for on-screen
 * verification ONLY (Tab 4 expandable sub-rows). Never persisted to
 * workspace_state and never rendered in print.
 */
export type BreakdownSource = {
  /** Original Tab 2 row id this entry belongs to. */
  sourceRowId: string;
  /** Section/component label from Tab 2 (e.g. "Footing", "Column", "Slab", row description/location). */
  label: string;
  /** Signed individual quantity (deductions are negative). */
  quantity: number;
  /** Individual amount = quantity × approved (departmental) rate. */
  amount: number;
  unit: string;
  /** True for deduction rows (quantity already signed negative). */
  deduction?: boolean;
  kind: "measurement" | "cross-section" | "boq";
};

/**
 * Build the per-entry breakdown for one Tab 2 row at its approved rate.
 * Prefers the detailed No×L×B×H measurements (signed, deductions negative);
 * falls back to the linked road cross-section volume, then to the plain
 * BOQ quantity. Zero-quantity measurement rows are skipped so the entry
 * count matches what actually contributes to the total.
 */
export const buildBreakdownSources = (args: {
  rowId: string;
  desc?: string;
  unit?: string;
  qty: number;
  rate: number;
  measurements?: MeasureRow[];
  crossSection?: CrossSectionData;
}): BreakdownSource[] => {
  const rate = Number.isFinite(Number(args.rate)) ? Number(args.rate) : 0;
  const unit = String(args.unit ?? "").trim();
  const rows = (Array.isArray(args.measurements) ? args.measurements : []).filter(
    (r) => !!r && typeof r === "object",
  );
  const measured = rows
    .map((r) => ({ r, q: rowQty(r) }))
    .filter((x) => x.q !== 0);
  if (measured.length) {
    return measured.map(({ r, q }) => {
      const desc = String(r.description ?? "").trim();
      return {
        sourceRowId: args.rowId,
        label: desc || (r.deduction ? "Deduction" : "Measurement"),
        quantity: q,
        amount: q * rate,
        unit,
        deduction: !!r.deduction,
        kind: "measurement" as const,
      };
    });
  }
  if (hasCrossSection(args.crossSection)) {
    const q = crossSectionLinkedQty(args.crossSection);
    return [
      {
        sourceRowId: args.rowId,
        label:
          args.crossSection?.linkTo === "fill"
            ? "Road Cross-Section — Filling Volume"
            : "Road Cross-Section — Cutting Volume",
        quantity: q,
        amount: q * rate,
        unit,
        kind: "cross-section" as const,
      },
    ];
  }
  const q = Number.isFinite(Number(args.qty)) ? Number(args.qty) : 0;
  return [
    {
      sourceRowId: args.rowId,
      label: String(args.desc ?? "").trim() || "BOQ Quantity",
      quantity: q,
      amount: q * rate,
      unit,
      kind: "boq" as const,
    },
  ];
};

/** Weight in tonnes for one rebar row: (No × Length × (Dia²/162)) / 1000. */
export const rebarWeight = (dia: number, bars: number, cutLength: number): number => {
  const d = Number(dia) || 0;
  const b = Number(bars) || 0;
  const l = Number(cutLength) || 0;
  return (b * l * ((d * d) / 162)) / 1000;
};

/* ------------------------------------------------------------------ */
/* Inline math expressions in No / L / B / H cells                     */
/* ------------------------------------------------------------------ */

/** True when the raw cell text looks like an arithmetic expression. */
export const isExpression = (raw: string): boolean => {
  const s = String(raw ?? "").trim();
  if (!s) return false;
  if (s.startsWith("=")) return true;
  return /[+\-*/×xX^()]/.test(s) && /\d/.test(s);
};

/**
 * Safely evaluate a basic arithmetic expression typed into a measurement
 * cell, e.g. "=2*4.5+0.6", "12.5/2", "(3+1)*2.5". Supports + - * / × x ^ ( )
 * and unary minus. Returns null when the text is not a valid expression.
 * No eval() — a tiny recursive-descent parser keeps this XSS-safe.
 */
export const evalExpression = (raw: string): number | null => {
  let s = String(raw ?? "").trim().replace(/,/g, "");
  if (!s) return null;
  if (s.startsWith("=")) s = s.slice(1).trim();
  if (!s) return null;
  s = s.replace(/×/g, "*").replace(/[xX](?=\d)/g, "*").replace(/\^/g, "**");
  // Reject anything that is not digits, operators, parens or dots.
  if (!/^[0-9+\-*/().\s]+$/.test(s)) return null;
  let pos = 0;
  const peek = () => s[pos];
  const parseExpr = (): number => {
    let v = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = s[pos++];
      const rhs = parseTerm();
      v = op === "+" ? v + rhs : v - rhs;
    }
    return v;
  };
  const parseTerm = (): number => {
    let v = parseFactor();
    while (peek() === "*" || peek() === "/") {
      const op = s[pos++];
      const rhs = parseFactor();
      v = op === "*" ? v * rhs : v / rhs;
    }
    return v;
  };
  const parseFactor = (): number => {
    if (peek() === "-") { pos++; return -parseFactor(); }
    if (peek() === "+") { pos++; return parseFactor(); }
    if (peek() === "(") {
      pos++;
      const v = parseExpr();
      if (peek() === ")") pos++;
      return v;
    }
    const start = pos;
    while (pos < s.length && /[0-9.]/.test(s[pos])) pos++;
    if (start === pos) throw new Error("bad token");
    return Number(s.slice(start, pos));
  };
  try {
    const v = parseExpr();
    if (pos < s.length && s.slice(pos).trim() !== "") return null;
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
};

/* ------------------------------------------------------------------ */
/* Excel-style R-reference linking across measurement rows             */
/* ------------------------------------------------------------------ */

export type MeasureField = "no" | "length" | "breadth" | "height";
export type MeasureRefField = MeasureField | "qty";

export const MEASURE_FIELD_EXPR_KEY: Record<MeasureField, "noExpr" | "lengthExpr" | "breadthExpr" | "heightExpr"> = {
  no: "noExpr",
  length: "lengthExpr",
  breadth: "breadthExpr",
  height: "heightExpr",
};

export const MEASURE_FIELD_FORMULA_KEY: Record<MeasureField, "formulaNo" | "formulaL" | "formulaB" | "formulaH"> = {
  no: "formulaNo",
  length: "formulaL",
  breadth: "formulaB",
  height: "formulaH",
};

export const measureFieldFormula = (r: MeasureRow | undefined | null, field: MeasureField): string | undefined => {
  if (!r || typeof r !== "object") return undefined;
  const v = r[MEASURE_FIELD_FORMULA_KEY[field]];
  return typeof v === "string" && v.trim() ? v : undefined;
};

export const measureFieldExpr = (r: MeasureRow | undefined | null, field: MeasureField): string | undefined => {
  if (!r || typeof r !== "object") return undefined;
  const v = r[MEASURE_FIELD_EXPR_KEY[field]];
  return typeof v === "string" && v.trim() ? v : undefined;
};

/** Raw text shown while editing a cell: R-formula wins, then plain expression. */
export const measureFieldRaw = (r: MeasureRow | undefined | null, field: MeasureField): string | undefined =>
  measureFieldFormula(r, field) ?? measureFieldExpr(r, field);

const REF_FIELD_ALIASES: Record<string, MeasureRefField> = {
  no: "no",
  n: "no",
  l: "length",
  length: "length",
  b: "breadth",
  breadth: "breadth",
  h: "height",
  height: "height",
  qty: "qty",
  quantity: "qty",
  q: "qty",
};

export const REF_FIELD_LABEL: Record<MeasureRefField, string> = {
  no: "No",
  length: "L",
  breadth: "B",
  height: "H",
  qty: "Qty",
};

const REF_TOKEN_RE = /(?<![A-Za-z0-9_])R(\d+)(?:\.(No|L|B|H|Qty|Length|Breadth|Height|Quantity|N|Q))?(?![A-Za-z0-9_])/gi;

export const hasRReference = (raw: string | undefined | null): boolean => {
  const s = String(raw ?? "");
  REF_TOKEN_RE.lastIndex = 0;
  return REF_TOKEN_RE.test(s);
};

export const extractRReferences = (raw: string | undefined | null): Array<{ row: number; field?: MeasureRefField }> => {
  const s = String(raw ?? "");
  const out: Array<{ row: number; field?: MeasureRefField }> = [];
  REF_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = REF_TOKEN_RE.exec(s)) !== null) {
    const row = Number(m[1]);
    if (!Number.isFinite(row) || row < 1) continue;
    const f = m[2] ? REF_FIELD_ALIASES[m[2].toLowerCase()] : undefined;
    out.push({ row, field: f });
  }
  return out;
};

/** Human label for a linked cell, e.g. "R1.L" (shorthand resolved to the host field). */
export const linkedCellLabel = (raw: string | undefined | null, hostField: MeasureField): string => {
  const refs = extractRReferences(raw);
  if (!refs.length) return "";
  return refs
    .map((r) => `R${r.row}.${REF_FIELD_LABEL[r.field ?? hostField]}`)
    .join(", ");
};

export type FlatMeasureRow = {
  /** 1-based global R number across all items in display order. */
  rNumber: number;
  rowId: string;
  row: MeasureRow;
};

/** Flatten measurements across items in display order (building then road). */
export const flattenMeasureRows = (
  items: Array<{ rowId: string; measurements?: MeasureRow[] }>,
): FlatMeasureRow[] => {
  const out: FlatMeasureRow[] = [];
  (Array.isArray(items) ? items : []).forEach((it) => {
    if (!it || typeof it !== "object") return;
    (Array.isArray(it.measurements) ? it.measurements : []).forEach((row) => {
      if (!row || typeof row !== "object") return;
      out.push({ rNumber: out.length + 1, rowId: it.rowId, row });
    });
  });
  return out;
};

export type ResolvedMeasureRow = MeasureRow & {
  /** True when any cell formula is circular / invalid (#REF!). */
  hasRefError?: boolean;
};

export type MeasureResolution = {
  /** rowId → resolved rows (evaluated numerics, formulas preserved). */
  byRowId: Record<string, ResolvedMeasureRow[]>;
  /** measurement id → resolved row. */
  byMeasureId: Map<string, ResolvedMeasureRow>;
  /** R number → resolved row. */
  byRNumber: Map<number, ResolvedMeasureRow>;
  /** "R1.L" style cell key → error flag. */
  cellErrors: Set<string>;
  /** measurement id → true when any of its cells has #REF!. */
  rowErrors: Set<string>;
};

const cellKeyOf = (rNumber: number, field: MeasureRefField): string => `R${rNumber}.${REF_FIELD_LABEL[field]}`;

/**
 * Resolve every R-reference formula across the whole workbook.
 * Shorthand `=R1` in column L resolves to R1.L (same field); explicit
 * `=R1.B` / `=R1.Qty` resolve to that field. Arithmetic is supported.
 * Circular or out-of-range references resolve to 0 and are flagged #REF!.
 * The returned rows keep the raw formula strings and carry evaluated
 * numerics, so they can be persisted straight into workspace_state.
 */
export const resolveMeasureFormulas = (
  items: Array<{ rowId: string; measurements?: MeasureRow[] }>,
): MeasureResolution => {
  const flat = flattenMeasureRows(items);
  const byRNumberRaw = new Map<number, FlatMeasureRow>();
  flat.forEach((f) => byRNumberRaw.set(f.rNumber, f));

  const cache = new Map<string, number>();
  const errors = new Set<string>();
  const visiting = new Set<string>();

  const resolveCell = (rNumber: number, field: MeasureRefField): number => {
    const key = cellKeyOf(rNumber, field);
    if (cache.has(key)) return cache.get(key) as number;
    if (visiting.has(key)) {
      errors.add(key);
      return 0;
    }
    const target = byRNumberRaw.get(rNumber);
    if (!target) {
      errors.add(key);
      cache.set(key, 0);
      return 0;
    }
    const row = target.row;
    if (field === "qty") {
      visiting.add(key);
      const no = resolveCell(rNumber, "no");
      const l = resolveCell(rNumber, "length");
      const b = resolveCell(rNumber, "breadth");
      const h = resolveCell(rNumber, "height");
      visiting.delete(key);
      let v: number;
      if (row.rebar) {
        const dia = Number(row.dia) || 0;
        const bars = Number(row.bars) || 0;
        const len = Number(row.cutLength) || 0;
        v = (bars * len * ((dia * dia) / 162)) / 1000;
      } else if (l === 0 && b === 0 && h === 0) {
        v = 0;
      } else {
        v = (no || 1) * (l || 1) * (b || 1) * (h || 1);
      }
      if (row.deduction) v = -v;
      // Propagate dimension errors to the Qty cell so a host referencing
      // =R<n>.Qty is flagged #REF! when any dimension of R<n> is broken.
      (["no", "length", "breadth", "height"] as MeasureRefField[]).forEach((f) => {
        if (errors.has(cellKeyOf(rNumber, f))) errors.add(key);
      });
      cache.set(key, v);
      return v;
    }
    const formula = measureFieldFormula(row, field);
    if (!formula) {
      const v = Number(row[field]) || 0;
      cache.set(key, v);
      return v;
    }
    visiting.add(key);
    /* Fresh regex per cell: resolveCell recurses inside the replacer, and a
       shared global regex's lastIndex would be clobbered by nested calls,
       silently skipping tokens in multi-reference formulas (=R1.L+R2.L). */
    const substituted = formula.replace(new RegExp(REF_TOKEN_RE.source, "gi"), (_whole, numStr: string, fieldStr?: string) => {
      const rn = Number(numStr);
      const tf: MeasureRefField = fieldStr ? (REF_FIELD_ALIASES[String(fieldStr).toLowerCase()] ?? field) : field;
      const val = resolveCell(rn, tf);
      // Round to 10dp so tiny values never render in exponent form (the
      // expression parser only accepts plain decimal notation).
      const rounded = Math.round(val * 1e10) / 1e10;
      return `(${rounded < 0 ? `0${String(rounded)}` : String(rounded)})`;
    });
    // A referenced cell that is itself broken (missing / circular) makes
    // this cell #REF! too — errors propagate through the dependency chain.
    extractRReferences(formula).forEach((ref) => {
      const tf: MeasureRefField = ref.field ?? field;
      if (errors.has(cellKeyOf(ref.row, tf))) errors.add(key);
    });
    const ev = evalExpression(substituted);
    visiting.delete(key);
    if (ev === null || !Number.isFinite(ev)) {
      errors.add(key);
      cache.set(key, 0);
      return 0;
    }
    cache.set(key, ev);
    return ev;
  };

  const byRowId: Record<string, ResolvedMeasureRow[]> = {};
  const byMeasureId = new Map<string, ResolvedMeasureRow>();
  const byRNumber = new Map<number, ResolvedMeasureRow>();
  const rowErrors = new Set<string>();

  flat.forEach((f) => {
    const r = f.row;
    /* hasRefError is a transient UI flag — never persist it into
       workspace_state (it is recomputed on every resolution). */
    const cleanRow = { ...(r as ResolvedMeasureRow) };
    delete cleanRow.hasRefError;
    const resolved: ResolvedMeasureRow = cleanRow;
    (["no", "length", "breadth", "height"] as MeasureField[]).forEach((field) => {
      const formula = measureFieldFormula(r, field);
      if (formula) {
        const v = resolveCell(f.rNumber, field);
        (resolved as Record<string, unknown>)[field] = v;
        if (errors.has(cellKeyOf(f.rNumber, field))) resolved.hasRefError = true;
      }
    });
    // Qty error propagates when any dimension cell errored.
    if (!resolved.hasRefError) {
      (["no", "length", "breadth", "height"] as MeasureField[]).forEach((field) => {
        if (errors.has(cellKeyOf(f.rNumber, field))) resolved.hasRefError = true;
      });
    }
    if (resolved.hasRefError) rowErrors.add(r.id);
    if (!byRowId[f.rowId]) byRowId[f.rowId] = [];
    byRowId[f.rowId].push(resolved);
    byMeasureId.set(r.id, resolved);
    byRNumber.set(f.rNumber, resolved);
  });

  return { byRowId, byMeasureId, byRNumber, cellErrors: errors, rowErrors };
};

/** Resolved rows for one item (falls back to the raw rows when unlinked). */
export const resolvedRowsForItem = (
  resolution: MeasureResolution | undefined | null,
  rowId: string,
  fallback: MeasureRow[] | undefined,
): ResolvedMeasureRow[] => {
  const rows = resolution?.byRowId?.[rowId];
  if (Array.isArray(rows)) return rows;
  return (Array.isArray(fallback) ? fallback : []) as ResolvedMeasureRow[];
};

/**
 * Translate an R-reference formula into a live Excel formula body (without
 * leading "=") for the Quantity_Estimate sheet. `cellOf` maps an R number +
 * field to an Excel cell address (e.g. "F8"); returns null when the formula
 * cannot be translated (missing target / circular), so callers fall back to
 * the cached evaluated value.
 */
export const translateRFormulaToExcel = (
  raw: string | undefined | null,
  hostField: MeasureField,
  cellOf: (rNumber: number, field: MeasureRefField) => string | null,
): string | null => {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  let ok = true;
  REF_TOKEN_RE.lastIndex = 0;
  const body = s.replace(REF_TOKEN_RE, (_whole, numStr: string, fieldStr?: string) => {
    const rn = Number(numStr);
    const tf: MeasureRefField = fieldStr ? (REF_FIELD_ALIASES[String(fieldStr).toLowerCase()] ?? hostField) : hostField;
    const addr = cellOf(rn, tf);
    if (!addr) {
      ok = false;
      return "0";
    }
    return addr;
  });
  if (!ok) return null;
  const cleaned = body.replace(/×/g, "*");
  // Only digits, operators, parens, dots, ^ and cell refs (letters+digits) allowed.
  if (!/^[0-9A-Za-z+*/().\s^-]+$/.test(cleaned.replace(/=/, ""))) return null;
  return cleaned.replace(/^=/, "").trim() || null;
};

/** Parse a pasted/typed cell value: plain number or arithmetic expression. */
export const parseCellNumber = (raw: string): number => {
  const s = String(raw ?? "").trim();
  if (!s) return 0;
  const plain = Number(s.replace(/,/g, ""));
  if (Number.isFinite(plain)) return plain;
  const ev = evalExpression(s);
  return ev !== null ? ev : 0;
};

/** Display value for a numeric cell: trims trailing zeros, max 4 decimals. */
export const formatCellValue = (n: number): string => {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0";
  const r = Math.round(v * 10000) / 10000;
  return String(r);
};

/**
 * Excel-like display for a No/L/B/H cell: a blank (0/unset) value renders as
 * "" (shown with a light placeholder) instead of a forced "0" users must
 * backspace over. The stored value stays numeric (0) — rowQty treats blank
 * dimensions and a blank No. as 1 whenever any dimension is entered.
 */
export const formatCellValueBlank = (n: number): string => {
  const v = Number(n) || 0;
  return v === 0 ? "" : formatCellValue(v);
};

/* ------------------------------------------------------------------ */
/* Direct Excel / Google Sheets copy-paste (Ctrl+V)                    */
/* ------------------------------------------------------------------ */

export type PastedMeasureRow = {
  description: string;
  no: number;
  length: number;
  breadth: number;
  height: number;
  remarks: string;
  deduction: boolean;
};

/**
 * Parse tab-separated text copied from Excel / Google Sheets.
 * Expected columns: Description | No | L | B | H | Remarks (Remarks optional).
 * Also tolerates comma-separated values and header rows.
 */
export const parsePastedMeasurements = (text: string): PastedMeasureRow[] => {
  const lines = String(text ?? "").split(/\r?\n/).filter((l) => l.trim() !== "");
  const out: PastedMeasureRow[] = [];
  for (const line of lines) {
    const cells = line.includes("\t") ? line.split("\t") : line.split(/[,;]/);
    const trimmed = cells.map((c) => String(c ?? "").trim());
    // Skip a header row copied from Excel.
    const joined = trimmed.join(" ").toLowerCase();
    if (/description|sub-description|location/.test(joined) && /length|breadth|height/.test(joined)) continue;
    const [desc = "", noRaw = "", lRaw = "", bRaw = "", hRaw = "", remarksRaw = ""] = trimmed;
    const no = parseCellNumber(noRaw);
    const length = parseCellNumber(lRaw);
    const breadth = parseCellNumber(bRaw);
    const height = parseCellNumber(hRaw);
    const deduction = /deduct|less/i.test(desc) || /deduct/i.test(remarksRaw);
    if (!desc && no === 0 && length === 0 && breadth === 0 && height === 0) continue;
    out.push({
      description: desc,
      no: no || 1,
      length,
      breadth,
      height,
      remarks: remarksRaw,
      deduction,
    });
  }
  return out;
};

/* ------------------------------------------------------------------ */
/* Abstract of Cost — work-head grouping                               */
/* ------------------------------------------------------------------ */

export type AocHeadId = 1 | 2 | 3 | 4 | 5;

export type AocHead = {
  id: AocHeadId;
  no: string;
  titleEn: string;
  titleNe: string;
};

export const AOC_HEADS: AocHead[] = [
  { id: 1, no: "1", titleEn: "Earthwork & Site Clearance", titleNe: "माटो खन्ने तथा साइट सफाइ" },
  { id: 2, no: "2", titleEn: "Stone / Brick Masonry & Soling", titleNe: "ढुङ्गा / इँटा गाह्रो तथा सोलिङ" },
  { id: 3, no: "3", titleEn: "Plain & Reinforced Concrete (PCC / RCC / Rebar / Formwork)", titleNe: "सादा तथा आर.सी.सी. कंक्रिट (PCC / RCC / रिबार / फर्मवर्क)" },
  { id: 4, no: "4", titleEn: "Finishing, Wood, Metal, Electrical & Sanitary", titleNe: "फिनिसिङ, काठ, मेटल, विद्युत तथा सरसफाइ" },
  { id: 5, no: "5", titleEn: "Road Sub-base, Base, Gabion & Culverts", titleNe: "सडक सब-बेस, बेस, ग्याबियन तथा कल्भर्ट" },
];

/**
 * Classify a BOQ item into one of the five AOC work heads.
 * Order matters: road-specific heads (5) are checked before generic
 * concrete/masonry so road items land in head 5, while building items
 * fall through to heads 1–4. Sheet-2 (road) items that match nothing
 * road-specific still default to head 5; sheet-1 items default to head 4
 * only when they are clearly finishing-type, otherwise head 3/2 by keyword.
 */
export const classifyAocHead = (desc: string, sheet: 1 | 2): AocHeadId => {
  const d = String(desc ?? "").toLowerCase();

  // Head 5 — road sub-base / base / gabion / culverts / drainage / roadworks
  // (incl. bituminous pavement, road maintenance, bio-engineering slope
  // protection and road pipes — mirrors specCategoryFor in specs.ts)
  if (
    /gabion|culvert|sub-?base|gsb|wbm|crusher run|water bound|macadam|hdpe|rcc np3|pipe culvert|geotextile|sub-?grade|embankment|roadway|hill side drain|landslide|sub-?surface drain|drain clearance|hand pack|cobble|bitumin|asphalt|premix|surface dressing|otta seal|prime coat|tack coat|dbm|dense bituminous|pot-?hole|patch repair|grass seed|grass slip|fascine|turfing|grass sod|broadcasting|bio-?engineering|jute netting|mulch|brush layer|palisade|seedling plantation|kerb|footpath|road marking|traffic sign/.test(d)
  ) {
    return 5;
  }

  // Head 1 — earthwork & site clearance (excavation, filling, dismantling,
  // clearing/grubbing, sand filling, canal excavation)
  if (
    /excavat|earthwork|dismantl|clearance|borrow|filling|sand filling|site clear|clearing|grubbing|demolition|vegetation|stump|canal/.test(d)
  ) {
    return 1;
  }

  // Head 3 — concrete, rebar, formwork, plum concrete
  if (
    /concrete|pcc|rcc|rebar|reinforcement|formwork|shuttering|plum concrete|20\.9|20\.1|20\.2|18\./.test(d)
  ) {
    return 3;
  }

  // Head 2 — stone / brick masonry & soling
  if (
    /masonry|soling|pointing|stone|brick|24\.21|26\./.test(d)
  ) {
    return 2;
  }

  // Head 4 — finishing, wood, metal, electrical, sanitary, painting, flooring, roofing…
  // (incl. pipes/water-supply, canal gates & lining, structural steel works)
  if (
    /plaster|paint|putty|distemper|emulsion|weathercoat|snowcem|enamel|primer|tile|flooring|granite|marble|interlock|paving|dpc|damp|tarfelt|bitumen|polythene|gypsum|ceiling|door|window|chaukhat|shutter|glass|aluminium|alu |cgi|roofing|clay tile|rolling|collapsible|chainlink|fencing|railing|truss|grill|ms |steel|led|fan|socket|switch|wiring|wire|cable|earthing|changeover|wc |water closet|wash basin|urinal|tank|cpvc|upvc|manhole|sanitary|electrical|elec|san |finishing|wood|timber|sal wood|shisham|pipe laying|hume pipe|gi pipe|di pipe|ppr pipe|pipe jointing|sluice|canal lining|head regulator|cross regulator|outlet gate|structural steel|steel fabrication|suspension bridge|steel bridge|fabrication & fixing|fabrication and fixing/.test(d)
  ) {
    return 4;
  }

  // Fallbacks by sheet: road items belong to head 5, building items to head 3.
  return sheet === 2 ? 5 : 3;
};

export type AocLine = { head: AocHead; amount: number; pct: number };

/** Group BOQ line amounts into the five AOC heads with % of direct cost. */
export const groupAoc = (
  items: Array<{ desc: string; sheet: 1 | 2; amount: number }>,
  directCost: number,
): AocLine[] => {
  const sums: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const dc = Number(directCost) || 0;
  (Array.isArray(items) ? items : []).forEach((it) => {
    if (!it || typeof it !== "object") return;
    const amt = Number(it.amount);
    sums[classifyAocHead(it.desc, it.sheet)] += Number.isFinite(amt) ? amt : 0;
  });
  return AOC_HEADS.map((head) => ({
    head,
    amount: sums[head.id] || 0,
    pct: dc > 0 ? ((sums[head.id] || 0) / dc) * 100 : 0,
  }));
};

export type AocTotals = {
  direct: number;
  tp: number;
  overhead: number;
  contingency: number;
  provisionalSum: number;
  /** Sub-Total (Exclusive of VAT) = Civil + Contingency + PS (NRs.). */
  subTotal: number;
  vatBase: number;
  vat: number;
  grand: number;
  /** User Committee public contribution (जनसहभागिता) amount in NRs. (0 in contract mode). */
  publicContribution: number;
  /** Net Municipality Payable = Grand − Public Contribution (NRs.). */
  netPayable: number;
};

/**
 * AOC statutory additions.
 * - Contract mode: the 15% Contractor Overhead & Profit and the item-level
 *   3% T&P are ALREADY embedded in each item's Final Unit Rate (Rate
 *   Analysis), so `direct` here is the Total Civil Works Cost INCLUSIVE of
 *   overhead (Σ Qty × Final Unit Rate). tp/overhead are forced to 0 so they
 *   can never be double-counted at summary level:
 *     Contingencies = (Contingency % / 100) × Total Civil Works Cost
 *     Sub-Total (Exclusive of VAT) = Civil + Contingencies + PS
 *     VAT = 13% × Sub-Total (the engine derives the base itself from the
 *     Sub-Total; the caller's vatBase is ignored in contract mode)
 *     Grand = Civil + Contingencies + PS + VAT
 * - User Committee mode (unchanged): T&P = 3% of labour and Overhead = 0%
 *   are added at summary level; contingency is on (Direct + T&P + Overhead);
 *   VAT is selective (13% on isVatable materials only, computed upstream).
 *     Grand = Direct + T&P + Overhead + Contingency + PS + VAT
 */
export const computeAocTotals = (args: {
  direct: number;
  tp: number;
  overhead: number;
  vatBase: number;
  vat: number;
  aoc: AocSettings;
  /** Execution mode — public contribution applies only in user_committee mode. */
  executionMode?: ExecutionMode;
}): AocTotals => {
  const a = args || ({} as typeof args);
  const aoc = a.aoc && typeof a.aoc === "object" ? a.aoc : DEFAULT_AOC;
  const direct = Number.isFinite(Number(a.direct)) ? Number(a.direct) : 0;
  const isContract = !executionModeConfig(a.executionMode).isUserCommittee;
  const contingencyPct = Number.isFinite(Number(aoc.contingencyPct)) ? Number(aoc.contingencyPct) : 0;
  const provisionalSum = Number.isFinite(Number(aoc.provisionalSum)) ? Number(aoc.provisionalSum) : 0;
  const vat = Number.isFinite(Number(a.vat)) ? Number(a.vat) : 0;
  const vatBase = Number.isFinite(Number(a.vatBase)) ? Number(a.vatBase) : 0;
  let tp = Number.isFinite(Number(a.tp)) ? Number(a.tp) : 0;
  let overhead = Number.isFinite(Number(a.overhead)) ? Number(a.overhead) : 0;
  let contingency: number;
  let grand: number;
  if (isContract) {
    /* Overhead & T&P already inside the Final Unit Rates — never add again. */
    tp = 0;
    overhead = 0;
    contingency = (direct * contingencyPct) / 100;
    grand = direct + contingency + provisionalSum + vat;
  } else {
    contingency = ((direct + tp + overhead) * contingencyPct) / 100;
    grand = direct + tp + overhead + contingency + provisionalSum + vat;
  }
  const publicContributionPct = clampPublicContributionPct(aoc.publicContributionPct);
  const publicContribution = executionModeConfig(a.executionMode).showPublicContribution ? (grand * publicContributionPct) / 100 : 0;
  const netPayable = grand - publicContribution;
  const subTotal = direct + contingency + provisionalSum;
  /* Contract VAT base is the Sub-Total (Exclusive of VAT) — Civil +
     Contingencies + PS — regardless of what the caller passed in, so
     every surface (UI, print, Excel) agrees. UC keeps the caller's
     selective base (vatable materials + T&P). */
  const effectiveVatBase = isContract ? subTotal : vatBase;
  return { direct, tp, overhead, contingency, provisionalSum, subTotal, vatBase: effectiveVatBase, vat, grand, publicContribution, netPayable };
};

/* ------------------------------------------------------------------ */
/* Running Bill (IPC) & Work Completion Suite                          */
/* ------------------------------------------------------------------ */

/** One running-bill (IPC) record. Quantities are keyed by BOQ row id. */
export type IpcBill = {
  id: string;
  /** Display label, e.g. "IPC-1", "IPC-2", "Final Bill". */
  label: string;
  /** Bill / certificate date (free text, DD/MM/YYYY). */
  date: string;
  /** Current-bill quantities executed in this IPC, keyed by BOQ row id. */
  quantities: Record<string, number>;
  /** Optional sub-measurement rows per BOQ item (No × L × B × H) for this IPC. */
  measurements?: Record<string, MeasureRow[]>;
  /** Per-item quantity entry mode: detailed measurement rows vs lump-sum quantity. */
  measurementMode?: Record<string, IpcMeasureMode>;
  /** BOQ row ids whose Estimate sub-measurements have already been pulled into this bill. */
  syncedRowIds?: string[];
  /** Editable deductions for this bill. */
  retentionPct: number;
  tdsPct: number;
  mobAdvanceRecovery: number;
  /** Alias of mobAdvanceRecovery (Mobilization Advance Deduction, NRs.) — kept in sync by the Tab 7 UI. */
  mobilizationAdvanceDeduction?: number;
  /** Optional note (e.g. "Work done up to chainage 0+120"). */
  note?: string;
  /* ---- Official Thekka Bill (ठेक्का सम्बन्धी बिल) header metadata ----
     All optional/additive: legacy bills without them keep working and the
     UI falls back to project/completion particulars. Contract mode only. */
  /** Contract ID, e.g. "DRM/WORKS/NCB/2083/084/12". */
  contractId?: string;
  /** Bill sequence label: "1st Running Bill" | "2nd Running Bill" | "Final Bill" … */
  billSequence?: string;
  /** Work Order Date (BS, free text DD/MM/YYYY). */
  workOrderDate?: string;
  /** Scheduled Completion Date (BS, free text). */
  scheduledCompletionDate?: string;
  /** Time Extension / Variation Date (BS, free text). */
  timeExtensionDate?: string;
  /** Actual Completion Date (BS, free text). */
  actualCompletionDate?: string;
  /** Contractor name override for this bill (falls back to completion settings). */
  contractorName?: string;
  /** Project name override for this bill (falls back to project particulars). */
  projectName?: string;
  /** Ward / location override for this bill (falls back to project particulars). */
  wardLocation?: string;
  /** Material / Equipment Advance & Other Deductions (NRs., editable). */
  otherDeductions?: number;
  /** Provisional Sum billed in THIS IPC (NRs.) — Part A of the official bill. */
  provisionalSumThisBill?: number;
  /** Cheque number shown in the receipt acknowledgement (यो बिलबमोजिम …). */
  chequeNo?: string;
  /** Cheque date shown in the receipt acknowledgement. */
  chequeDate?: string;
  /** Per-item remarks for the official 16-column IPC table, keyed by BOQ row id. */
  remarks?: Record<string, string>;
};

/** Editable header fields of the Work Completion Certificate. */
export type CompletionSettings = {
  certificateTitle: string;
  contractorName: string;
  agreementNo: string;
  agreementDate: string;
  workOrderNo: string;
  completionDate: string;
  remarks: string;
  /* ---- Official Variation Order (अनुसूची ७.१) — additive, contract mode ---- */
  /** Variation Order number (e.g. "VO-1"). */
  variationOrderNo?: string;
  /** Variation Order date (BS, free text). */
  variationOrderDate?: string;
  /** Per-item revised (variation) quantities, keyed by BOQ row id. */
  variationQuantities?: Record<string, number>;
  /** Per-item approved variation rates (NRs.), keyed by BOQ row id. */
  variationRates?: Record<string, number>;
  /** Per-item new analyzed rates for the quantity above 125% of BoQ (PPMO +25% rule). */
  voAbove25Rates?: Record<string, number>;
  /** Per-item remarks for the Variation Order / Completion Report, keyed by BOQ row id. */
  variationRemarks?: Record<string, string>;
  /* ---- Work Completion Report (कार्य स्वीकार प्रतिवेदन) header — additive ---- */
  /** Work Order Date (BS, free text). Falls back to workOrderNo / latest IPC bill. */
  workOrderDate?: string;
  /** Scheduled Completion Date (BS, free text). */
  scheduledCompletionDate?: string;
  /** Time Extension / VO Date (BS, free text). Falls back to variationOrderDate. */
  timeExtensionVoDate?: string;
  /** Actual Completion Date (BS, free text). Falls back to completionDate. */
  actualCompletionDate?: string;
  /** Justification for Variation / Savings (घटी / बढीको पुस्ट्याइँ) — free text. */
  justificationVariation?: string;
  /**
   * Provisional Sum (NRs.) used in the Variation Order totals block.
   * When undefined the AOC Provisional Sum is used; editing the VO field
   * stores an explicit override here (0 is respected).
   */
  voProvisionalSum?: number;
  /* ---- Two-stage acceptance & completion (Rules 117 & 118) — additive ---- */
  /** Work Acceptance Report date (प्रतिवेदन मिति, BS free text). */
  reportDate?: string;
  /** Defect Liability Period in days (त्रुटि सच्याउने अवधि) — default 365. */
  dlpDays?: number;
  /** DLP inspection status: "none" | "no-defects" | "rectified". */
  dlpInspectionStatus?: "none" | "no-defects" | "rectified";
  /** DLP inspection date (BS free text). */
  dlpInspectionDate?: string;
  /** DLP inspection remarks (free text). */
  dlpInspectionRemarks?: string;
};

export const DEFAULT_COMPLETION: CompletionSettings = {
  certificateTitle: "कार्य सम्पन्न प्रतिवेदन",
  contractorName: "",
  agreementNo: "",
  agreementDate: "",
  workOrderNo: "",
  completionDate: "",
  remarks: "",
  variationOrderNo: "",
  variationOrderDate: "",
  variationQuantities: {},
  variationRates: {},
  voAbove25Rates: {},
  variationRemarks: {},
  workOrderDate: "",
  scheduledCompletionDate: "",
  timeExtensionVoDate: "",
  actualCompletionDate: "",
  justificationVariation: "",
  reportDate: "",
  dlpDays: STATUTORY.DLP_DAYS,
  dlpInspectionStatus: "none",
  dlpInspectionDate: "",
  dlpInspectionRemarks: "",
};

/* ------------------------------------------------------------------ */
/* BS date helpers — DLP end date (Rules 117 & 118)                     */
/* ------------------------------------------------------------------ */

/** Days in each BS month (2080–2090) — used only for DLP date arithmetic. */
const BS_MONTH_DAYS: Record<number, number[]> = {
  2080: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2081: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2083: [31, 31, 32, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2084: [31, 31, 32, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2087: [31, 31, 32, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2088: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2089: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2090: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
};

/** Parse a BS date string ("DD/MM/YYYY", "YYYY-MM-DD" or "DD-MM-YYYY") → {y,m,d} or null. */
export const parseBsDate = (s: unknown): { y: number; m: number; d: number } | null => {
  const t = String(s ?? "").trim();
  if (!t) return null;
  const iso = t.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    const y = Number(iso[1]), m = Number(iso[2]), d = Number(iso[3]);
    return y >= 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? { y, m, d } : null;
  }
  const dmy = t.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const d = Number(dmy[1]), m = Number(dmy[2]), y = Number(dmy[3]);
    return y >= 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? { y, m, d } : null;
  }
  return null;
};

/** Add `days` to a BS date string; returns "DD/MM/YYYY" or "" when unparseable. */
export const addDaysToBsDate = (s: unknown, days: number): string => {
  const p = parseBsDate(s);
  const n = Math.trunc(Number(days));
  if (!p || !Number.isFinite(n)) return "";
  let { y, m, d } = p;
  const monthLen = (yy: number, mm: number): number => BS_MONTH_DAYS[yy]?.[mm - 1] ?? 30;
  let rem = n;
  while (rem > 0) {
    const left = monthLen(y, m) - d;
    if (rem <= left) { d += rem; rem = 0; }
    else {
      rem -= left + 1; d = 1; m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
  }
  while (rem < 0) {
    if (-rem < d) { d += rem; rem = 0; }
    else {
      rem += d; m -= 1;
      if (m < 1) { m = 12; y -= 1; }
      d = monthLen(y, m);
    }
  }
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${pad(d)}/${pad(m)}/${y}`;
};

/** Final Bill settings — retention release & defect liability period (DLP). */
export type FinalBillSettings = {
  /** Retention money released with the Final Bill (NRs.). */
  retentionRelease: number;
  /** Retention money still held back after the Final Bill (NRs.). */
  retentionHeld: number;
  /** Defect Liability Period in months (e.g. 12). */
  dlpMonths: number;
  /** Other final adjustments (NRs., +/−). */
  otherAdjustments: number;
  /** Final bill date (free text, DD/MM/YYYY). */
  finalBillDate: string;
  /** Final bill remarks. */
  finalBillRemarks: string;
};

export const DEFAULT_FINAL_BILL: FinalBillSettings = {
  retentionRelease: 0,
  retentionHeld: 0,
  dlpMonths: STATUTORY.DLP_MONTHS,
  otherAdjustments: 0,
  finalBillDate: "",
  finalBillRemarks: "",
};

/**
 * Contract-mode IPC defaults (Retention 5% / TDS 1.5%). UC bills must
 * use `ipcDeductionsForMode("user_committee")` (0/0) — never these.
 */
export const DEFAULT_IPC_SETTINGS = { retentionPct: STATUTORY.RETENTION_PCT, tdsPct: STATUTORY.TDS_PCT, mobAdvanceRecovery: 0 };

/** A BOQ line as seen by the IPC / Completion modules. */
export type IpcBoqItem = {
  rowId: string;
  desc: string;
  unit: string;
  /** Agreement / estimate quantity (BOQ quantity). */
  qty: number;
  /** Unit rate (NRs.). */
  rate: number;
  /**
   * Original Tab 2 (Quantity Estimate) row ids merged into this consolidated
   * line, in first-seen order. Absent/singleton for unconsolidated items.
   * IPC quantities, measurements, quoted rates and variation entries stay
   * keyed by these source ids in saved workspace_state — consolidation is a
   * display/aggregation layer only, so legacy bills keep working unchanged.
   */
  sourceRowIds?: string[];
  /**
   * Master Specification id (master_settings.specifications.spec_id)
   * resolved for this line — additive/optional, derived at build time
   * (never persisted, never a replacement for the norm code). Absent for
   * legacy items without a specification match.
   */
  spec_id?: string;
  /**
   * Individual Tab 2 measurement entries merged into this line (screen-only
   * AoC verification sub-rows). Derived at consolidation time — never
   * persisted to workspace_state and never printed.
   */
  breakdownSources?: BreakdownSource[];
};

/** Source Tab 2 row ids behind a (possibly consolidated) BOQ item. */
export const boqSourceIds = (item: IpcBoqItem | undefined | null): string[] => {
  if (!item || typeof item !== "object") return [];
  const src = Array.isArray(item.sourceRowIds) ? item.sourceRowIds.filter((s) => typeof s === "string" && s !== "") : [];
  if (src.length) return Array.from(new Set(src));
  return item.rowId ? [item.rowId] : [];
};

/** Normalized description key for consolidation grouping (trim/collapse/lowercase). */
const normalizeBoqDescKey = (desc: unknown): string =>
  String(desc ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** Normalized unit key for consolidation grouping. */
const normalizeBoqUnitKey = (unit: unknown): string => String(unit ?? "").trim().toLowerCase();

/** Rate key for consolidation grouping — paise precision (2dp) so float noise never splits identical rates. */
const boqRateKey = (rate: unknown): string => String(Math.round((Number(rate) || 0) * 100));

/**
 * Consolidate identical BOQ items into single lines (AoC Tab 4 / BoQ Tab 5).
 * Grouping key: normalized description (norm code + work description) +
 * normalized unit + rate. Quantities are summed (deductions net against
 * additions), first-seen order is preserved, and every original Tab 2 row
 * id is retained in `sourceRowIds` so downstream IPC/Completion aggregation
 * and saved quoted rates keep working. Items with different rates stay
 * separate. Σ qty × rate is mathematically identical before and after.
 */
export const consolidateBoqItems = (items: IpcBoqItem[]): IpcBoqItem[] => {
  const list = Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : [];
  const groups = new Map<string, IpcBoqItem>();
  list.forEach((it) => {
    const qty = Number.isFinite(Number(it.qty)) ? Number(it.qty) : 0;
    const rate = Number.isFinite(Number(it.rate)) ? Number(it.rate) : 0;
    const key = `${normalizeBoqDescKey(it.desc)}|${normalizeBoqUnitKey(it.unit)}|${boqRateKey(rate)}`;
    const sources = boqSourceIds(it);
    const existing = groups.get(key);
    if (existing) {
      existing.qty += qty;
      const merged = Array.from(new Set([...(existing.sourceRowIds || []), ...sources]));
      existing.sourceRowIds = merged;
      /* Preserve every contributing Tab 2 entry (in first-seen order) so
         Tab 4 can expand the consolidated line for on-screen verification. */
      const incoming = Array.isArray(it.breakdownSources) ? it.breakdownSources : [];
      if (incoming.length) {
        existing.breakdownSources = [...(existing.breakdownSources || []), ...incoming];
      }
    } else {
      groups.set(key, {
        ...it,
        qty,
        rate,
        sourceRowIds: sources,
        breakdownSources: Array.isArray(it.breakdownSources) ? [...it.breakdownSources] : undefined,
      });
    }
  });
  return Array.from(groups.values());
};

export type IpcItemCalc = {
  item: IpcBoqItem;
  agreementQty: number;
  previousQty: number;
  currentQty: number;
  upToDateQty: number;
  remainingQty: number;
  agreementAmount: number;
  previousAmount: number;
  currentAmount: number;
  upToDateAmount: number;
  remainingAmount: number;
};

/** How a BOQ item's quantity is entered in an IPC: detailed rows or a lump sum. */
export type IpcMeasureMode = "rows" | "lump";

/** Effective entry mode for one item in one bill (explicit mode wins; rows imply "rows"). */
export const ipcItemMode = (bill: IpcBill | undefined, rowId: string): IpcMeasureMode => {
  const m = bill?.measurementMode?.[rowId];
  if (m === "rows" || m === "lump") return m;
  const rows = bill?.measurements?.[rowId];
  return Array.isArray(rows) && rows.length > 0 ? "rows" : "lump";
};

/**
 * Quantity of one item executed in one bill ("This Bill Qty").
 * Rows mode → sum of the No×L×B×H sub-measurements; lump mode → the typed quantity.
 */
export const ipcEffectiveQty = (bill: IpcBill | undefined, rowId: string): number => {
  if (!bill) return 0;
  if (ipcItemMode(bill, rowId) === "rows") return measuredTotal(bill.measurements?.[rowId]);
  const q = Number(bill.quantities?.[rowId]);
  return Number.isFinite(q) ? q : 0;
};

/**
 * Effective entry mode for a (possibly consolidated) BOQ item in one bill.
 * Consolidated lines aggregate several Tab 2 source rows: "rows" wins when
 * ANY source is in rows mode (or carries measurement rows), so the detailed
 * sub-measurements of every merged source keep counting.
 */
export const ipcItemModeForItem = (bill: IpcBill | undefined, item: IpcBoqItem | undefined | null): IpcMeasureMode => {
  const ids = boqSourceIds(item);
  if (!ids.length) return "lump";
  if (ids.length === 1) return ipcItemMode(bill, ids[0]);
  let anyRows = false;
  let anyLump = false;
  ids.forEach((id) => {
    if (ipcItemMode(bill, id) === "rows") anyRows = true;
    else anyLump = true;
  });
  if (anyRows) return "rows";
  return anyLump ? "lump" : "rows";
};

/**
 * Quantity of a (possibly consolidated) BOQ item executed in one bill.
 * Sums the effective quantity of every source Tab 2 row behind the line —
 * saved IPC quantities/measurements stay keyed by the original row ids.
 */
export const ipcEffectiveQtyForItem = (bill: IpcBill | undefined, item: IpcBoqItem | undefined | null): number => {
  if (!bill) return 0;
  const ids = boqSourceIds(item);
  if (!ids.length) return 0;
  if (ids.length === 1) return ipcEffectiveQty(bill, ids[0]);
  return ids.reduce((s, id) => s + ipcEffectiveQty(bill, id), 0);
};

/** Deep-clone Estimate measurement rows with fresh ids (the IPC starting template). */
export const cloneMeasureRows = (rows: MeasureRow[] | undefined, makeId: () => string): MeasureRow[] =>
  (Array.isArray(rows) ? rows : [])
    .filter((r) => !!r && typeof r === "object")
    .map((r) => ({ ...r, id: makeId() }));

/** Create a new IPC bill pre-filled with cloned Estimate sub-measurements. */
export const buildIpcBillFromEstimate = (args: {
  id: string;
  label: string;
  estimateMeasurements: Record<string, MeasureRow[]>;
  makeId: () => string;
  /** Execution mode — drives Retention/TDS defaults (UC 0/0, Contract 5/1.5). */
  executionMode?: ExecutionMode;
}): IpcBill => {
  const ded = ipcDeductionsForMode(args.executionMode ?? "contract");
  const measurements: Record<string, MeasureRow[]> = {};
  const quantities: Record<string, number> = {};
  const measurementMode: Record<string, IpcMeasureMode> = {};
  const syncedRowIds: string[] = [];
  Object.entries(args.estimateMeasurements || {}).forEach(([rowId, rows]) => {
    if (!Array.isArray(rows) || !rows.length) return;
    const cloned = cloneMeasureRows(rows, args.makeId);
    measurements[rowId] = cloned;
    quantities[rowId] = measuredTotal(cloned);
    measurementMode[rowId] = "rows";
    syncedRowIds.push(rowId);
  });
  return {
    id: args.id,
    label: args.label,
    date: "",
    quantities,
    measurements,
    measurementMode,
    syncedRowIds,
    retentionPct: ded.retentionPct,
    tdsPct: ded.tdsPct,
    mobAdvanceRecovery: 0,
    note: "",
  };
};

/**
 * Additively pull Estimate sub-measurements into an existing bill.
 * Items already entered (rows present, lump quantity typed, or previously synced)
 * are never overwritten — only untouched items receive the Estimate template.
 */
export const syncBillFromEstimate = (
  bill: IpcBill,
  estimateMeasurements: Record<string, MeasureRow[]>,
  makeId: () => string,
): { bill: IpcBill; added: number } => {
  const synced = new Set(bill.syncedRowIds || []);
  const measurements = { ...(bill.measurements || {}) };
  const quantities = { ...(bill.quantities || {}) };
  const measurementMode = { ...(bill.measurementMode || {}) };
  let added = 0;
  Object.entries(estimateMeasurements || {}).forEach(([rowId, rows]) => {
    if (synced.has(rowId)) return;
    synced.add(rowId);
    const existingRows = bill.measurements?.[rowId];
    const hasRows = Array.isArray(existingRows) && existingRows.length > 0;
    const hasLumpQty = Number(bill.quantities?.[rowId]) > 0;
    if (hasRows || hasLumpQty || !Array.isArray(rows) || !rows.length) return;
    const cloned = cloneMeasureRows(rows, makeId);
    measurements[rowId] = cloned;
    quantities[rowId] = measuredTotal(cloned);
    measurementMode[rowId] = "rows";
    added += 1;
  });
  if (added === 0 && synced.size === (bill.syncedRowIds || []).length) return { bill, added: 0 };
  return { bill: { ...bill, measurements, quantities, measurementMode, syncedRowIds: [...synced] }, added };
};

/**
 * Stable content signature of a measurement row (everything except its id).
 * Used to detect which Estimate rows are already present in an IPC bill so
 * a pull can append only genuinely new rows without duplicating edited ones.
 */
export const measureRowSignature = (r: MeasureRow): string =>
  [
    String(r.description ?? "").trim(),
    Number(r.no) || 0,
    Number(r.length) || 0,
    Number(r.breadth) || 0,
    Number(r.height) || 0,
    r.deduction ? 1 : 0,
    String(r.remarks ?? "").trim(),
    r.rebar ? 1 : 0,
    Number(r.dia) || 0,
    Number(r.bars) || 0,
    Number(r.cutLength) || 0,
  ].join("|");

/**
 * Pull Estimate sub-measurement rows into ONE IPC item.
 * - mode "add": appends only Estimate rows whose content signature is not
 *   already present in the IPC rows — edited IPC rows are never overwritten
 *   or duplicated. Ideal when new rows were added to the Estimate later.
 * - mode "replace": discards the IPC rows and installs a fresh deep clone
 *   of the Estimate rows (caller must confirm with the user first).
 * Either way the item switches to "rows" mode and its lump quantity is
 * refreshed to the row total.
 */
export const pullEstimateRowsIntoBill = (
  bill: IpcBill,
  rowId: string,
  estimateRows: MeasureRow[] | undefined,
  makeId: () => string,
  mode: "add" | "replace",
): { bill: IpcBill; added: number } => {
  const incoming = (Array.isArray(estimateRows) ? estimateRows : []).filter(
    (r) => !!r && typeof r === "object",
  );
  if (!incoming.length) return { bill, added: 0 };
  const existing = Array.isArray(bill.measurements?.[rowId]) ? bill.measurements[rowId] : [];
  let nextRows: MeasureRow[];
  let added = 0;
  if (mode === "replace") {
    nextRows = cloneMeasureRows(incoming, makeId);
    added = nextRows.length;
  } else {
    const seen = new Set(existing.map(measureRowSignature));
    const fresh = incoming.filter((r) => {
      const sig = measureRowSignature(r);
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    });
    if (!fresh.length) return { bill, added: 0 };
    nextRows = [...existing, ...cloneMeasureRows(fresh, makeId)];
    added = fresh.length;
  }
  const synced = new Set(bill.syncedRowIds || []);
  synced.add(rowId);
  return {
    bill: {
      ...bill,
      measurements: { ...(bill.measurements || {}), [rowId]: nextRows },
      quantities: { ...(bill.quantities || {}), [rowId]: measuredTotal(nextRows) },
      measurementMode: { ...(bill.measurementMode || {}), [rowId]: "rows" as IpcMeasureMode },
      syncedRowIds: [...synced],
    },
    added,
  };
};

/**
 * Auto-populate an IPC bill: for every item whose IPC sub-measurements are
 * empty/uninitialized, deep-clone the Estimate Measurement Sheet rows.
 * Items that already have IPC rows (or a typed lump quantity) are left
 * untouched. Returns the (possibly unchanged) bill and how many items were
 * auto-cloned.
 */
export const autoCloneMissingIpcRows = (
  bill: IpcBill,
  estimateMeasurements: Record<string, MeasureRow[]>,
  makeId: () => string,
): { bill: IpcBill; added: number } => {
  const measurements = { ...(bill.measurements || {}) };
  const quantities = { ...(bill.quantities || {}) };
  const measurementMode = { ...(bill.measurementMode || {}) };
  const synced = new Set(bill.syncedRowIds || []);
  let added = 0;
  Object.entries(estimateMeasurements || {}).forEach(([rowId, rows]) => {
    if (!Array.isArray(rows) || !rows.length) return;
    const existing = bill.measurements?.[rowId];
    const hasRows = Array.isArray(existing) && existing.length > 0;
    /* An explicitly-present empty array means the user deliberately
       cleared this item's IPC rows — never resurrect them on open. */
    const userCleared = Array.isArray(existing) && existing.length === 0;
    const hasLumpQty = Number(bill.quantities?.[rowId]) > 0;
    if (hasRows || userCleared || hasLumpQty) return;
    const cloned = cloneMeasureRows(rows, makeId);
    if (!cloned.length) return;
    measurements[rowId] = cloned;
    quantities[rowId] = measuredTotal(cloned);
    measurementMode[rowId] = "rows";
    synced.add(rowId);
    added += 1;
  });
  if (added === 0) return { bill, added: 0 };
  return {
    bill: { ...bill, measurements, quantities, measurementMode, syncedRowIds: [...synced] },
    added,
  };
};

/** Sum of quantities for a row id across all bills before `beforeIndex`. */
export const ipcPreviousQty = (bills: IpcBill[], beforeIndex: number, rowId: string): number => {
  const list = Array.isArray(bills) ? bills : [];
  const idx = Number(beforeIndex) || 0;
  let s = 0;
  for (let i = 0; i < idx && i < list.length; i++) {
    s += ipcEffectiveQty(list[i], rowId);
  }
  return s;
};

/** Sum of a (possibly consolidated) item's quantities across all bills before `beforeIndex`. */
export const ipcPreviousQtyForItem = (bills: IpcBill[], beforeIndex: number, item: IpcBoqItem | undefined | null): number => {
  const list = Array.isArray(bills) ? bills : [];
  const idx = Number(beforeIndex) || 0;
  let s = 0;
  for (let i = 0; i < idx && i < list.length; i++) {
    s += ipcEffectiveQtyForItem(list[i], item);
  }
  return s;
};

/** Per-item IPC calculation for the bill at `billIndex`. */
export const computeIpcItems = (items: IpcBoqItem[], bills: IpcBill[], billIndex: number): IpcItemCalc[] => {
  const list = Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : [];
  const billList = Array.isArray(bills) ? bills : [];
  const bill = billList[billIndex];
  return list.map((item) => {
    const agreementQty = Number.isFinite(Number(item.qty)) ? Number(item.qty) : 0;
    const previousQty = ipcPreviousQtyForItem(billList, billIndex, item);
    const currentQty = ipcEffectiveQtyForItem(bill, item);
    const upToDateQty = previousQty + currentQty;
    const remainingQty = agreementQty - upToDateQty;
    const rate = Number.isFinite(Number(item.rate)) ? Number(item.rate) : 0;
    return {
      item,
      agreementQty,
      previousQty,
      currentQty,
      upToDateQty,
      remainingQty,
      agreementAmount: agreementQty * rate,
      previousAmount: previousQty * rate,
      currentAmount: currentQty * rate,
      upToDateAmount: upToDateQty * rate,
      remainingAmount: remainingQty * rate,
    };
  });
};

export type IpcSummary = {
  agreementTotal: number;
  previousGross: number;
  currentGross: number;
  upToDateGross: number;
  vat: number;
  retention: number;
  tds: number;
  mobAdvanceRecovery: number;
  netPayable: number;
  previousCertified: number;
  /** User Committee public contribution (जनसहभागिता) deducted from this bill (NRs.). */
  publicContribution: number;
  /** Net Municipality Payable after public contribution (NRs.). */
  netMunicipalityPayable: number;
};

/**
 * Thekka Bill (Contractor Payment Certificate) summary for one IPC.
 * - Gross Work Done (Up-to-Date) = Σ up-to-date qty × rate
 * - Previous Certified Amount = gross of all earlier bills (their up-to-date totals)
 * - Current Gross = Up-to-Date Gross − Previous Certified
 * - VAT 13% per active mode: "full" → 13% of current gross; "selective" → 13% of
 *   the vatable share of current gross (vatableShare 0–1, default 1 = full).
 * - Retention / TDS are % of current gross; Mobilization Advance Recovery is NRs.
 * - Net Payable = Current Gross + VAT − Retention − TDS − Mob. Advance Recovery
 */
export const computeIpcSummary = (args: {
  items: IpcItemCalc[];
  bills: IpcBill[];
  billIndex: number;
  vatMode: "selective" | "full";
  vatableShare?: number;
  /** Execution mode — user_committee deducts the public contribution from each bill. */
  executionMode?: ExecutionMode;
  /** Public Contribution % (जनसहभागिता) — user_committee mode only, clamped 0–30. */
  publicContributionPct?: number;
}): IpcSummary => {
  const a = args || ({} as typeof args);
  const items = Array.isArray(a.items) ? a.items : [];
  const bills = Array.isArray(a.bills) ? a.bills : [];
  const billIndex = Number(a.billIndex) || 0;
  // Execution mode (chosen on the Dashboard) is authoritative for VAT: User Committee -> Selective, Contract -> Full.
  const vatMode = a.executionMode ? executionModeConfig(a.executionMode).vatMode : a.vatMode;
  const bill = bills[billIndex];
  const num = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const agreementTotal = items.reduce((s, c) => s + num(c?.agreementAmount), 0);
  const upToDateGross = items.reduce((s, c) => s + num(c?.upToDateAmount), 0);
  const currentGross = items.reduce((s, c) => s + num(c?.currentAmount), 0);
  let previousCertified = 0;
  for (let i = 0; i < billIndex && i < bills.length; i++) {
    previousCertified += items.reduce((s, c) => {
      const q = ipcEffectiveQtyForItem(bills[i], c?.item);
      return s + q * num(c?.item?.rate);
    }, 0);
  }
  const share = vatMode === "full" ? 1 : Math.min(1, Math.max(0, Number.isFinite(Number(a.vatableShare)) ? Number(a.vatableShare) : 1));
  const vat = currentGross * share * (STATUTORY.VAT_PCT / 100);
  /* Missing deductions fall back to the mode's statutory defaults
     (UC 0/0, Contract 5/1.5) — never to contract values in UC mode. */
  const ded = ipcDeductionsForMode(a.executionMode ?? "contract");
  const retentionPct = Number.isFinite(Number(bill?.retentionPct)) ? Number(bill!.retentionPct) : ded.retentionPct;
  const tdsPct = Number.isFinite(Number(bill?.tdsPct)) ? Number(bill!.tdsPct) : ded.tdsPct;
  const mobAdvanceRecovery = Number.isFinite(Number(bill?.mobAdvanceRecovery)) ? Number(bill!.mobAdvanceRecovery) : 0;
  const retention = (currentGross * retentionPct) / 100;
  const tds = (currentGross * tdsPct) / 100;
  const netPayable = currentGross + vat - retention - tds - mobAdvanceRecovery;
  const publicContributionPct = clampPublicContributionPct(a.publicContributionPct ?? STATUTORY.PUBLIC_CONTRIBUTION_DEFAULT_PCT);
  const publicContribution = executionModeConfig(a.executionMode).showPublicContribution ? (netPayable * publicContributionPct) / 100 : 0;
  const netMunicipalityPayable = netPayable - publicContribution;
  return {
    agreementTotal,
    previousGross: previousCertified,
    currentGross,
    upToDateGross,
    vat,
    retention,
    tds,
    mobAdvanceRecovery,
    netPayable,
    previousCertified,
    publicContribution,
    netMunicipalityPayable,
  };
};

export type CompletionItemCalc = {
  item: IpcBoqItem;
  agreementQty: number;
  executedQty: number;
  variationQty: number;
  agreementAmount: number;
  executedAmount: number;
  variationAmount: number;
  variationPct: number;
};

/** Work Completion / Variation comparison: Agreement vs As-Executed (up-to-date of last bill). */
export const computeCompletionItems = (items: IpcBoqItem[], bills: IpcBill[]): CompletionItemCalc[] => {
  const list = Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : [];
  const billList = Array.isArray(bills) ? bills : [];
  const lastIndex = billList.length - 1;
  return list.map((item) => {
    const agreementQty = Number.isFinite(Number(item.qty)) ? Number(item.qty) : 0;
    const executedQty = lastIndex >= 0 ? ipcPreviousQtyForItem(billList, billList.length, item) : 0;
    const rate = Number.isFinite(Number(item.rate)) ? Number(item.rate) : 0;
    const agreementAmount = agreementQty * rate;
    const executedAmount = executedQty * rate;
    const variationQty = executedQty - agreementQty;
    const variationAmount = executedAmount - agreementAmount;
    const variationPct = agreementQty !== 0 ? (variationQty / agreementQty) * 100 : 0;
    return { item, agreementQty, executedQty, variationQty, agreementAmount, executedAmount, variationAmount, variationPct };
  });
};

export type CompletionTotals = {
  agreementTotal: number;
  executedTotal: number;
  variationTotal: number;
  variationPct: number;
  excessTotal: number;
  savingTotal: number;
};

export const computeCompletionTotals = (rows: CompletionItemCalc[]): CompletionTotals => {
  const list = Array.isArray(rows) ? rows : [];
  const num = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const agreementTotal = list.reduce((s, r) => s + num(r?.agreementAmount), 0);
  const executedTotal = list.reduce((s, r) => s + num(r?.executedAmount), 0);
  const variationTotal = executedTotal - agreementTotal;
  const excessTotal = list.reduce((s, r) => s + (num(r?.variationAmount) > 0 ? num(r?.variationAmount) : 0), 0);
  const savingTotal = list.reduce((s, r) => s + (num(r?.variationAmount) < 0 ? num(r?.variationAmount) : 0), 0);
  return {
    agreementTotal,
    executedTotal,
    variationTotal,
    variationPct: agreementTotal !== 0 ? (variationTotal / agreementTotal) * 100 : 0,
    excessTotal,
    savingTotal,
  };
};

/** Master Executive Summary figures across the whole suite. */
export type ExecutiveSummary = {
  agreementAmount: number;
  totalBilledGross: number;
  totalVat: number;
  totalRetention: number;
  totalTds: number;
  totalMobRecovery: number;
  netPaid: number;
  physicalProgressPct: number;
  financialProgressPct: number;
  /** Total User Committee public contribution (जनसहभागिता) across all bills (NRs.). */
  totalPublicContribution: number;
  /** Net Municipality Payable across all bills (NRs.). */
  netMunicipalityPayable: number;
};

export const computeExecutiveSummary = (args: {
  items: IpcBoqItem[];
  bills: IpcBill[];
  vatMode: "selective" | "full";
  vatableShare?: number;
  executionMode?: ExecutionMode;
  publicContributionPct?: number;
}): ExecutiveSummary => {
  const a = args || ({} as typeof args);
  const items = Array.isArray(a.items) ? a.items.filter((it) => !!it && typeof it === "object") : [];
  const bills = Array.isArray(a.bills) ? a.bills : [];
  const { vatMode, vatableShare, executionMode, publicContributionPct } = a;
  const num = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const agreementAmount = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0);
  let totalBilledGross = 0;
  let totalVat = 0;
  let totalRetention = 0;
  let totalTds = 0;
  let totalMobRecovery = 0;
  let netPaid = 0;
  let totalPublicContribution = 0;
  let netMunicipalityPayable = 0;
  bills.forEach((_, i) => {
    const calcs = computeIpcItems(items, bills, i);
    const sum = computeIpcSummary({ items: calcs, bills, billIndex: i, vatMode, vatableShare, executionMode, publicContributionPct });
    totalBilledGross += sum.currentGross;
    totalVat += sum.vat;
    totalRetention += sum.retention;
    totalTds += sum.tds;
    totalMobRecovery += sum.mobAdvanceRecovery;
    netPaid += sum.netPayable;
    totalPublicContribution += sum.publicContribution;
    netMunicipalityPayable += sum.netMunicipalityPayable;
  });
  const executed = computeCompletionItems(items, bills);
  const executedTotal = executed.reduce((s, r) => s + num(r?.executedAmount), 0);
  const totalAgreementQty = items.reduce((s, it) => s + num(it.qty), 0);
  const totalExecutedQty = executed.reduce((s, r) => s + num(r?.executedQty), 0);
  return {
    agreementAmount,
    totalBilledGross,
    totalVat,
    totalRetention,
    totalTds,
    totalMobRecovery,
    netPaid,
    physicalProgressPct: totalAgreementQty !== 0 ? (totalExecutedQty / totalAgreementQty) * 100 : 0,
    financialProgressPct: agreementAmount !== 0 ? (executedTotal / agreementAmount) * 100 : 0,
    totalPublicContribution,
    netMunicipalityPayable,
  };
};

/* ------------------------------------------------------------------ */
/* Final Bill Statement (अन्तिम बिल)                                    */
/* ------------------------------------------------------------------ */

/** Final Bill figures derived from all running bills + retention release settings. */
export type FinalBillCalc = {
  /** Total gross work done value across all IPCs (NRs.). */
  totalGross: number;
  /** Total VAT paid across all IPCs (NRs.). */
  totalVat: number;
  /** Total retention deducted across all IPCs (NRs.). */
  totalRetention: number;
  /** Total TDS deducted across all IPCs (NRs.). */
  totalTds: number;
  /** Total mobilization advance recovered across all IPCs (NRs.). */
  totalMobRecovery: number;
  /** Net paid through running bills (NRs.). */
  netPaidRunning: number;
  /** Retention released with the Final Bill (NRs.). */
  retentionRelease: number;
  /** Retention still held back (NRs.). */
  retentionHeld: number;
  /** Other final adjustments (NRs., +/−). */
  otherAdjustments: number;
  /** Final payable amount with the Final Bill (NRs.). */
  finalPayable: number;
  /** Total contract value settled (net paid + final payable) (NRs.). */
  totalSettled: number;
  /** Defect Liability Period in months. */
  dlpMonths: number;
  /** Total User Committee public contribution (जनसहभागिता) across all bills (NRs.). */
  totalPublicContribution: number;
  /** Net Municipality Payable across all bills (NRs.). */
  netMunicipalityPayable: number;
};

/**
 * Final Bill Statement: settles the whole contract.
 * Final Payable = Retention Release + Other Adjustments
 * (running bills have already paid gross + VAT − retention − TDS − mob. recovery).
 */
export const computeFinalBill = (args: {
  items: IpcBoqItem[];
  bills: IpcBill[];
  vatMode: "selective" | "full";
  vatableShare?: number;
  settings: FinalBillSettings;
  executionMode?: ExecutionMode;
  publicContributionPct?: number;
}): FinalBillCalc => {
  const a = args || ({} as typeof args);
  const items = Array.isArray(a.items) ? a.items : [];
  const bills = Array.isArray(a.bills) ? a.bills : [];
  const settings = a.settings && typeof a.settings === "object" ? a.settings : DEFAULT_FINAL_BILL;
  const { vatMode, vatableShare, executionMode, publicContributionPct } = a;
  const exec = computeExecutiveSummary({ items, bills, vatMode, vatableShare, executionMode, publicContributionPct });
  const retentionRelease = Number.isFinite(Number(settings.retentionRelease)) ? Number(settings.retentionRelease) : 0;
  const retentionHeld = Number.isFinite(Number(settings.retentionHeld)) ? Number(settings.retentionHeld) : 0;
  const otherAdjustments = Number.isFinite(Number(settings.otherAdjustments)) ? Number(settings.otherAdjustments) : 0;
  const finalPayable = retentionRelease + otherAdjustments;
  return {
    totalGross: exec.totalBilledGross,
    totalVat: exec.totalVat,
    totalRetention: exec.totalRetention,
    totalTds: exec.totalTds,
    totalMobRecovery: exec.totalMobRecovery,
    netPaidRunning: exec.netPaid,
    retentionRelease,
    retentionHeld,
    otherAdjustments,
    finalPayable,
    totalSettled: exec.netPaid + finalPayable,
    dlpMonths: Number.isFinite(Number(settings.dlpMonths)) ? Number(settings.dlpMonths) : STATUTORY.DLP_MONTHS,
    totalPublicContribution: exec.totalPublicContribution,
    netMunicipalityPayable: exec.netMunicipalityPayable,
    };
  };
  
  /* ------------------------------------------------------------------ */
  /* Contract BOQ (ठेक्का BOQ) — Contractor Quoted Rates                  */
  /* ------------------------------------------------------------------ */
  
  /** A BOQ line in the Contract BOQ: departmental rate kept for reference,
   *  `rate` carries the Contractor Quoted Rate that drives all billing. */
  export type ContractBoqItem = IpcBoqItem & {
    /** Departmental Estimate Rate (NRs.) — read-only reference. */
    deptRate: number;
  };
  
  export type ContractBoqCalc = {
    items: ContractBoqItem[];
    /** Σ Agreement Qty × Quoted Rate (NRs.). */
    subtotal: number;
    /** 13% VAT on the agreement subtotal (NRs.). */
    vat: number;
    /** Total Contract Agreement Amount incl. VAT (NRs.). */
    grandTotal: number;
    /** Σ Agreement Qty × Departmental Rate (NRs.) — for variance display. */
    deptSubtotal: number;
    /** Quoted vs departmental variance (%). */
    variancePct: number;
    /** User Committee public contribution (जनसहभागिता) amount (NRs.; 0 in contract mode). */
    publicContribution: number;
    /** Net Municipality Payable = Grand Total − Public Contribution (NRs.). */
    netPayable: number;
  };
  
  /**
   * Build the Contract BOQ from departmental estimate items + quoted rates.
   * Items without an explicit quoted rate fall back to the departmental rate,
   * so existing workbooks bill exactly as before until rates are entered.
   */
  export const computeContractBoq = (
    deptItems: IpcBoqItem[],
    quotedRates: Record<string, number> | undefined,
    opts?: { executionMode?: ExecutionMode; publicContributionPct?: number; vatableShare?: number },
  ): ContractBoqCalc => {
    const num = (v: unknown): number => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const source = Array.isArray(deptItems) ? deptItems.filter((it) => !!it && typeof it === "object") : [];
    /* Resolve each source row's departmental + quoted rate FIRST (quoted
       rates stay keyed by the original Tab 2 row ids in saved state), then
       consolidate identical lines. Grouping key exactly matches
       consolidateBoqItems — normalized description + unit + resolved rate
       (deptRate deliberately excluded, so identical items differing only
       in departmental rate merge into one accumulated row). Final rate
       preference: quoted rate if available & >0, else deptRate (first-seen
       row) — rates are never averaged. Σ qty × rate is unchanged. */
    const resolved: ContractBoqItem[] = source.map((it) => {
      // Idempotent: if the input already carries a departmental rate (e.g. a
      // previous ContractBoqItem whose `rate` is the quoted rate), prefer it.
      const carried = (it as ContractBoqItem).deptRate;
      const deptRate = Number.isFinite(Number(carried)) ? Number(carried) : num(it.rate);
      const q = quotedRates?.[it.rowId];
      // A stored 0 means "cleared" — fall back to the departmental rate.
      const quoted = Number.isFinite(Number(q)) && Number(q) > 0 ? Number(q) : deptRate;
      return {
        ...it,
        qty: num(it.qty),
        rate: quoted,
        deptRate,
        sourceRowIds: boqSourceIds(it),
        breakdownSources: Array.isArray(it.breakdownSources) ? [...it.breakdownSources] : undefined,
      };
    });
    const groups = new Map<string, ContractBoqItem>();
    resolved.forEach((it) => {
      // Rate preference: quoted rate if available & >0, else deptRate — never averaged.
      const key = `${normalizeBoqDescKey(it.desc)}|${normalizeBoqUnitKey(it.unit)}|${boqRateKey(it.rate)}`;
      const existing = groups.get(key);
      if (existing) {
        existing.qty += num(it.qty);
        existing.sourceRowIds = Array.from(new Set([...(existing.sourceRowIds || []), ...(it.sourceRowIds || [])]));
        /* Keep every Tab 2 entry behind the merged line (screen-only AoC
           verification) — amounts stay at the departmental rate. */
        const incoming = Array.isArray(it.breakdownSources) ? it.breakdownSources : [];
        if (incoming.length) {
          existing.breakdownSources = [...(existing.breakdownSources || []), ...incoming];
        }
      } else {
        groups.set(key, { ...it });
      }
    });
    const items: ContractBoqItem[] = Array.from(groups.values());
    const subtotal = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0);
    const deptSubtotal = items.reduce((s, it) => s + num(it.qty) * num(it.deptRate), 0);
    // VAT follows the Dashboard-chosen execution mode: Contract -> Full 13% on subtotal;
    // User Committee -> Selective 13% on the vatable share only (mirrors computeIpcSummary).
    const vatableShare = Math.min(1, Math.max(0, Number.isFinite(Number(opts?.vatableShare)) ? Number(opts?.vatableShare) : 1));
    const vat = executionModeConfig(opts?.executionMode).vatMode === "selective" ? subtotal * vatableShare * (STATUTORY.VAT_PCT / 100) : subtotal * (STATUTORY.VAT_PCT / 100);
    const grandTotal = subtotal + vat;
    const publicContributionPct = clampPublicContributionPct(opts?.publicContributionPct ?? STATUTORY.PUBLIC_CONTRIBUTION_DEFAULT_PCT);
    const publicContribution = executionModeConfig(opts?.executionMode).showPublicContribution ? (grandTotal * publicContributionPct) / 100 : 0;
    return {
      items,
      subtotal,
      vat,
      grandTotal,
      deptSubtotal,
      variancePct: deptSubtotal !== 0 ? ((subtotal - deptSubtotal) / deptSubtotal) * 100 : 0,
      publicContribution,
      netPayable: grandTotal - publicContribution,
    };
  };
  
/* ------------------------------------------------------------------ */
/* Official Thekka Bill (ठेक्का सम्बन्धी बिल) — 16-column IPC + Summary */
/* Contract mode only. Additive: existing computeIpc* helpers above    */
/* are untouched; these wrap them with the official Nepal Govt format. */
/* ------------------------------------------------------------------ */

/** Bill sequence options for the official IPC header. */
export const IPC_BILL_SEQUENCES = ["1st Running Bill", "2nd Running Bill", "3rd Running Bill", "4th Running Bill", "Final Bill"] as const;

/** One row of the official 16-column IPC table. */
export type OfficialIpcRow = {
  item: IpcBoqItem;
  sn: number;
  /** As per BoQ (agreement). */
  boqQty: number;
  boqRate: number;
  boqAmount: number;
  /** As per Variation (if any) — revised qty / approved rate. */
  variationQty: number;
  variationRate: number;
  variationAmount: number;
  /** Upto Date Work Done. */
  uptoQty: number;
  uptoAmount: number;
  /** Previous Bill. */
  previousQty: number;
  previousAmount: number;
  /** This Bill (Current IPC) = Upto Date − Previous. */
  thisQty: number;
  thisAmount: number;
  /** Remaining Qty = (Variation Qty if explicitly entered, else BoQ Qty) − Upto Date Qty. */
  remainingQty: number;
  remarks: string;
};

/** Official Summary of IPC figures (auto-calculated from This Bill amounts). */
export type OfficialIpcSummary = {
  /** Part A: Provisional Sum (This Bill) (NRs.). */
  partA: number;
  /** Part B: Civil Work Sub-Total (This Bill) (NRs.). */
  partB: number;
  /** VAT @ 13% on Civil Work (B) (NRs.). */
  vat: number;
  /** Total Civil Work with VAT (B + VAT) (NRs.). */
  civilWithVat: number;
  /** Grand Total with PS (A + B + VAT) (NRs.). */
  grandTotal: number;
  /** TDS @ 1.5% on Civil Work Sub-Total B (NRs.). */
  tds: number;
  /** VAT Deduction @ 30% of VAT Amount (FCGO withholding) (NRs.). */
  vatDeduction: number;
  /** Retention Money @ 5% of Civil Work Sub-Total B (NRs.). */
  retention: number;
  /** Mobilization Advance Deduction (NRs., editable on the bill). */
  mobAdvance: number;
  /** Material / Equipment Advance & Other Deductions (NRs., editable). */
  otherDeductions: number;
  /** Total Deductions = Retention + TDS + Mobilization Advance + Other (NRs.). */
  totalDeductions: number;
  /** Net Payable = Grand Total − Total Deductions (NRs.). */
  netPayable: number;
  /** Contingency @ 3% of Civil Work — separate budget line (NRs.). */
  contingency3: number;
  /** Completion of Work % Upto This IPC (financial, % of agreement amount). */
  completionPct: number;
  /** Agreement (BoQ) total amount (NRs.). */
  agreementTotal: number;
  /** Upto-date gross work done amount (NRs.). */
  uptoGross: number;
};

/**
 * Build the official 16-column IPC rows for one bill.
 * - BoQ columns come from the agreement item (qty × contract rate).
 * - Variation columns come from CompletionSettings.variationQuantities /
 *   variationRates (blank = no variation → qty 0, rate = contract rate).
 * - Upto Date / Previous / This Bill quantities reuse the existing IPC
 *   engine (computeIpcItems) so measurement edits flow through unchanged.
 * - This Bill Qty = Upto Date Qty − Previous Qty (by construction).
 * - Remaining Qty = (Variation Qty || BoQ Qty) − Upto Date Qty.
 */
export const computeOfficialIpcRows = (args: {
  items: IpcBoqItem[];
  bills: IpcBill[];
  billIndex: number;
  completion?: CompletionSettings;
}): OfficialIpcRow[] => {
  const a = args || ({} as typeof args);
  const calcs = computeIpcItems(a.items, a.bills, a.billIndex);
  const comp = a.completion && typeof a.completion === "object" ? a.completion : DEFAULT_COMPLETION;
  const bill = (Array.isArray(a.bills) ? a.bills : [])[a.billIndex];
  return calcs.map((c, i) => {
    const rowId = c.item.rowId;
    /* Consolidated lines: variation entries stay keyed by the original
       Tab 2 source ids — sum quantities across sources; the first entered
       variation rate wins (sources share one contract rate by construction). */
    const srcIds = boqSourceIds(c.item);
    const vQtySum = srcIds.reduce((s, id) => {
      const v = Number(comp.variationQuantities?.[id]);
      return s + (Number.isFinite(v) ? v : 0);
    }, 0);
    const vQtyRaw = Number(comp.variationQuantities?.[rowId]);
    const variationQty = srcIds.length > 1 ? vQtySum : Number.isFinite(vQtyRaw) ? vQtyRaw : 0;
    /* Track whether a variation was explicitly entered (including 0).
       For multi-source: any source with a finite value counts.
       For single source: vQtyRaw being finite counts. */
    const anyVariationEntered = srcIds.length > 1
      ? srcIds.some((id) => Number.isFinite(Number(comp.variationQuantities?.[id])))
      : Number.isFinite(vQtyRaw);
    const vRateRaw = Number(comp.variationRates?.[rowId]);
    const variationRate = Number.isFinite(vRateRaw) && vRateRaw > 0 ? vRateRaw : c.item.rate;
    return {
      item: c.item,
      sn: i + 1,
      boqQty: c.agreementQty,
      boqRate: c.item.rate,
      boqAmount: c.agreementAmount,
      variationQty,
      variationRate,
      variationAmount: variationQty * variationRate,
      uptoQty: c.upToDateQty,
      uptoAmount: c.upToDateAmount,
      previousQty: c.previousQty,
      previousAmount: c.previousAmount,
      thisQty: c.currentQty,
      thisAmount: c.currentAmount,
      /* Remaining Qty = (Variation Qty if explicitly entered, else BoQ Qty) − Upto Date Qty.
         Uses explicit check (not ||) so variationQty === 0 is respected. */
      remainingQty: (anyVariationEntered ? variationQty : c.agreementQty) - c.upToDateQty,
      /* Consolidated lines: remarks stay keyed by source ids — first entered wins. */
      remarks: srcIds.map((id) => bill?.remarks?.[id] ?? "").find((v) => v !== "") ?? "",
    };
  });
};

/**
 * Official Summary of IPC (Nepal Govt tax/deduction box), calculated from
 * the This Bill amounts of the official rows:
 *   VAT = 13% × B · TDS = 1.5% × B · Retention = 5% × B ·
 *   Contingency (separate line) = 3% × B ·
 *   Total Deductions = Retention + TDS + Mobilization Advance + Other ·
 *   Net Payable = (A + B + VAT) − Total Deductions
 * Retention/TDS percentages default to the statutory 5% / 1.5% and honour
 * the bill's editable retentionPct/tdsPct when set.
 */
export const computeOfficialIpcSummary = (args: {
  rows: OfficialIpcRow[];
  bill?: IpcBill;
}): OfficialIpcSummary => {
  const a = args || ({} as typeof args);
  const rows = Array.isArray(a.rows) ? a.rows : [];
  const bill = a.bill;
  const num = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const partB = rows.reduce((s, r) => s + num(r?.thisAmount), 0);
  const partA = num(bill?.provisionalSumThisBill);
  const vat = partB * (STATUTORY.VAT_PCT / 100);
  const civilWithVat = partB + vat;
  const grandTotal = partA + civilWithVat;
  /* Missing deductions default to 0 — never to contract values (5/1.5).
     UC bills carry explicit 0/0; a missing value must not leak contract
     Retention/TDS into a User Committee bill. */
  const retentionPct = Number.isFinite(Number(bill?.retentionPct)) ? Number(bill!.retentionPct) : 0;
  const tdsPct = Number.isFinite(Number(bill?.tdsPct)) ? Number(bill!.tdsPct) : 0;
  const tds = (partB * tdsPct) / 100;
  const vatDeduction = vat * 0.3;
  const retention = (partB * retentionPct) / 100;
  /* Mobilization Advance Deduction: the explicit Tab 7 field wins when set;
     otherwise fall back to the legacy mobAdvanceRecovery field (same NRs. value). */
  const mobAdvance = bill?.mobilizationAdvanceDeduction !== undefined && bill?.mobilizationAdvanceDeduction !== null
    ? num(bill.mobilizationAdvanceDeduction)
    : num(bill?.mobAdvanceRecovery);
  const otherDeductions = num(bill?.otherDeductions);
  const totalDeductions = retention + tds + vatDeduction + mobAdvance + otherDeductions;
  const netPayable = grandTotal - totalDeductions;
  const agreementTotal = rows.reduce((s, r) => s + num(r?.boqAmount), 0);
  const uptoGross = rows.reduce((s, r) => s + num(r?.uptoAmount), 0);
  return {
    partA,
    partB,
    vat,
    civilWithVat,
    grandTotal,
    tds,
    vatDeduction,
    retention,
    mobAdvance,
    otherDeductions,
    totalDeductions,
    netPayable,
    contingency3: partB * (STATUTORY.TP_PCT / 100),
    completionPct: agreementTotal !== 0 ? (uptoGross / agreementTotal) * 100 : 0,
    agreementTotal,
    uptoGross,
  };
};

/* ------------------------------------------------------------------ */
/* Variation Order (अनुसूची ७.१) — PPMO +25% rule + Completion Report   */
/* ------------------------------------------------------------------ */

/** One Variation Order line (अनुसूची ७.१). */
export type VariationOrderRow = {
  item: IpcBoqItem;
  sn: number;
  /** Initial BoQ quantity (agreement). */
  initialQty: number;
  /** Initial contract rate (NRs.). */
  initialRate: number;
  /** Revised quantity (as per variation). */
  revisedQty: number;
  /** Quantity up to 125% of BoQ — billed at the initial contract rate. */
  upto125Qty: number;
  /** Quantity above 125% of BoQ — billed at the new analyzed rate. */
  above25Qty: number;
  /** New analyzed rate for the above-25% quantity (NRs., editable). */
  above25Rate: number;
  /** Approved variation rate (NRs.) — defaults to the initial rate. */
  variationRate: number;
  /** True when Revised Qty exceeds Initial BoQ Qty by more than +25%. */
  exceeds25: boolean;
  /** % increase of revised over initial. */
  increasePct: number;
  /** Amount at initial rate for the up-to-125% portion (NRs.). */
  upto125Amount: number;
  /** Amount at the new analyzed rate for the above-25% portion (NRs.). */
  above25Amount: number;
  /** Total variation amount (NRs.). */
  variationAmount: number;
  remarks: string;
};

/**
 * Variation Order lines with the PPMO +25% split:
 * - Revised Qty ≤ 125% of BoQ → whole revised qty at the initial contract rate.
 * - Revised Qty > 125% of BoQ → first 125% at the initial contract rate, the
 *   excess ("VO Qty above 25% in original BoQ") at the editable new analyzed
 *   rate (CompletionSettings.voAbove25Rates, defaulting to the initial rate).
 */
export const computeVariationOrderRows = (args: {
  items: IpcBoqItem[];
  completion?: CompletionSettings;
}): VariationOrderRow[] => {
  const a = args || ({} as typeof args);
  const items = Array.isArray(a.items) ? a.items.filter((it) => !!it && typeof it === "object") : [];
  const comp = a.completion && typeof a.completion === "object" ? a.completion : DEFAULT_COMPLETION;
  return items.map((item, i) => {
    const initialQty = Number.isFinite(Number(item.qty)) ? Number(item.qty) : 0;
    const initialRate = Number.isFinite(Number(item.rate)) ? Number(item.rate) : 0;
    /* Consolidated lines: revised quantities stay keyed by the original
       Tab 2 source ids — sum across sources when any source was entered. */
    const srcIds = boqSourceIds(item);
    const revSum = srcIds.reduce((s, id) => {
      const v = Number(comp.variationQuantities?.[id]);
      return s + (Number.isFinite(v) ? v : 0);
    }, 0);
    const revAny = srcIds.some((id) => Number.isFinite(Number(comp.variationQuantities?.[id])));
    const revRaw = Number(comp.variationQuantities?.[item.rowId]);
    const revisedQty = srcIds.length > 1 ? (revAny ? revSum : initialQty) : Number.isFinite(revRaw) ? revRaw : initialQty;
    const cap125 = initialQty * 1.25;
    const upto125Qty = Math.min(revisedQty, cap125);
    const above25Qty = Math.max(0, revisedQty - cap125);
    const exceeds25 = initialQty > 0 && revisedQty > cap125 + 1e-9;
    const aboveRaw = Number(comp.voAbove25Rates?.[item.rowId]);
    const above25Rate = Number.isFinite(aboveRaw) && aboveRaw > 0 ? aboveRaw : initialRate;
    const varRaw = Number(comp.variationRates?.[item.rowId]);
    const variationRate = Number.isFinite(varRaw) && varRaw > 0 ? varRaw : initialRate;
    const upto125Amount = upto125Qty * initialRate;
    const above25Amount = above25Qty * above25Rate;
    return {
      item,
      sn: i + 1,
      initialQty,
      initialRate,
      revisedQty,
      upto125Qty,
      above25Qty,
      above25Rate,
      variationRate,
      exceeds25,
      increasePct: initialQty !== 0 ? ((revisedQty - initialQty) / initialQty) * 100 : 0,
      upto125Amount,
      above25Amount,
      variationAmount: upto125Amount + above25Amount,
      remarks: comp.variationRemarks?.[item.rowId] ?? "",
    };
  });
};

/** One Work Completion Report (कार्य स्वीकार प्रतिवेदन) comparison row. */
export type CompletionReportRow = {
  item: IpcBoqItem;
  sn: number;
  /** As per Agreement (initial BoQ). */
  agreementQty: number;
  agreementRate: number;
  agreementAmount: number;
  /** As per Variation (revised qty at approved variation rate). */
  variationQty: number;
  variationRate: number;
  variationAmount: number;
  /** Actual Work Done (up-to-date billed qty at contract rate). */
  actualQty: number;
  /** Actual rate (NRs.) — contract rate; Actual Amount = Actual Qty × Actual Rate. */
  actualRate: number;
  actualAmount: number;
  /** Difference (Initial vs Actual) = Actual − Agreement. */
  diffInitialQty: number;
  diffInitialAmount: number;
  /** Difference (Variation vs Actual) = Actual − Variation. */
  diffVariationQty: number;
  diffVariationAmount: number;
  /** % Increase/Decrease of Actual vs Agreement. */
  pctVsAgreement: number;
  /** % Increase/Decrease of Actual vs Variation. */
  pctVsVariation: number;
};

/**
 * Side-by-side Work Completion Report rows:
 * As per Agreement vs As per Variation vs Actual Work Done, with both
 * differences and % increase/decrease. Actual quantities reuse the
 * existing completion engine (up-to-date billed quantities).
 */
export const computeCompletionReportRows = (args: {
  items: IpcBoqItem[];
  bills: IpcBill[];
  completion?: CompletionSettings;
}): CompletionReportRow[] => {
  const a = args || ({} as typeof args);
  const comp = a.completion && typeof a.completion === "object" ? a.completion : DEFAULT_COMPLETION;
  const executed = computeCompletionItems(a.items, a.bills);
  return executed.map((e, i) => {
    const rowId = e.item.rowId;
    const rate = Number.isFinite(Number(e.item.rate)) ? Number(e.item.rate) : 0;
    /* Consolidated lines: revised quantities stay keyed by the original
       Tab 2 source ids — sum across sources when any source was entered. */
    const srcIds = boqSourceIds(e.item);
    const revSum = srcIds.reduce((s, id) => {
      const v = Number(comp.variationQuantities?.[id]);
      return s + (Number.isFinite(v) ? v : 0);
    }, 0);
    const revAny = srcIds.some((id) => Number.isFinite(Number(comp.variationQuantities?.[id])));
    const revRaw = Number(comp.variationQuantities?.[rowId]);
    const variationQty = srcIds.length > 1 ? (revAny ? revSum : e.agreementQty) : Number.isFinite(revRaw) ? revRaw : e.agreementQty;
    const varRaw = Number(comp.variationRates?.[rowId]);
    const variationRate = Number.isFinite(varRaw) && varRaw > 0 ? varRaw : rate;
    const variationAmount = variationQty * variationRate;
    const diffInitialQty = e.executedQty - e.agreementQty;
    const diffVariationQty = e.executedQty - variationQty;
    return {
      item: e.item,
      sn: i + 1,
      agreementQty: e.agreementQty,
      agreementRate: rate,
      agreementAmount: e.agreementAmount,
      variationQty,
      variationRate,
      variationAmount,
      actualQty: e.executedQty,
      actualRate: rate,
      actualAmount: e.executedAmount,
      diffInitialQty,
      diffInitialAmount: e.executedAmount - e.agreementAmount,
      diffVariationQty,
      diffVariationAmount: e.executedAmount - variationAmount,
      pctVsAgreement: e.agreementQty !== 0 ? (diffInitialQty / e.agreementQty) * 100 : 0,
      pctVsVariation: variationQty !== 0 ? (diffVariationQty / variationQty) * 100 : 0,
    };
  });
};

/** Variation Order totals block (अनुसूची ७.१) — PPMO +25% split amounts. */
export type VariationOrderSummary = {
  /** Σ Initial BoQ Qty × Initial Contract Rate (NRs.). */
  initialContractAmount: number;
  /** Σ Contract Amount After Variation (NRs.). */
  variationContractAmount: number;
  /** Change in Amount = After Variation − Initial (NRs.). */
  changeInAmount: number;
  /** % of Change Against Contract Amount (NRs. basis). */
  pctChangeAgainstContract: number;
  /** Sub-Total Civil Works after variation (NRs.). */
  subTotalCivilWorks: number;
  /** 13% VAT on Sub-Total Civil Works (NRs.). */
  vat13: number;
  /** Provisional Sum (NRs.) — VO override or AOC value. */
  provisionalSum: number;
  /** Grand Total Including PS & VAT (NRs.). */
  grandTotalIncludingPsVat: number;
};

/**
 * Totals for the Variation Order (अनुसूची ७.१) footer:
 * Contract Amount After Variation = Σ[(Qty upto +25% × R_contract) +
 * (Qty above +25% × R_new)], then Sub-Total Civil Works, 13% VAT,
 * Provisional Sum and Grand Total Including PS & VAT.
 * `provisionalSum` arg: explicit VO override wins; otherwise the AOC
 * Provisional Sum passed by the caller is used.
 */
export const computeVariationOrderSummary = (args: {
  rows: VariationOrderRow[];
  provisionalSum?: number;
}): VariationOrderSummary => {
  const a = args || ({} as typeof args);
  const rows = Array.isArray(a.rows) ? a.rows : [];
  const n = (v: unknown): number => {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  };
  const initialContractAmount = rows.reduce((s, r) => s + n(r?.initialQty) * n(r?.initialRate), 0);
  const variationContractAmount = rows.reduce((s, r) => s + n(r?.variationAmount), 0);
  const changeInAmount = variationContractAmount - initialContractAmount;
  const psRaw = Number(a.provisionalSum);
  const provisionalSum = Number.isFinite(psRaw) ? psRaw : 0;
  const subTotalCivilWorks = variationContractAmount;
  const vat13 = subTotalCivilWorks * (STATUTORY.VAT_PCT / 100);
  return {
    initialContractAmount,
    variationContractAmount,
    changeInAmount,
    pctChangeAgainstContract: initialContractAmount !== 0 ? (changeInAmount / initialContractAmount) * 100 : 0,
    subTotalCivilWorks,
    vat13,
    provisionalSum,
    grandTotalIncludingPsVat: subTotalCivilWorks + vat13 + provisionalSum,
  };
};

/** Quoted-rate map = departmental rates adjusted by a tender % (e.g. -12.5 or +5). */
  export const applyTenderAdjustment = (
    deptItems: IpcBoqItem[],
    pct: number,
  ): Record<string, number> => {
    const p = Number(pct);
    const factor = 1 + (Number.isFinite(p) ? p : 0) / 100;
    const out: Record<string, number> = {};
    (Array.isArray(deptItems) ? deptItems : []).forEach((it) => {
      if (!it || typeof it !== "object") return;
      const carried = (it as ContractBoqItem).deptRate;
      const r = Number.isFinite(Number(carried)) ? Number(carried) : Number.isFinite(Number(it.rate)) ? Number(it.rate) : 0;
      /* Consolidated lines carry every source Tab 2 id — write the adjusted
         rate to each source id so saved quotedRates stay keyed by the
         original rows (and unconsolidated callers are unaffected). */
      const ids = boqSourceIds(it);
      (ids.length ? ids : [it.rowId]).forEach((id) => {
        out[id] = Math.max(0, r * factor);
      });
    });
    return out;
  };
