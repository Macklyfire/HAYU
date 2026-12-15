/**
 * Intelligent Technical Specification Generator (Tab 4 AoC / Tab 5 BoQ).
 *
 * `generateSmartItemDescription` synthesizes a full contract-grade item
 * description in clean, standard FIDIC/PPMO engineering BoQ phrasing —
 * answering What, How, Materials, Execution Method, Quality,
 * Curing/Protection and Inclusions/Exclusions — from:
 *   (a) the item's norm_code, category (DWRI / DOR / DUDBC / Custom),
 *       base_description and unit, and
 *   (b) the item's actual Rate Analysis breakdown (manpower / materials /
 *       equipment resource keys + labels), which is inspected dynamically:
 *       concrete mix & grade, aggregate size, mixer/vibrator presence,
 *       soil class & depth, mortar ratio, GI gabion mesh, excavator/breaker…
 *
 * Every description starts directly with the proper standard civil
 * engineering action phrase ("Providing and laying…", "Earthwork in
 * excavation in…", "Providing, straightening, cutting, bending…") — the
 * raw norm title is NEVER prepended as a "<Category> for <ItemName>"
 * prefix, so no "X for X" duplication can occur. Dry stone soling / dry
 * rubble masonry never mention cement mortar, curing or pointing.
 *
 * The exact Norm reference and matching Specification Section/Clause are
 * appended in brackets at the very end:
 *   contract mode       → `[Norms: <norm_code>, Spec: DoR Sec. 2000]`
 *   user_committee mode → pure formal Nepali text ending
 *                         `[नर्म्स: <norm_code>, स्पेसिफिकेसन: <Clause>]`
 *
 * References follow DWRI 2081 Rev.1, DoR 2073 (3rd Amendment 2082) and the
 * DUDBC Building Civil Specifications. Pure helper — no React, no state.
 */

import type { ExecutionMode } from "@/pms/lib/estimate";
import { executionModeConfig } from "@/pms/lib/constants";
import { specCategoryFor, type SpecCategoryId } from "@/pms/lib/specs";
import type { MasterSpecification } from "@/pms/types/masterSpecification";
import { findMasterSpec, fillSpecTemplate } from "@/pms/utils/specLookup";

/** One Rate Analysis resource line of an item (coefficient per output unit). */
export type SmartSpecResource = {
  key: string;
  label: string;
  unit?: string;
  qty?: number;
};

/** Everything the synthesizer needs about one consolidated BOQ/AoC item. */
export type SmartSpecInput = {
  /** Bare norm reference code, e.g. "20.2(C)", "9.4 I-A(i)", "DUDBC 3.02". */
  normCode: string;
  /** Issuing authority: DWRI / DOR / DUDBC / Custom (inferred when omitted). */
  category?: string;
  /** Base work description (the norm's work name, without the "Norms … —" prefix). */
  baseDescription: string;
  unit: string;
  /** Rate Analysis breakdown of the underlying norm. */
  manpower?: SmartSpecResource[];
  materials?: SmartSpecResource[];
  equipment?: SmartSpecResource[];
  /** Full stored description "Norms <code> — <name>" (fallback for parsing). */
  desc?: string;
  /** Norm sheet (1 = building, 2 = road) — used only for authority inference. */
  sheet?: 1 | 2;
  /** Master Specification linked to the underlying norm (Priority-1 lookup). */
  linkedSpecId?: string;
  /** Existing Master Specifications library (master_settings.specifications) —
      when a spec matches, its filled template wins over the built-in
      generator; otherwise the existing generator runs unchanged. */
  masterSpecifications?: MasterSpecification[];
};

