/**
 * Intelligent Technical Specification Generator (Tab 4 AoC / Tab 5 BoQ).
 *
 * `generateSmartItemDescription` synthesizes a full contract-grade item
 * description — answering What, How, Materials, Execution Method, Quality,
 * Curing/Protection and Inclusions/Exclusions — from:
 *   (a) the item's norm_code, category (DWRI / DOR / DUDBC / Custom),
 *       base_description and unit, and
 *   (b) the item's actual Rate Analysis breakdown (manpower / materials /
 *       equipment resource keys + labels), which is inspected dynamically:
 *       concrete mix & grade, aggregate size, mixer/vibrator presence,
 *       soil class & depth, mortar ratio, GI gabion mesh, excavator/breaker…
 *
 * The exact Norm reference and matching Specification Section/Clause are
 * appended in brackets at the very end:
 *   contract mode       → `[Norms: <norm_code>, Spec: DoR Cl. 2001-2019]`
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
 */
export const smartSpecClauseOf = (
  work: SpecCategoryId,
  authority: SmartSpecCategory,
  dryKind?: DryStoneKind,
): string => {
  if (dryKind) {
    if (authority === "DWRI") return "DWRI Sec. 700";
    if (authority === "DOR") return dryKind === "soling" ? "DoR Cl. 3111" : "DoR Cl. 2608";
    if (authority === "DUDBC") return "DUDBC Building Specifications";
    return "Project Specification";
  }
  if (authority === "DWRI") {
    switch (work) {
      case "concrete": return "DWRI Sec. 800 Cl. 801-815";
      case "earthwork": return "DWRI Sec. 300 Cl. 301-310";
      case "masonry": return "DWRI Sec. 700 Cl. 701-710";
      case "gabion-drainage": return "DWRI Sec. 900 Cl. 901-910";
      case "road-base": return "DWRI Sec. 500 Cl. 501-510";
      case "sanitary": return "DWRI Sec. 1000 Cl. 1001-1010";
      default: return "DWRI Sec. 100 Cl. 101-110";
    }
  }
  if (authority === "DOR") {
    switch (work) {
      case "concrete": return "DoR Cl. 2001-2019";
      case "rebar": return "DoR Cl. 2009";
      case "formwork": return "DoR Cl. 1801-1810";
      case "earthwork": return "DoR Cl. 901-904";
      case "road-base": return "DoR Cl. 1201-1210";
      case "gabion-drainage": return "DoR Cl. 2401-2410";
      case "masonry": return "DoR Cl. 2501-2510";
      case "bio-engineering": return "DoR Cl. 2801-2810";
      case "maintenance": return "DoR Cl. 2901-2910";
      case "sanitary": return "DoR Cl. 700-710";
      default: return "DoR Cl. 100-110";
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
      default: return "DUDBC Sec. 1";
    }
  }
  return "Project Specification";
};

