import { useMemo, useRef, useState } from "react";
import { Plus, Trash2, ChevronDown, ChevronRight, Ruler, Link2, Search, ClipboardPaste, Keyboard, Route, Wand2, ArrowUpRight, FilePlus2 } from "lucide-react";
import {
  type MeasureRow,
  REBAR_DIAS,
  isRebarNorm,
  rowQty,
  rowQtyAbs,
  measuredTotal,
  hasMeasurements,
  rebarWeight,
  isExpression,
  evalExpression,
  parseCellNumber,
  formatCellValue,
  formatCellValueBlank,
  parsePastedMeasurements,
  type PastedMeasureRow,
  type CrossSectionData,
  type CrossSectionRow,
  computeCrossSection,
  crossSectionTotals,
  crossSectionLinkedQty,
  hasCrossSection,
  formatChainage,
  parseChainage,
  generateChainages,
  parsePastedCrossSections,
  type PastedCrossSectionRow,
  classifyAocHead,
  AOC_HEADS,
  hasRReference,
  measureFieldFormula,
  measureFieldRaw,
  linkedCellLabel,
  flattenMeasureRows,
  resolveMeasureFormulas,
  type MeasureField,
  type ResolvedMeasureRow,
} from "@/lib/estimate";
import { formatNum, type Precision } from "@/lib/format";
import { translateText } from "@/lib/translations";
import { OFFICIAL_CODE_BY_REF } from "@/lib/data/norms";
import SpecDrawer, { SpecButton, type SpecItemRef } from "@/pms/components/SpecDrawer";
import OfficialLetterhead from "@/pms/components/OfficialLetterhead";
import type { LetterheadSettings } from "@/lib/letterhead";
import type { MunicipalityProfile } from "@/lib/municipality";
import { pickPrintLabel } from "@/lib/printLabels";
import { PrintSignatureFooter } from "@/pms/components/SignatureBlocks";
import DecimalInput from "@/pms/components/DecimalInput";
import type { StaffDirectory, WorkflowState } from "@/lib/auth";
import { useMasterSettings } from "@/pms/context/MasterSettingsContext";
import { useExecutionMode } from "@/pms/context/ExecutionModeContext";
import { useEstimateSheetBridge } from "@/pms/context/EstimateSheetBridgeContext";

export type EstimateItem = {
  rowId: string;
  sheet: 1 | 2;
  normId: string;
  normDesc: string;
  unit: string;
  quantity: number;
  measurements: MeasureRow[];
  /** Road cross-section (Average End Area) data — road items only. */
  crossSection?: CrossSectionData;
  /**
   * Departmental / Norms unit rate (NRs.) auto-linked from Rate Analysis
   * (Tab 3) / Master Norms & Rates. Read-only in the block header; the
   * live Estimated Amount = Total Measured Qty × this rate.
   */
  deptRate?: number;
};

type NormOption = { id: string; desc: string; unit: string; sheet: 1 | 2; nrmId?: string; dorCode?: string; nameNe?: string };

type Props = {
  items: EstimateItem[];
  norms: NormOption[];
  precision: Precision;
  onAddItem: (sheet: 1 | 2, normId: string) => void;
  onRemoveItem: (sheet: 1 | 2, rowId: string) => void;
  onChangeNorm: (sheet: 1 | 2, rowId: string, normId: string) => void;
  onUpdateRow: (sheet: 1 | 2, rowId: string, mId: string, patch: Partial<MeasureRow>) => void;
  onAddRow: (sheet: 1 | 2, rowId: string, rebar: boolean) => void;
  onDeleteRow: (sheet: 1 | 2, rowId: string, mId: string) => void;
  onToggleRebar: (sheet: 1 | 2, rowId: string, mId: string, on: boolean) => void;
  onPasteRows?: (sheet: 1 | 2, rowId: string, rows: PastedMeasureRow[]) => void;
  onGoBoq: (sheet: 1 | 2) => void;
  /** Road cross-section handlers (optional — typed bridge used when absent). */
  onCrossSectionChange?: (sheet: 1 | 2, rowId: string, data: CrossSectionData) => void;
  onCrossSectionPaste?: (sheet: 1 | 2, rowId: string, rows: PastedCrossSectionRow[]) => void;
  /** Smart-picker "Create Custom Item" — creates a custom norm + BOQ row (typed bridge used when absent). */
  onCreateCustomItem?: (sheet: 1 | 2, query: string) => void;
  /** "View Rate Analysis" link — jumps to Tab 3 and focuses the item (typed bridge used when absent). */
  onViewRateAnalysis?: (rowId: string) => void;
  /** "View Rate Analysis" navigation callback — Index.tsx controls setTab (wins over onViewRateAnalysis / bridge). */
  onNavigateToRateAnalysis?: (rowId: string) => void;
  /** Official print letterhead (आधिकारिक लेटरप्याड) — shown at the top of the A4 printout. */
  letterhead?: LetterheadSettings | null;
  /** Palika profile — drives the dynamic 3-column letterhead (banner fallback). */
  municipality?: MunicipalityProfile | null;
  /** Staff directory + workflow trail for the repeating per-page signature footer. */
  staffDirectory?: StaffDirectory;
  workflow?: WorkflowState;
  signatures?: {
    prepared: { name: string; designation: string; date?: string };
    checked: { name: string; designation: string; date?: string };
    approved: { name: string; designation: string; date?: string };
  };
};

/** Grid columns in keyboard-navigation order. */
const GRID_COLS = ["desc", "no", "length", "breadth", "height", "remarks"] as const;
type GridCol = (typeof GRID_COLS)[number];