export type SmartSpecCategory = "DWRI" | "DOR" | "DUDBC" | "Custom";

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const norm = (s: unknown): string =>
  String(s ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const hasKey = (list: SmartSpecResource[] | undefined, re: RegExp): boolean =>
  (Array.isArray(list) ? list : []).some((r) => re.test(`${r?.key ?? ""} ${r?.label ?? ""}`));

const anyResource = (input: SmartSpecInput, re: RegExp): boolean =>
  hasKey(input.materials, re) || hasKey(input.equipment, re) || hasKey(input.manpower, re);

/** Split a stored description "Norms 20.2(C) — RCC M20" into ref + work name. */
export const splitSmartNormDesc = (desc: string): { ref: string; name: string } => {
  const s = String(desc ?? "");
  const idx = s.indexOf(" — ");
  if (idx > 0) {
    const head = s.slice(0, idx).trim();
    const ref = head.replace(/^norms\s+/i, "").trim();
    return { ref, name: s.slice(idx + 3).trim() };
  }
  return { ref: "", name: s.trim() };
};

/**
 * Norm-series → issuing authority for bare numeric refs. The DoR workbook
 * series (9.x earthwork, 10.x soling, 12.x pavement, 18.x formwork,
 * 20.x concrete, 24.x gabion/plum, 26.x masonry, 28.x/29.x bio/maintenance)
 * belong to DoR even when the item sits on the building sheet — e.g.
 * "Norms 24.21(B-2) — Dry Stone Soling in Foundation" (sheet 1) must cite
 * DoR Cl. 3111, never the DUDBC fallback. DUDBC workbook refs carry an
 * explicit "DUDBC"/"ELEC"/"SAN"/"ALU" prefix and are caught earlier.
 */
const DOR_NORM_SERIES_RE = /^(?:9|10|12|18|20|24|26|28|29)\./;

/** Infer the issuing authority (DWRI / DOR / DUDBC / Custom) of an item. */
export const smartSpecCategoryOf = (input: SmartSpecInput): SmartSpecCategory => {
  const cat = String(input.category ?? "").trim().toUpperCase();
  if (cat === "DWRI" || cat === "DOR" || cat === "DUDBC") return cat;
  if (cat === "CUSTOM") return "Custom";
  const hay = `${input.normCode ?? ""} ${input.desc ?? ""}`.toUpperCase();
  if (/DWRI|DWSSM|DWSS/.test(hay)) return "DWRI";
  if (/DUDBC/.test(hay)) return "DUDBC";
  if (/DOR/.test(hay)) return "DOR";
  const bareRef = String(input.normCode ?? "").trim() || splitSmartNormDesc(input.desc ?? "").ref;
  if (!bareRef) return "Custom";
  /* Bare numeric refs (20.2(C), 9.4 I-A(i)…) are DoR/DUDBC workbook norms.
     DoR series win over the sheet fallback; otherwise road-sheet items
     belong to DoR and building-sheet items to DUDBC. */
  if (DOR_NORM_SERIES_RE.test(bareRef)) return "DOR";
  return input.sheet === 2 ? "DOR" : "DUDBC";
};

/** Dry-work kind for clause mapping: soling vs dry rubble masonry. */
export type DryStoneKind = "soling" | "dry-rrm";

/**
 * Matching Specification Section/Clause label for a work category + authority.
 * `dryKind` (dry stone soling / dry rubble masonry) overrides the generic
 * masonry clause so a DoR/DWRI dry item is never cited as "DUDBC Sec. 5".
 * `hint` (the item's base description) refines brick-vs-stone masonry,
 * plum concrete, canal lining, site clearance and pipe laying.
 *
 * References follow DoR 2073 (3rd Amendment 2082), DWRI 2081 (Rev. 1) and
 * the DUDBC Building Civil Specifications.
 */
export const smartSpecClauseOf = (
  work: SpecCategoryId,
  authority: SmartSpecCategory,
  dryKind?: DryStoneKind,
  hint?: string,
): string => {
  const h = norm(hint ?? "");
  const isBrick = /\bbrick\b/.test(h);
  const isPlum = /plum|cyclopean/.test(h);
  const isPipe = /pipe|culvert/.test(h);
  /* Mud-mortar masonry (26.2) cites the dry-rubble clause — never the
     generic cement-mortar masonry clause. */
  const isMud = /mud mortar|clay mortar|माटो मोर्टार/.test(h);
  if (isMud && !dryKind) {
    if (authority === "DWRI") return "DWRI Sec. 700";
    if (authority === "DOR") return "DoR Cl. 2608";
    if (authority === "DUDBC") return "DUDBC Building Specifications";
    return "Project Specification";
  }
  if (dryKind) {
    if (authority === "DWRI") return "DWRI Sec. 700";
    if (authority === "DOR") return dryKind === "soling" ? "DoR Cl. 3111" : "DoR Cl. 2608";
    if (authority === "DUDBC") return "DUDBC Building Specifications";
    return "Project Specification";
  }
  if (authority === "DWRI") {
    if (/site clear|clearance/.test(h)) return "DWRI Sec. 200";
    if (/canal lining|lining/.test(h)) return "DWRI Sec. 1900";
    switch (work) {
      case "concrete": return "DWRI Sec. 800";
      case "earthwork": return "DWRI Sec. 300";
      case "masonry": return isBrick ? "DWRI Sec. 600" : "DWRI Sec. 700";
      case "gabion-drainage": return "DWRI Sec. 1500";
      case "formwork": return "DWRI Sec. 900";
      case "road-base": return "DWRI Sec. 500";
      case "bituminous": return "DWRI Sec. 2200";
      case "pipes": return "DWRI Sec. 2100";
      case "canal-works": return "DWRI Sec. 1900";
      case "steel-works": return "DWRI Sec. 2000";
      case "bio-engineering": return "DWRI Sec. 1700";
      case "site-clearance": return "DWRI Sec. 200";
      case "sanitary": return isPipe ? "DWRI Sec. 2100" : "DWRI Sec. 1000";
      default: return "DWRI Sec. 100";
    }
  }
  if (authority === "DOR") {
    if (/bitumin|asphalt|premix|\bdbm\b|\bbc\b/.test(h)) return "DoR Sec. 1300";
    switch (work) {
      case "concrete": return isPlum ? "DoR Cl. 3113" : "DoR Sec. 2000";
      case "rebar": return "DoR Sec. 2000";
      case "formwork": return "DoR Sec. 1800";
      case "earthwork": return "DoR Sec. 900";
      case "road-base": return "DoR Sec. 1200";
      case "bituminous": return "DoR Sec. 1300";
      case "pipes": return "DoR Sec. 700";
      case "canal-works": return "DoR Sec. 2200";
      case "steel-works": return "DoR Sec. 2400";
      case "gabion-drainage": return "DoR Sec. 2400";
      case "masonry": return isBrick ? "DoR Sec. 2500" : "DoR Sec. 2600";
      case "bio-engineering": return "DoR Sec. 2800";
      case "site-clearance": return "DoR Sec. 200";
      case "maintenance": return "DoR Sec. 2900";
      case "sanitary": return "DoR Sec. 700";
      default: return "DoR Sec. 100";
    }
  }
  if (authority === "DUDBC") {
    switch (work) {
      case "concrete": return "DUDBC Sec. 9";
      case "rebar": return "DUDBC Sec. 8.15";
      case "formwork": return "DUDBC Sec. 9";
      case "earthwork": return "DUDBC Sec. 3";
      case "masonry": return "DUDBC Sec. 5";
      case "flooring": return "DUDBC Sec. 11";
      case "plaster-paint": return "DUDBC Sec. 12";
      case "finishes": return "DUDBC Sec. 7";
      case "electrical": return "DUDBC Sec. 14";
      case "sanitary": return "DUDBC Sec. 13";
      case "pipes": return "DUDBC Sec. 13";
      case "steel-works": return "DUDBC Sec. 13";
      case "site-clearance": return "DUDBC Sec. 3";
      default: return "DUDBC Sec. 8";
    }
  }
  return "Project Specification";
};

/** Nepali clause label (स्पेसिफिकेसन) matching the English clause above. */
const smartSpecClauseNeOf = (
  work: SpecCategoryId,
  authority: SmartSpecCategory,
  dryKind?: DryStoneKind,
  hint?: string,
): string => {
  const h = norm(hint ?? "");
  const isBrick = /\bbrick\b/.test(h);
  const isPlum = /plum|cyclopean/.test(h);
  const isPipe = /pipe|culvert/.test(h);
  /* Mud-mortar masonry (26.2) cites the dry-rubble clause — never the
     generic cement-mortar masonry clause. */
  const isMud = /mud mortar|clay mortar|माटो मोर्टार/.test(h);
  if (isMud && !dryKind) {
    if (authority === "DWRI") return "DWRI खण्ड ७००";
    if (authority === "DOR") return "DoR क्लज २६०८";
    if (authority === "DUDBC") return "DUDBC भवन स्पेसिफिकेसन";
    return "योजना स्पेसिफिकेसन";
  }
  if (dryKind) {
    if (authority === "DWRI") return "DWRI खण्ड ७००";
    if (authority === "DOR") return dryKind === "soling" ? "DoR क्लज ३१११" : "DoR क्लज २६०८";
    if (authority === "DUDBC") return "DUDBC भवन स्पेसिफिकेसन";
    return "योजना स्पेसिफिकेसन";
  }
  if (authority === "DWRI") {
    if (/site clear|clearance/.test(h)) return "DWRI खण्ड २००";
    if (/canal lining|lining/.test(h)) return "DWRI खण्ड १९००";
    switch (work) {
      case "concrete": return "DWRI खण्ड ८००";
      case "earthwork": return "DWRI खण्ड ३००";
      case "masonry": return isBrick ? "DWRI खण्ड ६००" : "DWRI खण्ड ७००";
      case "gabion-drainage": return "DWRI खण्ड १५००";
      case "formwork": return "DWRI खण्ड ९००";
      case "road-base": return "DWRI खण्ड ५००";
      case "bituminous": return "DWRI खण्ड २२००";
      case "pipes": return "DWRI खण्ड २१००";
      case "canal-works": return "DWRI खण्ड १९००";
      case "steel-works": return "DWRI खण्ड २०००";
      case "bio-engineering": return "DWRI खण्ड १७००";
      case "site-clearance": return "DWRI खण्ड २००";
      case "sanitary": return isPipe ? "DWRI खण्ड २१००" : "DWRI खण्ड १०००";
      default: return "DWRI खण्ड १००";
    }
  }
  if (authority === "DOR") {
    if (/bitumin|asphalt|premix|\bdbm\b|\bbc\b/.test(h)) return "DoR खण्ड १३००";
    switch (work) {
      case "concrete": return isPlum ? "DoR क्लज ३११३" : "DoR खण्ड २०००";
      case "rebar": return "DoR खण्ड २०००";
      case "formwork": return "DoR खण्ड १८००";
      case "earthwork": return "DoR खण्ड ९००";
      case "road-base": return "DoR खण्ड १२००";
      case "bituminous": return "DoR खण्ड १३००";
      case "pipes": return "DoR खण्ड ७००";
      case "canal-works": return "DoR खण्ड २२००";
      case "steel-works": return "DoR खण्ड २४००";
      case "gabion-drainage": return "DoR खण्ड २४००";
      case "masonry": return isBrick ? "DoR खण्ड २५००" : "DoR खण्ड २६००";
      case "bio-engineering": return "DoR खण्ड २८००";
      case "site-clearance": return "DoR खण्ड २००";
      case "maintenance": return "DoR खण्ड २९००";
      case "sanitary": return "DoR खण्ड ७००";
      default: return "DoR खण्ड १००";
    }
  }
  if (authority === "DUDBC") {
    switch (work) {
      case "concrete": return "DUDBC खण्ड ९";
      case "rebar": return "DUDBC खण्ड ८.१५";
      case "formwork": return "DUDBC खण्ड ९";
      case "earthwork": return "DUDBC खण्ड ३";
      case "masonry": return "DUDBC खण्ड ५";
      case "flooring": return "DUDBC खण्ड ११";
      case "plaster-paint": return "DUDBC खण्ड १२";
      case "finishes": return "DUDBC खण्ड ७";
      case "electrical": return "DUDBC खण्ड १४";
      case "sanitary": return "DUDBC खण्ड १३";
      case "pipes": return "DUDBC खण्ड १३";
      case "steel-works": return "DUDBC खण्ड १३";
      case "site-clearance": return "DUDBC खण्ड ३";
      default: return "DUDBC खण्ड ८";
    }
  }
  return "योजना स्पेसिफिकेसन";
};

/* ------------------------------------------------------------------ */
/* Dynamic detection from the Rate Analysis breakdown                  */
/* ------------------------------------------------------------------ */

type Detected = {
  grade: string;          // M10 / M15 / M20 / M25 / M30 / Plum Concrete / ""
  mixRatio: string;       // 1:3:6 / 1:2:4 / 1:1.5:3 / 1:4 / 1:6 / ""
  aggSize: string;        // 20mm / 40mm / ""
  machineMixed: boolean;
  machineVibrated: boolean;
  hasMixer: boolean;
  hasVibrator: boolean;
  hasExcavator: boolean;
  hasBreaker: boolean;
  hasRoller: boolean;
  hasGrader: boolean;
  hasCrusher: boolean;
  hasHeatingPlate: boolean;
  hasLoader: boolean;
  hasTipper: boolean;
  hasBlasting: boolean;
  hasChiseling: boolean;
  hasBitumen: boolean;
  hasSteel: boolean;
  pipeJoint: string;        // butt-fusion / rubber-ring collar / threaded / solvent-cement / ""
  isDismantling: boolean;
  isClearing: boolean;
  hasRebar: boolean;
  hasFormwork: boolean;
  soilClass: string;      // Soil / GBM Soil / Ordinary Rock / Hard Rock / Marshy Soil / ""
  depthRange: string;     // 0–3m / 3–6m / >6m / ""
  mortarRatio: string;    // 1:3 / 1:4 / 1:6 / ""
  isGabion: boolean;
  gabionSize: string;     // 3x1x1 / 2x1x1 / 1.5x1x1 / ""
  hasGiWire: boolean;
  hasGeotextile: boolean;
  hasPipe: boolean;
  pipeKind: string;       // HDPE / RCC NP3 / CPVC / uPVC / GI / ""
  pipeDia: string;        // 110mm / 300mm / …
  hasCement: boolean;     // cement present in the Rate Analysis breakdown
  hasMudMortar: boolean;  // mud/clay mortar (no cement) in the Rate Analysis
  dryKind: DryStoneKind | ""; // "soling" / "dry-rrm" / "" (not a dry stone item)
  plumPct: string;        // detected plum/boulder % in plum concrete, e.g. "30%" / ""
  masonryKind: string;    // "coursed rubble stone" / "random rubble stone" / "first-class brick" / ""
  formworkMaterial: string; // "timber" / "steel" / "timber/steel" / ""
  roadKind: string;       // "granular sub-base" / "WBM" / "WMM" / "bituminous" / "gravel" / ""
  excavationContext: string; // "foundation trenches" / "canal" / "roadway" / ""
};

const detect = (input: SmartSpecInput, base: string): Detected => {
  const hay = norm(`${input.normCode} ${base} ${input.desc ?? ""}`);
  const gradeM = hay.match(/\bm\s*(10|15|20|25|30)\b/);
  const ratioM = hay.match(/\b(1\s*:\s*\d+(?:\.\d+)?(?:\s*:\s*\d+(?:\.\d+)?)?)\b/);
  const depthM = hay.match(/(0\s*[–-]\s*3\s*m|3\s*[–-]\s*6\s*m|6\s*[–-]\s*9\s*m|>\s*6\s*m|up to 3\s*m)/i);
  const gabM = hay.match(/(3\s*x\s*1\s*x\s*1|2\s*x\s*1\s*x\s*1|1\.5\s*x\s*1\s*x\s*1)/i);
  const pipeM = hay.match(/(hdpe|rcc np3|cpvc|upvc|gi pipe)[^0-9]*(\d{2,4})\s*mm/i);
  const hasMixer = hasKey(input.equipment, /mixer/i);
  const hasVibrator = hasKey(input.equipment, /vibrator/i);
  /* Cement presence in the Rate Analysis — the strict gate for mortar,
     curing and pointing. Dry stone work (soling / dry rubble) never carries
     cement; cement mortar masonry (RRM 1:4/1:6, brick) always does. Mud
     mortar (26.2: clay + water, no cement) is a third case — detected
     separately so it never receives cement-mortar text either. */
  const hasCement = anyResource(input, /cement/i);
  const hasMudMortar = !hasCement && /mud mortar|clay mortar|माटो मोर्टार/.test(norm(`${base} ${input.desc ?? ""}`)) && anyResource(input, /clay|mud/i);
  /* Strict dry-stone detection: dry/soling/boulder-packing/dry-rubble
     keywords AND no cement in the Rate Analysis. Also catches the bare
     norm codes whose Rate Analysis carries no cement (24.21(B-2) dry
     soling, 26.1 dry stone masonry, 10.8 hand-pack soling) and the Nepali
     work names (सुक्खा ढुङ्गा गाह्रो / सोलिङ), so a dry item is never
     misrouted to the mortar template even when its English title is
     generic ("Dry Stone Masonry", "Hand Pack Cobble Stone Paving"). */
  const dryHay = norm(`${input.normCode} ${base} ${input.desc ?? ""}`);
  const isSoling = /soling|boulder packing|hand pack|hand-pack|cobble stone paving|सोलिङ/.test(dryHay);
  const isDryRubble = /dry rubble|dry stone|dry masonry|सुक्खा ढुङ्गा/.test(dryHay);
  const bareCode = String(input.normCode ?? "").trim().replace(/^(?:norms|dor)\s+/i, "");
  /* Bare-code dry detection also matches when the code carries an authority
     prefix ("DOR 24.21(B-2)", "DoR 26.1") — the numeric ref is extracted
     before testing so a prefixed code is never missed. */
  const codeNum = bareCode.match(/(\d+\.\d+(?:\([^)]*\))?)/)?.[1] ?? bareCode;
  const codeDryKind: DryStoneKind | "" = !hasCement
    ? /^(?:24\.21\(b-2\)|10\.8)$/i.test(codeNum)
      ? "soling"
      : /^26\.1$/i.test(codeNum)
        ? "dry-rrm"
        : ""
    : "";
  const dryKind: DryStoneKind | "" = !hasCement && (isSoling || isDryRubble)
    ? isSoling
      ? "soling"
      : "dry-rrm"
    : codeDryKind;
  const hasRebar = anyResource(input, /rebar|reinforcement|binding wire/i) || /\brcc\b|reinforced/i.test(hay);
  const hasFormwork = anyResource(input, /ply|timber|shuttering|formwork/i);
  const agg40 = hasKey(input.materials, /agg.*40|40mm/i);
  const agg20 = hasKey(input.materials, /agg.*20|20mm/i);
  let soilClass = "";
  if (/hard rock/.test(hay)) soilClass = "Hard Rock";
  else if (/ordinary rock/.test(hay)) soilClass = "Ordinary Rock";
  else if (/marshy/.test(hay)) soilClass = "Marshy Soil";
  else if (/gbm/.test(hay)) soilClass = "GBM Soil";
  else if (/soil|excavat|earthwork|dismantl/.test(hay)) soilClass = "Ordinary Soil";
  /* Plum/boulder percentage for plum (cyclopean) concrete — detected only,
     never fabricated. */
  const plumM = hay.match(/(\d{1,3})\s*%\s*(?:plum|boulder)/) || hay.match(/(?:plum|boulder)[^0-9%]{0,20}(\d{1,3})\s*%/);
  /* Masonry kind from the work name (coursed / random rubble / brick). */
  const masonryKind = /\bbrick\b/.test(hay)
    ? "first-class brick"
    : /coursed/.test(hay)
      ? "coursed rubble stone"
      : /random rubble|\brrm\b/.test(hay)
        ? "random rubble stone"
        : "";
  /* Formwork material from the Rate Analysis resources. */
  const fwSteel = anyResource(input, /steel shutter|steel formwork|ms shutter/i);
  const fwTimber = anyResource(input, /ply|timber|wooden shutter/i);
  const formworkMaterial = fwSteel && fwTimber ? "timber/steel" : fwSteel ? "steel" : fwTimber ? "timber" : "";
  /* Pavement layer kind from the work name. */
  const roadKind = /bitumin|asphalt|premix|dbm|bc\b/.test(hay)
    ? "bituminous"
    : /\bwmm\b|wet mix/.test(hay)
      ? "WMM"
      : /\bwbm\b|water bound/.test(hay)
        ? "WBM"
        : /sub-?base|granular sub/.test(hay)
          ? "granular sub-base"
          : /gravel/.test(hay)
            ? "gravel"
            : "";
  /* Excavation context from the work name. */
  const excavationContext = /canal/.test(hay)
    ? "canal"
    : /road|highway|track/.test(hay)
      ? "roadway"
      : /foundation|trench|footing/.test(hay)
        ? "foundation trenches"
        : "";
  /* Pipe jointing method — detected from the work name / Rate Analysis,
     never fabricated. */
  const pipeJoint = /butt.?fusion|heating plate/.test(hay) || hasKey(input.equipment, /heating plate|screw jack/i)
    ? "butt-fusion"
    : /rubber ring|collar/.test(hay) || anyResource(input, /collar/i)
      ? "rubber-ring collar"
      : /threaded|gi pipe/.test(hay)
        ? "threaded"
        : /solvent cement|cpvc|upvc/.test(hay)
          ? "solvent-cement"
          : "";
  return {
    grade: /plum concrete/.test(hay) ? "Plum Concrete" : gradeM ? `M${gradeM[1]}` : "",
    mixRatio: ratioM ? ratioM[1].replace(/\s+/g, "") : "",
    aggSize: agg40 && agg20 ? "20mm/40mm" : agg40 ? "40mm" : agg20 ? "20mm" : "",
    machineMixed: hasMixer,
    machineVibrated: hasVibrator,
    hasMixer,
    hasVibrator,
    hasExcavator: hasKey(input.equipment, /excavator/i),
    hasBreaker: hasKey(input.equipment, /breaker/i),
    hasRoller: hasKey(input.equipment, /roller/i),
    hasGrader: hasKey(input.equipment, /grader/i),
    hasCrusher: hasKey(input.equipment, /crusher/i) || anyResource(input, /crusher/i),
    hasHeatingPlate: hasKey(input.equipment, /heating plate/i),
    hasLoader: hasKey(input.equipment, /loader/i),
    hasTipper: hasKey(input.equipment, /tipper|tractor/i),
    hasBlasting: /blasting/.test(hay) && !/prohibit/.test(hay),
    hasChiseling: /chiseling|chisel/.test(hay),
    hasBitumen: anyResource(input, /bitumen|asphalt|premix/i),
    hasSteel: anyResource(input, /ms steel|structural steel|steel/i),
    pipeJoint,
    isDismantling: /dismantl|demolition/.test(hay),
    isClearing: /clearing|grubbing|site clear/.test(hay),
    hasRebar,
    hasFormwork,
    soilClass,
    depthRange: depthM ? depthM[1].replace(/\s+/g, "") : "",
    mortarRatio: ratioM && ratioM[1].split(":").length === 2 ? ratioM[1].replace(/\s+/g, "") : "",
    isGabion: /gabion/.test(hay),
    gabionSize: gabM ? gabM[1].replace(/\s+/g, "") : "",
    hasGiWire: anyResource(input, /gi wire|gabion/i),
    hasGeotextile: anyResource(input, /geotextile/i),
    hasPipe: /pipe|culvert/.test(hay) || anyResource(input, /pipe/i),
    pipeKind: pipeM ? pipeM[1].toUpperCase().replace(/\s+/g, " ") : "",
    pipeDia: pipeM ? `${pipeM[2]}mm` : "",
    hasCement,
    hasMudMortar,
    dryKind,
    plumPct: plumM ? `${plumM[1]}%` : "",
    masonryKind,
    formworkMaterial,
    roadKind,
    excavationContext,
  };
};

