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
  /** Rebar helper fields — only used when the parent item is Norms 20.9. */
  rebar?: boolean;
  dia?: number;
  bars?: number;
  cutLength?: number;
};

export type AocSettings = {
  /** Physical contingency percentage (editable, default 0). */
  contingencyPct: number;
  /** Provisional Sum in NRs. (editable, default 0). */
  provisionalSum: number;
  /** Optional note shown next to the PS line (Insurance / Lab Test / Signboard…). */
  provisionalNote: string;
};

export const DEFAULT_AOC: AocSettings = { contingencyPct: 0, provisionalSum: 0, provisionalNote: "" };

export const REBAR_DIAS = [8, 10, 12, 16, 20, 25] as const;

/** True when the norm description is the HYSD bar reinforcement item (Norms 20.9). */
export const isRebarNorm = (desc: string | undefined | null): boolean =>
  !!desc && /norms\s+20\.9\b/i.test(desc);

/** Quantity contributed by a single measurement row (signed: deductions are negative). */
export const rowQty = (r: MeasureRow): number => {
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
  const q = (Number(r.no) || 0) * (L || 1) * (B || 1) * (H || 1);
  return r.deduction ? -q : q;
};

/** Unsigned magnitude of a row (for display in the Row Qty column). */
export const rowQtyAbs = (r: MeasureRow): number => Math.abs(rowQty(r));

/** Total measured quantity for one BOQ item (sum of signed row quantities). */
export const measuredTotal = (rows: MeasureRow[] | undefined): number =>
  (rows || []).reduce((sum, r) => sum + rowQty(r), 0);

/** True when an item has at least one measurement row with a non-zero quantity. */
export const hasMeasurements = (rows: MeasureRow[] | undefined): boolean =>
  !!rows && rows.some((r) => rowQty(r) !== 0);

/** Weight in tonnes for one rebar row: (No × Length × (Dia²/162)) / 1000. */
export const rebarWeight = (dia: number, bars: number, cutLength: number): number =>
  (bars * cutLength * ((dia * dia) / 162)) / 1000;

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
  if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 10000) / 10000;
  return String(r);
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
  const d = (desc || "").toLowerCase();

  // Head 5 — road sub-base / base / gabion / culverts / drainage / roadworks
  if (
    /gabion|culvert|sub-?base|gsb|wbm|crusher run|water bound|macadam|hdpe|rcc np3|pipe culvert|geotextile|sub-?grade|embankment|roadway|hill side drain|landslide|sub-?surface drain|drain clearance|hand pack|cobble/.test(d)
  ) {
    return 5;
  }

  // Head 1 — earthwork & site clearance (excavation, filling, dismantling, sand filling)
  if (
    /excavat|earthwork|dismantl|clearance|borrow|filling|sand filling|site clear/.test(d)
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
  if (
    /plaster|paint|putty|distemper|emulsion|weathercoat|snowcem|enamel|primer|tile|flooring|granite|marble|interlock|paving|dpc|damp|tarfelt|bitumen|polythene|gypsum|ceiling|door|window|chaukhat|shutter|glass|aluminium|alu |cgi|roofing|clay tile|rolling|collapsible|chainlink|fencing|railing|truss|grill|ms |steel|led|fan|socket|switch|wiring|wire|cable|earthing|changeover|wc |water closet|wash basin|urinal|tank|cpvc|upvc|manhole|sanitary|electrical|elec|san |finishing|wood|timber|sal wood|shisham/.test(d)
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
  items.forEach((it) => {
    sums[classifyAocHead(it.desc, it.sheet)] += Number.isFinite(it.amount) ? it.amount : 0;
  });
  return AOC_HEADS.map((head) => ({
    head,
    amount: sums[head.id] || 0,
    pct: directCost > 0 ? ((sums[head.id] || 0) / directCost) * 100 : 0,
  }));
};

export type AocTotals = {
  direct: number;
  tp: number;
  overhead: number;
  contingency: number;
  provisionalSum: number;
  vatBase: number;
  vat: number;
  grand: number;
};

/**
 * AOC statutory additions.
 * - T&P = 3% of labour (passed in, already gated by the fees.tp toggle upstream).
 * - Overhead = 15% on (Direct + T&P) (gated by fees.overhead upstream).
 * - Physical contingency = editable % on (Direct + T&P + Overhead).
 * - Provisional Sum = editable NRs. amount added as-is.
 * - VAT = 13% on the active VAT mode base (computed upstream, passed in as vatBase/vat).
 * Grand = Direct + T&P + Overhead + Contingency + PS + VAT.
 */
export const computeAocTotals = (args: {
  direct: number;
  tp: number;
  overhead: number;
  vatBase: number;
  vat: number;
  aoc: AocSettings;
}): AocTotals => {
  const direct = Number.isFinite(args.direct) ? args.direct : 0;
  const tp = Number.isFinite(args.tp) ? args.tp : 0;
  const overhead = Number.isFinite(args.overhead) ? args.overhead : 0;
  const contingencyPct = Number.isFinite(args.aoc.contingencyPct) ? args.aoc.contingencyPct : 0;
  const provisionalSum = Number.isFinite(args.aoc.provisionalSum) ? args.aoc.provisionalSum : 0;
  const contingency = ((direct + tp + overhead) * contingencyPct) / 100;
  const vat = Number.isFinite(args.vat) ? args.vat : 0;
  const grand = direct + tp + overhead + contingency + provisionalSum + vat;
  return { direct, tp, overhead, contingency, provisionalSum, vatBase: args.vatBase, vat, grand };
};