/** Nepali clause label (स्पेसिफिकेसन) matching the English clause above. */
const smartSpecClauseNeOf = (
  work: SpecCategoryId,
  authority: SmartSpecCategory,
  dryKind?: DryStoneKind,
): string => {
  if (dryKind) {
    if (authority === "DWRI") return "DWRI खण्ड ७००";
    if (authority === "DOR") return dryKind === "soling" ? "DoR क्लज ३१११" : "DoR क्लज २६०८";
    if (authority === "DUDBC") return "DUDBC भवन स्पेसिफिकेसन";
    return "परियोजना स्पेसिफिकेसन";
  }
  if (authority === "DWRI") {
    switch (work) {
      case "concrete": return "DWRI खण्ड ८००, क्लज ८०१-८१५";
      case "earthwork": return "DWRI खण्ड ३००, क्लज ३०१-३१०";
      case "masonry": return "DWRI खण्ड ७००, क्लज ७०१-७१०";
      case "gabion-drainage": return "DWRI खण्ड ९००, क्लज ९०१-९१०";
      case "road-base": return "DWRI खण्ड ५००, क्लज ५०१-५१०";
      case "sanitary": return "DWRI खण्ड १०००, क्लज १००१-१०१०";
      default: return "DWRI खण्ड १००, क्लज १०१-११०";
    }
  }
  if (authority === "DOR") {
    switch (work) {
      case "concrete": return "DoR क्लज २००१-२०१९";
      case "rebar": return "DoR क्लज २००९";
      case "formwork": return "DoR क्लज १८०१-१८१०";
      case "earthwork": return "DoR क्लज ९०१-९०४";
      case "road-base": return "DoR क्लज १२०१-१२१०";
      case "gabion-drainage": return "DoR क्लज २४०१-२४१०";
      case "masonry": return "DoR क्लज २५०१-२५१०";
      case "bio-engineering": return "DoR क्लज २८०१-२८१०";
      case "maintenance": return "DoR क्लज २९०१-२९१०";
      case "sanitary": return "DoR क्लज ७००-७१०";
      default: return "DoR क्लज १००-११०";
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
      default: return "DUDBC खण्ड १";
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
  else if (/soil|excavat|earthwork|dismantl/.test(hay)) soilClass = "Soil";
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
  };
};

/* ------------------------------------------------------------------ */
/* English (contract mode) templates                                   */
/* ------------------------------------------------------------------ */

const enConcrete = (base: string, d: Detected): string => {
  const gradeTxt = d.grade === "Plum Concrete"
    ? "Plum Concrete (M15 concrete with plum stones)"
    : d.grade
      ? `${d.grade} grade cement concrete${d.mixRatio ? ` (${d.mixRatio})` : ""}`
      : "Cement concrete";
  const aggTxt = d.aggSize ? ` with ${d.aggSize} graded aggregate` : "";
  const method = d.machineMixed && d.machineVibrated
    ? "machine mixed and machine vibrated"
    : d.machineMixed
      ? "machine mixed and manually compacted"
      : "manually mixed and compacted";
  const excl: string[] = [];
  if (d.hasFormwork) excl.push("excluding cost of centering and shuttering");
  if (d.hasRebar) excl.push("excluding cost of reinforcement steel, which shall be measured and paid separately");
  const exclTxt = excl.length ? `, ${excl.join(", ")}` : "";
  return (
    `${gradeTxt}${aggTxt} for ${base}, ${method}, laid to required line, level and slope, ` +
    `including cost of materials, mixing, placing, compaction, finishing, curing and protection${exclTxt}. ` +
    `Concrete shall be cured for at least 7 days (OPC) / 10 days (PPC) and protected from damage, ` +
    `rain and premature loading until attaining adequate strength. Work shall be executed strictly ` +
    `as per approved drawing and to the satisfaction of the Engineer, who may order removal and ` +
    `replacement of defective work at no extra cost.`
  );
};

const enEarthwork = (base: string, d: Detected): string => {
  const soil = d.soilClass || "Soil";
  const depth = d.depthRange ? ` in ${d.depthRange} depth range` : "";
  const method = d.hasBreaker
    ? "by hydraulic breaker mounted on excavator"
    : d.hasExcavator
      ? "by hydraulic excavator"
      : "manually by labour";
  const isFill = /fill|embankment|borrow/.test(norm(base));
  if (isFill) {
    return (
      `${base} in ${soil}${depth}, executed ${method}, including spreading in layers not exceeding 200mm, ` +
      `watering to optimum moisture content, compaction to not less than 95% of Standard Proctor density, ` +
      `trimming of slopes and dressing to line and level. Borrow material shall be free from organic matter ` +
      `and stones larger than 75mm. Surplus material shall be disposed of as directed by the Engineer.`
    );
  }
  return (
    `${base} in ${soil}${depth}, executed ${method}, including setting out, excavation to required line, ` +
    `level and slope, dressing and trimming of sides and bottom, dewatering and shoring where necessary, ` +
    `and disposal of excavated material within 50m lead or as directed. Excavated material suitable for ` +
    `backfilling shall be reused; surplus shall be disposed of at approved spoil areas. Work shall be ` +
    `carried out as per approved drawing and to the satisfaction of the Engineer.`
  );
};

const enMasonry = (base: string, d: Detected): string => {
  /* Dry stone work (soling / dry rubble) NEVER uses cement mortar, curing
     or pointing — route it to the dedicated dry templates. */
  if (d.dryKind === "soling") return enDrySoling(base);
  if (d.dryKind === "dry-rrm") return enDryRrm(base);
  const mortar = d.mortarRatio ? ` in ${d.mortarRatio} cement-sand mortar` : "";
  const kind = /brick/.test(norm(base)) ? "Brick" : "Random Rubble Stone";
  /* Mortar preparation, 7-day curing and pointing are included ONLY for
     cement mortar masonry (cement present in the Rate Analysis). */
  const mortarTxt = d.hasCement
    ? `, mortar preparation, laying in courses to line, level and plumb, packing of joints, ` +
      `curing for at least 7 days and protection from damage. Stones shall be sound, durable and ` +
      `free from cracks, with specific gravity not less than 2.50. Pointing, where specified, shall ` +
      `be done in ${d.mortarRatio || "1:3"} mortar after raking joints 12mm deep.`
    : `, laying in courses to line, level and plumb, packing of joints with stone chips and ` +
      `protection from damage. Stones shall be sound, durable and free from cracks, with specific ` +
      `gravity not less than 2.50.`;
  return (
    `${kind} masonry${mortar} for ${base}, including cost of stones/bricks${mortarTxt} ` +
    `Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

/** Dry Stone Soling — hand-packed, NO mortar / NO curing / NO pointing. */
const enDrySoling = (base: string): string =>
  `Providing and laying hand-packed dry stone soling in foundation/sub-base for ${base}, using hard, sound, ` +
  `durable, approved quarry/river stones free from cracks and weathering, laid closely together on a prepared, ` +
  `leveled and compacted bed, wedging all interstices tightly with smaller stone chips/spalls, ramming and ` +
  `finishing to true line, level and camber as per drawings, specifications and instructions of the Engineer. ` +
  `No cement mortar shall be used; no curing or pointing is required for dry soling.`;

/** Dry Random Rubble Masonry — hand-packed dry stone, NO mortar. */
const enDryRrm = (base: string): string =>
  `Providing and laying hand-packed dry random rubble stone masonry for ${base}, without mortar, using hard, ` +
  `sound, durable, approved stones free from cracks and weathering, laid in courses (coursed or uncoursed as ` +
  `specified) to line, level and plumb, with bond stones/through stones at regular intervals and all voids ` +
  `tightly filled with stone chips/spalls, as per drawings, specifications and instructions of the Engineer. ` +
  `No cement mortar shall be used; no curing or pointing is required for dry rubble masonry.`;

const enGabion = (base: string, d: Detected): string => {
  const size = d.gabionSize ? ` (${d.gabionSize} box)` : "";
  const geo = d.hasGeotextile ? " including laying of geotextile filter behind the wall" : "";
  return (
    `Gabion wall${size} for ${base}, consisting of GI wire mesh boxes (zinc coating not less than 245 g/m², ` +
    `mesh opening not exceeding 80×100mm) filled with sound durable boulders (specific gravity not less than 2.50), ` +
    `laced and tied on all edges, filled and compacted in layers to required line, level and slope${geo}. ` +
    `Including cost of gabion boxes, GI wire, stone filling, lacing, foundation preparation and dressing. ` +
    `Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

const enRoadBase = (base: string, d: Detected): string => {
  const method = d.hasGrader || d.hasRoller ? "by motor grader and vibratory roller" : "manually with roller compaction";
  return (
    `${base}, executed ${method}, including preparation of sub-grade, spreading to required thickness, ` +
    `watering, compaction to not less than 98% of Standard Proctor density, and finishing to line, level ` +
    `and cross-fall. Material shall conform to the specified grading, with CBR not less than 30% for ` +
    `sub-base. Layer thickness tolerance shall be ±10mm and finished surface within ±15mm of design level. ` +
    `Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

const enPipe = (base: string, d: Detected): string => {
  const kind = d.pipeKind || "Pipe";
  const dia = d.pipeDia ? ` ${d.pipeDia}` : "";
  return (
    `${kind}${dia} pipe culvert / pipe laying for ${base}, including excavation, bedding, laying to required ` +
    `line and gradient, jointing with collars/mortar as specified, backfilling and compaction in layers, ` +
    `and headwall/wingwall connection where shown in drawing. Pipes shall be tested for leakage and soundness ` +
    `before backfilling. Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

const enRebar = (base: string): string =>
  `${base} (HYSD Fe-500 conforming to IS 1786), including cutting, bending as per bar bending schedule, ` +
  `tying with 18 SWG binding wire, laps and hooks, chairs and spacers, and placing to required cover. ` +
  `Bars shall be free from loose rust, oil and mud. Measured by theoretical weight including laps, hooks ` +
  `and bends. Work shall be executed as per approved drawing and to the satisfaction of the Engineer.`;

const enFormwork = (base: string): string =>
  `${base}, including supply, fabrication, erection, propping, bracing and oiling of shuttering, ` +
  `camber of 1/300 of span for slabs and beams where required, and striking after attaining specified ` +
  `strength. Formwork shall be tight, leak-proof and true to line and level within ±5mm over 3m straight edge. ` +
  `Measured in Sqm of contact surface with concrete. Work shall be executed as per approved drawing and ` +
  `to the satisfaction of the Engineer.`;

const enPlaster = (base: string, d: Detected): string => {
  const mortar = d.mortarRatio ? ` (${d.mortarRatio} mortar)` : "";
  return (
    `${base}${mortar}, including surface preparation, hacking and wetting of background, plastering to ` +
    `required thickness and true surface within 3mm over 3m straight edge, curing for at least 7 days, ` +
    `and protection from damage. Plaster shall be applied only on cured, dry background. Work shall be ` +
    `executed as per approved drawing and to the satisfaction of the Engineer.`
  );
};

const enFlooring = (base: string): string =>
  `${base}, including preparation of base, laying to required line, level and slope, jointing and grouting, ` +
  `curing for at least 7 days where cementitious, and protection from damage until handover. Finished surface ` +
  `shall be true within 3mm over 3m straight edge. Work shall be executed as per approved drawing and to ` +
  `the satisfaction of the Engineer.`;

const enGeneral = (base: string, unit: string): string =>
  `${base}, measured in ${unit || "specified unit"}, including cost of all materials, labour, equipment, ` +
  `execution to required line, level and finish as per approved drawing, curing/protection where applicable, ` +
  `and compliance with the relevant specification. Materials shall conform to the applicable NS/IS standards ` +
  `and approved brands. Work shall be executed to the satisfaction of the Engineer.`;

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
    case "formwork": return enFormwork(base);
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
  const gradeTxt = d.grade === "Plum Concrete"
    ? "प्लम कंक्रिट (M15 कंक्रिट र प्लम ढुङ्गासहित)"
    : d.grade
      ? `${d.grade} ग्रेडको सिमेन्ट कंक्रिट${d.mixRatio ? ` (${d.mixRatio})` : ""}`
      : "सिमेन्ट कंक्रिट";
  const aggTxt = d.aggSize ? `, ${d.aggSize} ग्रेड गरिएको गिट्टीसहित` : "";
  const method = d.machineMixed && d.machineVibrated
    ? "मेसिनले मिसाएर मेसिनले भाइब्रेट गरी"
    : d.machineMixed
      ? "मेसिनले मिसाएर हातले कम्प्याक्ट गरी"
      : "हातले मिसाएर कम्प्याक्ट गरी";
  const excl: string[] = [];
  if (d.hasFormwork) excl.push("सेन्टरिङ र शटरिङको लागत बाहेक");
  if (d.hasRebar) excl.push("रिबार स्टीलको लागत बाहेक, जुन छुट्टै नापेर भुक्तानी गरिनेछ");
  const exclTxt = excl.length ? `, ${excl.join(", ")}` : "";
  return (
    `${gradeTxt}${aggTxt} ${base}को लागि, ${method} आवश्यक लाइन, तह र ढलानमा राखी, सामग्री, मिसाउने, ` +
    `राख्ने, कम्प्याक्सन, फिनिसिङ, क्युरिङ र संरक्षणको लागतसहित${exclTxt}। कंक्रिटलाई कम्तीमा ७ दिन ` +
    `(OPC) / १० दिन (PPC) क्युरिङ गरी वर्षा र समयअघि लोडबाट जोगाइनेछ। काम स्वीकृत ड्रइङ अनुसार र ` +
    `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ; दोषपूर्ण काम अतिरिक्त लागतबिना हटाएर पुनः गराइनेछ।`
  );
};

const neEarthwork = (base: string, d: Detected): string => {
  const soil = d.soilClass || "माटो";
  const depth = d.depthRange ? `, ${d.depthRange} गहिराइ दायरामा` : "";
  const method = d.hasBreaker
    ? "हाइड्रोलिक ब्रेकर (एक्साभेटरमा जडान) द्वारा"
    : d.hasExcavator
      ? "हाइड्रोलिक एक्साभेटरद्वारा"
      : "हातले श्रमिकद्वारा";
  if (/fill|embankment|borrow|भर्ने|बाँध/.test(norm(base))) {
    return (
      `${base}, ${soil}${depth}, ${method} गरिने, २०० मिमी भन्दा नबढ्ने तहमा फैलाउने, इष्टतम चिस्यानसम्म ` +
      `पानी हाल्ने, मानक प्रोक्टर घनत्वको कम्तीमा ९५% सम्म कम्प्याक्सन गर्ने, ढलान मिलाउने र लाइन तथा ` +
      `तहमा ड्रेसिङ गर्ने कामसहित। उधारो माटोमा जैविक पदार्थ र ७५ मिमी भन्दा ठूला ढुङ्गा हुनु हुँदैन। ` +
      `बढी माटो इन्जिनियरले निर्देशन दिएको ठाउँमा फालिनेछ।`
    );
  }
  return (
    `${base}, ${soil}${depth}, ${method} गरिने, सेटिङ आउट, आवश्यक लाइन, तह र ढलानसम्म खन्ने, छेउ र ` +
    `पिँध ड्रेसिङ र मिलाउने, आवश्यक परेमा पानी निकास र शोरिङ गर्ने, र खनेको माटो ५० मिटर लिडभित्र वा ` +
    `निर्देशन अनुसार फाल्ने कामसहित। भर्न मिल्ने माटो पुनः प्रयोग गरिनेछ; बढी माटो स्वीकृत स्पोइल ` +
    `क्षेत्रमा फालिनेछ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neMasonry = (base: string, d: Detected): string => {
  /* Dry stone work (soling / dry rubble) NEVER uses cement mortar, curing
     or pointing — route it to the dedicated dry templates. */
  if (d.dryKind === "soling") return neDrySoling(base);
  if (d.dryKind === "dry-rrm") return neDryRrm(base);
  const mortar = d.mortarRatio ? `, ${d.mortarRatio} सिमेन्ट-बालुवा मोर्टारमा` : "";
  const kind = /brick/.test(norm(base)) ? "इँटा" : "अनियमित ढुङ्गा (RRM)";
  /* मोर्टार तयार गर्ने, ७ दिन क्युरिङ र पोइन्टिङ केवल सिमेन्ट मोर्टार गाह्रोको
     लागि (दर विश्लेषणमा सिमेन्ट भएको अवस्थामा) मात्र समावेश गरिन्छ। */
  const mortarTxt = d.hasCement
    ? `, मोर्टार तयार गर्ने, लाइन, तह र ठाडोपनमा तह-तह राख्ने, जोर्नी भर्ने, कम्तीमा ७ दिन क्युरिङ गर्ने ` +
      `र क्षतिबाट जोगाउने कामसहित। ढुङ्गा स्वस्थ, टिकाउ र चिरा नभएको हुनुपर्छ, विशिष्ट गुरुत्व कम्तीमा ` +
      `२.५० हुनुपर्छ। निर्दिष्ट भएमा १२ मिमी गहिरो जोर्नी खोस्रिएपछि ${d.mortarRatio || "1:3"} मोर्टारमा ` +
      `पोइन्टिङ गरिनेछ।`
    : `, लाइन, तह र ठाडोपनमा तह-तह राख्ने, जोर्नी ढुङ्गा चिप्सले भर्ने र क्षतिबाट जोगाउने कामसहित। ` +
      `ढुङ्गा स्वस्थ, टिकाउ र चिरा नभएको हुनुपर्छ, विशिष्ट गुरुत्व कम्तीमा २.५० हुनुपर्छ।`;
  return (
    `${kind} गाह्रो${mortar} ${base}को लागि, ढुङ्गा/इँटा${mortarTxt} काम स्वीकृत ड्रइङ अनुसार र ` +
    `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

/** सुक्खा ढुङ्गा सोलिङ — हातले प्याक गरिएको, मोर्टार/क्युरिङ/पोइन्टिङ छैन। */
const neDrySoling = (base: string): string =>
  `${base}को लागि जग/सब-बेसमा हातले प्याक गरिएको सुक्खा ढुङ्गा सोलिङ उपलब्ध गराई राख्ने, कडा, स्वस्थ, टिकाउ, ` +
  `स्वीकृत खानी/नदीका ढुङ्गा (चिरा र मौसमले बिग्रेको नभएको) तयार, समतल र कम्प्याक्ट गरिएको बेडमा नजिक-नजिक ` +
  `राखी, सबै खाली ठाउँ साना ढुङ्गा चिप्स/स्पल्सले कडा गरी भरी, ठोक्काएर साँचो लाइन, तह र क्याम्बरमा मिलाउने, ` +
  `ड्रइङ, स्पेसिफिकेसन र इन्जिनियरको निर्देशन अनुसार। सुक्खा सोलिङमा सिमेन्ट मोर्टार प्रयोग गरिने छैन; ` +
  `क्युरिङ वा पोइन्टिङ आवश्यक छैन।`;

/** सुक्खा अनियमित ढुङ्गा गाह्रो (Dry RRM) — मोर्टार बिना हातले प्याक गरिएको। */
const neDryRrm = (base: string): string =>
  `${base}को लागि मोर्टार बिना हातले प्याक गरिएको सुक्खा अनियमित ढुङ्गा गाह्रो उपलब्ध गराई राख्ने, कडा, स्वस्थ, ` +
  `टिकाउ, स्वीकृत ढुङ्गा (चिरा र मौसमले बिग्रेको नभएको) निर्दिष्ट अनुसार तहमा (तहबद्ध वा अतहबद्ध) लाइन, तह र ` +
  `ठाडोपनमा राखी, नियमित अन्तरमा बन्धन ढुङ्गा/थ्रु ढुङ्गा राख्ने र सबै खाली ठाउँ ढुङ्गा चिप्स/स्पल्सले कडा गरी ` +
  `भर्ने, ड्रइङ, स्पेसिफिकेसन र इन्जिनियरको निर्देशन अनुसार। सुक्खा ढुङ्गा गाह्रोमा सिमेन्ट मोर्टार प्रयोग ` +
  `गरिने छैन; क्युरिङ वा पोइन्टिङ आवश्यक छैन।`;

const neGabion = (base: string, d: Detected): string => {
  const size = d.gabionSize ? ` (${d.gabionSize} बक्स)` : "";
  const geo = d.hasGeotextile ? ", पर्खाल पछाडि जियोटेक्सटाइल फिल्टर बिछ्याउने कामसहित" : "";
  return (
    `ग्याबियन पर्खाल${size} ${base}को लागि, GI तारको जाली बक्स (जस्ता लेप कम्तीमा २४५ ग्राम/वर्ग मिटर, ` +
    `जालीको खुला भाग ८०×१०० मिमी भन्दा नबढ्ने) मा स्वस्थ टिकाउ बोल्डर (विशिष्ट गुरुत्व कम्तीमा २.५०) ` +
    `भरी, सबै किनारमा बाँधी, तह-तहमा भरेर कम्प्याक्ट गरी आवश्यक लाइन, तह र ढलानमा मिलाउने कामसहित${geo}। ` +
    `ग्याबियन बक्स, GI तार, ढुङ्गा भर्ने, बाँध्ने, जग तयार गर्ने र ड्रेसिङको लागत समावेश छ। काम स्वीकृत ` +
    `ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neRoadBase = (base: string, d: Detected): string => {
  const method = d.hasGrader || d.hasRoller ? "मोटर ग्रेडर र भाइब्रेटरी रोलरद्वारा" : "हातले रोलर कम्प्याक्सनसहित";
  return (
    `${base}, ${method} गरिने, सब-ग्रेड तयार गर्ने, आवश्यक बाक्लोपनमा फैलाउने, पानी हाल्ने, मानक प्रोक्टर ` +
    `घनत्वको कम्तीमा ९८% सम्म कम्प्याक्सन गर्ने, र लाइन, तह तथा क्रस-फलमा फिनिस गर्ने कामसहित। सामग्री ` +
    `निर्दिष्ट ग्रेडिङ अनुसार हुनुपर्छ, सब-बेसको लागि CBR कम्तीमा ३०% हुनुपर्छ। तहको बाक्लोपन सहनशीलता ` +
    `±१० मिमी र तयार सतह डिजाइन तहबाट ±१५ मिमी भित्र हुनुपर्छ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको ` +
    `सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const nePipe = (base: string, d: Detected): string => {
  const kind = d.pipeKind || "पाइप";
  const dia = d.pipeDia ? ` ${d.pipeDia}` : "";
  return (
    `${kind}${dia} पाइप कल्भर्ट / पाइप बिछ्याउने काम ${base}को लागि, खन्ने, बेडिङ गर्ने, आवश्यक लाइन र ` +
    `ग्रेडियन्टमा राख्ने, निर्दिष्ट अनुसार कलर/मोर्टारले जोर्नी गर्ने, तह-तहमा भरेर कम्प्याक्ट गर्ने, र ` +
    `ड्रइङमा देखाइए अनुसार हेडवाल/विङवाल जोड्ने कामसहित। भर्नुअघि पाइपको चुहावट र मजबुती परीक्षण ` +
    `गरिनेछ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neRebar = (base: string): string =>
  `${base} (HYSD Fe-500, IS 1786 अनुसार), बार बेन्डिङ तालिका अनुसार काट्ने र बङ्ग्याउने, १८ SWG बाइन्डिङ ` +
  `तारले बाँध्ने, ल्याप र हुक, चेयर र स्पेसर, र आवश्यक कभरमा राख्ने कामसहित। डण्डीमा खुकुलो खिया, तेल ` +
  `र माटो हुनु हुँदैन। ल्याप, हुक र बेन्डिङसहित सैद्धान्तिक तौलमा नापिनेछ। काम स्वीकृत ड्रइङ अनुसार र ` +
  `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`;

const neFormwork = (base: string): string =>
  `${base}, शटरिङको आपूर्ति, निर्माण, जडान, प्रपिङ, ब्रेसिङ र तेल लगाउने, स्ल्याब र बिमको लागि ` +
  `स्प्यानको १/३०० क्याम्बर (आवश्यक परेमा), र निर्दिष्ट शक्ति पुगेपछि खोल्ने कामसहित। फर्मवर्क टाइट, ` +
  `चुहावट नहुने र ३ मिटर सोझो किनारमा ±५ मिमी भित्र लाइन तथा तहमा मिलेको हुनुपर्छ। कंक्रिटसँग सम्पर्क ` +
  `सतहको वर्ग मिटरमा नापिनेछ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`;

const nePlaster = (base: string, d: Detected): string => {
  const mortar = d.mortarRatio ? ` (${d.mortarRatio} मोर्टार)` : "";
  return (
    `${base}${mortar}, सतह तयार गर्ने, ब्याकग्राउन्ड ह्याकिङ र भिजाउने, आवश्यक बाक्लोपन र ३ मिटर सोझो ` +
    `किनारमा ३ मिमी भित्र सोझो सतहमा प्लास्टर गर्ने, कम्तीमा ७ दिन क्युरिङ गर्ने, र क्षतिबाट जोगाउने ` +
    `कामसहित। प्लास्टर क्युर भएको, सुख्खा ब्याकग्राउन्डमा मात्र लगाइनेछ। काम स्वीकृत ड्रइङ अनुसार र ` +
    `इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`
  );
};

const neFlooring = (base: string): string =>
  `${base}, आधार तयार गर्ने, आवश्यक लाइन, तह र ढलानमा राख्ने, जोर्नी र ग्राउटिङ गर्ने, सिमेन्टयुक्त भएमा ` +
  `कम्तीमा ७ दिन क्युरिङ गर्ने, र हस्तान्तरण नभएसम्म क्षतिबाट जोगाउने कामसहित। तयार सतह ३ मिटर सोझो ` +
  `किनारमा ३ मिमी भित्र सोझो हुनुपर्छ। काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ।`;

const neGeneral = (base: string, unit: string): string =>
  `${base}, ${unit || "निर्दिष्ट एकाइ"}मा नापिने, सबै सामग्री, श्रम र उपकरणको लागत, स्वीकृत ड्रइङ अनुसार ` +
  `आवश्यक लाइन, तह र फिनिसमा कार्यान्वयन, लागू भएमा क्युरिङ/संरक्षण, र सम्बन्धित स्पेसिफिकेसनको पालना ` +
  `सहित। सामग्री लागू हुने NS/IS मापदण्ड र स्वीकृत ब्रान्ड अनुसार हुनुपर्छ। काम इन्जिनियरको सन्तुष्टि ` +
  `हुने गरी गरिनेछ।`;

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
    case "formwork": return neFormwork(base);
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
  /* Dry stone work cites its own clause (DoR Cl. 3111 / 2608, DWRI Sec. 700,
     DUDBC Building Specifications) — never the generic masonry clause. */
  const dryKind = d.dryKind || undefined;
  const clause = isUC
    ? smartSpecClauseNeOf(work, authority, dryKind)
    : smartSpecClauseOf(work, authority, dryKind);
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
