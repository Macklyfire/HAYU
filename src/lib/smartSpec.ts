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

import type { ExecutionMode } from "@/lib/estimate";
import { specCategoryFor, type SpecCategoryId } from "@/lib/specs";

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

/** Infer the issuing authority (DWRI / DOR / DUDBC / Custom) of an item. */
export const smartSpecCategoryOf = (input: SmartSpecInput): SmartSpecCategory => {
  const cat = String(input.category ?? "").trim().toUpperCase();
  if (cat === "DWRI" || cat === "DOR" || cat === "DUDBC") return cat;
  if (cat === "CUSTOM") return "Custom";
  const hay = `${input.normCode ?? ""} ${input.desc ?? ""}`.toUpperCase();
  if (/DWRI|DWSSM|DWSS/.test(hay)) return "DWRI";
  if (/DUDBC/.test(hay)) return "DUDBC";
  if (/DOR/.test(hay)) return "DOR";
  if (!String(input.normCode ?? "").trim() && !splitSmartNormDesc(input.desc ?? "").ref) return "Custom";
  // Bare numeric refs (20.2(C), 9.4 I-A(i)…) are DoR/DUDBC workbook norms;
  // road-sheet items belong to DoR, building-sheet items to DUDBC.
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
  if (dryKind) {
    if (authority === "DWRI") return "DWRI Sec. 700";
    if (authority === "DOR") return dryKind === "soling" ? "DoR Cl. 3111" : "DoR Sec. 2600";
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
      case "gabion-drainage": return "DoR Sec. 2400";
      case "masonry": return isBrick ? "DoR Sec. 2500" : "DoR Sec. 2600";
      case "bio-engineering": return "DoR Sec. 2800";
      case "maintenance": return "DoR Sec. 1300";
      case "sanitary": return "DoR Sec. 700";
      default: return "DoR Sec. 100";
    }
  }
  if (authority === "DUDBC") {
    switch (work) {
      case "concrete": return "DUDBC Sec. 9";
      case "rebar": return "DUDBC Sec. 9";
      case "formwork": return "DUDBC Sec. 9";
      case "earthwork": return "DUDBC Sec. 3";
      case "masonry": return "DUDBC Sec. 5";
      case "flooring": return "DUDBC Sec. 11";
      case "plaster-paint": return "DUDBC Sec. 12";
      case "electrical": return "DUDBC Sec. 14";
      case "sanitary": return "DUDBC Sec. 13";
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
  if (dryKind) {
    if (authority === "DWRI") return "DWRI खण्ड ७००";
    if (authority === "DOR") return dryKind === "soling" ? "DoR क्लज ३१११" : "DoR खण्ड २६००";
    if (authority === "DUDBC") return "DUDBC भवन स्पेसिफिकेसन";
    return "परियोजना स्पेसिफिकेसन";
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
      case "gabion-drainage": return "DoR खण्ड २४००";
      case "masonry": return isBrick ? "DoR खण्ड २५००" : "DoR खण्ड २६००";
      case "bio-engineering": return "DoR खण्ड २८००";
      case "maintenance": return "DoR खण्ड १३००";
      case "sanitary": return "DoR खण्ड ७००";
      default: return "DoR खण्ड १००";
    }
  }
  if (authority === "DUDBC") {
    switch (work) {
      case "concrete": return "DUDBC खण्ड ९";
      case "rebar": return "DUDBC खण्ड ९";
      case "formwork": return "DUDBC खण्ड ९";
      case "earthwork": return "DUDBC खण्ड ३";
      case "masonry": return "DUDBC खण्ड ५";
      case "flooring": return "DUDBC खण्ड ११";
      case "plaster-paint": return "DUDBC खण्ड १२";
      case "electrical": return "DUDBC खण्ड १४";
      case "sanitary": return "DUDBC खण्ड १३";
      default: return "DUDBC खण्ड ८";
    }
  }
  return "परियोजना स्पेसिफिकेसन";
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
     cement; cement mortar masonry (RRM 1:4/1:6, brick) always does. */
  const hasCement = anyResource(input, /cement/i);
  /* Strict dry-stone detection: dry/soling/boulder-packing/dry-rubble
     keywords AND no cement in the Rate Analysis. */
  const dryHay = norm(`${input.normCode} ${base} ${input.desc ?? ""}`);
  const isSoling = /soling|boulder packing|hand pack/.test(dryHay);
  const isDryRubble = /dry rubble|dry stone|dry masonry/.test(dryHay);
  const dryKind: DryStoneKind | "" = !hasCement && (isSoling || isDryRubble)
    ? isSoling
      ? "soling"
      : "dry-rrm"
    : "";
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
    dryKind,
    plumPct: plumM ? `${plumM[1]}%` : "",
    masonryKind,
    formworkMaterial,
    roadKind,
    excavationContext,
  };
};