/* ------------------------------------------------------------------ */
/* Grammar-safe subject normalization (zero "X for X" duplication)     */
/* ------------------------------------------------------------------ */

/**
 * Normalize a raw norm title into a clean core subject for the generic
 * fallback template: strip a leading action verb phrase when the title
 * already starts with one ("Providing and laying …", "Earthwork in …",
 * "Construction of …", "Supplying …", "Laying …", "Excavation …",
 * "Dismantling …") so the subject is never repeated; otherwise keep the
 * title as-is. The fallback then wraps it with the exact appropriate
 * action verb ("Providing and executing …") — never "<Category> for
 * <ItemName>".
 */
const coreSubjectOf = (base: string): string => {
  const s = String(base ?? "").trim().replace(/\s+/g, " ");
  const m = s.match(
    /^(?:providing(?:\s+and\s+(?:laying|executing|supplying|installing|fixing))?|supplying|laying|earthwork(?:\s+in)?|excavation|construction\s+of|dismantling|executing|installing|fixing|fabricating|erecting|applying|planting|clearing|grubbing)\s+/i,
  );
  if (m) {
    const rest = s.slice(m[0].length).trim();
    if (rest) return rest.charAt(0).toLowerCase() + rest.slice(1);
  }
  return s.charAt(0).toLowerCase() + s.slice(1);
};

/* ------------------------------------------------------------------ */
/* English (contract mode) templates                                   */
/* ------------------------------------------------------------------ */

const enConcrete = (base: string, d: Detected): string => {
  /* Plum (cyclopean) concrete has its own template — never the plain/RCC one. */
  if (d.grade === "Plum Concrete") return enPlumConcrete(d);
  const mixTxt = d.grade && d.mixRatio
    ? ` of mix ${d.mixRatio} (${d.grade})`
    : d.grade
      ? ` of ${d.grade} grade`
      : d.mixRatio
        ? ` of mix ${d.mixRatio}`
        : "";
  const aggTxt = d.aggSize ? ` and ${d.aggSize} graded crushed stone aggregate` : " and graded crushed stone aggregate";
  const method = d.machineMixed && d.machineVibrated
    ? "machine mixed and machine vibrated"
    : d.machineMixed
      ? "machine mixed and manually compacted"
      : "manually mixed and compacted";
  const excl: string[] = [];
  if (d.hasFormwork) excl.push("centering and shuttering");
  if (d.hasRebar) excl.push("reinforcement steel");
  const exclTxt = excl.length
    ? ` (excluding cost of ${excl.join(" and ")}, which shall be measured and paid separately)`
    : "";
  return (
    `Providing and laying in position ${method} cement concrete${mixTxt} using approved OPC/PPC cement, ` +
    `clean river sand,${aggTxt} in various locations and heights, including transportation, placing, ` +
    `compaction, finishing to line and level, protection, and curing for at least 7 days as per drawings ` +
    `and instructions of the Engineer${exclTxt}. Concrete shall be protected from damage, rain and ` +
    `premature loading until attaining adequate strength. Work shall be executed strictly as per approved ` +
    `drawing and to the satisfaction of the Engineer, who may order removal and replacement of defective ` +
    `work at no extra cost.`
  );
};

/** Plum (cyclopean) concrete — cement concrete with embedded plums/boulders. */
const enPlumConcrete = (d: Detected): string => {
  const mixTxt = d.mixRatio
    ? ` of mix ${d.mixRatio}${d.grade && d.grade !== "Plum Concrete" ? ` (${d.grade})` : ""}`
    : d.grade && d.grade !== "Plum Concrete"
      ? ` of ${d.grade} grade`
      : "";
  const plumTxt = d.plumPct
    ? `${d.plumPct} clean, hard, washed plums/boulders`
    : "clean, hard, washed plums/boulders";
  const aggTxt = d.aggSize ? ` and ${d.aggSize} graded crushed stone aggregate` : "";
  return (
    `Providing and laying cyclopean/plum concrete consisting of cement concrete${mixTxt} with ${plumTxt} ` +
    `embedded uniformly throughout the mass, using approved OPC/PPC cement, clean river sand,${aggTxt} ` +
    `in various locations and heights, including transportation, placing, compaction, finishing to line ` +
    `and level, protection, and curing for at least 7 days as per drawings and instructions of the Engineer. ` +
    `Plums shall be well distributed without touching each other or the formwork, and shall be fully ` +
    `embedded in concrete. Work shall be executed strictly as per approved drawing and to the satisfaction ` +
    `of the Engineer.`
  );
};

const enEarthwork = (base: string, d: Detected): string => {
  const soil = d.soilClass || "Ordinary Soil";
  const depth = d.depthRange
    ? d.depthRange.startsWith(">") ? ` beyond ${d.depthRange.slice(1).trim()} depth` : ` in ${d.depthRange} depth range`
    : " up to required depth";
  const method = d.hasBreaker
    ? "mechanical (hydraulic breaker mounted on excavator)"
    : d.hasExcavator
      ? "mechanical (hydraulic excavator)"
      : "manual";
  const ctx = d.excavationContext ? ` for ${d.excavationContext}` : " for foundation trenches/roadway";
  const isFill = /fill|embankment|borrow/.test(norm(base));
  if (isFill) {
    const fillMethod = method === "manual" ? "manually" : `by ${method}`;
    return (
      `Earthwork in filling in ${soil}${depth}${ctx}, executed ${fillMethod}, including spreading in layers not ` +
      `exceeding 200mm, watering to optimum moisture content, compaction to not less than 95% of Standard ` +
      `Proctor density, trimming of slopes and dressing to true line and level. Borrow material shall be ` +
      `free from organic matter and stones larger than 75mm. Surplus material shall be stacked/disposed of ` +
      `within the initial lead as directed by the Engineer. Work shall be carried out as per approved drawing ` +
      `and to the satisfaction of the Engineer.`
    );
  }
  return (
    `Earthwork in excavation in ${soil}${depth}${ctx}, including ${method} cutting, dressing sides and bottom ` +
    `to true line and level, shoring/strutting and dewatering where necessary, and stacking/disposing surplus ` +
    `excavated material within the initial lead as directed by the Engineer. Excavated material suitable for ` +
    `backfilling shall be reused; surplus shall be disposed of at approved spoil areas. Work shall be carried ` +
    `out as per approved drawing and to the satisfaction of the Engineer.`
  );
};