const num = (v: string): number => {
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** CSS.escape with a fallback for very old browsers (attribute values here are ids). */
const cssEscape = (value: string): string =>
  typeof CSS !== "undefined" && typeof CSS.escape === "function"
    ? CSS.escape(value)
    : String(value).replace(/["\\]/g, "\\$&");

/**
 * Split a norm description into its reference and work name.
 * Stored format: "Norms 9.4 I-A(i) — Foundation Excavation Soil (0–3m Manual)".
 * Custom norms may have no " — " separator; the whole text is then the name.
 */
const splitNormDesc = (desc: string): { ref: string; name: string } => {
  const s = String(desc ?? "");
  const idx = s.indexOf(" — ");
  if (idx > 0) return { ref: s.slice(0, idx).trim(), name: s.slice(idx + 3).trim() };
  return { ref: "", name: s.trim() };
};

/** Cached Nepali translation of a norm name (translateText rebuilds its regex per call). */
const neNameCache = new Map<string, string>();
const toNepaliName = (name: string): string => {
  const hit = neNameCache.get(name);
  if (hit !== undefined) return hit;
  const translated = translateText(name, "ne");
  neNameCache.set(name, translated);
  return translated;
};

export default function EstimateSheet({
  items,
  norms,
  precision,
  onAddItem,
  onRemoveItem,
  onChangeNorm,
  onUpdateRow,
  onAddRow,
  onDeleteRow,
  onToggleRebar,
  onPasteRows,
  onGoBoq,
  onCrossSectionChange,
  onCrossSectionPaste,
  onCreateCustomItem,
  onViewRateAnalysis,
  onNavigateToRateAnalysis,
  letterhead,
  municipality,
  staffDirectory,
  workflow,
  signatures,
}: Props) {
  /* Execution mode from the provider (Index.tsx wraps the workspace).
     NOTE: aliased to `execMode`, NOT `mode` — this component also has a
     `const [mode, setMode]` state below (per-item measurement mode), and
     declaring both in the same scope is a SyntaxError:
     "Identifier 'mode' has already been declared". */
  const { mode: execMode, language, signatureLabels } = useExecutionMode();
  const isUC = execMode === "user_committee";
  void language;
  void signatureLabels;
  /* Sheet callbacks: props win; otherwise the typed EstimateSheetBridge
     context (provided by Index.tsx) replaces the legacy CustomEvent
     side-channel. */
  const bridge = useEstimateSheetBridge();
  const effOnPasteRows = onPasteRows ?? bridge?.onPasteRows;
  const effOnCrossSectionChange = onCrossSectionChange ?? bridge?.onCrossSectionChange;
  const effOnCrossSectionPaste = onCrossSectionPaste ?? bridge?.onCrossSectionPaste;
  const effOnCreateCustomItem = onCreateCustomItem ?? bridge?.onCreateCustomItem;
  const effOnViewRateAnalysis = onViewRateAnalysis ?? bridge?.onViewRateAnalysis;
  /* Signatures come from props (passed inline by Index.tsx). */
  const stamp = ((): { directory?: StaffDirectory; workflow?: WorkflowState; signatures?: Props["signatures"] } => {
    if (staffDirectory) return { directory: staffDirectory, workflow, signatures };
    return {};
  })();
  /** Technical specification drawer (DUDBC/DOR measurement rules) — item currently shown. */
  const [specItem, setSpecItem] = useState<SpecItemRef | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  /* Smart norm picker (top + bottom instances share this state shape). */
  const [pickQuery, setPickQuery] = useState<Record<string, string>>({});
  const [pickOpen, setPickOpen] = useState<Record<string, boolean>>({});
  const [pickHighlight, setPickHighlight] = useState<Record<string, number>>({});
  /** Cell currently being edited (shows the raw expression instead of the result). */
  const [editing, setEditing] = useState<string | null>(null);
  /** Raw text being typed in the active numeric cell (kept local so typing "=2*4.5+0.6" stays smooth). */
  const [draft, setDraft] = useState<Record<string, string>>({});
  /** Last pasted block info, shown as a small toast inside the panel. */
  const [pasteMsg, setPasteMsg] = useState("");
  /** Per-item measurement mode: "standard" (No×L×B×H) or "cross" (Road Cross-Section). */
  const [mode, setMode] = useState<Record<string, "standard" | "cross">>({});
  /** Quick chainage generator inputs, keyed by BOQ rowId. */
  const [gen, setGen] = useState<Record<string, { start: string; end: string; interval: string }>>({});
  const gridRef = useRef<HTMLDivElement>(null);

  const itemMode = (item: EstimateItem): "standard" | "cross" => {
    const m = mode[item.rowId];
    if (m) return m;
    // Default: items that already carry cross-section data open in cross mode.
    return item.crossSection && Array.isArray(item.crossSection.rows) && item.crossSection.rows.length ? "cross" : "standard";
  };

  /** Apply a cross-section change (prop callback, or typed bridge to Index.tsx). */
  const applyCrossSection = (item: EstimateItem, data: CrossSectionData) => {
    effOnCrossSectionChange?.(item.sheet, item.rowId, data);
  };

  /** Cross-section with a guaranteed rows array (legacy data may lack one). */
  const safeCrossSection = (item: EstimateItem): CrossSectionData => {
    const cs = item.crossSection;
    const rows = cs && Array.isArray(cs.rows) ? cs.rows.filter((r) => !!r && typeof r === "object") : [];
    return { ...(cs && typeof cs === "object" ? cs : {}), rows, linkTo: cs?.linkTo === "fill" ? "fill" : "cut" };
  };

  const updateCrossRow = (item: EstimateItem, csId: string, patch: Partial<CrossSectionRow>) => {
    const cs = safeCrossSection(item);
    applyCrossSection(item, { ...cs, rows: cs.rows.map((r) => (r.id === csId ? { ...r, ...patch } : r)) });
  };

  const addCrossRow = (item: EstimateItem) => {
    const cs = safeCrossSection(item);
    const last = cs.rows[cs.rows.length - 1];
    const nextChainage = last ? (Number(last.chainage) || 0) + 20 : 0;
    const row: CrossSectionRow = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, chainage: nextChainage, cutArea: 0, fillArea: 0 };
    applyCrossSection(item, { ...cs, rows: [...cs.rows, row] });
  };

  const deleteCrossRow = (item: EstimateItem, csId: string) => {
    const cs = safeCrossSection(item);
    applyCrossSection(item, { ...cs, rows: cs.rows.filter((r) => r.id !== csId) });
  };

  const generateForItem = (item: EstimateItem) => {
    const g = gen[item.rowId] || { start: "0", end: "100", interval: "20" };
    const start = parseChainage(g.start);
    const end = parseChainage(g.end);
    const step = parseCellNumber(g.interval) || 20;
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      setPasteMsg("Chainage generator: enter valid Start / End chainages (e.g. 0+000 → 0+100).");
      window.setTimeout(() => setPasteMsg(""), 3200);
      return;
    }
    const chainages = generateChainages(start, end, step);
    const cs = safeCrossSection(item);
    const existing = new Map(cs.rows.map((r) => [Number(r.chainage), r]));
    const rows: CrossSectionRow[] = chainages.map((ch) => {
      const prev = existing.get(ch);
      return prev ? { ...prev } : { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${ch}`, chainage: ch, cutArea: 0, fillArea: 0 };
    });
    applyCrossSection(item, { ...cs, rows });
    setPasteMsg(isUC ? `${rows.length} स्टेशन बनाइयो (${formatChainage(start)} → ${formatChainage(end)} @ ${step} मि.)` : `Generated ${rows.length} chainages (${formatChainage(start)} → ${formatChainage(end)} @ ${step} m)`);
    window.setTimeout(() => setPasteMsg(""), 3200);
  };

  /** Ctrl+V inside a cross-section table: Chainage | Cutting Area | Filling Area. */
  const handleCrossPaste = (e: React.ClipboardEvent, item: EstimateItem) => {
    const text = e.clipboardData?.getData("text") || "";
    if (!text.includes("\t") && !text.includes("\n")) return;
    const parsed = parsePastedCrossSections(text);
    if (!parsed.length) return;
    e.preventDefault();
    effOnCrossSectionPaste?.(item.sheet, item.rowId, parsed);
    setPasteMsg(isUC ? `Excel बाट ${parsed.length} स्टेशन टाँसियो` : `Pasted ${parsed.length} chainage rows from Excel`);
    window.setTimeout(() => setPasteMsg(""), 3200);
  };

  const fmt = (n: number) => formatNum(n, precision);
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !(o[id] ?? true) }));
  const safeItems = (Array.isArray(items) ? items : []).filter((it) => !!it && typeof it === "object");
  const safeNorms = (Array.isArray(norms) ? norms : []).filter((n) => !!n && typeof n === "object");

  /* ---- Excel-style R-reference linking (global across all items) ----
     R1, R2, … are assigned positionally across every measurement row in
     display order (building items first, then road) — the same numbering
     the resolver in Index.tsx and the Excel export use. The local
     resolution mirrors the persisted one so badges / #REF! flags update
     instantly while typing, without waiting for the debounced sync. */
  const rNumberByMeasureId = useMemo(() => {
    const map = new Map<string, number>();
    flattenMeasureRows(safeItems.map((it) => ({ rowId: it.rowId, measurements: it.measurements }))).forEach((f) => {
      map.set(f.row.id, f.rNumber);
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  const localResolution = useMemo(
        () => resolveMeasureFormulas(safeItems.map((it) => ({ rowId: it.rowId, measurements: Array.isArray(it.measurements) ? it.measurements : [] }))),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [items],
      );
    const resolvedRowFor = (r: MeasureRow): ResolvedMeasureRow => {
      const resolved = localResolution.byMeasureId?.get(r.id ?? '');
      if (!resolved) return { ...r } as ResolvedMeasureRow;
      // Resolution map may return MeasureRow[] or ResolvedMeasureRow, take first if array
      return (Array.isArray(resolved) ? resolved[0] : resolved) ?? ({ ...r } as ResolvedMeasureRow);
    };

  /* ---- Smart norm picker data -------------------------------------------
     Every norm (132 standard + custom Admin norms) enriched with its
     reference, work name, AOC category and LIVE unit rate computed from
     its Rate Analysis resources × current Master Rates. */
  const { rates, norms: masterNorms, specifications } = useMasterSettings();
  void specifications;
  const pickerNorms = useMemo(() => {
    /* Live unit rates (normId → NRs.) computed from each norm's Rate
       Analysis × current Master Rates (MasterSettingsContext). */
    const liveRates: Record<string, number> = {};
    const liveCodes: Record<string, string> = {};
    (masterNorms || []).forEach((n) => {
      const resources = (n as { resources?: Record<string, number> }).resources || {};
      liveRates[n.id] = Object.entries(resources).reduce(
        (sum, [k, v]) => sum + (Number(v) || 0) * (Number(rates?.[k]) || 0),
        0,
      );
      const codes = [n.nrmId, n.dorCode].filter(Boolean).join(" · ");
      if (codes) liveCodes[n.id] = codes;
    });
    return safeNorms.map((n) => {
      const { ref, name } = splitNormDesc(n.desc);
      const official = OFFICIAL_CODE_BY_REF[ref];
      const stamped = String(liveCodes[n.id] || "").split(" · ").map((s) => s.trim()).filter(Boolean);
      const nrmId = n.nrmId || official?.nrmId || stamped.find((s) => /^NRM/i.test(s)) || "";
      const dorCode = n.dorCode || official?.dorCode || stamped.find((s) => !/^NRM/i.test(s)) || "";
      const head = AOC_HEADS.find((h) => h.id === classifyAocHead(n.desc, n.sheet)) ?? AOC_HEADS[2];
      const liveRate = Number(liveRates[n.id]) || 0;
      const nameNe = n.nameNe || official?.nameNe || toNepaliName(name);
      return {
        id: n.id,
        sheet: n.sheet,
        unit: n.unit || "—",
        ref,
        nrmId,
        dorCode,
        name,
        nameNe,
        categoryEn: head.titleEn,
        categoryNe: head.titleNe,
        liveRate,
        haystack: `${nrmId} ${dorCode} ${ref} ${name} ${nameNe} ${toNepaliName(name)} ${head.titleEn} ${head.titleNe} ${n.unit || ""}`.toLowerCase(),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [norms, masterNorms, rates]);

  /** Ranked real-time filter: NRM/DOR code > ref > name prefix > name contains > category. */
  const pickerResults = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return pickerNorms.slice(0, 12);
    const scored: Array<{ norm: (typeof pickerNorms)[number]; score: number }> = [];
    for (const n of pickerNorms) {
      let score = -1;
      if (n.nrmId.toLowerCase().includes(q) || n.dorCode.toLowerCase().includes(q)) score = 0;
      else if (n.ref.toLowerCase().includes(q)) score = 1;
      else if (n.name.toLowerCase().startsWith(q) || n.nameNe.startsWith(q)) score = 2;
      else if (n.name.toLowerCase().includes(q) || n.nameNe.includes(q)) score = 3;
      else if (n.categoryEn.toLowerCase().includes(q) || n.categoryNe.includes(q)) score = 4;
      else if (n.haystack.includes(q)) score = 5;
      if (score >= 0) scored.push({ norm: n, score });
    }
    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, 12).map((s) => s.norm);
  };

  /** Add the picked norm as a new measurement block (Rate Analysis / AoC / BoQ follow automatically). */
  const pickNormItem = (instance: string, normId: string, sheet: 1 | 2) => {
    onAddItem(sheet, normId);
    setPickQuery((p) => ({ ...p, [instance]: "" }));
    setPickOpen((p) => ({ ...p, [instance]: false }));
    setPickHighlight((p) => ({ ...p, [instance]: 0 }));
  };

  /** Custom (non-standard) item: Index.tsx creates the norm + BOQ row (prop callback, or typed bridge when absent). */
  const pickCustomItem = (instance: string, sheet: 1 | 2) => {
    const query = (pickQuery[instance] || "").trim();
    effOnCreateCustomItem?.(sheet, query);
    setPickQuery((p) => ({ ...p, [instance]: "" }));
    setPickOpen((p) => ({ ...p, [instance]: false }));
    setPickHighlight((p) => ({ ...p, [instance]: 0 }));
  };

  /** Jump straight to this item's Rate Analysis breakdown in Tab 3. */
  const viewRateAnalysis = (rowId: string) => {
    if (onNavigateToRateAnalysis) {
      onNavigateToRateAnalysis(rowId);
    } else if (effOnViewRateAnalysis) {
      effOnViewRateAnalysis(rowId);
    }
  };

  const cellKey = (rowId: string, mId: string, col: GridCol) => `${rowId}:${mId}:${col}`;

  /** Focus the input at (rowId, mId, col) — used by Enter/Tab/Arrow navigation. */
  const focusCell = (rowId: string, mId: string, col: GridCol) => {
    const el = gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${cssEscape(cellKey(rowId, mId, col))}"]`);
    if (el) {
      el.focus();
      el.select();
    }
  };

  /**
   * Excel-style keyboard navigation inside the grid:
   * Enter → cell below · Tab / Shift+Tab → right / left · ↑ ↓ ← → move between cells.
   */
  const handleGridKeyDown = (e: React.KeyboardEvent, item: EstimateItem, rowIdx: number, col: GridCol) => {
    const rows = Array.isArray(item.measurements) ? item.measurements : [];
    const colIdx = GRID_COLS.indexOf(col);
    const move = (r: number, c: number) => {
      const targetRow = rows[Math.min(Math.max(r, 0), rows.length - 1)];
      const targetCol = GRID_COLS[Math.min(Math.max(c, 0), GRID_COLS.length - 1)];
      if (targetRow) focusCell(item.rowId, targetRow.id, targetCol);
    };
    if (e.key === "Enter") {
      e.preventDefault();
      if (rowIdx < rows.length - 1) move(rowIdx + 1, colIdx);
      else {
        // At the last row, Enter creates a fresh row below (like Excel).
        onAddRow(item.sheet, item.rowId, false);
        window.setTimeout(() => {
          const fresh = gridRef.current?.querySelectorAll<HTMLInputElement>(`[data-rowid="${cssEscape(item.rowId)}"]`);
          const last = fresh?.[fresh.length - 1];
          last?.focus();
          last?.select();
        }, 60);
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const dir = e.shiftKey ? -1 : 1;
      let r = rowIdx;
      let c = colIdx + dir;
      if (c > GRID_COLS.length - 1) { c = 0; r += 1; }
      if (c < 0) { c = GRID_COLS.length - 1; r -= 1; }
      if (r >= 0 && r < rows.length) move(r, c);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      move(rowIdx + 1, colIdx);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(rowIdx - 1, colIdx);
    } else if (e.key === "ArrowRight" && (e.target as HTMLInputElement).selectionStart === (e.target as HTMLInputElement).value.length) {
      move(rowIdx, colIdx + 1);
    } else if (e.key === "ArrowLeft" && (e.target as HTMLInputElement).selectionStart === 0) {
      move(rowIdx, colIdx - 1);
    }
  };

  /** Ctrl+V: paste tab-separated rows copied from Excel / Google Sheets. */
  const handlePaste = (e: React.ClipboardEvent, item: EstimateItem) => {
    // In Road Cross-Section mode the chainage table handles paste itself.
    if (item.sheet === 2 && itemMode(item) === "cross") return;
    const text = e.clipboardData?.getData("text") || "";
    if (!text.includes("\t") && !text.includes("\n")) return;
    const parsed = parsePastedMeasurements(text);
    if (!parsed.length) return;
    e.preventDefault();
    effOnPasteRows?.(item.sheet, item.rowId, parsed);
    setPasteMsg(isUC ? `Excel बाट ${parsed.length} लाइन टाँसियो` : `Pasted ${parsed.length} row${parsed.length > 1 ? "s" : ""} from Excel into “${String(item.normDesc ?? "").slice(0, 48)}…”`);
    window.setTimeout(() => setPasteMsg(""), 3200);
  };

  /** Commit a numeric cell: evaluate expressions like =2*4.5+0.6, keep the raw text for hover/edit. */
  const commitNumeric = (item: EstimateItem, r: MeasureRow, field: "no" | "length" | "breadth" | "height", raw: string) => {
    const exprKey = `${field}Expr` as const;
    const formulaKey = ({ no: "formulaNo", length: "formulaL", breadth: "formulaB", height: "formulaH" } as const)[field];
    const trimmed = raw.trim();
    /* R-reference formula (=R1, =R1.L-0.30, …): store the raw formula string
       alongside the evaluated numeric value. The global resolver in
       Index.tsx re-evaluates it (and every dependent row) on this update,
       so the numeric written here is only the immediate local value. */
    if (hasRReference(trimmed)) {
      const local = resolveMeasureFormulas(
        safeItems.map((it) => ({
          rowId: it.rowId,
          measurements: (Array.isArray(it.measurements) ? it.measurements : []).map((m) =>
            m.id === r.id ? { ...m, [formulaKey]: trimmed, [exprKey]: undefined } : m,
          ),
        })),
      );
      const resolved = local.byMeasureId?.get(r.id);
                  const ev = resolved != null ? Number(resolved[String(field)]) || 0 : 0;
      onUpdateRow(item.sheet, item.rowId, r.id, { [field]: ev, [formulaKey]: trimmed, [exprKey]: undefined } as Partial<MeasureRow>);
      return;
    }
    if (isExpression(trimmed)) {
      const ev = evalExpression(trimmed);
      if (ev !== null) {
        onUpdateRow(item.sheet, item.rowId, r.id, { [field]: ev, [exprKey]: trimmed, [formulaKey]: undefined } as Partial<MeasureRow>);
        return;
      }
    }
    onUpdateRow(item.sheet, item.rowId, r.id, { [field]: parseCellNumber(trimmed), [exprKey]: undefined, [formulaKey]: undefined } as Partial<MeasureRow>);
  };

  const numericCell = (item: EstimateItem, r: MeasureRow, rowIdx: number, field: MeasureField, col: GridCol) => {
    const formulaKey = ({ no: "formulaNo", length: "formulaL", breadth: "formulaB", height: "formulaH" } as const)[field];
    const formula = measureFieldFormula(r, field);
    const expr = r[`${field}Expr` as const];
    const rawText = measureFieldRaw(r, field);
    const resolved = resolvedRowFor(r);
    const hasRefError = !!resolved.hasRefError && !!formula;
    const key = cellKey(item.rowId, r.id, col);
    const isEditing = editing === key;
    // Excel-like: blank/0 dimensions render empty (with a "—" placeholder);
    // No. keeps its default "1" until cleared. While editing, show the draft.
    // Linked cells show the clean evaluated value (never the raw =R1 text)
    // until the cell is focused for editing.
    const display = rawText && !formula ? rawText : formatCellValueBlank(Number(resolved[field]) || 0);
    const value = isEditing ? (draft[key] ?? display) : display;
    const linkLabel = formula ? linkedCellLabel(formula, field) : "";
    const title = hasRefError
      ? `#REF! — ${formula} (circular or missing reference)`
      : formula
        ? `${formula} = ${formatCellValue(Number(resolved[field]) || 0)} · Linked to ${linkLabel}`
        : expr
          ? `${expr} = ${formatCellValue(Number(resolved[field]) || 0)}`
          : "Type a number, expression (=2*4.5+0.6) or link (=R1, =R1.L-0.30)";
    return (
      <span className={`xl-cell-wrap${formula ? " xl-cell-linked" : ""}${hasRefError ? " xl-cell-ref-error" : ""}`}>
        <input
          className="measure-input measure-num xl-cell"
          data-cell={key}
          data-field={key}
          data-rowid={item.rowId}
          value={value}
          placeholder="—"
          title={title}
          disabled={r.rebar}
          onFocus={(e) => { setEditing(key); setDraft((d) => ({ ...d, [key]: rawText ?? display })); e.target.select(); }}
          onBlur={(e) => {
            setEditing(null);
            setDraft((d) => { const next = { ...d }; delete next[key]; return next; });
            commitNumeric(item, r, field, e.target.value);
          }}
          onChange={(e) => {
            // Keep raw text local for smooth typing; live-evaluate so Row Qty updates instantly.
            const raw = e.target.value;
            setDraft((d) => ({ ...d, [key]: raw }));
            if (hasRReference(raw)) {
              // Store the raw formula immediately; the global resolver
              // (Index.tsx syncQty) re-evaluates every dependent row.
              onUpdateRow(item.sheet, item.rowId, r.id, { [formulaKey]: raw.trim(), [`${field}Expr`]: undefined } as Partial<MeasureRow>);
            } else if (isExpression(raw)) {
              const ev = evalExpression(raw);
              if (ev !== null) onUpdateRow(item.sheet, item.rowId, r.id, { [field]: ev, [`${field}Expr`]: raw.trim(), [formulaKey]: undefined } as Partial<MeasureRow>);
            } else {
              onUpdateRow(item.sheet, item.rowId, r.id, { [field]: parseCellNumber(raw), [`${field}Expr`]: undefined, [formulaKey]: undefined } as Partial<MeasureRow>);
            }
          }}
          onKeyDown={(e) => handleGridKeyDown(e, item, rowIdx, col)}
        />
        {!isEditing && formula && (
          <span className="xl-link-badge" title={title}>
            <Link2 size={10} /> {hasRefError ? "#REF!" : linkLabel}
          </span>
        )}
      </span>
    );
  };

  /** Editable cell inside the Road Cross-Section chainage table (chainage / areas / interval). */
  const crossCell = (
    item: EstimateItem,
    r: CrossSectionRow,
    field: "chainage" | "cutArea" | "fillArea" | "interval",
    opts?: { placeholder?: string; title?: string },
  ) => {
    const key = `cs:${item.rowId}:${r.id}:${field}`;
    const isEditing = editing === key;
    const expr = field === "cutArea" ? r.cutExpr : field === "fillArea" ? r.fillExpr : undefined;
    const rawValue =
      field === "chainage"
        ? formatChainage(Number(r.chainage) || 0)
        : field === "interval"
          ? r.interval !== undefined && r.interval !== null
            ? formatCellValue(Number(r.interval) || 0)
            : ""
          : formatCellValueBlank(Number(r[field]) || 0);
    const value = isEditing ? (draft[key] ?? (expr || rawValue)) : rawValue;
    const commit = (raw: string) => {
      const trimmed = raw.trim();
      if (field === "chainage") {
        const ch = parseChainage(trimmed);
        if (Number.isFinite(ch)) updateCrossRow(item, r.id, { chainage: ch });
        return;
      }
      if (field === "interval") {
        if (!trimmed) {
          updateCrossRow(item, r.id, { interval: undefined });
          return;
        }
        updateCrossRow(item, r.id, { interval: parseCellNumber(trimmed) });
        return;
      }
      const exprKey = field === "cutArea" ? "cutExpr" : "fillExpr";
      if (isExpression(trimmed)) {
        const ev = evalExpression(trimmed);
        if (ev !== null) {
          updateCrossRow(item, r.id, { [field]: ev, [exprKey]: trimmed } as Partial<CrossSectionRow>);
          return;
        }
      }
      updateCrossRow(item, r.id, { [field]: parseCellNumber(trimmed), [exprKey]: undefined } as Partial<CrossSectionRow>);
    };
    return (
      <input
        className="measure-input measure-num xl-cell"
        data-field={key}
        value={value}
        placeholder={opts?.placeholder ?? "—"}
        title={opts?.title || (expr ? `${expr} = ${formatCellValue(Number(r[field]) || 0)}` : "Type a number or expression, e.g. =0.5*(2.4+1.2)*1.5")}
        onFocus={(e) => { setEditing(key); setDraft((d) => ({ ...d, [key]: expr || rawValue })); e.target.select(); }}
        onBlur={(e) => {
          setEditing(null);
          setDraft((d) => { const next = { ...d }; delete next[key]; return next; });
          commit(e.target.value);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft((d) => ({ ...d, [key]: raw }));
          if (field === "chainage" || field === "interval") return;
          const exprKey = field === "cutArea" ? "cutExpr" : "fillExpr";
          if (isExpression(raw)) {
            const ev = evalExpression(raw);
            if (ev !== null) updateCrossRow(item, r.id, { [field]: ev, [exprKey]: raw.trim() } as Partial<CrossSectionRow>);
          } else {
            updateCrossRow(item, r.id, { [field]: parseCellNumber(raw), [exprKey]: undefined } as Partial<CrossSectionRow>);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
    );
  };

  /* ---- Smart searchable norm combobox (rendered at top AND bottom) ---- */
  const renderNormCombobox = (instance: "top" | "bottom") => {
    const query = pickQuery[instance] || "";
    const isOpen = !!pickOpen[instance];
    const results = pickerResults(query);
    const highlight = Math.min(pickHighlight[instance] || 0, Math.max(results.length - 1, 0));
    const setQuery = (v: string) => {
      setPickQuery((p) => ({ ...p, [instance]: v }));
      setPickOpen((p) => ({ ...p, [instance]: true }));
      setPickHighlight((p) => ({ ...p, [instance]: 0 }));
    };
    const onKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setPickOpen((p) => ({ ...p, [instance]: true }));
        setPickHighlight((p) => ({ ...p, [instance]: Math.min((p[instance] || 0) + 1, Math.max(results.length - 1, 0)) }));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setPickHighlight((p) => ({ ...p, [instance]: Math.max((p[instance] || 0) - 1, 0) }));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const target = results[highlight];
        if (target) pickNormItem(instance, target.id, target.sheet);
      } else if (e.key === "Escape") {
        setPickOpen((p) => ({ ...p, [instance]: false }));
      }
    };
    return (
      <div className="estimate-add print:hidden">
        <div className="estimate-add-title">
          <Ruler size={15} />
          <span>{isUC ? "नर्म्सबाट नयाँ काम थप्नुहोस्" : "Add Item Work from Norms"}</span>
        </div>
        <div className="norm-combo" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setPickOpen((p) => ({ ...p, [instance]: false })); }}>
          <Search size={15} className="norm-combo-icon" />
          <input
            type="text"
            className="norm-combo-input"
            value={query}
            placeholder={isUC ? "काम खोज्नुहोस् — NRM514, DOR 26.3, Earthwork, M20…" : "Search by NRM / DOR code or work — e.g. NRM514, DOR 26.3 (C), Earthwork, M20…"}
            aria-label={isUC ? "नर्म्स खोज्नुहोस्" : "Search norms"}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setPickOpen((p) => ({ ...p, [instance]: true }))}
            onKeyDown={onKeyDown}
          />
          {isOpen && (
            <div className="norm-combo-menu" role="listbox" onMouseDown={(e) => e.preventDefault()}>
              {results.map((n, i) => (
                <button
                  type="button"
                  key={n.id}
                  role="option"
                  aria-selected={i === highlight}
                  className={`norm-combo-row ${i === highlight ? "active" : ""}`}
                  onMouseEnter={() => setPickHighlight((p) => ({ ...p, [instance]: i }))}
                  onClick={() => pickNormItem(instance, n.id, n.sheet)}
                >
                  <span className="norm-combo-ref">{n.ref || "—"}</span>
                  <span className="norm-combo-main">
                    <span className="norm-combo-name">{isUC ? n.nameNe : n.name}</span>
                    <span className="norm-combo-cat">
                      {n.nrmId && <span className="norm-combo-nrm">{n.nrmId}</span>}
                      {n.dorCode && <span className="norm-combo-dor">{n.dorCode}</span>}
                      {isUC ? n.categoryNe : n.categoryEn} · {n.sheet === 1 ? (isUC ? "भवन" : "Building") : (isUC ? "सडक" : "Road")}
                    </span>
                  </span>
                  <span className="norm-combo-unit">{n.unit}</span>
                  <span className="norm-combo-rate">{isUC ? "रु." : "NRs."} {fmt(n.liveRate)}</span>
                </button>
              ))}
              {!results.length && (
                <div className="norm-combo-empty">{isUC ? "मिल्दो नर्म्स भेटिएन" : "No matching norms found"}</div>
              )}
              <div className="norm-combo-custom-row">
                <button type="button" className="norm-combo-custom" onClick={() => pickCustomItem(instance, 1)}>
                  <FilePlus2 size={14} />
                  <span>{isUC ? "दर विश्लेषण सहितको नयाँ आइटम बनाउनुहोस्" : "Create Custom Item with Rate Analysis"}</span>
                </button>
                <div className="norm-combo-custom-sheets" role="group" aria-label={isUC ? "सिट छान्नुहोस्" : "Choose sheet"}>
                  <button type="button" className="norm-combo-sheet-btn" onClick={() => pickCustomItem(instance, 1)}>{isUC ? "भवन" : "Building"}</button>
                  <button type="button" className="norm-combo-sheet-btn" onClick={() => pickCustomItem(instance, 2)}>{isUC ? "सडक" : "Road"}</button>
                </div>
              </div>
            </div>
          )}
        </div>
        <span className="norm-combo-hint print:hidden">
          {isUC ? "टाइप गर्नासाथ दर सहितका नर्म्स देखिन्छन्" : "Live unit rates from Rate Analysis & Master Rates"}
        </span>
      </div>
    );
  };

  return (
    <div className="sheet-panel estimate-panel print-area" data-print-area="estimate" ref={gridRef}>
      <OfficialLetterhead letterhead={letterhead} municipality={municipality} />
      {stamp.directory && (
        <PrintSignatureFooter kind="estimate" directory={stamp.directory} workflow={stamp.workflow} signatures={stamp.signatures} executionMode={execMode} />
      )}
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">{isUC ? "३. परिमाण अनुमान" : "3. QUANTITY ESTIMATE"}</div>
          <h2>{isUC ? "परिमाण अनुमान (नापी खाता)" : "Quantity Estimate — Detailed Measurement Sheet"}</h2>
          <p>
            {isUC
              ? "Excel शैलीको तालिका — No × L × B × H लेख्नुहोस्, Enter / Tab / Arrow कुञ्जीले सार्नुहोस्, =2*4.5+0.6 जस्ता अभिव्यक्ति लेख्नुहोस्, वा Ctrl+V ले Excel बाट पङ्क्ति टाँस्नुहोस्। जम्मा BOQ परिमाणमा सिङ्क हुन्छ।"
              : "Excel-style grid — type No × L × B × H, use Enter / Tab / Arrow keys to move, type expressions like =2*4.5+0.6, or press Ctrl+V to paste rows straight from Excel. Totals sync to the BOQ quantity."}
          </p>
        </div>
        <div className="heading-actions print:hidden">
          <button className="btn btn-outline" onClick={() => onGoBoq(1)}>
            <Link2 size={15} /> {isUC ? "BOQ हेर्नुहोस्" : "View BOQ"}
          </button>
        </div>
      </div>

      <div className="xl-hints print:hidden">
        {isUC ? (
          <>
            <span><Keyboard size={13} /> Enter ↓ · Tab → · Shift+Tab ← · ↑ ↓ कुञ्जीहरूले सेलहरूबीच सार्नुहोस्</span>
            <span><ClipboardPaste size={13} /> Ctrl+V ले Excel बाट टाँस्नुहोस् (विवरण | संख्या | L | B | H)</span>
            <span>अभिव्यक्तिहरू: <code>=2*4.5+0.6</code> → <b>9.6</b> · सूत्र हेर्न सेलमा होभर गर्नुहोस्</span>
            <span>पङ्क्ति लिङ्क: <code>=R1</code> (उही स्तम्भ) · <code>=R1.L-0.30</code> · <code>=R1.Qty</code> — स्रोत पङ्क्ति सम्पादन गर्दा आश्रित पङ्क्तिहरू पुनः गणना हुन्छन्</span>
            <span><Route size={13} /> सडक आइटमहरू: चेनेज अनुसार माटोको कामको लागि <b>सडक क्रस-सेक्सन</b> मा बदल्नुहोस् (औसत अन्त्य क्षेत्रफल)</span>
          </>
        ) : (
          <>
            <span><Keyboard size={13} /> Enter ↓ · Tab → · Shift+Tab ← · ↑ ↓ arrows move between cells</span>
            <span><ClipboardPaste size={13} /> Ctrl+V paste from Excel (Description | No | L | B | H)</span>
            <span>Expressions: <code>=2*4.5+0.6</code> → <b>9.6</b> · hover a cell to see its formula</span>
            <span>Row links: <code>=R1</code> (same column) · <code>=R1.L-0.30</code> · <code>=R1.Qty</code> — edit the source row and dependents recalculate</span>
            <span><Route size={13} /> Road items: switch to <b>Road Cross-Section</b> for chainage-wise earthwork (Average End Area)</span>
          </>
        )}
      </div>
      {pasteMsg && <div className="xl-paste-toast print:hidden">{pasteMsg}</div>}

      {/* Smart searchable norm picker — type to filter all norms with live rates */}
      {renderNormCombobox("top")}

      {!safeItems.length && (
        <div className="empty-state">
          <div className="empty-icon"><Ruler size={26} /></div>
          <b>{isUC ? "BOQ आइटमहरू छैनन् — नापी खाता खाली छ" : "No BOQ items yet — the measurement sheet is empty"}</b>
          <span>{isUC ? "माथि नर्म्स थप्नुहोस्, वा भवन / सडक BOQ ट्याबहरूमा आइटमहरू थप्नुहोस् — तिनीहरू यहाँ स्वतः देखिन्छन्।" : "Add a norm above, or add items in the Building / Road BOQ tabs — they will appear here automatically."}</span>
        </div>
      )}

      {safeItems.map((item, idx) => {
        const isOpen = open[item.rowId] ?? true;
        const safeMeasurements = Array.isArray(item.measurements) ? item.measurements : [];
        const total = measuredTotal(safeMeasurements.map((r) => resolvedRowFor(r)));
        const linked = hasMeasurements(safeMeasurements);
        const rebarItem = isRebarNorm(item.normDesc);
        const isRoad = item.sheet === 2;
        const csMode = isRoad && itemMode(item) === "cross";
        const csTotals = crossSectionTotals(item.crossSection?.rows);
        const csLinkedQty = crossSectionLinkedQty(item.crossSection);
        const csLinked = hasCrossSection(item.crossSection);
        const displayTotal = csMode ? csLinkedQty : total;
        const displayLinked = csMode ? csLinked : linked;
        return (
          <div className="estimate-block xl-block" key={item.rowId} onPaste={(e) => handlePaste(e, item)}>
            <div className="estimate-block-head">
              <button type="button" className="icon-btn estimate-toggle print:hidden" onClick={() => toggle(item.rowId)} title={isUC ? (isOpen ? "खुम्च्याउनुहोस्" : "फैलाउनुहोस्") : isOpen ? "Collapse" : "Expand"}>
                {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </button>
              <span className="estimate-sn">{String(idx + 1).padStart(2, "0")}</span>
              <div className="estimate-block-title">
                <div className="norm-picker estimate-norm-picker print:hidden">
                  <Search size={14} />
                  <select value={item.normId} onChange={(e) => onChangeNorm(item.sheet, item.rowId, e.target.value)} aria-label={isUC ? "नर्म्स" : "Norm"}>
                    <option value="">{isUC ? "नर्म्स छान्नुहोस्…" : "Select a norm…"}</option>
                    {safeNorms.filter((n) => n.sheet === item.sheet).map((n) => {
                      const official = OFFICIAL_CODE_BY_REF[splitNormDesc(n.desc).ref];
                      const codes = [n.nrmId || official?.nrmId, n.dorCode || official?.dorCode].filter(Boolean).join(" · ");
                      return <option value={n.id} key={n.id}>{codes ? `${n.desc} [${codes}]` : n.desc}</option>;
                    })}
                  </select>
                </div>
                <span className="estimate-desc-print">{item.normDesc || (isUC ? "— नर्म्स छान्नुहोस् —" : "— Select a norm —")}</span>
                <span className={`category ${item.sheet === 1 ? "building" : "road"}`}>{isUC ? (item.sheet === 1 ? "भवन" : "सडक") : item.sheet === 1 ? "Building" : "Road"}</span>
                {displayLinked && <span className="linked-badge"><Link2 size={11} /> {isUC ? "नापी खाताबाट लिङ्क गरिएको" : "Linked from Estimate Sheet"}</span>}
              </div>
              <div className="estimate-block-meta">
                <span className="estimate-unit">{item.unit || "—"}</span>
                <span className="estimate-total">
                  {isUC
                    ? csMode
                      ? <>क्रस-सेक्सन आयतन: <b>{fmt(displayTotal)}</b> {item.unit}</>
                      : <>कुल नापिएको परिमाण: <b>{fmt(displayTotal)}</b> {item.unit}</>
                    : csMode
                      ? <>Cross-Section Volume: <b>{fmt(displayTotal)}</b> {item.unit}</>
                      : <>Total Measured Qty: <b>{fmt(displayTotal)}</b> {item.unit}</>}
                </span>
                {/* Departmental / Norms rate auto-linked from Rate Analysis (Tab 3) */}
                <span className="estimate-rate-badge" title={isUC ? "विभागीय / नर्म्स एकाइ दर — दर विश्लेषण (ट्याब ३) / मुख्य नर्म्स र दरहरूबाट स्वतः लिङ्क गरिएको" : "Departmental / Norms Unit Rate — auto-linked from Rate Analysis (Tab 3) / Master Norms & Rates"}>
                  {isUC ? <>दर (रु.): <b>{fmt(item.deptRate || 0)}</b></> : <>Rate (NRs.): <b>{fmt(item.deptRate || 0)}</b></>}
                </span>
                <button
                  type="button"
                  className="estimate-rate-link print:hidden"
                  title={isUC ? "यो आइटमको दर विश्लेषण हेर्नुहोस्" : "View this item's Rate Analysis breakdown"}
                  onClick={() => viewRateAnalysis(item.rowId)}
                >
                  {isUC ? "दर विश्लेषण हेर्नुहोस्" : "View Rate Analysis"} <ArrowUpRight size={12} />
                </button>
                <SpecButton
                  isUC={isUC}
                  onClick={() => setSpecItem({ desc: item.normDesc || "", unit: item.unit, ref: splitNormDesc(item.normDesc || "").ref || undefined })}
                />
                <span className="estimate-amount-badge" title={isUC ? "अनुमानित रकम = कुल नापिएको परिमाण × विभागीय दर" : "Estimated Amount = Total Measured Qty × Departmental Rate"}>
                  {isUC ? <>अनुमानित रकम: <b>रु. {fmt(displayTotal * (item.deptRate || 0))}</b></> : <>Estimated Amount: <b>NRs. {fmt(displayTotal * (item.deptRate || 0))}</b></>}
                </span>
                <button type="button" className="icon-btn delete print:hidden" title={isUC ? "BOQ बाट आइटम हटाउनुहोस्" : "Remove item from BOQ"} onClick={() => onRemoveItem(item.sheet, item.rowId)}>
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {isOpen && isRoad && (
              <div className="cs-mode-toggle print:hidden">
                <span className="cs-mode-label"><Route size={13} /> {isUC ? "नापी विधि:" : "Measurement mode:"}</span>
                <div className="cs-mode-btns" role="tablist" aria-label={isUC ? "नापी विधि" : "Measurement mode"}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!csMode}
                    className={`cs-mode-btn ${!csMode ? "active" : ""}`}
                    onClick={() => setMode((m) => ({ ...m, [item.rowId]: "standard" }))}
                  >
                    {isUC ? "सामान्य (No × L × B × H)" : "Standard (No × L × B × H)"}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={csMode}
                    className={`cs-mode-btn ${csMode ? "active" : ""}`}
                    onClick={() => setMode((m) => ({ ...m, [item.rowId]: "cross" }))}
                  >
                    {isUC ? "सडक क्रस-सेक्सन (चेनेज र क्षेत्रफल)" : "Road Cross-Section (Chainage & Area)"}
                  </button>
                </div>
              </div>
            )}

            {isOpen && csMode && (
              <div className="cs-wrap" onPaste={(e) => handleCrossPaste(e, item)}>
                <div className="cs-toolbar print:hidden">
                  <div className="cs-generator">
                    <span className="cs-gen-title"><Wand2 size={13} /> {isUC ? "चेनेजहरू बनाउनुहोस्" : "Generate Chainages"}</span>
                    <label>
                      <span>{isUC ? "सुरु चेनेज" : "Start Chainage"}</span>
                      <input
                        value={(gen[item.rowId] || { start: "0", end: "100", interval: "20" }).start}
                        placeholder="0+000"
                        onChange={(e) => setGen((g) => ({ ...g, [item.rowId]: { ...(g[item.rowId] || { start: "0", end: "100", interval: "20" }), start: e.target.value } }))}
                      />
                    </label>
                    <label>
                      <span>{isUC ? "अन्त्य चेनेज" : "End Chainage"}</span>
                      <input
                        value={(gen[item.rowId] || { start: "0", end: "100", interval: "20" }).end}
                        placeholder="0+100"
                        onChange={(e) => setGen((g) => ({ ...g, [item.rowId]: { ...(g[item.rowId] || { start: "0", end: "100", interval: "20" }), end: e.target.value } }))}
                      />
                    </label>
                    <label>
                      <span>{isUC ? "अन्तराल (मि.)" : "Interval (m)"}</span>
                      <input
                        value={(gen[item.rowId] || { start: "0", end: "100", interval: "20" }).interval}
                        placeholder="20"
                        onChange={(e) => setGen((g) => ({ ...g, [item.rowId]: { ...(g[item.rowId] || { start: "0", end: "100", interval: "20" }), interval: e.target.value } }))}
                      />
                    </label>
                    <button type="button" className="btn btn-outline" onClick={() => generateForItem(item)}>
                      <Wand2 size={14} /> {isUC ? "बनाउनुहोस्" : "Generate"}
                    </button>
                  </div>
                  <div className="cs-link-selector">
                    <label>
                      <span>{isUC ? "BOQ परिमाणमा सिङ्क गर्नुहोस्:" : "Sync to BOQ quantity:"}</span>
                      <select
                        value={item.crossSection?.linkTo || "cut"}
                        onChange={(e) => applyCrossSection(item, { rows: safeCrossSection(item).rows, linkTo: e.target.value as "cut" | "fill" })}
                      >
                        <option value="cut">{isUC ? "खन्ने आयतन (घनमि.)" : "Cutting Volume (Cum)"}</option>
                        <option value="fill">{isUC ? "भर्ने आयतन (घनमि.)" : "Filling Volume (Cum)"}</option>
                      </select>
                    </label>
                    <span className="cs-hint">{isUC ? "Ctrl+V ले Excel बाट टाँस्नुहोस्: चेनेज | खन्ने क्षेत्रफल | भर्ने क्षेत्रफल" : "Ctrl+V paste from Excel: Chainage | Cutting Area | Filling Area"}</span>
                  </div>
                </div>

                <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="report-table estimate-table xl-grid cs-table min-w-max">
                    <thead>
                      <tr>
                        <th className="xl-sn">{isUC ? "क्र.सं." : "S.N."}</th>
                        <th className="num">{isUC ? "चेनेज (मि.)" : "Chainage (m)"}</th>
                        <th className="num">{isUC ? "खन्ने क्षेत्रफल A1/A2 (वर्गमि.)" : "Cutting Area A1/A2 (Sqm)"}</th>
                        <th className="num">{isUC ? "भर्ने क्षेत्रफल A1/A2 (वर्गमि.)" : "Filling Area A1/A2 (Sqm)"}</th>
                        <th className="num">{isUC ? "अन्तराल लम्बाइ L (मि.)" : "Interval Length L (m)"}</th>
                        <th className="num">{isUC ? "औसत खन्ने क्षेत्रफल (वर्गमि.)" : "Mean Cutting Area (Sqm)"}</th>
                        <th className="num">{isUC ? "खन्ने आयतन (घनमि.)" : "Cutting Volume (Cum)"}</th>
                        <th className="num">{isUC ? "औसत भर्ने क्षेत्रफल (वर्गमि.)" : "Mean Filling Area (Sqm)"}</th>
                        <th className="num">{isUC ? "भर्ने आयतन (घनमि.)" : "Filling Volume (Cum)"}</th>
                        <th className="print:hidden">{isUC ? "कार्यहरू" : "Actions"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {computeCrossSection(item.crossSection?.rows).map((c, rowIdx) => (
                        <tr key={c.row.id}>
                          <td className="xl-sn-cell">{rowIdx + 1}</td>
                          <td className="num">{crossCell(item, c.row, "chainage", { placeholder: "0+000", title: isUC ? "चेनेज — 0+020 वा साधारण मिटर (20) लेख्नुहोस्" : "Chainage — type 0+020 or plain metres (20)" })}</td>
                          <td className="num">{crossCell(item, c.row, "cutArea", { placeholder: "0.00" })}</td>
                          <td className="num">{crossCell(item, c.row, "fillArea", { placeholder: "0.00" })}</td>
                          <td className="num">
                            {rowIdx === 0 ? (
                              <span className="cs-auto-cell">—</span>
                            ) : (
                              crossCell(item, c.row, "interval", { placeholder: fmt(c.interval), title: `Auto: ${formatChainage(Number(c.row.chainage) || 0)} − ${formatChainage(Number(item.crossSection?.rows[rowIdx - 1]?.chainage) || 0)} = ${fmt(c.interval)} m — type to override, clear to auto` })
                            )}
                          </td>
                          <td className="num cs-computed">{fmt(c.meanCut)}</td>
                          <td className="num strong cs-computed">{fmt(c.cutVol)}</td>
                          <td className="num cs-computed">{fmt(c.meanFill)}</td>
                          <td className="num strong cs-computed">{fmt(c.fillVol)}</td>
                          <td className="print:hidden">
                            <button type="button" className="icon-btn delete" title={isUC ? "चेनेज पङ्क्ति मेटाउनुहोस्" : "Delete chainage row"} onClick={() => deleteCrossRow(item, c.row.id)}>
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!(item.crossSection?.rows?.length) && (
                        <tr>
                          <td colSpan={10} className="muted-cell">
                              {isUC
                                ? <>अझै चेनेजहरू छैनन् — माथि <b>चेनेजहरू बनाउनुहोस्</b> प्रयोग गर्नुहोस्, पङ्क्ति थप्नुहोस्, वा Ctrl+V ले Excel बाट <b>चेनेज | खन्ने क्षेत्रफल | भर्ने क्षेत्रफल</b> टाँस्नुहोस्।</>
                                : <>No chainages yet — use <b>Generate Chainages</b> above, add a row, or paste <b>Chainage | Cutting Area | Filling Area</b> from Excel with Ctrl+V.</>}
                            </td>
                        </tr>
                      )}
                    {/* Totals in <tbody> (not <tfoot>) so they print exactly
                        ONCE at the very bottom — a <tfoot> repeats on every page. */}
                    <tr>
                                          <td colSpan={6}>{isUC ? "कुल खन्ने आयतन (घनमि.)" : "Total Cutting Volume (Cum)"}</td>
                                          <td className="num strong">{fmt(csTotals.cutVolume)}</td>
                                          <td colSpan={3} className="print:hidden">
                                            {(item.crossSection?.linkTo || "cut") === "cut" ? <span className="linked-badge"><Link2 size={11} /> {isUC ? "BOQ मा सिङ्क गरिएको" : "Synced to BOQ"}</span> : <span className="muted-cell">{isUC ? "लिङ्क गरिएको छैन" : "Not linked"}</span>}
                                          </td>
                                        </tr>
                                        <tr>
                                          <td colSpan={6}>{isUC ? "कुल भर्ने आयतन (घनमि.)" : "Total Filling Volume (Cum)"}</td>
                                          <td className="num strong">{fmt(csTotals.fillVolume)}</td>
                      <td colSpan={3} className="print:hidden">
                        {(item.crossSection?.linkTo || "cut") === "fill" ? <span className="linked-badge"><Link2 size={11} /> {isUC ? "BOQ मा सिङ्क गरिएको" : "Synced to BOQ"}</span> : <span className="muted-cell">{isUC ? "लिङ्क गरिएको छैन" : "Not linked"}</span>}
                      </td>
                    </tr>
                    </tbody>
                  </table>
                </div>
                <div className="estimate-row-actions print:hidden">
                  <button type="button" className="btn btn-outline" onClick={() => addCrossRow(item)}>
                    <Plus size={14} /> {isUC ? "चेनेज पङ्क्ति थप्नुहोस्" : "Add chainage row"}
                  </button>
                  <button type="button" className="text-action" onClick={() => onGoBoq(item.sheet)}>
                    {isUC ? "BOQ मा खोल्नुहोस्" : "Open in BOQ"} <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {isOpen && !csMode && (
              <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
                <table className="report-table estimate-table xl-grid min-w-max">
                  <thead>
                    <tr>
                      <th className="xl-sn">{isUC ? "क्र.सं." : "S.N."}</th>
                      <th>{isUC ? "कामको विवरण" : "Description of Work"}</th>
                      <th className="num">No.</th>
                      <th className="num">{isUC ? "लम्बाइ (L)" : "Length (L)"}</th>
                      <th className="num">{isUC ? "चौडाइ (B)" : "Breadth (B)"}</th>
                      <th className="num">{isUC ? "उचाइ/गहिराइ (H)" : "Height/Depth (H)"}</th>
                      <th className="num">{isUC ? "परिमाण" : "Quantity"}</th>
                      <th>{isUC ? "कैफियत" : "Remarks"}</th>
                      <th className="print:hidden">{isUC ? "कटौती" : "Deduction"}</th>
                      <th className="print:hidden">{isUC ? "कार्यहरू" : "Actions"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {safeMeasurements.map((r, rowIdx) => {
                      const resolvedR = resolvedRowFor(r);
                      const q = rowQty(resolvedR);
                      const abs = rowQtyAbs(resolvedR);
                      const rNumber = rNumberByMeasureId.get(r.id);
                      return (
                        <tr key={r.id} className={`${r.deduction ? "row-deduction" : ""}${resolvedR.hasRefError ? " row-ref-error" : ""}`}>
                          <td className="xl-sn-cell">
                            {rowIdx + 1}
                            {rNumber !== undefined && (
                              <span className="xl-r-tag" title={isUC ? `पङ्क्ति सन्दर्भ R${rNumber} — सूत्रहरूमा =R${rNumber} लेख्नुहोस्` : `Row reference R${rNumber} — type =R${rNumber} in a formula to link here`}>
                                R{rNumber}
                              </span>
                            )}
                          </td>
                          <td>
                            <input
                              className="measure-input measure-desc xl-cell"
                              data-cell={cellKey(item.rowId, r.id, "desc")}
                              data-field={cellKey(item.rowId, r.id, "desc")}
                              data-rowid={item.rowId}
                              value={r.description}
                              placeholder={isUC ? (r.rebar ? "उदा. स्तम्भ C1–C4 का डण्डीहरू" : "उदा. ग्रिड A-1 देखि A-4 फुटिङ") : r.rebar ? "e.g. Column C1–C4 bars" : "e.g. Grid A-1 to A-4 Footing"}
                              onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { description: e.target.value })}
                              onKeyDown={(e) => handleGridKeyDown(e, item, rowIdx, "desc")}
                            />
                            {rebarItem && (
                              <label className="rebar-toggle print:hidden">
                                <input
                                  type="checkbox"
                                  checked={!!r.rebar}
                                  onChange={(e) => onToggleRebar(item.sheet, item.rowId, r.id, e.target.checked)}
                                />
                                {isUC ? "डण्डी बेन्डिङ सहयोगी (रिबार)" : "Bar-bending helper (Rebar)"}
                              </label>
                            )}
                            {r.rebar && (
                              <div className="rebar-fields print:hidden">
                                <label>
                                  <span>{isUC ? "डण्डी व्यास (मिमी)" : "Bar Dia (mm)"}</span>
                                  <select value={r.dia || 12} onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { dia: Number(e.target.value) })}>
                                    {REBAR_DIAS.map((d) => <option key={d} value={d}>{d} mm</option>)}
                                  </select>
                                </label>
                                <label>
                                  <span>{isUC ? "डण्डीहरूको संख्या" : "No. of Bars"}</span>
                                  <DecimalInput data-field={`rebar-bars:${item.rowId}:${r.id}`} value={r.bars || 0} placeholder="—" onChange={(n) => onUpdateRow(item.sheet, item.rowId, r.id, { bars: n })} />
                                </label>
                                <label>
                                  <span>{isUC ? "काट्ने लम्बाइ (मि.)" : "Cutting Length (m)"}</span>
                                  <DecimalInput data-field={`rebar-cut:${item.rowId}:${r.id}`} value={r.cutLength || 0} placeholder="—" onChange={(n) => onUpdateRow(item.sheet, item.rowId, r.id, { cutLength: n })} />
                                </label>
                                <span className="rebar-weight">
                                  = {fmt(rebarWeight(r.dia || 0, r.bars || 0, r.cutLength || 0))} {isUC ? "टन" : "Tonne"}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="num">{numericCell(item, r, rowIdx, "no", "no")}</td>
                          <td className="num">{numericCell(item, r, rowIdx, "length", "length")}</td>
                          <td className="num">{numericCell(item, r, rowIdx, "breadth", "breadth")}</td>
                          <td className="num">{numericCell(item, r, rowIdx, "height", "height")}</td>
                          <td className="num strong xl-qty">
                            {resolvedR.hasRefError ? (
                              <span className="xl-ref-error" title={isUC ? "वृत्ताकार / अमान्य सन्दर्भ" : "Circular or invalid reference"}>#REF!</span>
                            ) : (
                              <>{r.deduction ? "−" : ""}{fmt(abs)}{r.rebar && <small className="rebar-tonne"> {isUC ? "टन" : "Tonne"}</small>}</>
                            )}
                          </td>
                          <td>
                            <input
                              className="measure-input xl-cell xl-remarks"
                              data-cell={cellKey(item.rowId, r.id, "remarks")}
                              data-field={cellKey(item.rowId, r.id, "remarks")}
                              data-rowid={item.rowId}
                              value={r.remarks || ""}
                              placeholder={isUC ? "कैफियत…" : "Remarks…"}
                              onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { remarks: e.target.value })}
                              onKeyDown={(e) => handleGridKeyDown(e, item, rowIdx, "remarks")}
                            />
                          </td>
                          <td className="print:hidden">
                            <input
                              type="checkbox"
                              checked={r.deduction}
                              title={isUC ? "कटौती — कुलबाट घटाउनुहोस्" : "Deduction — subtract from total"}
                              onChange={(e) => onUpdateRow(item.sheet, item.rowId, r.id, { deduction: e.target.checked })}
                            />
                          </td>
                          <td className="print:hidden">
                            <button type="button" className="icon-btn delete" title={isUC ? "नापी पङ्क्ति मेटाउनुहोस्" : "Delete measurement row"} onClick={() => onDeleteRow(item.sheet, item.rowId, r.id)}>
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {!safeMeasurements.length && (
                      <tr>
                        <td colSpan={10} className="muted-cell">
                          {isUC ? "अझै नापीहरू छैनन् — परिमाण BOQ ट्याबमा म्यानुअल रूपमा प्रविष्ट गरिएको छ। नापी पङ्क्ति थप्नुहोस्, वा Ctrl+V ले Excel बाट पङ्क्तिहरू टाँस्नुहोस्।" : "No measurements yet — quantity is entered manually in the BOQ tab. Add a measurement row, or paste rows from Excel with Ctrl+V."}
                        </td>
                      </tr>
                    )}
                  {/* Total in <tbody> (not <tfoot>) so it prints exactly
                      ONCE at the very bottom — a <tfoot> repeats on every page. */}
                  <tr>
                    <td colSpan={6}>{isUC ? `कुल नापिएको परिमाण → BOQ परिमाण (${item.unit})` : `Total Measured Qty → BOQ Quantity (${item.unit})`}</td>
                    <td className="num strong">{fmt(total)}</td>
                    <td colSpan={3} className="print:hidden">
                      {linked ? <span className="linked-badge"><Link2 size={11} /> {isUC ? "BOQ मा सिङ्क गरिएको" : "Synced to BOQ"}</span> : <span className="muted-cell">{isUC ? "BOQ मा म्यानुअल" : "Manual in BOQ"}</span>}
                    </td>
                  </tr>
                  </tbody>
                </table>
                <div className="estimate-row-actions print:hidden">
                  <button type="button" className="btn btn-outline" onClick={() => onAddRow(item.sheet, item.rowId, false)}>
                    <Plus size={14} /> {isUC ? "नापी पङ्क्ति थप्नुहोस्" : "Add measurement row"}
                  </button>
                  {rebarItem && (
                    <button type="button" className="btn btn-outline" onClick={() => onAddRow(item.sheet, item.rowId, true)}>
                      <Plus size={14} /> {isUC ? "रिबार पङ्क्ति थप्नुहोस्" : "Add rebar row"}
                    </button>
                  )}
                  <button type="button" className="text-action" onClick={() => onGoBoq(item.sheet)}>
                    {isUC ? "BOQ मा खोल्नुहोस्" : "Open in BOQ"} <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Bottom smart picker — add another item without scrolling to the top */}
      {renderNormCombobox("bottom")}

      {/* Technical specification drawer (DUDBC/DOR measurement rules) */}
      <SpecDrawer item={specItem} isUC={isUC} onClose={() => setSpecItem(null)} />
    </div>
  );
}

/**
 * Read-only measurement sheet used inside the printable Cost Report and
 * the Full Estimate Package bundle (Section 05).
 *
 * Prints EVERY project measurement section/item from workspace_state —
 * all building + road items that carry measurement rows or a road
 * cross-section, including positive quantities, negative deductions and
 * Rebar BBS rows. Items are grouped by sheet (Building first, then Road)
 * in first-seen order; nothing is truncated to the first section.
 */
export function PrintMeasurementSheet({
  items,
  precision,
}: {
  items: EstimateItem[];
  precision: Precision;
}) {
  const fmt = (n: number) => formatNum(n, precision);
  /* A4 print shows clean evaluated numerics only — resolve R-reference
     formulas globally (same numbering as the grid / Excel export) so a
     linked cell prints its value (e.g. 10.50), never the raw =R1 text. */
  const printResolution = useMemo(
        () =>
          resolveMeasureFormulas(
            (Array.isArray(items) ? items : []).map((it) => ({ rowId: it.rowId, measurements: Array.isArray(it.measurements) ? it.measurements : [] })),
          ),
        [items],
      );
    const printRowFor = (r: MeasureRow): ResolvedMeasureRow => {
      const resolved = printResolution.byMeasureId?.get(r.id ?? '');
      if (!resolved) return { ...r } as ResolvedMeasureRow;
      // Resolution map may return MeasureRow[] or ResolvedMeasureRow, take first if array
      return (Array.isArray(resolved) ? resolved[0] : resolved) ?? ({ ...r } as ResolvedMeasureRow);
    };
  /* Execution mode from the provider. */
  const { mode, language, signatureLabels } = useExecutionMode();
  const isUC = mode === "user_committee";
  void language;
  void signatureLabels;
  const safeItems = (Array.isArray(items) ? items : []).filter((i) => !!i && typeof i === "object");
  /* EVERY norm item prints — not just items[0]. An item is included when
     it carries measurement rows (positive quantities, deductions and
     Rebar BBS rows alike) OR a road cross-section. Items with neither
     still print a single "no measurements" row so the section is a
     complete record of the whole BOQ (workspace_state.rows). */
  const withRows = safeItems.filter(
    (i) => (Array.isArray(i.measurements) ? i.measurements.length > 0 : false) || hasCrossSection(i.crossSection),
  );
  const printItems = withRows.length ? safeItems : [];
  if (!printItems.length) return null;
  /* Group by sheet (Building → Road), preserving first-seen order within
     each group so every measurement section prints exactly once. */
  const grouped: Array<{ sheet: 1 | 2; label: string; items: EstimateItem[] }> = [
    { sheet: 1 as const, label: pickPrintLabel(mode, "भवन कार्यहरू", "Building Works"), items: printItems.filter((i) => i.sheet === 1) },
    { sheet: 2 as const, label: pickPrintLabel(mode, "सडक तथा संरक्षण कार्यहरू", "Road & Protection Works"), items: printItems.filter((i) => i.sheet !== 1) },
  ].filter((g) => g.items.length > 0);
  let runningNo = 0;
  return (
    <div className="report-section print-section print-measurement">
      <div className="report-title">
        <div>
          <span className="report-letter print:hidden">M</span>
          <div>
            <h3>{pickPrintLabel(mode, "विस्तृत नापी विवरण", "Detailed Measurement Sheet")}</h3>
            <p className="print:hidden">{isUC ? "BOQ परिमाणहरूसँग लिङ्क गरिएका No × L × B × H नापीहरू" : "No × L × B × H measurements linked to BOQ quantities"}</p>
          </div>
        </div>
      </div>
      {grouped.map((group) => (
        <div key={group.sheet}>
          <div className="print-measure-group-head">{group.label}</div>
          {group.items.map((item) => {
            runningNo += 1;
            const itemNo = runningNo;
            return (
        <div className="print-measure-block" key={item.rowId}>
          <div className="print-measure-head">
            <b>{itemNo}. {item.normDesc}</b>
            <span>{item.sheet === 1 ? pickPrintLabel(mode, "भवन", "Building") : pickPrintLabel(mode, "सडक", "Road")} · {item.unit}</span>
          </div>
          {hasCrossSection(item.crossSection) ? (
            <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
              <table className="report-table min-w-max">
              <thead>
                <tr>
                  <th className="num">{pickPrintLabel(mode, "चेनेज (मि.)", "Chainage (m)")}</th>
                  <th className="num">{pickPrintLabel(mode, "खन्ने क्षेत्रफल (वर्गमि.)", "Cutting Area (Sqm)")}</th>
                  <th className="num">{pickPrintLabel(mode, "भर्ने क्षेत्रफल (वर्गमि.)", "Filling Area (Sqm)")}</th>
                  <th className="num">{pickPrintLabel(mode, "अन्तराल L (मि.)", "Interval L (m)")}</th>
                  <th className="num">{pickPrintLabel(mode, "औसत खन्ने क्षेत्रफल", "Mean Cutting Area")}</th>
                  <th className="num">{pickPrintLabel(mode, "खन्ने आयतन (घनमि.)", "Cutting Volume (Cum)")}</th>
                  <th className="num">{pickPrintLabel(mode, "औसत भर्ने क्षेत्रफल", "Mean Filling Area")}</th>
                  <th className="num">{pickPrintLabel(mode, "भर्ने आयतन (घनमि.)", "Filling Volume (Cum)")}</th>
                </tr>
              </thead>
              <tbody>
                {computeCrossSection(item.crossSection?.rows).map((c) => (
                  <tr key={c.row.id}>
                    <td className="num">{formatChainage(Number(c.row.chainage) || 0)}</td>
                    <td className="num">{fmt(Number(c.row.cutArea) || 0)}</td>
                    <td className="num">{fmt(Number(c.row.fillArea) || 0)}</td>
                    <td className="num">{fmt(c.interval)}</td>
                    <td className="num">{fmt(c.meanCut)}</td>
                    <td className="num">{fmt(c.cutVol)}</td>
                    <td className="num">{fmt(c.meanFill)}</td>
                    <td className="num">{fmt(c.fillVol)}</td>
                  </tr>
                ))}
                {/* Totals in <tbody> (not <tfoot>) so they print once. */}
                <tr>
                  <td colSpan={5}>{pickPrintLabel(mode, "कुल खन्ने आयतन (घनमि.)", "Total Cutting Volume (Cum)")}</td>
                  <td className="num strong">{fmt(crossSectionTotals(item.crossSection?.rows).cutVolume)}</td>
                  <td colSpan={1}>{pickPrintLabel(mode, "कुल भर्ने आयतन (घनमि.)", "Total Filling Volume (Cum)")}</td>
                  <td className="num strong">{fmt(crossSectionTotals(item.crossSection?.rows).fillVolume)}</td>
                </tr>
                <tr>
                  <td colSpan={8}>
                    {pickPrintLabel(mode, "BOQ मा सिङ्क गरिएको", "Synced to BOQ")} ({item.crossSection?.linkTo === "fill" ? pickPrintLabel(mode, "भर्ने", "Filling") : pickPrintLabel(mode, "खन्ने", "Cutting")}): {fmt(crossSectionLinkedQty(item.crossSection))} {item.unit}
                  </td>
                </tr>
              </tbody>
            </table>
            </div>
          ) : (
            <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
              <table className="report-table min-w-max">
                <thead>
                  <tr>
                    <th style={{ width: "39%" }}>{pickPrintLabel(mode, "उप-विवरण / स्थान", "Sub-Description / Location")}</th>
                  <th className="num" style={{ width: "8%" }}>{pickPrintLabel(mode, "संख्या", "No.")}</th>
                  <th className="num" style={{ width: "9%" }}>L</th>
                  <th className="num" style={{ width: "9%" }}>B</th>
                  <th className="num" style={{ width: "9%" }}>H</th>
                  <th className="num" style={{ width: "11%" }}>{pickPrintLabel(mode, "पङ्क्ति परिमाण", "Row Qty")}</th>
                  <th style={{ width: "15%" }}>{pickPrintLabel(mode, "कैफियत", "Remarks")}</th>
                </tr>
              </thead>
              <tbody>
                {(Array.isArray(item.measurements) ? item.measurements : []).length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      {pickPrintLabel(mode, "नापी पङ्क्तिहरू छैनन् — परिमाण BOQ मा म्यानुअल रूपमा प्रविष्ट गरिएको छ।", "No measurement rows — quantity entered manually in the BOQ.")}
                    </td>
                    <td className="num strong">{fmt(item.quantity)} {item.unit}</td>
                  </tr>
                )}
                {(Array.isArray(item.measurements) ? item.measurements : []).map((rawR) => {
                  const r = printRowFor(rawR);
                  return (
                  <tr key={r.id} className={r.deduction ? "measure-row-deduction" : undefined}>
                    <td>
                      {r.description || "—"}
                      {r.rebar && <small className="rebar-note"> · Ø{r.dia || 12}mm × {r.bars || 0} {pickPrintLabel(mode, "डण्डी", "bars")} × {r.cutLength || 0} m</small>}
                      {r.deduction && <small className="deduction-note"> ({pickPrintLabel(mode, "कटौती", "Deduction")})</small>}
                    </td>
                    <td className="num">{r.rebar ? "—" : (Number(r.no) || 0) === 0 ? "—" : fmt(r.no)}</td>
                    <td className="num">{r.rebar ? "—" : (Number(r.length) || 0) === 0 ? "—" : fmt(r.length)}</td>
                    <td className="num">{r.rebar ? "—" : (Number(r.breadth) || 0) === 0 ? "—" : fmt(r.breadth)}</td>
                    <td className="num">{r.rebar ? "—" : (Number(r.height) || 0) === 0 ? "—" : fmt(r.height)}</td>
                    <td className="num">{r.deduction ? "−" : ""}{fmt(rowQtyAbs(r))}{r.rebar ? " T" : ""}</td>
                    <td>{r.remarks || "—"}</td>
                  </tr>
                  );
                })}
                {/* Total in <tbody> (not <tfoot>) so it prints once. */}
                <tr>
                  <td colSpan={6}>{pickPrintLabel(mode, "कुल नापिएको परिमाण", "Total Measured Qty")}</td>
                  <td className="num strong">
                    {(Array.isArray(item.measurements) ? item.measurements : []).length === 0
                      ? `${fmt(item.quantity)} ${item.unit}`
                      : `${fmt(measuredTotal((Array.isArray(item.measurements) ? item.measurements : []).map((r) => printRowFor(r))))} ${item.unit}`}
                  </td>
                </tr>
              </tbody>
            </table>
            </div>
          )}
        </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