/* ------------------------------------------------------------------ */
/* English (contract mode) templates                                   */
/* ------------------------------------------------------------------ */

const enConcrete = (base: string, d: Detected): string => {
  /* Plum (cyclopean) concrete has its own template — never the plain/RCC one. */
  if (d.grade === "Plum Concrete") return enPlumConcrete(d);
  const gradeTxt = d.grade
    ? `${d.grade} grade`
    : d.mixRatio
      ? `of mix ${d.mixRatio}`
      : "";
  const mixTxt = d.grade && d.mixRatio ? ` of mix ${d.mixRatio} (${d.grade})` : gradeTxt ? ` ${gradeTxt}` : "";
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
     or pointing — route it to the dedicated dry templates. */
  if (d.dryKind === "soling") return enDrySoling(base);
  if (d.dryKind === "dry-rrm") return enDryRrm(base);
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
      `done in ${d.mortarRatio || "1:3"} mortar after raking joints 12mm deep.`
    : `, including laying to line, level and plumb and packing of joints with stone chips, and ` +
      `protection from damage.`;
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
  return (
    `Providing and laying ${kind}${dia} pipes including excavation, bedding, laying to required line and ` +
    `gradient, jointing with collars/mortar as specified, backfilling and compaction in layers, and ` +
    `headwall/wingwall connection where shown in drawing. Pipes shall be tested for leakage and soundness ` +
    `before backfilling. Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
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

const enGeneral = (base: string, unit: string): string =>
  `Providing and executing ${base}, measured in ${unit || "specified unit"}, including cost of all materials, ` +
  `labour, equipment, execution to required line, level and finish as per approved drawing, curing/protection ` +
  `where applicable, and compliance with the relevant specification. Materials shall conform to the applicable ` +
  `NS/IS standards and approved brands. Work shall be executed to the satisfaction of the Engineer.`;

const enFor = (work: SpecCategoryId, base: string, unit: string, d: Detected): string => {
  /* Dry stone soling / dry rubble masonry wins over every generic category
     (soling is classified "masonry" by keyword, but must never receive the
     mortar template). */
  if (d.dryKind === "soling") return enDrySoling(base);
  if (d.dryKind === "dry-rrm") return enDryRrm(base);
  switch (work) {
    case "concrete": return enConcrete(base, d);
    case "earthwork": return enEarthwork(base, d);
    case "masonry": return enMasonry(base, d);
    case "gabion-drainage": return d.isGabion ? enGabion(base, d) : enMasonry(base, d);
    case "road-base": return enRoadBase(base, d);
    case "rebar": return enRebar(base);
    case "formwork": return enFormwork(base, d);
    case "plaster-paint": return enPlaster(base, d);
    case "flooring": return enFlooring(base);
    case "sanitary": return d.hasPipe ? enPipe(base, d) : enGeneral(base, unit);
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
     or pointing — route it to the dedicated dry templates. */
  if (d.dryKind === "soling") return neDrySoling(base);
  if (d.dryKind === "dry-rrm") return neDryRrm(base);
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
      `र क्षतिबाट जोगाउने कामसहित। निर्दिष्ट भएमा १२ मिमी गहिरो जोर्नी खोस्रिएपछि ${d.mortarRatio || "1:3"} मोर्टारमा ` +
      `पोइन्टिङ गरिनेछ।`
    : `, लाइन, तह र ठाडोपनमा राख्ने, जोर्नी ढुङ्गा चिप्सले भर्ने र क्षतिबाट जोगाउने कामसहित।`;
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
  return (
    `उपलब्ध गराई राख्ने ${kind}${dia} पाइप, खन्ने, बेडिङ गर्ने, आवश्यक लाइन र ग्रेडियन्टमा राख्ने, निर्दिष्ट अनुसार ` +
    `कलर/मोर्टारले जोर्नी गर्ने, तह-तहमा भरेर कम्प्याक्ट गर्ने, र ड्रइङमा देखाइए अनुसार हेडवाल/विङवाल जोड्ने ` +
    `कामसहित। भर्नुअघि पाइपको चुहावट र मजबुती परीक्षण गरिनेछ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि ` +
    `हुने गरी गरिनेछ।`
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

const neGeneral = (base: string, unit: string): string =>
  `उपलब्ध गराई कार्यान्वयन गर्ने ${base}, ${unit || "निर्दिष्ट एकाइ"}मा नापिने, सबै सामग्री, श्रम र उपकरणको लागत, ` +
  `स्वीकृत ड्रइङ अनुसार आवश्यक लाइन, तह र फिनिसमा कार्यान्वयन, लागू भएमा क्युरिङ/संरक्षण, र सम्बन्धित ` +
  `स्पेसिफिकेसनको पालना सहित। सामग्री लागू हुने NS/IS मापदण्ड र स्वीकृत ब्रान्ड अनुसार हुनुपर्छ। काम ` +
  `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`;

const neFor = (work: SpecCategoryId, base: string, unit: string, d: Detected): string => {
  /* Dry stone soling / dry rubble masonry wins over every generic category
     (soling is classified "masonry" by keyword, but must never receive the
     mortar template). */
  if (d.dryKind === "soling") return neDrySoling(base);
  if (d.dryKind === "dry-rrm") return neDryRrm(base);
  switch (work) {
    case "concrete": return neConcrete(base, d);
    case "earthwork": return neEarthwork(base, d);
    case "masonry": return neMasonry(base, d);
    case "gabion-drainage": return d.isGabion ? neGabion(base, d) : neMasonry(base, d);
    case "road-base": return neRoadBase(base, d);
    case "rebar": return neRebar(base);
    case "formwork": return neFormwork(base, d);
    case "plaster-paint": return nePlaster(base, d);
    case "flooring": return neFlooring(base);
    case "sanitary": return d.hasPipe ? nePipe(base, d) : neGeneral(base, unit);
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
  const authority = smartSpecCategoryOf(safe);
  const work = specCategoryFor(`${normCode} ${base}`);
  const d = detect(safe, base);
  const isUC = mode === "user_committee";
  const body = isUC ? neFor(work, base, unit, d) : enFor(work, base, unit, d);
  /* Dry stone work cites its own clause (DoR Cl. 3111 / Sec. 2600, DWRI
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
const NORM_SPEC_BRACKET_RE = /\s*\[(?:Norms|नर्म्स)\s*[:·][^\]]*\]\s*$/i;

/**
 * Stable identity key for a consolidated AoC/BoQ line, used to persist
 * engineer-edited descriptions in `workspace_state.customDescriptions`.
 * Mirrors the consolidation grouping (normalized description + unit +
 * rate at paise precision) so Tab 4 and Tab 5 always agree on the key.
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
  const rate = Math.round((Number(item?.rate) || 0) * 100);
  return `${desc}|${unit}|${rate}`;
};