const enMasonry = (base: string, d: Detected): string => {
  /* Dry stone work (soling / dry rubble) NEVER uses cement mortar, curing
     or pointing — route it to the dedicated dry templates. Mud-mortar
     masonry (26.2) likewise never receives cement text. */
  if (d.dryKind === "soling") return enDrySoling(base);
  if (d.dryKind === "dry-rrm") return enDryRrm(base);
  if (d.hasMudMortar) return enMudMasonry(base);
  const isBrick = d.masonryKind === "first-class brick";
  const kindTxt = d.masonryKind || (isBrick ? "first-class brick" : "random rubble stone");
  const mortar = d.mortarRatio ? ` (${d.mortarRatio})` : "";
  const materialTxt = isBrick
    ? "approved sound first-class bricks conforming to IS 1077"
    : "approved hard, sound, durable stones free from cracks and weathering, with specific gravity not less than 2.50";
  /* Mortar preparation, 7-day curing and pointing are included ONLY for
     cement mortar masonry (cement present in the Rate Analysis). */
  const mortarTxt = d.hasCement
    ? `, including mortar preparation, wetting, laying to line, level and plumb, raking joints, ` +
      `curing for at least 7 days, and protection from damage. Pointing, where specified, shall be ` +
      `done in ${d.mortarRatio ? `${d.mortarRatio} ` : "specified "}mortar after raking joints 12mm deep.`
    : `, including laying to line, level and plumb, packing of joints with stone chips/spalls, and ` +
      `protection from damage. No cement mortar, curing or pointing is included for this work.`;
  const mortarHead = d.hasCement ? ` in cement-sand mortar${mortar}` : " (without mortar)";
  return (
    `Providing and laying ${kindTxt} masonry${mortarHead} using ${materialTxt}${mortarTxt} ` +
    `Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

/** Dry Stone Soling — hand-packed, NO mortar / NO curing / NO pointing. */
const enDrySoling = (base: string): string =>
  `Providing and laying hand-packed dry stone soling in foundation/sub-base using hard, sound, durable ` +
  `quarry or river boulders/stones free from cracks and weathering, laid closely on prepared, leveled, and ` +
  `compacted bed, wedging all interstices tightly with smaller stone chips/spalls, ramming and finishing to ` +
  `true line, level, and camber as per drawings, specifications, and instructions of the Engineer. ` +
  `No cement mortar shall be used; no curing or pointing is required for dry soling.`;

/** Dry Random Rubble Masonry — hand-packed dry stone, NO mortar. */
const enDryRrm = (base: string): string =>
  `Providing and laying hand-packed dry random rubble stone masonry (without mortar) in courses/uncoursed ` +
  `using approved hard, durable stones with proper through/bond stones and wedging all voids with stone ` +
  `chips, finished to true line, level, and plumb as per drawings, specifications, and instructions of the ` +
  `Engineer. No cement mortar shall be used; no curing or pointing is required for dry rubble masonry.`;

/** Mud-mortar masonry (26.2) — clay mortar only, NO cement / NO curing / NO pointing. */
const enMudMasonry = (base: string): string =>
  `Providing and laying random rubble stone masonry in mud mortar using approved hard, sound, durable ` +
  `stones free from cracks and weathering, laid in courses to line, level and plumb with proper ` +
  `through/bond stones, joints fully filled with mud mortar and wedged with stone chips, finished true ` +
  `to line, level and plumb as per drawings, specifications, and instructions of the Engineer. ` +
  `No cement mortar shall be used; no curing or pointing is required for mud-mortar masonry.`;

const enGabion = (base: string, d: Detected): string => {
  const size = d.gabionSize ? ` of size ${d.gabionSize}` : "";
  const geo = d.hasGeotextile ? ", including laying of geotextile filter behind the wall" : "";
  return (
    `Providing, assembling, stretching, and filling in position mechanically/hand woven GI wire gabion ` +
    `boxes/mattresses${size} of specified mesh size and wire gauge with hard, sound, durable boulders ` +
    `(minimum size larger than mesh opening), hand-packed tightly with proper bracing wires and lacing, ` +
    `filled and compacted in layers to required line, level and slope${geo}. GI wire zinc coating shall not ` +
    `be less than 245 g/m² and mesh opening shall not exceed 80×100mm. Including cost of gabion boxes, GI ` +
    `wire, stone filling, lacing, foundation preparation and dressing. Work shall be executed as per approved ` +
    `drawing and to the satisfaction of the Engineer.`
  );
};

const enRoadBase = (base: string, d: Detected): string => {
  const method = d.hasGrader || d.hasRoller ? "by motor grader and vibratory roller" : "manually with roller compaction";
  const kindTxt = d.roadKind === "bituminous"
    ? "bituminous pavement layer"
    : d.roadKind === "WMM"
      ? "wet mix macadam (WMM)"
      : d.roadKind === "WBM"
        ? "water bound macadam (WBM)"
        : d.roadKind === "gravel"
          ? "gravel layer"
          : "granular sub-base/base course";
  const cbrTxt = d.roadKind === "granular sub-base" || d.roadKind === ""
    ? " Material shall conform to the specified grading, with CBR not less than 30% for sub-base."
    : " Material shall conform to the specified grading and plasticity limits.";
  return (
    `Providing and laying ${kindTxt} ${method}, including preparation of sub-grade, spreading to required ` +
    `thickness, watering, compaction to not less than 98% of Standard Proctor density, and finishing to ` +
    `line, level and cross-fall.${cbrTxt} Layer thickness tolerance shall be ±10mm and finished surface ` +
    `within ±15mm of design level. Work shall be executed as per approved drawing and to the satisfaction ` +
    `of the Engineer.`
  );
};

const enPipe = (base: string, d: Detected): string => {
  const kind = d.pipeKind || "Pipe";
  const dia = d.pipeDia ? ` ${d.pipeDia}` : "";
  const joint = d.pipeJoint
    ? `${d.pipeJoint} jointing`
    : "jointing with collars/rubber rings as specified";
  const bedding = /culvert/.test(norm(base))
    ? "sand/concrete bedding"
    : "sand bedding 100–150mm thick";
  const test = /hdpe|gi |cpvc|upvc|ppr/i.test(`${kind} ${base}`)
    ? "hydrostatically pressure-tested"
    : "tested for leakage and soundness";
  return (
    `Providing and laying ${kind}${dia} pipes including trench excavation, ${bedding}, laying to required ` +
    `line and gradient, ${joint}, backfilling and compaction in 200mm layers, and headwall/wingwall ` +
    `connection where shown in drawing. Pipes shall be ${test} before backfilling. Work shall be executed ` +
    `as per approved drawing and to the satisfaction of the Engineer.`
  );
};

const enRebar = (base: string): string =>
  `Providing, straightening, cutting, bending, cranking, placing in position, and binding HYSD/TMT Fe500 ` +
  `steel reinforcement bars as per approved Bar Bending Schedule (BBS), including binding wire, concrete ` +
  `cover blocks, laps, and chairs. Bars shall conform to IS 1786 and be free from loose rust, oil and mud. ` +
  `Measured by theoretical weight including laps, hooks and bends. Work shall be executed as per approved ` +
  `drawing and to the satisfaction of the Engineer.`;

const enFormwork = (base: string, d: Detected): string => {
  const matTxt = d.formworkMaterial ? `${d.formworkMaterial} ` : "timber/steel ";
  return (
    `Providing, fabricating, erecting, and removing ${matTxt}centering, shuttering, and falsework for ` +
    `concrete structures including propping, bracing, staging, applying release agent, and striking without ` +
    `damaging green concrete. Camber of 1/300 of span shall be provided for slabs and beams where required. ` +
    `Formwork shall be tight, leak-proof and true to line and level within ±5mm over 3m straight edge. ` +
    `Measured in Sqm of contact surface with concrete. Work shall be executed as per approved drawing and ` +
    `to the satisfaction of the Engineer.`
  );
};

const enPlaster = (base: string, d: Detected): string => {
  const mortar = d.mortarRatio ? ` in ${d.mortarRatio} cement-sand mortar` : " in cement-sand mortar";
  return (
    `Providing and applying cement plaster${mortar}, including surface preparation, hacking and wetting of ` +
    `background, plastering to required thickness and true surface within 3mm over 3m straight edge, curing ` +
    `for at least 7 days, and protection from damage. Plaster shall be applied only on cured, dry background. ` +
    `Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

const enFlooring = (base: string): string =>
  `Providing and laying flooring/paving finish including preparation of base, laying to required line, level ` +
  `and slope, jointing and grouting, curing for at least 7 days where cementitious, and protection from damage ` +
  `until handover. Finished surface shall be true within 3mm over 3m straight edge. Work shall be executed as ` +
  `per approved drawing and to the satisfaction of the Engineer.`;

const enGeneral = (base: string, unit: string): string => {
  /* Verb guard: when the norm title already starts with an action verb
     ("Providing and laying …", "Earthwork in …"), coreSubjectOf strips it,
     so the template must not repeat it — the subject alone follows. */
  const subj = coreSubjectOf(base);
  const startsWithVerb = /^(?:providing|supplying|laying|earthwork|excavation|construction|dismantling|executing|installing|fixing|fabricating|erecting|applying|planting|clearing|grubbing)\b/i.test(
    String(base ?? "").trim(),
  );
  const obj = startsWithVerb ? subj : `of ${subj}`;
  return (
    `Providing and executing ${obj}, measured in ${unit || "specified unit"}, including cost of all materials, ` +
    `labour, equipment, execution to required line, level and finish as per approved drawing, curing/protection ` +
    `where applicable, and compliance with the relevant specification. Materials shall conform to the applicable ` +
    `NS/IS standards and approved brands. Work shall be executed to the satisfaction of the Engineer.`
  );
};

/** Site clearance & dismantling — clearing/grubbing, dismantling, salvage, disposal. */
const enSiteClearance = (base: string, d: Detected): string => {
  const haul = d.hasTipper || d.hasLoader
    ? "loaded and hauled by tipper/tractor"
    : "removed manually";
  /* Verb guard: when the norm title already starts with the action verb
     ("Dismantling …", "Clearing …"), coreSubjectOf strips it, so the
     template must not repeat it — the subject alone follows the verb. */
  const subj = coreSubjectOf(base);
  const startsWithVerb = (re: RegExp): boolean => re.test(String(base ?? "").trim());
  if (d.isDismantling) {
    const obj = startsWithVerb(/^dismantl/i) ? subj : `dismantling of ${subj}`;
    return (
      `Dismantling ${obj} carefully without damage to retained structures, including ` +
      `salvaging reusable materials, stacking them at approved locations, and disposing of debris at ` +
      `approved disposal areas, ${haul}. Work shall be executed as per approved drawing and to the ` +
      `satisfaction of the Engineer.`
    );
  }
  const obj = startsWithVerb(/^(?:clearing|grubbing)/i) ? subj : `of ${subj}`;
  return (
    `Clearing and grubbing ${obj} including removal of vegetation, trees and stumps to ` +
    `ground level, grubbing out roots where specified, salvaging reusable materials, and disposing of ` +
    `debris at approved areas, ${haul}. Work shall be executed as per approved drawing and to the ` +
    `satisfaction of the Engineer.`
  );
};

/** Bituminous pavement — prime/tack, surface dressing, DBM, asphalt concrete, Otta Seal. */
const enBituminous = (base: string, d: Detected): string => {
  const h = norm(base);
  const kind = /prime coat/.test(h)
    ? "prime coat"
    : /tack coat/.test(h)
      ? "tack coat"
      : /surface dressing/.test(h)
        ? "surface dressing"
        : /otta/.test(h)
          ? "Otta Seal"
          : /\bdbm\b|dense bituminous/.test(h)
            ? "dense bituminous macadam (DBM)"
            : /asphalt|\bbc\b/.test(h)
              ? "asphalt concrete (BC)"
              : /premix/.test(h)
                ? "premix carpet"
                : "bituminous pavement layer";
  const binder = d.hasBitumen ? "approved penetration-grade bitumen (80/100)" : "approved bitumen binder";
  const method = d.hasCrusher
    ? "using crusher-run graded aggregate"
    : "using approved graded aggregate";
  return (
    `Providing and laying ${kind} ${method} with ${binder}, including preparation and cleaning of the ` +
    `existing surface, spraying/heating of bitumen as specified, spreading and rolling to required ` +
    `thickness and camber, and protection until opening to traffic. Bitumen content and aggregate ` +
    `grading shall conform to the approved mix design; finished surface shall be within ±10mm of design ` +
    `level. Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

/** Canal lining, MS sluice gates and hydraulic structures. */
const enCanalWorks = (base: string, d: Detected): string => {
  const h = norm(base);
  if (/gate|sluice|regulator/.test(h)) {
    return (
      `Providing, fabricating, and installing MS sluice gate including frame, guides, hoisting screw ` +
      `and handle, sealing arrangements, and painting/galvanizing as specified, fixed in position to ` +
      `required line and level and tested for smooth operation. Work shall be executed as per approved ` +
      `drawing and to the satisfaction of the Engineer.`
    );
  }
  const lining = /brick/.test(h) ? "brick" : "concrete";
  const mortar = d.hasCement ? ` in cement-sand mortar${d.mortarRatio ? ` (${d.mortarRatio})` : ""}` : "";
  return (
    `Providing and laying ${lining} canal lining${mortar} including preparation and compaction of ` +
    `sub-grade/bedding, laying to design section, gradient and thickness, expansion joints sealed as ` +
    `specified, finishing, and curing for at least 7 days where cementitious. Work shall be executed ` +
    `as per approved drawing and to the satisfaction of the Engineer.`
  );
};

/** Structural steel fabrication, trusses, gates and suspension-bridge steelwork. */
const enSteelWorks = (base: string, d: Detected): string => {
  const h = norm(base);
  const kind = /truss/.test(h)
    ? "tubular/MS truss"
    : /gate/.test(h)
      ? "MS gate"
      : /suspension|bridge/.test(h)
        ? "structural steel for suspension bridge"
        : "structural steel work";
  return (
    `Providing, fabricating, and fixing ${kind} including cutting, drilling, welding/bolting, ` +
    `surface preparation, priming with red-oxide primer and finish painting/galvanizing as specified, ` +
    `erected true to line, level and plumb as per approved drawing. Steel shall conform to IS 2062. ` +
    `Work shall be executed to the satisfaction of the Engineer.`
  );
};

/** Bio-engineering — grass slips/seeds, jute netting, brush layering, palisades, turfing. */
const enBioEngineering = (base: string, d: Detected): string => {
  const h = norm(base);
  const kind = /fascine/.test(h)
    ? "live fascines from fresh hardwood cuttings laid in contour trenches"
    : /turf|sod/.test(h)
      ? "live grass sods pegged and watered"
      : /seed|broadcast/.test(h)
        ? "grass seeds broadcast with mulch and jute netting"
        : /brush/.test(h)
          ? "brush layering with live cuttings"
          : /palisade/.test(h)
            ? "live palisades of rooted cuttings"
            : "rooted grass slips planted at specified spacing";
  return (
    `Executing bio-engineering slope protection including ${kind}, watering and aftercare during the ` +
    `establishment period, and replacement of failures as specified. Planting shall be executed in the ` +
    `monsoon season for proper establishment. Work shall be executed as per approved drawing and to the ` +
    `satisfaction of the Engineer.`
  );
};

/** Road maintenance & periodic repair — pot-hole patching, drain/landslide clearance. */
const enMaintenance = (base: string, d: Detected): string => {
  const h = norm(base);
  const haul = d.hasLoader || d.hasTipper
    ? "loaded and hauled by loader/tipper"
    : "removed manually";
  if (/landslide/.test(h)) {
    return (
      `Clearing landslide debris ${d.hasExcavator ? "by hydraulic excavator" : "manually"}, including ` +
      `removal of slipped material from the roadway and drains, ${haul} to approved disposal areas, and ` +
      `restoring the carriageway to required line and level. Work shall be executed as per approved ` +
      `drawing and to the satisfaction of the Engineer.`
    );
  }
  if (/drain/.test(h)) {
    return (
      `Clearing hill-side/side drains manually to full design section, including removal of silt, ` +
      `vegetation and debris, ${haul} to approved disposal areas, and dressing of drain bed and sides. ` +
      `Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
    );
  }
  return (
    `Filling pot-holes and patch repairs with 20mm open-graded premix including cutting out defective ` +
    `pavement, cleaning and tack-coating the patch area, laying premix, and compacting flush with the ` +
    `surrounding pavement. Bitumen content shall be 4.5–5.5% by weight. Work shall be executed under ` +
    `traffic diversion as per approved drawing and to the satisfaction of the Engineer.`
  );
};

/** Doors, windows, roofing, joinery and metal finishes. */
const enFinishes = (base: string, d: Detected): string => {
  const h = norm(base);
  if (/roofing|cgi|clay tile/.test(h)) {
    const kind = /clay/.test(h) ? "machine-made clay tiles" : "colour CGI sheets (0.40mm BMT)";
    return (
      `Providing and fixing ${kind} roofing including battens/purlins as specified, laying with required ` +
      `overlaps, fixing with screws/nails and bitumen washers, ridge and flashing work, and finishing to ` +
      `required slope and line. Work shall be executed as per approved drawing and to the satisfaction ` +
      `of the Engineer.`
    );
  }
  if (/door|window|chaukhat|shutter/.test(h)) {
    const mat = /aluminium|alu/.test(h)
      ? "aluminium sections with glass and fly mesh"
      : /ms |steel|rolling|collapsible/.test(h)
        ? "MS sections"
        : "seasoned sal/shisham timber";
    return (
      `Providing and fixing ${mat} door/window including frame (chaukhat), shutter, glazing where ` +
      `specified, and hardware (hinges, locks, handles) of approved make, finished true to line, level ` +
      `and plumb. Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
    );
  }
  if (/grill|railing|fencing|chainlink|barbed|gate/.test(h)) {
    return (
      `Providing and fixing ${coreSubjectOf(base)} including posts/frame, mesh/grill work, and fixing ` +
      `in position to required line and level, with primer and finish painting/galvanizing as specified. ` +
      `Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
    );
  }
  if (/gypsum|false ceiling/.test(h)) {
    return (
      `Providing and fixing gypsum board false ceiling including GI frame/suspension system, board ` +
      `fixing, jointing and finishing to required level. Work shall be executed as per approved drawing ` +
      `and to the satisfaction of the Engineer.`
    );
  }
  if (/glass/.test(h)) {
    return (
      `Providing and fixing glass including cutting to size, putty/beading, and fixing in position true ` +
      `to line and level. Work shall be executed as per approved drawing and to the satisfaction of the ` +
      `Engineer.`
    );
  }
  return (
    `Providing and fixing ${coreSubjectOf(base)} including all materials, hardware and fixing to ` +
    `required line, level and finish as per approved drawing. Work shall be executed to the satisfaction ` +
    `of the Engineer.`
  );
};

/** Electrical fittings and wiring. */
const enElectrical = (base: string, d: Detected): string => {
  const h = norm(base);
  if (/wiring|point/.test(h)) {
    return (
      `Providing and installing electrical wiring point including copper conductors of specified size, ` +
      `conduits/switch boxes, switch/socket/fan outlet as specified, earthing where required, and testing ` +
      `for continuity and polarity before energising. Work shall be executed as per approved drawing and ` +
      `to the satisfaction of the Engineer.`
    );
  }
  if (/earthing|cable/.test(h)) {
    return (
      `Providing and laying electrical cable/earthing line including copper conductors/earth wire of ` +
      `specified size, laying in position, connections, and testing. Earthing resistance shall not exceed ` +
      `5Ω. Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
    );
  }
  return (
    `Supplying and installing ${coreSubjectOf(base)} including fixing in position, connections, and ` +
    `testing and commissioning. Fittings shall conform to the applicable IS standards and be of approved ` +
    `make. Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

/** Sanitary fittings (WC, wash basin, urinal, tank, manhole). */
const enSanitary = (base: string, d: Detected): string => {
  const h = norm(base);
  if (/manhole/.test(h)) {
    return (
      `Providing and constructing brick masonry manhole including excavation, masonry in cement-sand ` +
      `mortar${d.mortarRatio ? ` (${d.mortarRatio})` : ""}, plastering and benching inside, and CI cover ` +
      `fixed in position, complete in all respects. Work shall be executed as per approved drawing and to ` +
      `the satisfaction of the Engineer.`
    );
  }
  if (/tank/.test(h)) {
    return (
      `Supplying and installing ${coreSubjectOf(base)} including fixing on prepared base, inlet/outlet ` +
      `connections, and testing for leakage. Work shall be executed as per approved drawing and to the ` +
      `satisfaction of the Engineer.`
    );
  }
  return (
    `Supplying and installing ${coreSubjectOf(base)} complete set including fixing in position, ` +
    `connections to water supply and drainage lines, joints sealed watertight, and testing for leakage ` +
    `and flushing. Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

/** Cement pointing (standalone item) — only when cement is in the Rate Analysis. */
const enPointing = (base: string, d: Detected): string => {
  const mortarTxt = d.mortarRatio ? `${d.mortarRatio} mortar` : "specified cement-sand mortar";
  return (
    `Providing and doing cement pointing in ${mortarTxt} including raking out joints 12mm deep, ` +
    `cleaning and wetting the background, filling joints flush and finishing true to surface, and curing ` +
    `for at least 7 days. Work shall be executed as per approved drawing and to the satisfaction of the ` +
    `Engineer.`
  );
};

const enFor = (work: SpecCategoryId, base: string, unit: string, d: Detected): string => {
  /* Dry stone soling / dry rubble masonry wins over every generic category
     (soling is classified "masonry" by keyword, but must never receive the
     mortar template). */
  if (d.dryKind === "soling") return enDrySoling(base);
  if (d.dryKind === "dry-rrm") return enDryRrm(base);
  /* Standalone cement pointing item (cement present in the Rate Analysis). */
  if (work === "masonry" && /pointing/.test(norm(base)) && d.hasCement) return enPointing(base, d);
  switch (work) {
    case "concrete": return enConcrete(base, d);
    case "earthwork": return enEarthwork(base, d);
    case "masonry": return enMasonry(base, d);
    case "gabion-drainage": return d.isGabion ? enGabion(base, d) : enMasonry(base, d);
    case "road-base": return enRoadBase(base, d);
    case "bituminous": return enBituminous(base, d);
    case "pipes": return enPipe(base, d);
    case "canal-works": return enCanalWorks(base, d);
    case "steel-works": return enSteelWorks(base, d);
    case "bio-engineering": return enBioEngineering(base, d);
    case "site-clearance": return enSiteClearance(base, d);
    case "maintenance": return enMaintenance(base, d);
    case "finishes": return enFinishes(base, d);
    case "electrical": return enElectrical(base, d);
    case "rebar": return enRebar(base);
    case "formwork": return enFormwork(base, d);
    case "plaster-paint": return enPlaster(base, d);
    case "flooring": return enFlooring(base);
    case "sanitary": return d.hasPipe ? enPipe(base, d) : enSanitary(base, d);
    default: return enGeneral(base, unit);
  }
};

/* ------------------------------------------------------------------ */
/* Nepali (user_committee mode) templates — pure formal Nepali         */
/* ------------------------------------------------------------------ */

const neConcrete = (base: string, d: Detected): string => {
  /* प्लम (साइक्लोपियन) कंक्रिटको छुट्टै टेम्प्लेट छ — साधारण/RCC टेम्प्लेट होइन। */
  if (d.grade === "Plum Concrete") return nePlumConcrete(d);
  const mixTxt = d.grade && d.mixRatio
    ? ` मिक्स ${d.mixRatio} (${d.grade} ग्रेड)`
    : d.grade
      ? ` ${d.grade} ग्रेड`
      : d.mixRatio
        ? ` मिक्स ${d.mixRatio}`
        : "";
  const aggTxt = d.aggSize ? ` र ${d.aggSize} ग्रेड गरिएको कुचिएको ढुङ्गा गिट्टी` : " र ग्रेड गरिएको कुचिएको ढुङ्गा गिट्टी";
  const method = d.machineMixed && d.machineVibrated
    ? "मेसिनले मिसाएर मेसिनले भाइब्रेट गरी"
    : d.machineMixed
      ? "मेसिनले मिसाएर हातले कम्प्याक्ट गरी"
      : "हातले मिसाएर कम्प्याक्ट गरी";
  const excl: string[] = [];
  if (d.hasFormwork) excl.push("सेन्टरिङ र शटरिङ");
  if (d.hasRebar) excl.push("रिबार स्टील");
  const exclTxt = excl.length
    ? ` (${excl.join(" र ")}को लागत बाहेक, जुन छुट्टै नापेर भुक्तानी गरिनेछ)`
    : "";
  return (
    `उपलब्ध गराई ${method} स्थानमा राख्ने सिमेन्ट कंक्रिट${mixTxt}, स्वीकृत OPC/PPC सिमेन्ट, सफा नदी बालुवा,${aggTxt} ` +
    `विभिन्न स्थान र उचाइमा प्रयोग गरी, ढुवानी, राख्ने, कम्प्याक्सन, लाइन र तहमा फिनिसिङ, संरक्षण र कम्तीमा ७ दिन ` +
    `क्युरिङ गर्ने, ड्रइङ र इन्जिनियरको निर्देशन अनुसार${exclTxt}। कंक्रिटलाई पर्याप्त शक्ति नपुगेसम्म क्षति, वर्षा र ` +
    `समयअघि लोडबाट जोगाइनेछ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ; दोषपूर्ण काम अतिरिक्त ` +
    `लागतबिना हटाएर पुनः गराइनेछ।`
  );
};

/** प्लम (साइक्लोपियन) कंक्रिट — सिमेन्ट कंक्रिटमा प्लम/बोल्डर राखिएको। */
const nePlumConcrete = (d: Detected): string => {
  const mixTxt = d.mixRatio
    ? ` मिक्स ${d.mixRatio}${d.grade && d.grade !== "Plum Concrete" ? ` (${d.grade} ग्रेड)` : ""}`
    : d.grade && d.grade !== "Plum Concrete"
      ? ` ${d.grade} ग्रेड`
      : "";
  const plumTxt = d.plumPct
    ? `${d.plumPct} सफा, कडा, धोइएको प्लम/बोल्डर`
    : "सफा, कडा, धोइएको प्लम/बोल्डर";
  const aggTxt = d.aggSize ? ` र ${d.aggSize} ग्रेड गरिएको कुचिएको ढुङ्गा गिट्टी` : "";
  return (
    `उपलब्ध गराई राख्ने साइक्लोपियन/प्लम कंक्रिट, जसमा सिमेन्ट कंक्रिट${mixTxt} र ${plumTxt} सम्पूर्ण पिण्डमा समान ` +
    `रूपमा राखिएको हुन्छ, स्वीकृत OPC/PPC सिमेन्ट, सफा नदी बालुवा,${aggTxt} विभिन्न स्थान र उचाइमा प्रयोग गरी, ` +
    `ढुवानी, राख्ने, कम्प्याक्सन, लाइन र तहमा फिनिसिङ, संरक्षण र कम्तीमा ७ दिन क्युरिङ गर्ने, ड्रइङ र इन्जिनियरको ` +
    `निर्देशन अनुसार। प्लमहरू एकअर्कामा र फर्मवर्कमा नछुने गरी राम्ररी फैलाइएको र कंक्रिटमा पूर्ण रूपमा गाडिएको ` +
    `हुनुपर्छ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neEarthwork = (base: string, d: Detected): string => {
  const soil = d.soilClass === "Hard Rock"
    ? "कडा चट्टान"
    : d.soilClass === "Ordinary Rock"
      ? "साधारण चट्टान"
      : d.soilClass === "GBM Soil"
        ? "GBM माटो"
        : d.soilClass === "Marshy Soil"
          ? "दलदले माटो"
          : "साधारण माटो";
  const depth = d.depthRange
    ? d.depthRange.startsWith(">") ? `, ${d.depthRange.slice(1).trim()} भन्दा गहिरो` : `, ${d.depthRange} गहिराइ दायरामा`
    : ", आवश्यक गहिराइसम्म";
  const method = d.hasBreaker
    ? "मेकानिकल (एक्साभेटरमा जडान गरिएको हाइड्रोलिक ब्रेकर)"
    : d.hasExcavator
      ? "मेकानिकल (हाइड्रोलिक एक्साभेटर)"
      : "हातले";
  const ctx = d.excavationContext === "canal"
    ? " नहरको लागि"
    : d.excavationContext === "roadway"
      ? " सडकको लागि"
      : d.excavationContext === "foundation trenches"
        ? " जग खाडलको लागि"
        : " जग खाडल/सडकको लागि";
  if (/fill|embankment|borrow|भर्ने|बाँध/.test(norm(base))) {
    return (
      `${soil}मा भर्ने माटोको काम${depth}${ctx}, ${method} विधिबाट गरिने, २०० मिमी भन्दा नबढ्ने तहमा फैलाउने, ` +
      `इष्टतम चिस्यानसम्म पानी हाल्ने, मानक प्रोक्टर घनत्वको कम्तीमा ९५% सम्म कम्प्याक्सन गर्ने, ढलान मिलाउने र ` +
      `साँचो लाइन तथा तहमा ड्रेसिङ गर्ने कामसहित। उधारो माटोमा जैविक पदार्थ र ७५ मिमी भन्दा ठूला ढुङ्गा हुनु हुँदैन। ` +
      `बढी माटो प्रारम्भिक लिडभित्र थुपार्ने/फाल्ने काम इन्जिनियरको निर्देशन अनुसार गरिनेछ। काम स्वीकृत ड्रइङ अनुसार र ` +
      `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  return (
    `${soil}मा खन्ने माटोको काम${depth}${ctx}, ${method} काट्ने काम, छेउ र पिँध साँचो लाइन र तहमा ड्रेसिङ गर्ने, ` +
    `आवश्यक परेमा शोरिङ/स्ट्रटिङ र पानी निकास गर्ने, र खनेको बढी माटो प्रारम्भिक लिडभित्र थुपार्ने/फाल्ने काम, ` +
    `इन्जिनियरको निर्देशन अनुसारसहित। भर्न मिल्ने माटो पुनः प्रयोग गरिनेछ; बढी माटो स्वीकृत स्पोइल क्षेत्रमा फालिनेछ। ` +
    `काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neMasonry = (base: string, d: Detected): string => {
  /* Dry stone work (soling / dry rubble) NEVER uses cement mortar, curing
     or pointing — route it to the dedicated dry templates. Mud-mortar
     masonry (26.2) likewise never receives cement text. */
  if (d.dryKind === "soling") return neDrySoling(base);
  if (d.dryKind === "dry-rrm") return neDryRrm(base);
  if (d.hasMudMortar) return neMudMasonry(base);
  const isBrick = d.masonryKind === "first-class brick";
  const kindTxt = isBrick
    ? "पहिलो दर्जाको इँटा"
    : d.masonryKind === "coursed rubble stone"
      ? "तहबद्ध ढुङ्गा"
      : "अनियमित ढुङ्गा (RRM)";
  const mortar = d.mortarRatio ? ` (${d.mortarRatio})` : "";
  const materialTxt = isBrick
    ? "IS 1077 अनुसारका स्वीकृत स्वस्थ पहिलो दर्जाका इँटा"
    : "चिरा र मौसमले बिग्रेको नभएको कडा, स्वस्थ, टिकाउ स्वीकृत ढुङ्गा, विशिष्ट गुरुत्व कम्तीमा २.५० भएको";
  /* मोर्टार तयार गर्ने, ७ दिन क्युरिङ र पोइन्टिङ केवल सिमेन्ट मोर्टार गाह्रोको
     लागि (दर विश्लेषणमा सिमेन्ट भएको अवस्थामा) मात्र समावेश गरिन्छ। */
  const mortarTxt = d.hasCement
    ? `, मोर्टार तयार गर्ने, भिजाउने, लाइन, तह र ठाडोपनमा राख्ने, जोर्नी खोस्रिने, कम्तीमा ७ दिन क्युरिङ गर्ने ` +
      `र क्षतिबाट जोगाउने कामसहित। निर्दिष्ट भएमा १२ मिमी गहिरो जोर्नी खोस्रिएपछि ${d.mortarRatio ? `${d.mortarRatio} ` : "निर्दिष्ट "}मोर्टारमा ` +
      `पोइन्टिङ गरिनेछ।`
    : `, लाइन, तह र ठाडोपनमा राख्ने, जोर्नी ढुङ्गा चिप्स/स्पल्सले भर्ने र क्षतिबाट जोगाउने कामसहित। यस काममा सिमेन्ट मोर्टार, क्युरिङ वा पोइन्टिङ समावेश छैन।`;
  const mortarHead = d.hasCement ? ` सिमेन्ट-बालुवा मोर्टार${mortar}मा` : " (मोर्टार बिना)";
  return (
    `उपलब्ध गराई राख्ने ${kindTxt} गाह्रो${mortarHead}, ${materialTxt} प्रयोग गरी${mortarTxt} ` +
    `काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** सुक्खा ढुङ्गा सोलिङ — हातले प्याक गरिएको, मोर्टार/क्युरिङ/पोइन्टिङ छैन। */
const neDrySoling = (base: string): string =>
  `जग/सब-बेसमा हातले प्याक गरिएको सुक्खा ढुङ्गा सोलिङ उपलब्ध गराई राख्ने, चिरा र मौसमले बिग्रेको नभएको कडा, स्वस्थ, ` +
  `टिकाउ स्वीकृत खानी वा नदीका बोल्डर/ढुङ्गा तयार, समतल र कम्प्याक्ट गरिएको बेडमा नजिक-नजिक राखी, सबै खाली ठाउँ ` +
  `साना ढुङ्गा चिप्स/स्पल्सले कडा गरी भरी, ठोक्काएर साँचो लाइन, तह र क्याम्बरमा मिलाउने, ड्रइङ, स्पेसिफिकेसन र ` +
  `इन्जिनियरको निर्देशन अनुसार। सुक्खा सोलिङमा सिमेन्ट मोर्टार प्रयोग गरिने छैन; क्युरिङ वा पोइन्टिङ आवश्यक छैन।`;

/** सुक्खा अनियमित ढुङ्गा गाह्रो (Dry RRM) — मोर्टार बिना हातले प्याक गरिएको। */
const neDryRrm = (base: string): string =>
  `मोर्टार बिना हातले प्याक गरिएको सुक्खा अनियमित ढुङ्गा गाह्रो उपलब्ध गराई राख्ने, तहबद्ध/अतहबद्ध रूपमा स्वीकृत ` +
  `कडा, टिकाउ ढुङ्गा उचित थ्रु/बन्धन ढुङ्गासहित प्रयोग गरी सबै खाली ठाउँ ढुङ्गा चिप्सले भरी, साँचो लाइन, तह र ` +
  `ठाडोपनमा मिलाउने, ड्रइङ, स्पेसिफिकेसन र इन्जिनियरको निर्देशन अनुसार। सुक्खा ढुङ्गा गाह्रोमा सिमेन्ट मोर्टार प्रयोग ` +
  `गरिने छैन; क्युरिङ वा पोइन्टिङ आवश्यक छैन।`;

/** माटो मोर्टार गाह्रो (26.2) — माटो मोर्टार मात्र, सिमेन्ट/क्युरिङ/पोइन्टिङ छैन। */
const neMudMasonry = (base: string): string =>
  `माटो मोर्टारमा अनियमित ढुङ्गा गाह्रो उपलब्ध गराई राख्ने, चिरा र मौसमले बिग्रेको नभएको कडा, स्वस्थ, टिकाउ स्वीकृत ` +
  `ढुङ्गा प्रयोग गरी, उचित थ्रु/बन्धन ढुङ्गासहित लाइन, तह र ठाडोपनमा तहबद्ध रूपमा राख्ने, जोर्नी माटो मोर्टारले पूर्ण ` +
  `रूपमा भरी ढुङ्गा चिप्सले कडा गरी मिलाउने, साँचो लाइन, तह र ठाडोपनमा फिनिस गर्ने, ड्रइङ, स्पेसिफिकेसन र ` +
  `इन्जिनियरको निर्देशन अनुसार। सिमेन्ट मोर्टार प्रयोग गरिने छैन; माटो मोर्टार गाह्रोमा क्युरिङ वा पोइन्टिङ आवश्यक छैन।`;

const neGabion = (base: string, d: Detected): string => {
  const size = d.gabionSize ? ` आकार ${d.gabionSize}` : "";
  const geo = d.hasGeotextile ? ", पर्खाल पछाडि जियोटेक्सटाइल फिल्टर बिछ्याउने कामसहित" : "";
  return (
    `उपलब्ध गराई जम्मा गर्ने, तन्काउने र मेकानिकल/हातले बुनेको GI तारको ग्याबियन बक्स/म्याट्रेस${size} स्थानमा ` +
    `भर्ने, निर्दिष्ट जाली आकार र तार गेजसहित, जालीको खुला भागभन्दा ठूलो न्यूनतम आकारका कडा, स्वस्थ, टिकाउ ` +
    `बोल्डरले कडा गरी प्याक गर्ने, उचित ब्रेसिङ तार र बाँध्ने कामसहित, तह-तहमा भरेर कम्प्याक्ट गरी आवश्यक लाइन, ` +
    `तह र ढलानमा मिलाउने${geo}। GI तारको जस्ता लेप कम्तीमा २४५ ग्राम/वर्ग मिटर र जालीको खुला भाग ८०×१०० मिमी ` +
    `भन्दा नबढ्ने हुनुपर्छ। ग्याबियन बक्स, GI तार, ढुङ्गा भर्ने, बाँध्ने, जग तयार गर्ने र ड्रेसिङको लागत समावेश छ। ` +
    `काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neRoadBase = (base: string, d: Detected): string => {
  const method = d.hasGrader || d.hasRoller ? "मोटर ग्रेडर र भाइब्रेटरी रोलरद्वारा" : "हातले रोलर कम्प्याक्सनसहित";
  const kindTxt = d.roadKind === "bituminous"
    ? "बिटुमिनस पेभमेन्ट तह"
    : d.roadKind === "WMM"
      ? "वेट मिक्स म्याकाडम (WMM)"
      : d.roadKind === "WBM"
        ? "वाटर बाउन्ड म्याकाडम (WBM)"
        : d.roadKind === "gravel"
          ? "ग्राभेल तह"
          : "ग्र्यानुलर सब-बेस/बेस कोर्स";
  const cbrTxt = d.roadKind === "granular sub-base" || d.roadKind === ""
    ? " सामग्री निर्दिष्ट ग्रेडिङ अनुसार हुनुपर्छ, सब-बेसको लागि CBR कम्तीमा ३०% हुनुपर्छ।"
    : " सामग्री निर्दिष्ट ग्रेडिङ र प्लास्टिसिटी सीमाहरू अनुसार हुनुपर्छ।";
  return (
    `उपलब्ध गराई राख्ने ${kindTxt}, ${method} गरिने, सब-ग्रेड तयार गर्ने, आवश्यक बाक्लोपनमा फैलाउने, पानी हाल्ने, ` +
    `मानक प्रोक्टर घनत्वको कम्तीमा ९८% सम्म कम्प्याक्सन गर्ने, र लाइन, तह तथा क्रस-फलमा फिनिस गर्ने कामसहित।${cbrTxt} ` +
    `तहको बाक्लोपन सहनशीलता ±१० मिमी र तयार सतह डिजाइन तहबाट ±१५ मिमी भित्र हुनुपर्छ। काम स्वीकृत ड्रइङ अनुसार र ` +
    `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const nePipe = (base: string, d: Detected): string => {
  const kind = d.pipeKind || "पाइप";
  const dia = d.pipeDia ? ` ${d.pipeDia}` : "";
  const joint = d.pipeJoint
    ? `${d.pipeJoint} जोर्नी गर्ने`
    : "निर्दिष्ट अनुसार कलर/रबर रिङले जोर्नी गर्ने";
  const bedding = /culvert/.test(norm(base))
    ? "बालुवा/कंक्रिट बेडिङ"
    : "१००–१५० मिमी बाक्लो बालुवा बेडिङ";
  const test = /hdpe|gi |cpvc|upvc|ppr/i.test(`${kind} ${base}`)
    ? "हाइड्रोस्ट्याटिक चाप परीक्षण"
    : "चुहावट र मजबुती परीक्षण";
  return (
    `उपलब्ध गराई राख्ने ${kind}${dia} पाइप, खाडल खन्ने, ${bedding} गर्ने, आवश्यक लाइन र ग्रेडियन्टमा राख्ने, ` +
    `${joint}, २०० मिमी तहमा भरेर कम्प्याक्ट गर्ने, र ड्रइङमा देखाइए अनुसार हेडवाल/विङवाल जोड्ने कामसहित। ` +
    `भर्नुअघि पाइपको ${test} गरिनेछ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neRebar = (base: string): string =>
  `उपलब्ध गराई सोझ्याउने, काट्ने, बङ्ग्याउने, क्र्याङ्क गर्ने, स्थानमा राख्ने र बाँध्ने HYSD/TMT Fe500 स्टील ` +
  `रिबार डण्डीहरू स्वीकृत बार बेन्डिङ तालिका (BBS) अनुसार, बाइन्डिङ तार, कंक्रिट कभर ब्लक, ल्याप र चेयरसहित। ` +
  `डण्डी IS 1786 अनुसार हुनुपर्छ र खुकुलो खिया, तेल र माटो हुनु हुँदैन। ल्याप, हुक र बेन्डिङसहित सैद्धान्तिक ` +
  `तौलमा नापिनेछ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`;

const neFormwork = (base: string, d: Detected): string => {
  const matTxt = d.formworkMaterial === "steel"
    ? "स्टील"
    : d.formworkMaterial === "timber"
      ? "काठ"
      : "काठ/स्टील";
  return (
    `उपलब्ध गराई निर्माण गर्ने, जडान गर्ने र हटाउने ${matTxt} सेन्टरिङ, शटरिङ र फाल्सवर्क कंक्रिट संरचनाको लागि, ` +
    `प्रपिङ, ब्रेसिङ, स्टेजिङ, रिलिज एजेन्ट लगाउने, र हरियो कंक्रिट नबिगारी खोल्ने कामसहित। स्ल्याब र बिमको लागि ` +
    `आवश्यक परेमा स्प्यानको १/३०० क्याम्बर दिइनेछ। फर्मवर्क टाइट, चुहावट नहुने र ३ मिटर सोझो किनारमा ±५ मिमी ` +
    `भित्र लाइन तथा तहमा मिलेको हुनुपर्छ। कंक्रिटसँग सम्पर्क सतहको वर्ग मिटरमा नापिनेछ। काम स्वीकृत ड्रइङ अनुसार ` +
    `र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const nePlaster = (base: string, d: Detected): string => {
  const mortar = d.mortarRatio ? ` ${d.mortarRatio} सिमेन्ट-बालुवा मोर्टारमा` : " सिमेन्ट-बालुवा मोर्टारमा";
  return (
    `उपलब्ध गराई लगाउने सिमेन्ट प्लास्टर${mortar}, सतह तयार गर्ने, ब्याकग्राउन्ड ह्याकिङ र भिजाउने, आवश्यक ` +
    `बाक्लोपन र ३ मिटर सोझो किनारमा ३ मिमी भित्र सोझो सतहमा प्लास्टर गर्ने, कम्तीमा ७ दिन क्युरिङ गर्ने, र ` +
    `क्षतिबाट जोगाउने कामसहित। प्लास्टर क्युर भएको, सुख्खा ब्याकग्राउन्डमा मात्र लगाइनेछ। काम स्वीकृत ड्रइङ अनुसार ` +
    `र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neFlooring = (base: string): string =>
  `उपलब्ध गराई राख्ने फ्लोरिङ/पेभिङ फिनिस, आधार तयार गर्ने, आवश्यक लाइन, तह र ढलानमा राख्ने, जोर्नी र ग्राउटिङ ` +
  `गर्ने, सिमेन्टयुक्त भएमा कम्तीमा ७ दिन क्युरिङ गर्ने, र हस्तान्तरण नभएसम्म क्षतिबाट जोगाउने कामसहित। तयार सतह ` +
  `३ मिटर सोझो किनारमा ३ मिमी भित्र सोझो हुनुपर्छ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी ` +
  `गरिनेछ।`;

const neGeneral = (base: string, unit: string): string => {
  /* Verb guard: when the norm title already starts with an action verb
     ("Providing and laying …", "Earthwork in …"), coreSubjectOf strips it,
     so the template must not repeat it — the subject alone follows. */
  const subj = coreSubjectOf(base);
  const startsWithVerb = /^(?:providing|supplying|laying|earthwork|excavation|construction|dismantling|executing|installing|fixing|fabricating|erecting|applying|planting|clearing|grubbing)\b/i.test(
    String(base ?? "").trim(),
  );
  const obj = startsWithVerb ? subj : `${subj} कार्यान्वयन गर्ने`;
  return (
    `उपलब्ध गराई कार्यान्वयन गर्ने ${obj}, ${unit || "निर्दिष्ट एकाइ"}मा नापिने, सबै सामग्री, श्रम र उपकरणको लागत, ` +
    `स्वीकृत ड्रइङ अनुसार आवश्यक लाइन, तह र फिनिसमा कार्यान्वयन, लागू भएमा क्युरिङ/संरक्षण, र सम्बन्धित ` +
    `स्पेसिफिकेसनको पालना सहित। सामग्री लागू हुने NS/IS मापदण्ड र स्वीकृत ब्रान्ड अनुसार हुनुपर्छ। काम ` +
    `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** साइट सफाइ तथा भत्काउने कार्य — सफाइ/जरा उखेल्ने, भत्काउने, जोगाउने, फाल्ने। */
const neSiteClearance = (base: string, d: Detected): string => {
  const haul = d.hasTipper || d.hasLoader
    ? "टिपर/ट्र्याक्टरले लोड गरी लगिने"
    : "हातले हटाइने";
  /* Verb guard: when the norm title already starts with the action verb
     ("Dismantling …", "Clearing …"), coreSubjectOf strips it, so the
     template must not repeat it — the subject alone follows the verb. */
  const subj = coreSubjectOf(base);
  const startsWithVerb = (re: RegExp): boolean => re.test(String(base ?? "").trim());
  if (d.isDismantling) {
    const obj = startsWithVerb(/^dismantl/i) ? subj : `${subj} भत्काउने`;
    return (
      `राखिने संरचनामा क्षति नगरी सावधानीपूर्वक भत्काउने ${obj}, पुनः प्रयोगयोग्य सामग्री ` +
      `जोगाई स्वीकृत ठाउँमा थुपार्ने, र फोहोर स्वीकृत फाल्ने क्षेत्रमा फाल्ने कामसहित, ${haul}। काम स्वीकृत ` +
      `ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  const obj = startsWithVerb(/^(?:clearing|grubbing)/i) ? subj : `${subj} सफाइ गर्ने`;
  return (
    `सफाइ र जरा उखेल्ने ${obj}, वनस्पति, रुख र ठुटा जमिन तहसम्म हटाउने, निर्दिष्ट भएमा जरा ` +
    `उखेल्ने, पुनः प्रयोगयोग्य सामग्री जोगाउने, र फोहोर स्वीकृत क्षेत्रमा फाल्ने कामसहित, ${haul}। काम स्वीकृत ` +
    `ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** बिटुमिनस पेभमेन्ट — प्राइम/ट्याक कोट, सरफेस ड्रेसिङ, DBM, एस्फाल्ट कंक्रिट, ओट्टा सिल। */
const neBituminous = (base: string, d: Detected): string => {
  const h = norm(base);
  const kind = /prime coat/.test(h)
    ? "प्राइम कोट"
    : /tack coat/.test(h)
      ? "ट्याक कोट"
      : /surface dressing/.test(h)
        ? "सरफेस ड्रेसिङ"
        : /otta/.test(h)
          ? "ओट्टा सिल"
          : /\bdbm\b|dense bituminous/.test(h)
            ? "डेन्स बिटुमिनस म्याकाडम (DBM)"
            : /asphalt|\bbc\b/.test(h)
              ? "एस्फाल्ट कंक्रिट (BC)"
              : /premix/.test(h)
                ? "प्रिमिक्स कार्पेट"
                : "बिटुमिनस पेभमेन्ट तह";
  const binder = d.hasBitumen ? "स्वीकृत पेनिट्रेसन-ग्रेड बिटुमेन (८०/१००)" : "स्वीकृत बिटुमेन बाइन्डर";
  const method = d.hasCrusher
    ? "क्रसर-रन ग्रेड गरिएको गिट्टी प्रयोग गरी"
    : "स्वीकृत ग्रेड गरिएको गिट्टी प्रयोग गरी";
  return (
    `उपलब्ध गराई राख्ने ${kind}, ${method} ${binder}सहित, अवस्थित सतह तयार गर्ने र सफा गर्ने, निर्दिष्ट अनुसार ` +
    `बिटुमेन छर्कने/तताउने, आवश्यक बाक्लोपन र क्याम्बरमा फैलाउने र रोल गर्ने, र ट्राफिक खोल्नुअघि संरक्षण ` +
    `गर्ने कामसहित। बिटुमेन मात्रा र गिट्टी ग्रेडिङ स्वीकृत मिक्स डिजाइन अनुसार हुनुपर्छ; तयार सतह डिजाइन ` +
    `तहबाट ±१० मिमी भित्र हुनुपर्छ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** नहर लाइनिङ, MS स्लुइस गेट तथा जल संरचना। */
const neCanalWorks = (base: string, d: Detected): string => {
  const h = norm(base);
  if (/gate|sluice|regulator/.test(h)) {
    return (
      `उपलब्ध गराई निर्माण गर्ने र जडान गर्ने MS स्लुइस गेट, फ्रेम, गाइड, होइस्टिङ स्क्रू र ह्यान्डल, सिलिङ ` +
      `व्यवस्था, र निर्दिष्ट अनुसार पेन्टिङ/ग्याल्भेनाइजिङसहित, आवश्यक लाइन र तहमा फिक्स गरी सहज सञ्चालनको ` +
      `लागि परीक्षण गर्ने। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  const lining = /brick/.test(h) ? "इँटा" : "कंक्रिट";
  const mortar = d.hasCement ? ` सिमेन्ट-बालुवा मोर्टार${d.mortarRatio ? ` (${d.mortarRatio})` : ""}मा` : "";
  return (
    `उपलब्ध गराई राख्ने ${lining} नहर लाइनिङ${mortar}, सब-ग्रेड/बेडिङ तयार गर्ने र कम्प्याक्ट गर्ने, डिजाइन ` +
    `सेक्सन, ग्रेडियन्ट र बाक्लोपनमा राख्ने, निर्दिष्ट अनुसार विस्तार जोर्नी सिल गर्ने, फिनिसिङ गर्ने, र ` +
    `सिमेन्टयुक्त भएमा कम्तीमा ७ दिन क्युरिङ गर्ने कामसहित। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि ` +
    `हुने गरी गरिनेछ।`
  );
};

/** संरचनात्मक स्टील निर्माण, ट्रस, गेट तथा सस्पेन्सन ब्रिज स्टीलवर्क। */
const neSteelWorks = (base: string, d: Detected): string => {
  const h = norm(base);
  const kind = /truss/.test(h)
    ? "ट्युबुलर/MS ट्रस"
    : /gate/.test(h)
      ? "MS गेट"
      : /suspension|bridge/.test(h)
        ? "सस्पेन्सन ब्रिजको लागि संरचनात्मक स्टील"
        : "संरचनात्मक स्टील कार्य";
  return (
    `उपलब्ध गराई निर्माण गर्ने र जडान गर्ने ${kind}, काट्ने, ड्रिल गर्ने, वेल्डिङ/बोल्टिङ गर्ने, सतह तयार ` +
    `गर्ने, रेड-अक्साइड प्राइमर लगाउने र निर्दिष्ट अनुसार फिनिस पेन्टिङ/ग्याल्भेनाइजिङ गर्ने, स्वीकृत ड्रइङ ` +
    `अनुसार लाइन, तह र ठाडोपनमा मिलाएर खडा गर्ने कामसहित। स्टील IS 2062 अनुसार हुनुपर्छ। काम इन्जिनियरको ` +
    `सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** जैविक इन्जिनियरिङ — घाँसका बिरुवा/बीउ, जुट जाली, ब्रस लेयरिङ, प्यालिसेड, टर्फिङ। */
const neBioEngineering = (base: string, d: Detected): string => {
  const h = norm(base);
  const kind = /fascine/.test(h)
    ? "ताजा कडा काठका कटिङबाट बनेका जीवित फासिन कन्टुर खाडलमा राख्ने"
    : /turf|sod/.test(h)
      ? "जीवित घाँस सोड किला ठोकेर पानी हाल्ने"
      : /seed|broadcast/.test(h)
        ? "घाँसको बीउ मल्च र जुट जालीसहित छर्ने"
        : /brush/.test(h)
          ? "जीवित कटिङसहित ब्रस लेयरिङ गर्ने"
          : /palisade/.test(h)
            ? "जरा लागेका कटिङका जीवित प्यालिसेड राख्ने"
            : "निर्दिष्ट दूरीमा जरा लागेका घाँसका बिरुवा रोप्ने";
  return (
    `जैविक इन्जिनियरिङ ढलान संरक्षण कार्यान्वयन गर्ने, ${kind}, स्थापना अवधिमा पानी हाल्ने र हेरचाह गर्ने, र ` +
    `असफल भएमा पुनः रोप्ने कामसहित। राम्रो स्थापनाको लागि रोपण मनसुन मौसममा गरिनेछ। काम स्वीकृत ड्रइङ ` +
    `अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** सडक मर्मत तथा आवधिक मर्मत — खाल्डाखुल्डी प्याचिङ, नाली/पहिरो सफाइ। */
const neMaintenance = (base: string, d: Detected): string => {
  const h = norm(base);
  const haul = d.hasLoader || d.hasTipper
    ? "लोडर/टिपरले लोड गरी लगिने"
    : "हातले हटाइने";
  if (/landslide/.test(h)) {
    return (
      `पहिरोको फोहोर सफा गर्ने ${d.hasExcavator ? "हाइड्रोलिक एक्साभेटरद्वारा" : "हातले"}, सडक र नालीबाट ` +
      `खसेको सामग्री हटाउने, ${haul} स्वीकृत फाल्ने क्षेत्रमा लग्ने, र क्यारेजवे आवश्यक लाइन र तहमा मिलाउने ` +
      `कामसहित। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  if (/drain/.test(h)) {
    return (
      `पहाडी/साइड नाली हातले पूर्ण डिजाइन सेक्सनसम्म सफा गर्ने, सिल्ट, वनस्पति र फोहोर हटाउने, ${haul} ` +
      `स्वीकृत फाल्ने क्षेत्रमा लग्ने, र नालीको बेड र छेउ ड्रेसिङ गर्ने कामसहित। काम स्वीकृत ड्रइङ अनुसार र ` +
      `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  return (
    `२० मिमी ओपन-ग्रेडेड प्रिमिक्सले खाल्डाखुल्डी भर्ने र प्याच मर्मत गर्ने, दोषपूर्ण पेभमेन्ट काट्ने, प्याच ` +
    `क्षेत्र सफा गरी ट्याक-कोट गर्ने, प्रिमिक्स बिछ्याउने, र वरपरको पेभमेन्टसँग मिल्ने गरी कम्प्याक्ट गर्ने ` +
    `कामसहित। बिटुमेन मात्रा तौलको ४.५–५.५% हुनुपर्छ। काम ट्राफिक डाइभर्सनसहित स्वीकृत ड्रइङ अनुसार र ` +
    `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** ढोका, झ्याल, छाना, जोइनरी तथा मेटल फिनिस। */
const neFinishes = (base: string, d: Detected): string => {
  const h = norm(base);
  if (/roofing|cgi|clay tile/.test(h)) {
    const kind = /clay/.test(h) ? "मेसिनले बनेको माटोको टायल" : "रङ्गीन CGI पाना (०.४० मिमी BMT)";
    return (
      `उपलब्ध गराई जडान गर्ने ${kind} छाना, निर्दिष्ट अनुसार ब्याटन/पर्लिन, आवश्यक ओभरल्यापसहित बिछ्याउने, ` +
      `स्क्रू/किला र बिटुमेन वासरले फिक्स गर्ने, रिज र फ्ल्यासिङ गर्ने, र आवश्यक ढलान र लाइनमा फिनिस गर्ने ` +
      `कामसहित। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  if (/door|window|chaukhat|shutter/.test(h)) {
    const mat = /aluminium|alu/.test(h)
      ? "गिलास र झिँगा जालीसहित एल्युमिनियम सेक्सन"
      : /ms |steel|rolling|collapsible/.test(h)
        ? "MS सेक्सन"
        : "सुकाइएको साल/सिसम काठ";
    return (
      `उपलब्ध गराई जडान गर्ने ${mat} ढोका/झ्याल, फ्रेम (चौखट), शटर, निर्दिष्ट भएमा ग्लेजिङ, र स्वीकृत ब्रान्डका ` +
      `हार्डवेयर (कब्जा, ताला, ह्यान्डल) सहित, लाइन, तह र ठाडोपनमा मिलाएर फिक्स गर्ने। काम स्वीकृत ड्रइङ ` +
      `अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  if (/grill|railing|fencing|chainlink|barbed|gate/.test(h)) {
    return (
      `उपलब्ध गराई जडान गर्ने ${coreSubjectOf(base)}, पोस्ट/फ्रेम, जाली/ग्रिल कार्य, र आवश्यक लाइन र तहमा ` +
      `फिक्स गर्ने, निर्दिष्ट अनुसार प्राइमर र फिनिस पेन्टिङ/ग्याल्भेनाइजिङसहित। काम स्वीकृत ड्रइङ अनुसार र ` +
      `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  if (/gypsum|false ceiling/.test(h)) {
    return (
      `उपलब्ध गराई जडान गर्ने जिप्सम बोर्ड झुण्ड्याइएको सिलिङ, GI फ्रेम/सस्पेन्सन प्रणाली, बोर्ड फिक्सिङ, ` +
      `जोर्नी र आवश्यक तहमा फिनिसिङसहित। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  if (/glass/.test(h)) {
    return (
      `उपलब्ध गराई जडान गर्ने गिलास, आकारमा काट्ने, पुट्टी/बिडिङ गर्ने, र लाइन तथा तहमा मिलाएर फिक्स गर्ने ` +
      `कामसहित। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  return (
    `उपलब्ध गराई जडान गर्ने ${coreSubjectOf(base)}, सबै सामग्री, हार्डवेयर र स्वीकृत ड्रइङ अनुसार आवश्यक ` +
    `लाइन, तह र फिनिसमा फिक्सिङसहित। काम इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** विद्युतीय फिटिङ तथा वायरिङ। */
const neElectrical = (base: string, d: Detected): string => {
  const h = norm(base);
  if (/wiring|point/.test(h)) {
    return (
      `उपलब्ध गराई जडान गर्ने विद्युतीय वायरिङ पोइन्ट, निर्दिष्ट आकारका तामाका कन्डक्टर, कन्डुइट/स्विच बक्स, ` +
      `निर्दिष्ट अनुसार स्विच/सकेट/फ्यान आउटलेट, आवश्यक परेमा अर्थिङ, र चालु गर्नुअघि निरन्तरता र पोलारिटी ` +
      `परीक्षणसहित। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  if (/earthing|cable/.test(h)) {
    return (
      `उपलब्ध गराई बिछ्याउने विद्युतीय केबल/अर्थिङ लाइन, निर्दिष्ट आकारका तामाका कन्डक्टर/अर्थ तार, स्थानमा ` +
      `राख्ने, जडान गर्ने, र परीक्षण गर्ने कामसहित। अर्थिङ प्रतिरोध ५Ω भन्दा बढी हुनु हुँदैन। काम स्वीकृत ड्रइङ ` +
      `अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  return (
    `आपूर्ति गरी जडान गर्ने ${coreSubjectOf(base)}, स्थानमा फिक्स गर्ने, जडान गर्ने, र परीक्षण गरी चालु ` +
    `गर्ने कामसहित। फिटिङ लागू हुने IS मापदण्ड अनुसार र स्वीकृत ब्रान्डको हुनुपर्छ। काम स्वीकृत ड्रइङ अनुसार ` +
    `र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** सरसफाइ फिटिङ (WC, वास बेसिन, युरिनल, ट्याङ्क, म्यानहोल)। */
const neSanitary = (base: string, d: Detected): string => {
  const h = norm(base);
  if (/manhole/.test(h)) {
    return (
      `उपलब्ध गराई निर्माण गर्ने इँटा गाह्रो म्यानहोल, खन्ने, सिमेन्ट-बालुवा मोर्टार${d.mortarRatio ? ` (${d.mortarRatio})` : ""}मा ` +
      `गाह्रो गर्ने, भित्र प्लास्टर र बेन्चिङ गर्ने, र CI ढक्कन स्थानमा फिक्स गर्ने, पूर्ण रूपमा सम्पन्न गर्ने ` +
      `कामसहित। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  if (/tank/.test(h)) {
    return (
      `आपूर्ति गरी जडान गर्ने ${coreSubjectOf(base)}, तयार आधारमा फिक्स गर्ने, इनलेट/आउटलेट जडान गर्ने, र ` +
      `चुहावट परीक्षण गर्ने कामसहित। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
    );
  }
  return (
    `आपूर्ति गरी जडान गर्ने ${coreSubjectOf(base)} पूर्ण सेट, स्थानमा फिक्स गर्ने, पानी आपूर्ति र ढल लाइनमा ` +
    `जडान गर्ने, जोर्नी पानी नचुहिने गरी सिल गर्ने, र चुहावट तथा फ्लसिङ परीक्षण गर्ने कामसहित। काम स्वीकृत ` +
    `ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** सिमेन्ट पोइन्टिङ (छुट्टै आइटम) — दर विश्लेषणमा सिमेन्ट भएको अवस्थामा मात्र। */
const nePointing = (base: string, d: Detected): string => {
  const mortarTxt = d.mortarRatio ? `${d.mortarRatio} मोर्टार` : "निर्दिष्ट सिमेन्ट-बालुवा मोर्टार";
  return (
    `उपलब्ध गराई गर्ने सिमेन्ट पोइन्टिङ ${mortarTxt}मा, जोर्नी १२ मिमी गहिरो खोस्रिने, ब्याकग्राउन्ड सफा ` +
    `गरी भिजाउने, जोर्नी सतहसँग मिल्ने गरी भर्ने र फिनिस गर्ने, र कम्तीमा ७ दिन क्युरिङ गर्ने कामसहित। काम ` +
    `स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neFor = (work: SpecCategoryId, base: string, unit: string, d: Detected): string => {
  /* Dry stone soling / dry rubble masonry wins over every generic category
     (soling is classified "masonry" by keyword, but must never receive the
     mortar template). */
  if (d.dryKind === "soling") return neDrySoling(base);
  if (d.dryKind === "dry-rrm") return neDryRrm(base);
  /* Standalone cement pointing item (cement present in the Rate Analysis). */
  if (work === "masonry" && /pointing/.test(norm(base)) && d.hasCement) return nePointing(base, d);
  switch (work) {
    case "concrete": return neConcrete(base, d);
    case "earthwork": return neEarthwork(base, d);
    case "masonry": return neMasonry(base, d);
    case "gabion-drainage": return d.isGabion ? neGabion(base, d) : neMasonry(base, d);
    case "road-base": return neRoadBase(base, d);
    case "bituminous": return neBituminous(base, d);
    case "pipes": return nePipe(base, d);
    case "canal-works": return neCanalWorks(base, d);
    case "steel-works": return neSteelWorks(base, d);
    case "bio-engineering": return neBioEngineering(base, d);
    case "site-clearance": return neSiteClearance(base, d);
    case "maintenance": return neMaintenance(base, d);
    case "finishes": return neFinishes(base, d);
    case "electrical": return neElectrical(base, d);
    case "rebar": return neRebar(base);
    case "formwork": return neFormwork(base, d);
    case "plaster-paint": return nePlaster(base, d);
    case "flooring": return neFlooring(base);
    case "sanitary": return d.hasPipe ? nePipe(base, d) : neSanitary(base, d);
    default: return neGeneral(base, unit);
  }
};

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/**
 * Synthesize a full contract-grade item description from the item's norm
 * metadata and its actual Rate Analysis breakdown. The returned text ends
 * with the exact Norm reference and matching Specification clause:
 *   contract       → `[Norms: <norm_code>, Spec: <Clause>]`
 *   user_committee → `[नर्म्स: <norm_code>, स्पेसिफिकेसन: <Clause>]`
 * (the Norms segment is omitted when the item has no norm code).
 */
export const generateSmartItemDescription = (
  input: SmartSpecInput,
  mode: ExecutionMode,
): string => {
  const safe = input && typeof input === "object" ? input : ({} as SmartSpecInput);
  const parsed = splitSmartNormDesc(safe.desc ?? "");
  const normCode = String(safe.normCode || parsed.ref || "").trim();
  const base = String(safe.baseDescription || parsed.name || "").trim() || "Specified work";
  const unit = String(safe.unit ?? "").trim();
  /* Master Specification engine: when the shared library (passed in via
     `masterSpecifications` — never fetched here) resolves a spec for this
     item, its filled template becomes the description body. Unmatched
     items fall through to the existing generator below, unchanged. */
  const masterSpecs = Array.isArray(safe.masterSpecifications) ? safe.masterSpecifications : [];
  if (masterSpecs.length) {
    const spec = findMasterSpec(masterSpecs, {
      normCode,
      linkedSpecId: safe.linkedSpecId,
      category: safe.category,
      itemName: base,
      unit,
    });
    if (spec) {
      const filled = fillSpecTemplate(spec, {
        executionMode: mode,
        itemName: base,
        category: safe.category,
        normTitle: safe.desc,
        unit,
        resources: [
          ...(Array.isArray(safe.materials) ? safe.materials : []),
          ...(Array.isArray(safe.manpower) ? safe.manpower : []),
        ],
        equipment: safe.equipment,
      });
      const isUC = executionModeConfig(mode).isUserCommittee;
      const clauseRef = filled.clause_ref || String(spec.clause_ref ?? "").trim();
      const ref = isUC
        ? normCode
          ? `[नर्म्स: ${normCode}, स्पेसिफिकेसन: ${clauseRef}]`
          : `[स्पेसिफिकेसन: ${clauseRef}]`
        : normCode
          ? `[Norms: ${normCode}, Spec: ${clauseRef}]`
          : `[Spec: ${clauseRef}]`;
      const body = filled.description.trim();
      /* Empty filled text (e.g. no EN description in contract mode) falls
         through to the existing generator below rather than printing a
         bare bracket reference. */
      if (body) return body.includes(ref) ? body : `${body} ${ref}`;
    }
  }
  const authority = smartSpecCategoryOf(safe);
  const work = specCategoryFor(`${normCode} ${base}`);
  const d = detect(safe, base);
  const isUC = executionModeConfig(mode).isUserCommittee;
  const body = isUC ? neFor(work, base, unit, d) : enFor(work, base, unit, d);
  /* Dry stone work cites its own clause (DoR Cl. 3111 / Cl. 2608, DWRI
     Sec. 700, DUDBC Building Specifications) — never the generic masonry
     clause. The base description refines brick/stone, plum, canal-lining,
     site-clearance and pipe-laying references. */
  const dryKind = d.dryKind || undefined;
  const clause = isUC
    ? smartSpecClauseNeOf(work, authority, dryKind, base)
    : smartSpecClauseOf(work, authority, dryKind, base);
  const ref = isUC
    ? normCode
      ? `[नर्म्स: ${normCode}, स्पेसिफिकेसन: ${clause}]`
      : `[स्पेसिफिकेसन: ${clause}]`
    : normCode
      ? `[Norms: ${normCode}, Spec: ${clause}]`
      : `[Spec: ${clause}]`;
  return `${body} ${ref}`;
};

/**
 * Strict dry-stone detection shared with the Technical Specification
 * report generator: dry/soling/boulder-packing/dry-rubble keywords AND no
 * cement in the Rate Analysis. Returns "" for mortar masonry and all other
 * work. Exported so techSpec.ts applies the identical rule.
 */
export const dryStoneKindOf = (input: SmartSpecInput): DryStoneKind | "" => {
  const safe = input && typeof input === "object" ? input : ({} as SmartSpecInput);
  const parsed = splitSmartNormDesc(safe.desc ?? "");
  const base = String(safe.baseDescription || parsed.name || "").trim();
  return detect(safe, base).dryKind;
};

/**
 * Trailing Norm/Spec bracket reference appended to AoC/BoQ descriptions —
 * canonical `[Norms 20.9 · Spec: DOR 20.9]` and the legacy smart-spec forms
 * `[Norms: 20.9, Spec: …]` / `[नर्म्स: …, स्पेसिफिकेसन: …]`. Stripped before
 * keying so the bracket suffix never changes an item's persistence identity
 * (saved admin edits in `customDescriptions` survive the auto-fill).
 */
const NORM_SPEC_BRACKET_RE = /\s*\[(?:Norms|नर्म्स)(?:\s*[:·][^\]]*)?\]\s*$/i;

/**
 * Stable identity key for a consolidated AoC/BoQ line, used to persist
 * engineer-edited descriptions in `workspace_state.customDescriptions`.
 * Keyed by normalized description + unit ONLY (no rate): the rate changes
 * whenever master rates or the Contract-mode overhead/T&P embedding change,
 * and a rate-bearing key would orphan every saved custom description.
 * Consolidation still groups lines by rate, so identical desc+unit lines at
 * different rates simply share one description — which is correct.
 * The trailing `[Norms … · Spec: …]` bracket is stripped first, so items
 * key identically with or without the auto-filled suffix.
 */
export const smartSpecItemKey = (item: {
  desc?: string;
  unit?: string;
  rate?: number;
}): string => {
  const desc = norm(String(item?.desc ?? "").replace(NORM_SPEC_BRACKET_RE, ""));
  const unit = norm(item?.unit ?? "");
  return `${desc}|${unit}`;
};
