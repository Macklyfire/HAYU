/**
 * Technical Specification (Bid Document Section) generator.
 *
 * Auto-compiles a formal "SECTION VI: TECHNICAL SPECIFICATIONS" document
 * from the active project's consolidated AoC/BoQ items and their Rate
 * Analysis breakdown (manpower / materials / equipment), referencing the
 * official Nepal specifications:
 *   - DWRI 2081 (Rev. 1)
 *   - DoR 2073 (3rd Amendment 2082)
 *   - DUDBC Building Civil Specifications
 *
 * Structure:
 *   Part 1 — General Specifications & Standards (clauses selected from the
 *            norm categories actually present in the BoQ)
 *   Part 2 — Item-Wise Particular Specifications (one structured block per
 *            consolidated item: Reference & Norm Code, Scope of Work,
 *            Materials & Quality Standards, Construction Methodology &
 *            Workmanship, Measurement & Payment)
 *
 * Language follows the execution mode strictly:
 *   contract        → pure formal English (PPMO e-GP Bid Documents)
 *   user_committee  → pure formal Nepali (उपभोक्ता समिति लगत पुस्तिका)
 *
 * Engineer edits persist in `workspace_state.technicalSpecifications`
 * (see TechnicalSpecifications below). Pure helper — no React, no state.
 */

import type { ExecutionMode } from "@/lib/estimate";
import { executionModeConfig } from "@/lib/constants";
import { specCategoryFor, WORK_SPECS, type SpecCategoryId } from "@/lib/specs";
import {
  dryStoneKindOf,
  smartSpecCategoryOf,
  smartSpecClauseOf,
  splitSmartNormDesc,
  type DryStoneKind,
  type SmartSpecInput,
} from "@/lib/smartSpec";
import type { MasterSpecification } from "@/types/masterSpecification";
import { findMasterSpec, fillSpecTemplate } from "@/utils/specLookup";

/* ------------------------------------------------------------------ */
/* Persisted overrides (workspace_state.technicalSpecifications)       */
/* ------------------------------------------------------------------ */

export type TechSpecField =
  | "reference"
  | "scope"
  | "materials"
  | "methodology"
  | "measurement";

export type TechSpecItemOverride = Partial<Record<TechSpecField, string>>;

export type TechSpecCustomClause = {
  id: string;
  title: string;
  body: string;
};

/** Engineer-edited Technical Specification overrides (per project). */
export type TechnicalSpecifications = {
  /** General-clause overrides, keyed by clause id (e.g. "survey"). */
  generalOverrides?: Record<string, string>;
  /** Item-wise field overrides, keyed by smartSpecItemKey. */
  itemOverrides?: Record<string, TechSpecItemOverride>;
  /** Engineer-added Special Specification clauses (Part 1 additions). */
  customClauses?: TechSpecCustomClause[];
};

/** Defensive coercion of any persisted payload into TechnicalSpecifications. */
export const normalizeTechnicalSpecifications = (
  v: unknown,
): TechnicalSpecifications => {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const strMap = (x: unknown): Record<string, string> => {
    const out: Record<string, string> = {};
    if (x && typeof x === "object" && !Array.isArray(x)) {
      Object.entries(x as Record<string, unknown>).forEach(([k, val]) => {
        const text = typeof val === "string" ? val : val == null ? "" : String(val);
        if (text.trim() !== "") out[k] = text;
      });
    }
    return out;
  };
  const itemOverrides: Record<string, TechSpecItemOverride> = {};
  if (o.itemOverrides && typeof o.itemOverrides === "object" && !Array.isArray(o.itemOverrides)) {
    Object.entries(o.itemOverrides as Record<string, unknown>).forEach(([k, val]) => {
      if (!val || typeof val !== "object" || Array.isArray(val)) return;
      const fields = strMap(val);
      const clean: TechSpecItemOverride = {};
      (Object.keys(fields) as TechSpecField[]).forEach((f) => {
        if (f === "reference" || f === "scope" || f === "materials" || f === "methodology" || f === "measurement") {
          clean[f] = fields[f];
        }
      });
      if (Object.keys(clean).length) itemOverrides[k] = clean;
    });
  }
  const customClauses: TechSpecCustomClause[] = Array.isArray(o.customClauses)
    ? (o.customClauses as unknown[])
        .filter((c) => !!c && typeof c === "object")
        .map((c, i) => {
          const co = c as Record<string, unknown>;
          return {
            id: typeof co.id === "string" && co.id ? co.id : `custom-${i + 1}`,
            title: typeof co.title === "string" ? co.title : "",
            body: typeof co.body === "string" ? co.body : "",
          };
        })
    : [];
  return {
    generalOverrides: strMap(o.generalOverrides),
    itemOverrides,
    customClauses,
  };
};

/* ------------------------------------------------------------------ */
/* Generated document model                                            */
/* ------------------------------------------------------------------ */

export type TechSpecGeneralClause = { id: string; title: string; body: string };

export type TechSpecItemBlock = {
  /** smartSpecItemKey — persistence key for overrides. */
  key: string;
  index: number;
  title: string;
  unit: string;
  normCode: string;
  authority: string;
  category: SpecCategoryId;
  fields: Record<TechSpecField, string>;
};

export type TechSpecDocument = {
  general: TechSpecGeneralClause[];
  items: TechSpecItemBlock[];
  authorities: string[];
  categories: SpecCategoryId[];
};

/** Consolidated BoQ/AoC line (mirrors IpcBoqItem essentials). */
export type TechSpecItemLike = {
  desc?: string;
  unit?: string;
  rate?: number;
  rowId?: string;
  sourceRowIds?: string[];
};

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const hasRes = (list: SmartSpecInput["materials"], re: RegExp): boolean =>
  (Array.isArray(list) ? list : []).some((r) => re.test(`${r?.key ?? ""} ${r?.label ?? ""}`));

const anyRes = (input: SmartSpecInput, re: RegExp): boolean =>
  hasRes(input.materials, re) || hasRes(input.equipment, re) || hasRes(input.manpower, re);

/** Resolve the Rate Analysis input for a consolidated item. */
const inputForItem = (
  item: TechSpecItemLike,
  inputs: Record<string, SmartSpecInput>,
): SmartSpecInput | undefined => {
  if (item.rowId && inputs[item.rowId]) return inputs[item.rowId];
  const ids = Array.isArray(item.sourceRowIds) ? item.sourceRowIds : [];
  for (const id of ids) {
    if (inputs[id]) return inputs[id];
  }
  return undefined;
};

/** Nepali clause label derived from the English clause code. */
const clauseNe = (clauseEn: string): string =>
  clauseEn.replace(/Sec\./g, "खण्ड").replace(/Cl\./g, "क्लज");

const AUTHORITY_LABEL_EN: Record<string, string> = {
  DWRI: "DWRI 2081 (Rev. 1)",
  DOR: "DoR 2073 (3rd Amendment 2082)",
  DUDBC: "DUDBC Building Civil Specifications",
  Custom: "Project Specification",
};

const AUTHORITY_LABEL_NE: Record<string, string> = {
  DWRI: "DWRI २०८१ (संशोधन १)",
  DOR: "DoR २०७३ (तेस्रो संशोधन २०८२)",
  DUDBC: "DUDBC भवन निर्माण स्पेसिफिकेसन",
  Custom: "योजना स्पेसिफिकेसन",
};

/* ------------------------------------------------------------------ */
/* Part 1 — General Specifications (selected by norm categories)       */
/* ------------------------------------------------------------------ */

const buildGeneralClauses = (
  mode: ExecutionMode,
  authorities: string[],
  categories: SpecCategoryId[],
): TechSpecGeneralClause[] => {
  const isUC = executionModeConfig(mode).isUserCommittee;
  const has = (c: SpecCategoryId) => categories.includes(c);
  const authListEn = authorities
    .map((a) => AUTHORITY_LABEL_EN[a] ?? a)
    .filter(Boolean)
    .join(", ");
  const authListNe = authorities
    .map((a) => AUTHORITY_LABEL_NE[a] ?? a)
    .filter(Boolean)
    .join(", ");

  if (!isUC) {
    const qaExtra: string[] = [];
    if (has("concrete")) qaExtra.push("Concrete cube tests shall be carried out at the specified frequency (minimum one set per 30 Cum or part thereof) and 28-day strength shall not be less than the specified grade.");
    if (has("road-base") || has("earthwork")) qaExtra.push("Field density tests shall be carried out for embankment, sub-grade and pavement layers to verify compaction against Standard Proctor density.");
    if (has("rebar")) qaExtra.push("Reinforcement steel shall be tested for yield strength, ultimate tensile strength and bend/rebend as per IS 1786.");
    if (has("masonry")) qaExtra.push("Bricks and stones shall be tested for compressive strength and water absorption as per IS 1077 / IS 1124. Dry stone soling/masonry (where applicable) shall use hard, sound, durable stones free from cracks and weathering, hand-packed without mortar.");
    const safetyExtra: string[] = [];
    if (has("earthwork")) safetyExtra.push("Excavations deeper than 1.5 m shall be properly shored, braced or battered, and dewatered where necessary; no person shall work in an unsupported trench.");
    if (has("gabion-drainage")) safetyExtra.push("Work near watercourses shall be scheduled in the dry season as far as practicable, with silt control measures to prevent sedimentation of streams.");
    if (has("road-base") || has("maintenance")) safetyExtra.push("Traffic shall be diverted and signposted wherever work is executed on a road in use.");
    return [
      {
        id: "standards",
        title: "1.1 Applicable Standards & References",
        body:
          `This Technical Specification forms Section VI of the Bid Document and shall be read together with the Drawings, the Bill of Quantities and the General Conditions of Contract. ` +
          `All work shall conform to the official Nepal engineering specifications applicable to each item — DWRI 2081 (Rev. 1), DoR 2073 (3rd Amendment 2082) and the DUDBC Building Civil Specifications — as referenced item-wise in Part 2${authListEn ? ` (authorities applicable to this project: ${authListEn})` : ""}. ` +
          `Materials and workmanship shall additionally conform to the relevant Nepal Standards (NS) and Indian Standards (IS) cited in Part 2. In case of conflict between documents, the order of precedence in the Conditions of Contract shall govern, and the decision of the Engineer shall be final.`,
      },
      {
        id: "survey",
        title: "1.2 Survey & Setting Out",
        body:
          `The Contractor shall set out the works from the approved drawings and benchmarks provided by the Engineer, verify all levels, alignments and dimensions before commencement, and obtain the Engineer's written approval of the setting out. ` +
          `Survey control points and benchmarks shall be protected and re-established if disturbed. No excavation or construction shall proceed on unverified setting out. Tolerances shall be as specified in Part 2 for each item.`,
      },
      {
        id: "notice-board",
        title: "1.3 Project Notice Board",
        body:
          `A project notice board of size 1.8 m × 1.2 m shall be erected at a conspicuous location near the site entrance before commencement of work and maintained in legible condition throughout the execution period. ` +
          `The board shall display the project name, project code, ward, fiscal year, allocated budget, execution mode, name of the Contractor / User Committee, agreement date and scheduled completion date. The cost of the notice board is deemed included in the rates and shall not be measured separately.`,
      },
      {
        id: "quality",
        title: "1.4 Quality Assurance & Material Testing",
        body:
          `All materials shall conform to the applicable NS/IS standards and shall be procured from approved sources. Test certificates shall be submitted for cement, reinforcement steel and other structural materials before use. ` +
          `The Engineer may order sampling and testing at any stage; non-conforming materials shall be removed from site at the Contractor's cost and defective work shall be rectified or replaced without extra payment.${qaExtra.length ? ` ${qaExtra.join(" ")}` : ""} ` +
          `Workmanship shall be true to line, level and plumb within the tolerances specified in Part 2.`,
      },
      {
        id: "safety",
        title: "1.5 Safety & Environmental Protection",
        body:
          `The Contractor shall provide safe working conditions at all times, including barricading of excavations, provision of personal protective equipment, safe access, and first-aid facilities. ` +
          `Spoil and surplus material shall be disposed of only at areas approved by the Engineer, without blocking drains, watercourses or public access. Dust, noise and water pollution shall be controlled, and the site shall be restored to a clean and safe condition on completion.${safetyExtra.length ? ` ${safetyExtra.join(" ")}` : ""} ` +
          `Compliance with labour laws and safety regulations of the Government of Nepal is mandatory.`,
      },
      {
        id: "measurement",
        title: "1.6 Measurement & Payment (General)",
        body:
          `Measurement shall be taken net in place in the unit stated against each item in Part 2, in accordance with the measurement rules of DWRI 2081 (Rev. 1), DoR 2073 (3rd Amendment 2082) and the DUDBC Building Civil Specifications as applicable. ` +
          `No payment shall be made for work executed without measurement, for wastage beyond the norm allowance, or for materials rejected by the Engineer. The BOQ rates are deemed to include the cost of materials, labour, equipment, execution, curing/protection (where applicable — dry stone soling/masonry and mud-mortar masonry require no curing) and disposal as specified item-wise in Part 2, together with all taxes and duties as per the Contract.`,
      },
    ];
  }

  const qaExtraNe: string[] = [];
  if (has("concrete")) qaExtraNe.push("कंक्रिटको क्युब परीक्षण निर्दिष्ट आवृत्तिमा (न्यूनतम प्रति ३० घन मिटर वा त्यसको अंशमा एक सेट) गरिनेछ र २८ दिनको शक्ति निर्दिष्ट ग्रेडभन्दा कम हुनु हुँदैन।");
  if (has("road-base") || has("earthwork")) qaExtraNe.push("बाँध, सब-ग्रेड र पेभमेन्ट तहको कम्प्याक्सन मानक प्रोक्टर घनत्वसँग तुलना गर्न क्षेत्र घनत्व परीक्षण गरिनेछ।");
  if (has("rebar")) qaExtraNe.push("रिबार स्टीलको उपज शक्ति, अन्तिम तनाव शक्ति र बेन्ड/रि-बेन्ड परीक्षण IS 1786 अनुसार गरिनेछ।");
  if (has("masonry")) qaExtraNe.push("इँटा र ढुङ्गाको कम्प्रेसिभ शक्ति र पानी सोस्ने क्षमता IS 1077 / IS 1124 अनुसार परीक्षण गरिनेछ। सुक्खा ढुङ्गा सोलिङ/गाह्रो (लागू भएमा) मा चिरा र मौसमले बिग्रेको नभएको कडा, स्वस्थ, टिकाउ ढुङ्गा मोर्टार बिना हातले प्याक गरी प्रयोग गरिनेछ।");
  const safetyExtraNe: string[] = [];
  if (has("earthwork")) safetyExtraNe.push("१.५ मिटरभन्दा गहिरो खन्ने काममा उचित शोरिङ, ब्रेसिङ वा ब्याटरिङ गरिनेछ र आवश्यक परेमा पानी निकास गरिनेछ; असमर्थित खाडलमा कोही पनि काम गर्नु हुँदैन।");
  if (has("gabion-drainage")) safetyExtraNe.push("खोलानाल नजिकको काम सम्भव भएसम्म सुख्खा मौसममा गरिनेछ र खोलामा सिल्ट जम्मा हुन नदिन नियन्त्रण उपाय अपनाइनेछ।");
  if (has("road-base") || has("maintenance")) safetyExtraNe.push("सञ्चालनमा रहेको सडकमा काम गर्दा ट्राफिक डाइभर्सन र साइनबोर्ड राखिनेछ।");
  return [
    {
      id: "standards",
      title: "१.१ लागू हुने मापदण्ड तथा सन्दर्भहरू",
      body:
        `यो प्राविधिक स्पेसिफिकेसन लगत पुस्तिकाको खण्ड ६ हो र ड्रइङ, परिमाण तालिका (BOQ) तथा सामान्य शर्तहरूसँगै पढिनेछ। ` +
        `सबै काम प्रत्येक आइटममा लागू हुने आधिकारिक नेपाल इन्जिनियरिङ स्पेसिफिकेसन — DWRI २०८१ (संशोधन १), DoR २०७३ (तेस्रो संशोधन २०८२) र DUDBC भवन निर्माण स्पेसिफिकेसन — अनुसार हुनुपर्छ, जसको सन्दर्भ भाग २ मा आइटम अनुसार दिइएको छ${authListNe ? ` (यो आयोजनामा लागू हुने निकायहरू: ${authListNe})` : ""}। ` +
        `सामग्री र कार्यशैली भाग २ मा उल्लेखित सम्बन्धित नेपाल मापदण्ड (NS) र भारतीय मापदण्ड (IS) अनुसार पनि हुनुपर्छ। कागजातहरूबीच द्वन्द्व भएमा शर्तहरूमा दिइएको प्राथमिकता क्रम लागू हुनेछ र इन्जिनियरको निर्णय अन्तिम हुनेछ।`,
    },
    {
      id: "survey",
      title: "१.२ सर्भे तथा सेटिङ आउट",
      body:
        `निर्माण व्यवसायी/उपभोक्ता समितिले इन्जिनियरले उपलब्ध गराएको स्वीकृत ड्रइङ र बेन्चमार्कबाट काम सेट आउट गर्नेछ, काम सुरु गर्नुअघि सबै तह, लाइन र आयामहरू प्रमाणित गर्नेछ, र सेटिङ आउटको लिखित स्वीकृति लिनेछ। ` +
        `सर्भे नियन्त्रण बिन्दु र बेन्चमार्कहरू संरक्षण गरिनेछन् र बिग्रिएमा पुनः स्थापना गरिनेछन्। प्रमाणित नभएको सेटिङ आउटमा खन्ने वा निर्माण गर्ने काम गरिने छैन। सहनशीलता भाग २ मा प्रत्येक आइटमको लागि निर्दिष्ट अनुसार हुनेछ।`,
    },
    {
      id: "notice-board",
      title: "१.३ योजना सूचना बोर्ड",
      body:
        `काम सुरु गर्नुअघि साइट प्रवेशद्वार नजिक देखिने ठाउँमा १.८ मिटर × १.२ मिटर आकारको योजना सूचना बोर्ड राखिनेछ र कार्यान्वयन अवधिभर पढ्न सकिने अवस्थामा राखिनेछ। ` +
        `बोर्डमा योजनाको नाम, योजना कोड, वडा, आर्थिक वर्ष, विनियोजित बजेट, कार्यान्वयन विधि, निर्माण व्यवसायी/उपभोक्ता समितिको नाम, सम्झौता मिति र निर्धारित सम्पन्न मिति देखाइनेछ। सूचना बोर्डको लागत दरमा समावेश मानिनेछ र छुट्टै नापिने छैन।`,
    },
    {
      id: "quality",
      title: "१.४ गुणस्तर आश्वासन तथा सामग्री परीक्षण",
      body:
        `सबै सामग्री लागू हुने NS/IS मापदण्ड अनुसार हुनुपर्छ र स्वीकृत स्रोतबाट खरिद गरिनेछ। प्रयोग गर्नुअघि सिमेन्ट, रिबार स्टील र अन्य संरचनात्मक सामग्रीको परीक्षण प्रमाणपत्र पेश गरिनेछ। ` +
        `इन्जिनियरले कुनै पनि चरणमा नमुना र परीक्षण आदेश दिन सक्नुहुन्छ; मापदण्ड नपुग्ने सामग्री निर्माण व्यवसायी/उपभोक्ता समितिको लागतमा साइटबाट हटाइनेछ र दोषपूर्ण काम अतिरिक्त भुक्तानीबिना सच्याइनेछ वा पुनः गराइनेछ।${qaExtraNe.length ? ` ${qaExtraNe.join(" ")}` : ""} ` +
        `कार्यशैली भाग २ मा निर्दिष्ट सहनशीलताभित्र लाइन, तह र ठाडोपनमा मिलेको हुनुपर्छ।`,
    },
    {
      id: "safety",
      title: "१.५ सुरक्षा तथा वातावरण संरक्षण",
      body:
        `निर्माण व्यवसायी/उपभोक्ता समितिले सबै समय सुरक्षित कार्य अवस्था उपलब्ध गराउनेछ, जसमा खाडलको बारबन्देज, व्यक्तिगत सुरक्षा उपकरण, सुरक्षित पहुँच र प्राथमिक उपचार सुविधा समावेश छन्। ` +
        `माटो र बढी सामग्री इन्जिनियरले स्वीकृत गरेको क्षेत्रमा मात्र फालिनेछ, नाली, खोलानाल वा सार्वजनिक पहुँच अवरुद्ध नगरी। धुलो, आवाज र पानी प्रदूषण नियन्त्रण गरिनेछ र काम सम्पन्न भएपछि साइट सफा र सुरक्षित अवस्थामा फर्काइनेछ।${safetyExtraNe.length ? ` ${safetyExtraNe.join(" ")}` : ""} ` +
        `नेपाल सरकारको श्रम कानुन र सुरक्षा नियमहरूको पालना अनिवार्य छ।`,
    },
    {
      id: "measurement",
      title: "१.६ नापी तथा भुक्तानी (सामान्य)",
      body:
        `नापी भाग २ मा प्रत्येक आइटमको लागि उल्लेखित एकाइमा खुद ठाउँमा लिइनेछ, लागू हुने DWRI २०८१ (संशोधन १), DoR २०७३ (तेस्रो संशोधन २०८२) र DUDBC भवन निर्माण स्पेसिफिकेसनका नापी नियमहरू अनुसार। ` +
        `नापी नगरी गरिएको काम, नर्म भत्ताभन्दा बढी खेर जाने सामग्री, वा इन्जिनियरले अस्वीकार गरेको सामग्रीको लागि भुक्तानी गरिने छैन। BOQ दरमा भाग २ मा आइटम अनुसार निर्दिष्ट सामग्री, श्रम, उपकरण, कार्यान्वयन, क्युरिङ/संरक्षण (लागू हुने ठाउँमा — सुक्खा ढुङ्गा सोलिङ/गाह्रो र माटो मोर्टार गाह्रोमा क्युरिङ आवश्यक छैन) र फाल्ने कामको लागत समावेश मानिनेछ।`,
    },
  ];
};

/* ------------------------------------------------------------------ */
/* Part 2 — Item-wise particular specifications                        */
/* ------------------------------------------------------------------ */

/* Detected mix/grade from the norm code + work name (mirrors smartSpec.ts
   detection) so scope sentences cite the actual specified mix, never a
   fabricated one. */
const detectRatioOf = (hay: string): string => {
  const m = hay.match(/\b(1\s*:\s*\d+(?:\.\d+)?(?:\s*:\s*\d+(?:\.\d+)?)?)\b/);
  return m ? m[1].replace(/\s+/g, "") : "";
};

const detectGradeOf = (hay: string): string => {
  const m = hay.match(/\bm\s*(10|15|20|25|30)\b/);
  return m ? `M${m[1]}` : "";
};

/**
 * Clean FIDIC/PPMO scope sentences — each starts directly with the standard
 * action phrase and injects the detected grade/mix/mortar/soil class. The
 * raw norm title is never prepended (the block title already carries it),
 * so no "X for X" duplication can occur.
 */
const scopeSentenceOf = (
  category: SpecCategoryId,
  isUC: boolean,
  hay: string,
  hasCement = true,
): string => {
  const ratio = detectRatioOf(hay);
  const grade = detectGradeOf(hay);
  const isPlum = /plum|cyclopean/.test(hay);
  const isBrick = /\bbrick\b/.test(hay);
  const isFill = /fill|embankment|borrow/.test(hay);
  const soil = /hard rock/.test(hay)
    ? "Hard Rock"
    : /ordinary rock/.test(hay)
      ? "Ordinary Rock"
      : /gbm/.test(hay)
        ? "GBM Soil"
        : "Ordinary Soil";
  const soilNe = /hard rock/.test(hay)
    ? "कडा चट्टान"
    : /ordinary rock/.test(hay)
      ? "साधारण चट्टान"
      : /gbm/.test(hay)
        ? "GBM माटो"
        : "साधारण माटो";
  if (isUC) {
    switch (category) {
      case "concrete":
        return isPlum
          ? `उपलब्ध गराई राख्ने साइक्लोपियन/प्लम कंक्रिट${ratio ? ` मिक्स ${ratio}` : ""}${grade ? ` (${grade} ग्रेड)` : ""}सहित, सफा, कडा, धोइएको प्लम/बोल्डर सम्पूर्ण पिण्डमा समान रूपमा राख्ने, ढुवानी, राख्ने, कम्प्याक्सन, फिनिसिङ, संरक्षण र कम्तीमा ७ दिन क्युरिङसहित स्वीकृत ड्रइङ अनुसार पूर्ण रूपमा सम्पन्न गर्ने।`
          : `उपलब्ध गराई स्थानमा राख्ने सिमेन्ट कंक्रिट${ratio ? ` मिक्स ${ratio}` : ""}${grade ? ` (${grade} ग्रेड)` : ""}, स्वीकृत OPC/PPC सिमेन्ट, सफा नदी बालुवा र ग्रेड गरिएको कुचिएको ढुङ्गा गिट्टी प्रयोग गरी, ढुवानी, राख्ने, कम्प्याक्सन, फिनिसिङ, संरक्षण र कम्तीमा ७ दिन क्युरिङसहित स्वीकृत ड्रइङ अनुसार पूर्ण रूपमा सम्पन्न गर्ने।`;
      case "earthwork":
        return isFill
          ? `${soilNe}मा भर्ने माटोको काम, तह-तहमा फैलाउने, पानी हाल्ने, कम्प्याक्सन गर्ने, ढलान मिलाउने र साँचो लाइन तथा तहमा ड्रेसिङ गर्ने, बढी माटो प्रारम्भिक लिडभित्र फाल्ने कामसहित।`
          : `${soilNe}मा खन्ने माटोको काम आवश्यक गहिराइसम्म, छेउ र पिँध साँचो लाइन र तहमा ड्रेसिङ गर्ने, आवश्यक परेमा शोरिङ/स्ट्रटिङ र पानी निकास गर्ने, र बढी माटो प्रारम्भिक लिडभित्र थुपार्ने/फाल्ने कामसहित।`;
      case "masonry":
        return hasCement
          ? `उपलब्ध गराई राख्ने ${isBrick ? "पहिलो दर्जाको इँटा" : "ढुङ्गा"} गाह्रो सिमेन्ट-बालुवा मोर्टार${ratio ? ` (${ratio})` : ""}मा, मोर्टार तयार गर्ने, भिजाउने, लाइन, तह र ठाडोपनमा राख्ने, जोर्नी खोस्रिने, कम्तीमा ७ दिन क्युरिङ गर्ने र क्षतिबाट जोगाउने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।`
          : `उपलब्ध गराई राख्ने ${isBrick ? "पहिलो दर्जाको इँटा" : "ढुङ्गा"} गाह्रो (मोर्टार बिना), लाइन, तह र ठाडोपनमा राख्ने, जोर्नी ढुङ्गा चिप्सले भर्ने र क्षतिबाट जोगाउने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।`;
      case "gabion-drainage":
        return "उपलब्ध गराई जम्मा गर्ने, तन्काउने र स्थानमा भर्ने GI तारको ग्याबियन बक्स/म्याट्रेस, निर्दिष्ट जाली आकार र तार गेजसहित कडा, स्वस्थ, टिकाउ बोल्डरले कडा गरी प्याक गर्ने, उचित ब्रेसिङ तार र बाँध्ने, जग तयार गर्ने र आवश्यक लाइन तथा तहमा ड्रेसिङ गर्ने कामसहित।";
      case "road-base":
        return "उपलब्ध गराई राख्ने निर्दिष्ट पेभमेन्ट तह, सब-ग्रेड तयार गर्ने, आवश्यक बाक्लोपनमा फैलाउने, पानी हाल्ने, कम्प्याक्सन गर्ने र लाइन, तह तथा क्रस-फलमा फिनिस गर्ने कामसहित।";
      case "rebar":
        return "उपलब्ध गराई सोझ्याउने, काट्ने, बङ्ग्याउने, क्र्याङ्क गर्ने, स्थानमा राख्ने र बाँध्ने HYSD/TMT Fe500 स्टील रिबार डण्डीहरू स्वीकृत बार बेन्डिङ तालिका (BBS) अनुसार, बाइन्डिङ तार, कभर ब्लक, ल्याप र चेयरसहित पूर्ण रूपमा सम्पन्न गर्ने।";
      case "formwork":
        return "उपलब्ध गराई निर्माण गर्ने, जडान गर्ने र हटाउने सेन्टरिङ, शटरिङ र फाल्सवर्क कंक्रिट संरचनाको लागि, प्रपिङ, ब्रेसिङ, स्टेजिङ, रिलिज एजेन्ट लगाउने र हरियो कंक्रिट नबिगारी खोल्ने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।";
      case "flooring":
        return "उपलब्ध गराई राख्ने फ्लोरिङ/पेभिङ फिनिस, आधार तयार गर्ने, आवश्यक लाइन, तह र ढलानमा राख्ने, जोर्नी र ग्राउटिङ गर्ने, सिमेन्टयुक्त भएमा कम्तीमा ७ दिन क्युरिङ गर्ने र क्षतिबाट जोगाउने कामसहित।";
      case "plaster-paint":
        return `उपलब्ध गराई लगाउने प्लास्टर/पेन्ट प्रणाली${ratio ? ` ${ratio} मोर्टारमा` : ""}, सतह तयार गर्ने, आवश्यक बाक्लोपन र फिनिसमा लगाउने, कम्तीमा ७ दिन क्युरिङ गर्ने र क्षतिबाट जोगाउने कामसहित।`;
      case "electrical":
        return "निर्दिष्ट विद्युतीय फिटिङ/वायरिङ आपूर्ति गरी जडान गर्ने, परीक्षण र चालु गर्ने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।";
      case "sanitary":
        return "निर्दिष्ट सरसफाइ/पानी आपूर्ति फिटिङ र पाइप कार्य आपूर्ति गरी जडान गर्ने, जोर्नी र परीक्षणसहित।";
      case "bio-engineering":
        return "घाँसका बिरुवा/फासिन/सोड रोप्ने र स्थापना अवधिमा पानी हाल्ने कामसहित जैविक इन्जिनियरिङ ढलान संरक्षण कार्यान्वयन गर्ने।";
      case "site-clearance":
        return /dismantl|demolition/.test(hay)
          ? "राखिने संरचनामा क्षति नगरी सावधानीपूर्वक भत्काउने, पुनः प्रयोगयोग्य सामग्री जोगाई थुपार्ने, र फोहोर स्वीकृत क्षेत्रमा फाल्ने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।"
          : "वनस्पति, रुख र ठुटा जमिन तहसम्म हटाउने, निर्दिष्ट भएमा जरा उखेल्ने, पुनः प्रयोगयोग्य सामग्री जोगाउने, र फोहोर स्वीकृत क्षेत्रमा फाल्ने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।";
      case "bituminous":
        return "उपलब्ध गराई राख्ने निर्दिष्ट बिटुमिनस तह, अवस्थित सतह तयार गर्ने र सफा गर्ने, बिटुमेन छर्कने/तताउने, फैलाउने र रोल गर्ने, र ट्राफिक खोल्नुअघि संरक्षण गर्ने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।";
      case "pipes":
        return "उपलब्ध गराई राख्ने निर्दिष्ट पाइप, खाडल खन्ने, बेडिङ गर्ने, आवश्यक लाइन र ग्रेडियन्टमा राख्ने, निर्दिष्ट अनुसार जोर्नी गर्ने, तह-तहमा भरेर कम्प्याक्ट गर्ने, र भर्नुअघि परीक्षण गर्ने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।";
      case "canal-works":
        return /gate|sluice|regulator/.test(hay)
          ? "उपलब्ध गराई निर्माण गर्ने र जडान गर्ने MS स्लुइस गेट, फ्रेम, गाइड, होइस्टिङ व्यवस्था र सिलिङसहित, आवश्यक लाइन र तहमा फिक्स गरी परीक्षण गर्ने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।"
          : "उपलब्ध गराई राख्ने नहर लाइनिङ, सब-ग्रेड/बेडिङ तयार गर्ने र कम्प्याक्ट गर्ने, डिजाइन सेक्सन र ग्रेडियन्टमा राख्ने, विस्तार जोर्नी सिल गर्ने, फिनिसिङ गर्ने र क्युरिङ गर्ने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।";
      case "steel-works":
        return "उपलब्ध गराई निर्माण गर्ने र जडान गर्ने संरचनात्मक स्टील कार्य, काट्ने, ड्रिल गर्ने, वेल्डिङ/बोल्टिङ गर्ने, सतह तयार गर्ने, प्राइमर र फिनिस पेन्टिङ/ग्याल्भेनाइजिङ गर्ने, र स्वीकृत ड्रइङ अनुसार खडा गर्ने कामसहित पूर्ण रूपमा सम्पन्न गर्ने।";
      case "finishes":
        return "उपलब्ध गराई जडान गर्ने निर्दिष्ट ढोका/झ्याल/छाना/जोइनरी कार्य, फ्रेम, शटर, ग्लेजिङ र हार्डवेयरसहित, आवश्यक लाइन, तह र फिनिसमा पूर्ण रूपमा सम्पन्न गर्ने।";
      case "maintenance":
        return "सफाइ, प्याचिङ र कम्प्याक्सनसहित निर्दिष्ट सडक मर्मत/आवधिक मर्मत कार्यान्वयन गर्ने।";
      default:
        return "स्वीकृत ड्रइङ र स्पेसिफिकेसन अनुसार निर्दिष्ट कार्य पूर्ण रूपमा सम्पन्न गर्ने, यसको सम्पन्नताको लागि आवश्यक सबै आनुषंगिक कार्यहरू सहित।";
    }
  }
  switch (category) {
    case "concrete":
      return isPlum
        ? `Providing and laying cyclopean/plum concrete consisting of cement concrete${ratio ? ` of mix ${ratio}` : ""}${grade ? ` (${grade})` : ""} with clean, hard, washed plums/boulders embedded uniformly throughout the mass, including transportation, placing, compaction, finishing to line and level, protection, and curing for at least 7 days, complete in all respects as per approved drawing.`
        : `Providing and laying in position cement concrete${ratio ? ` of mix ${ratio}` : ""}${grade ? ` (${grade})` : ""} using approved OPC/PPC cement, clean river sand, and graded crushed stone aggregate in various locations and heights, including transportation, placing, compaction, finishing to line and level, protection, and curing for at least 7 days, complete in all respects as per approved drawing.`;
    case "earthwork":
      return isFill
        ? `Earthwork in filling in ${soil} up to required depth, including spreading in layers not exceeding 200mm, watering to optimum moisture content, compaction to not less than 95% of Standard Proctor density, trimming of slopes and dressing to true line and level, and stacking/disposing surplus material within the initial lead as directed by the Engineer.`
        : `Earthwork in excavation in ${soil} up to required depth, including cutting, dressing sides and bottom to true line and level, shoring/strutting and dewatering where necessary, and stacking/disposing surplus excavated material within the initial lead as directed by the Engineer.`;
    case "masonry":
      return hasCement
        ? `Providing and laying ${isBrick ? "first-class brick" : "stone"} masonry in cement-sand mortar${ratio ? ` (${ratio})` : ""} using approved sound ${isBrick ? "bricks" : "stones"}, including mortar preparation, wetting, laying to line, level and plumb, raking joints, curing for at least 7 days, and protection, complete in all respects.`
        : `Providing and laying ${isBrick ? "first-class brick" : "stone"} masonry (without mortar) using approved sound ${isBrick ? "bricks" : "stones"}, including laying to line, level and plumb, packing of joints with stone chips, and protection from damage, complete in all respects.`;
    case "gabion-drainage":
      return "Providing, assembling, stretching, and filling in position GI wire gabion boxes/mattresses of specified mesh size and wire gauge with hard, sound, durable boulders (minimum size larger than mesh opening), hand-packed tightly with proper bracing wires and lacing, including foundation preparation and dressing to the required line and level.";
    case "road-base":
      return "Providing and laying the specified pavement layer including preparation of sub-grade, spreading to required thickness, watering, compaction to not less than 98% of Standard Proctor density, and finishing to line, level and cross-fall, complete in all respects.";
    case "rebar":
      return "Providing, straightening, cutting, bending, cranking, placing in position, and binding HYSD/TMT Fe500 steel reinforcement bars as per approved Bar Bending Schedule (BBS), including binding wire, concrete cover blocks, laps, and chairs, complete in all respects.";
    case "formwork":
      return "Providing, fabricating, erecting, and removing centering, shuttering, and falsework for concrete structures including propping, bracing, staging, applying release agent, and striking without damaging green concrete, complete in all respects.";
    case "flooring":
      return "Providing and laying the specified flooring/paving finish including preparation of base, laying to required line, level and slope, jointing and grouting, curing for at least 7 days where cementitious, and protection from damage until handover.";
    case "plaster-paint":
      return `Providing and applying plaster/paint system${ratio ? ` in ${ratio} cement-sand mortar` : ""} including surface preparation, hacking and wetting of background, plastering to required thickness and true surface, curing for at least 7 days, and protection from damage.`;
    case "electrical":
      return "Supplying and installing the specified electrical fittings/wiring, including testing and commissioning, complete in all respects.";
    case "sanitary":
      return "Supplying and installing the specified sanitary/water-supply fittings and pipework, including jointing and testing, complete in all respects.";
    case "bio-engineering":
      return "Executing bio-engineering slope protection including planting of grass slips/fascines/sods and watering during establishment, as specified.";
    case "site-clearance":
      return /dismantl|demolition/.test(hay)
        ? "Dismantling carefully without damage to retained structures, including salvaging reusable materials, stacking them at approved locations, and disposing of debris at approved disposal areas, complete in all respects."
        : "Clearing and grubbing including removal of vegetation, trees and stumps to ground level, grubbing out roots where specified, salvaging reusable materials, and disposing of debris at approved areas, complete in all respects.";
    case "bituminous":
      return "Providing and laying the specified bituminous layer including preparation and cleaning of the existing surface, spraying/heating of bitumen as specified, spreading and rolling to required thickness and camber, and protection until opening to traffic, complete in all respects.";
    case "pipes":
      return "Providing and laying the specified pipes including trench excavation, bedding, laying to required line and gradient, jointing as specified, backfilling and compaction in layers, and testing before backfilling, complete in all respects.";
    case "canal-works":
      return /gate|sluice|regulator/.test(hay)
        ? "Providing, fabricating, and installing MS sluice gate including frame, guides, hoisting arrangement and sealing, fixed to required line and level and tested for smooth operation, complete in all respects."
        : "Providing and laying canal lining including preparation and compaction of sub-grade/bedding, laying to design section, gradient and thickness, sealing of expansion joints, finishing, and curing, complete in all respects.";
    case "steel-works":
      return "Providing, fabricating, and fixing structural steel work including cutting, drilling, welding/bolting, surface preparation, priming and finish painting/galvanizing as specified, erected true to line, level and plumb as per approved drawing, complete in all respects.";
    case "finishes":
      return "Providing and fixing the specified door/window/roofing/joinery work including frame, shutter, glazing and hardware, finished true to line, level and plumb, complete in all respects.";
    case "maintenance":
      return "Executing road maintenance / periodic repair works including clearance, patching and compaction as specified.";
    default:
      return "Executing the specified work complete in all respects as per approved drawing and specification, including all incidental works necessary for its completion.";
  }
};

const EXCLUSION_EN: Partial<Record<SpecCategoryId, string>> = {
  concrete: "Excludes: formwork/centering and reinforcement steel, which shall be measured and paid separately under their respective BOQ items where included.",
  rebar: "Excludes: concrete and formwork, measured and paid separately.",
  formwork: "Excludes: concrete and reinforcement steel, measured and paid separately.",
  earthwork: "Includes dewatering and shoring where necessary. Excludes disposal beyond 50 m lead unless otherwise specified in the BOQ.",
  masonry: "Excludes: pointing and plaster unless expressly included in this item.",
  "gabion-drainage": "Excludes: foundation excavation and geotextile filter where measured under separate BOQ items.",
  "road-base": "Excludes: earthwork excavation/embankment, measured separately.",
  bituminous: "Excludes: sub-base/base courses and earthwork, measured separately.",
  pipes: "Excludes: headwalls/wingwalls and trench excavation where measured under separate BOQ items.",
  "canal-works": "Excludes: excavation and embankment, measured separately.",
  "steel-works": "Excludes: concrete foundations and masonry, measured separately.",
  "site-clearance": "Excludes: earthwork excavation, measured separately. Salvaged material remains the Employer's property unless otherwise directed.",
};

const EXCLUSION_NE: Partial<Record<SpecCategoryId, string>> = {
  concrete: "बाहेक: फर्मवर्क/सेन्टरिङ र रिबार स्टील, जुन BOQ मा समावेश भएमा सम्बन्धित आइटमहरूमा छुट्टै नापेर भुक्तानी गरिनेछ।",
  rebar: "बाहेक: कंक्रिट र फर्मवर्क, छुट्टै नापेर भुक्तानी गरिनेछ।",
  formwork: "बाहेक: कंक्रिट र रिबार स्टील, छुट्टै नापेर भुक्तानी गरिनेछ।",
  earthwork: "आवश्यक परेमा पानी निकास र शोरिङ समावेश छ। BOQ मा अन्यथा निर्दिष्ट नभएसम्म ५० मिटर लिडभन्दा बढी फाल्ने काम बाहेक।",
  masonry: "बाहेक: यो आइटममा स्पष्ट रूपमा समावेश नभएसम्म पोइन्टिङ र प्लास्टर।",
  "gabion-drainage": "बाहेक: छुट्टै BOQ आइटममा नापिने जग खन्ने र जियोटेक्सटाइल फिल्टर।",
  "road-base": "बाहेक: छुट्टै नापिने माटोको काम (खन्ने/बाँध भर्ने)।",
  bituminous: "बाहेक: छुट्टै नापिने सब-बेस/बेस कोर्स र माटोको काम।",
  pipes: "बाहेक: छुट्टै BOQ आइटममा नापिने हेडवाल/विङवाल र खाडल खन्ने काम।",
  "canal-works": "बाहेक: छुट्टै नापिने खन्ने र बाँध भर्ने काम।",
  "steel-works": "बाहेक: छुट्टै नापिने कंक्रिट जग र गाह्रो।",
  "site-clearance": "बाहेक: छुट्टै नापिने माटो खन्ने काम। जोगाइएको सामग्री अन्यथा निर्देशन नभएसम्म नियोक्ताको सम्पत्ति रहन्छ।",
};

const buildItemBlock = (
  item: TechSpecItemLike,
  input: SmartSpecInput | undefined,
  index: number,
  mode: ExecutionMode,
  masterSpecs?: MasterSpecification[],
): TechSpecItemBlock => {
  const isUC = executionModeConfig(mode).isUserCommittee;
  const desc = String(item?.desc ?? input?.desc ?? "");
  const parsed = splitSmartNormDesc(desc);
  const normCode = String(input?.normCode || parsed.ref || "").trim();
  const base = String(input?.baseDescription || parsed.name || desc).trim() || "Specified work";
  const unit = String(item?.unit || input?.unit || "").trim();
  const fallbackInput: SmartSpecInput = { normCode, baseDescription: base, unit, desc, sheet: input?.sheet };
  const authority = smartSpecCategoryOf(input ?? fallbackInput);
  const category = specCategoryFor(`${normCode} ${base}`, unit);
  const spec = WORK_SPECS[category];
  const inp: SmartSpecInput = input ?? { normCode, baseDescription: base, unit, desc };
  /* Strict dry-stone detection (same rule as smartSpec.ts): dry/soling/
     boulder-packing/dry-rubble keywords AND no cement in the Rate Analysis.
     Dry work NEVER gets mortar preparation, curing or pointing. */
  const dryKind: DryStoneKind | "" = dryStoneKindOf(inp);
  const isDry = dryKind !== "";
  const hasCement = anyRes(inp, /cement/i);
  /* Mud-mortar masonry (26.2) — clay mortar, no cement: never cement text.
     The description check uses the normalized hay (lowercased, whitespace
     collapsed) so "Mud  Mortar" / "MUD MORTAR" variants still match. */
  const isMud = !hasCement && !isDry && /mud mortar|clay mortar|माटो मोर्टार/.test(`${normCode} ${base}`.toLowerCase().replace(/\s+/g, " ")) && anyRes(inp, /clay|mud/i);
  const hay = `${normCode} ${base}`.toLowerCase();
  const clauseEn = smartSpecClauseOf(category, authority, isDry ? dryKind : undefined, base);
  /* Master Specification (shared library): when a spec resolves for this
     item, its filled description / measurement rule / quality standards /
     clause_ref drive the report fields below. The clause field shows the
     clause_ref ONLY — never a duplicated [Norms: …] suffix. Unmatched
     items keep the existing generator output unchanged. */
  const masterSpec = Array.isArray(masterSpecs) && masterSpecs.length
    ? findMasterSpec(masterSpecs, {
        normCode,
        linkedSpecId: inp.linkedSpecId,
        category: inp.category || category,
        itemName: base,
        unit,
      })
    : null;
  const filledMaster = masterSpec
    ? fillSpecTemplate(masterSpec, {
        executionMode: mode,
        itemName: base,
        category: inp.category || category,
        normTitle: inp.desc || desc,
        unit,
        resources: [
          ...(Array.isArray(inp.materials) ? inp.materials : []),
          ...(Array.isArray(inp.manpower) ? inp.manpower : []),
        ],
        equipment: inp.equipment,
      })
    : null;

  /* --- 1. Specification Reference & Norm Code --- */
  /* Dry/mud stone work cites its own clause — never the generic masonry
     ref code (which implies mortar/pointing work). */
  const refCode = isDry
    ? dryKind === "soling"
      ? "DoR Cl. 3111 / DWRI Sec. 700 (Dry Stone Soling)"
      : "DoR Cl. 2608 / DWRI Sec. 700 (Dry Rubble Masonry)"
    : isMud
      ? "DoR Cl. 2608 / DWRI Sec. 700 (Mud-Mortar Masonry)"
      : spec.refCode;
  const reference = filledMaster
    ? filledMaster.clause_ref
    : isUC
      ? `${normCode ? `नर्म्स: ${normCode} | ` : ""}स्पेसिफिकेसन: ${clauseNe(clauseEn)} | सन्दर्भ: ${refCode}`
      : `${normCode ? `Norms: ${normCode} | ` : ""}Spec: ${clauseEn} | Ref: ${refCode}`;

  /* --- 2. Scope of Work --- */
  const dryScopeEn = dryKind === "soling"
    ? "Providing and laying hand-packed dry stone soling in foundation/sub-base using hard, sound, durable quarry or river boulders/stones free from cracks and weathering, laid closely on prepared, leveled, and compacted bed, wedging all interstices tightly with smaller stone chips/spalls, ramming and finishing to true line, level, and camber as per drawings, specifications, and instructions of the Engineer — without cement mortar, curing or pointing."
    : "Providing and laying hand-packed dry random rubble stone masonry (without mortar) in courses/uncoursed using approved hard, durable stones with proper through/bond stones and wedging all voids with stone chips, finished to true line, level, and plumb as per drawings, specifications, and instructions of the Engineer — without curing or pointing.";
  const dryScopeNe = dryKind === "soling"
    ? "तयार, समतल र कम्प्याक्ट गरिएको बेडमा हातले प्याक गरिएको सुक्खा ढुङ्गा सोलिङ उपलब्ध गराई राख्ने, सबै खाली ठाउँ साना ढुङ्गा चिप्स/स्पल्सले कडा गरी भरी साँचो लाइन, तह र क्याम्बरमा ठोक्काउने — सिमेन्ट मोर्टार, क्युरिङ वा पोइन्टिङ बिना।"
    : "मोर्टार बिना हातले प्याक गरिएको सुक्खा अनियमित ढुङ्गा गाह्रो उपलब्ध गराई राख्ने, नियमित अन्तरमा बन्धन ढुङ्गा/थ्रु ढुङ्गा राख्ने र सबै खाली ठाउँ ढुङ्गा चिप्स/स्पल्सले कडा गरी भर्ने — क्युरिङ वा पोइन्टिङ बिना।";
  const mudScopeEn = "Providing and laying random rubble stone masonry in mud mortar using approved hard, sound, durable stones free from cracks and weathering, laid in courses to line, level and plumb with proper through/bond stones, joints fully filled with mud mortar and wedged with stone chips, finished true to line, level and plumb as per drawings, specifications, and instructions of the Engineer — without cement mortar, curing or pointing.";
  const mudScopeNe = "माटो मोर्टारमा अनियमित ढुङ्गा गाह्रो उपलब्ध गराई राख्ने, चिरा र मौसमले बिग्रेको नभएको कडा, स्वस्थ, टिकाउ स्वीकृत ढुङ्गा प्रयोग गरी, उचित थ्रु/बन्धन ढुङ्गासहित लाइन, तह र ठाडोपनमा तहबद्ध रूपमा राख्ने, जोर्नी माटो मोर्टारले पूर्ण रूपमा भरी ढुङ्गा चिप्सले कडा गरी मिलाउने, साँचो लाइन, तह र ठाडोपनमा फिनिस गर्ने, ड्रइङ, स्पेसिफिकेसन र इन्जिनियरको निर्देशन अनुसार — सिमेन्ट मोर्टार, क्युरिङ वा पोइन्टिङ बिना।";
  const scopeSentence = isDry
    ? isUC
      ? dryScopeNe
      : dryScopeEn
    : isMud
      ? isUC
        ? mudScopeNe
        : mudScopeEn
      : scopeSentenceOf(category, isUC, hay, hasCement);
  /* Scope stands alone as a clean action phrase — the block title already
     carries the item name, so no "<ItemName> — <ItemName>…" duplication.
     A resolved Master Specification description wins over the generated
     scope sentence (manual report edits still override via itemOverrides). */
  const scope = (filledMaster?.description.trim() || scopeSentence.trim());

  /* --- 3. Materials & Quality Standards (from Rate Analysis) --- */
  const mats = (Array.isArray(inp.materials) ? inp.materials : []).filter((m) => m && (m.label || m.key));
  /* Dry/mud stone work: the generic masonry QC lines (mortar mix, raking
     joints before pointing) must never appear — substitute dry-stone QC. */
  const dryQcEn = [
    "Stone: hard, sound, durable, free from cracks and weathering; specific gravity ≥ 2.50, water absorption ≤ 5% (IS 1124)",
    "Hand-packed closely on a prepared, leveled and compacted bed; all interstices/voids wedged tightly with smaller stone chips/spalls",
    "Finished true to line, level and camber (soling) / plumb (masonry) within ± 10 mm; no cement mortar, curing or pointing",
  ];
  const dryQcNe = [
    "ढुङ्गा: कडा, स्वस्थ, टिकाउ, चिरा र मौसमले बिग्रेको नभएको; विशिष्ट गुरुत्व ≥ २.५०, पानी सोस्ने क्षमता ≤ ५% (IS 1124)",
    "तयार, समतल र कम्प्याक्ट गरिएको बेडमा नजिक-नजिक हातले प्याक गरिएको; सबै खाली ठाउँ साना ढुङ्गा चिप्स/स्पल्सले कडा गरी भरिएको",
    "साँचो लाइन, तह र क्याम्बर (सोलिङ) / ठाडोपन (गाह्रो) मा ± १० मिमी भित्र मिलेको; सिमेन्ट मोर्टार, क्युरिङ वा पोइन्टिङ छैन",
  ];
  const mudQcEn = [
    "Stone: hard, sound, durable, free from cracks and weathering; specific gravity ≥ 2.50, water absorption ≤ 5% (IS 1124)",
    "Mud mortar: clay/silt free from organic matter, mixed to a workable consistency; joints fully filled and wedged with stone chips",
    "Wall thickness tolerance ± 10 mm; plumb within 1:200 height; no cement mortar, curing or pointing",
  ];
  const mudQcNe = [
    "ढुङ्गा: कडा, स्वस्थ, टिकाउ, चिरा र मौसमले बिग्रेको नभएको; विशिष्ट गुरुत्व ≥ २.५०, पानी सोस्ने क्षमता ≤ ५% (IS 1124)",
    "माटो मोर्टार: जैविक पदार्थ नभएको माटो/सिल्ट, काम गर्न मिल्ने घनत्वमा मिसाइएको; जोर्नी पूर्ण रूपमा भरी ढुङ्गा चिप्सले कडा गरिएको",
    "पर्खालको बाक्लोपन सहनशीलता ± १० मिमी; ठाडोपन उचाइको १:२०० भित्र; सिमेन्ट मोर्टार, क्युरिङ वा पोइन्टिङ छैन",
  ];
  const qcLines = isDry
    ? isUC
      ? dryQcNe
      : dryQcEn
    : isMud
      ? isUC
        ? mudQcNe
        : mudQcEn
      : isUC
        ? spec.qcNe
        : spec.qcEn;
  const materials = filledMaster?.quality_standards.trim()
    ? filledMaster.quality_standards.trim()
    : (() => {
    const head = isUC
      ? "सामग्री लागू हुने NS/IS मापदण्ड अनुसार र स्वीकृत स्रोतबाट हुनुपर्छ। स्वीकृत दर विश्लेषण अनुसार यस आइटमका मुख्य सामग्रीहरू:"
      : "Materials shall conform to the applicable NS/IS standards and shall be procured from approved sources. The principal materials for this item, as per the approved Rate Analysis, are:";
    const list = mats.length
      ? mats
          .map((m) => {
            const qtyTxt = Number.isFinite(Number(m.qty)) && Number(m.qty) > 0 ? ` — ${Number(m.qty)} ${m.unit ?? ""}`.trim() : "";
            return `• ${m.label || m.key}${qtyTxt}`;
          })
          .join("\n")
      : isUC
        ? "• यस आइटममा मुख्य सामग्री छैन — दर विश्लेषण अनुसार श्रम/उपकरण मात्र।"
        : "• No principal materials — labour/equipment only as per the Rate Analysis.";
    const qc = qcLines.length
      ? `\n${isUC ? "गुणस्तर मापदण्ड:" : "Quality standards:"} ${qcLines.join(" ")}`
      : "";
    return `${head}\n${list}${qc}`;
  })();

  /* --- 4. Construction Methodology & Workmanship (equipment detection) --- */
  const methodology = (() => {
    const parts: string[] = [];
    if (!isUC) {
      if (hasRes(inp.equipment, /mixer/i) && !isDry && !isMud) parts.push("Concrete/mortar shall be mixed in a mechanical mixer and shall not be mixed on the ground.");
      if (hasRes(inp.equipment, /vibrator/i)) parts.push("Concrete shall be compacted with a needle vibrator, worked systematically without segregation or honeycombing.");
      if (hasRes(inp.equipment, /excavator.*breaker|breaker/i)) parts.push("Rock shall be broken by hydraulic breaker mounted on excavator; blasting is prohibited unless expressly permitted.");
      else if (hasRes(inp.equipment, /excavator/i)) parts.push("Excavation shall be carried out by hydraulic excavator to the required line, level and slope.");
      if (hasRes(inp.equipment, /roller/i)) parts.push("Layers shall be spread, watered to optimum moisture content and compacted with a vibratory roller in layers not exceeding 200 mm.");
      if (hasRes(inp.equipment, /grader/i)) parts.push("Spreading and levelling shall be done by motor grader to the required cross-fall and tolerance.");
      if (hasRes(inp.equipment, /tipper|tractor|loader/i)) parts.push("Excavated/surplus material shall be loaded and hauled by tipper/tractor to the approved disposal area.");
      if (hasRes(inp.equipment, /crusher/i)) parts.push("Aggregate shall be crusher-run graded material conforming to the specified grading; no hand-broken aggregate shall be used unless specified.");
      if (hasRes(inp.equipment, /heating plate|screw jack/i)) parts.push("HDPE pipes shall be jointed by butt-fusion using a heating plate and screw jack, tested for leakage before backfilling.");
      if (/chiseling|chisel/i.test(hay) && !hasRes(inp.equipment, /breaker/i)) parts.push("Hard rock shall be loosened by manual chiseling; blasting is prohibited unless expressly permitted by the Engineer.");
      if (/blasting/i.test(hay) && !/prohibit/i.test(hay)) parts.push("Rock excavation by blasting shall be carried out only with the Engineer's written permission, with proper safety precautions and fly-rock control.");
      if (category === "bituminous") parts.push("Bitumen shall be heated and sprayed at the specified temperature, aggregate spread and rolled to required thickness and camber, and the surface protected until opening to traffic.");
      if (category === "pipes") parts.push("Pipes shall be laid on compacted bedding to required line and gradient, jointed watertight as specified, and tested before backfilling in 200 mm layers.");
      if (category === "canal-works") parts.push("Lining/gates shall be executed to the design section and gradient; expansion joints shall be sealed as specified and cementitious work cured for at least 7 days.");
      if (category === "steel-works") parts.push("Steel shall be fabricated true to approved drawings, surface-prepared, primed and finish-painted/galvanized as specified, and erected true to line, level and plumb.");
      if (category === "site-clearance") parts.push("Reusable materials shall be carefully salvaged, stacked at approved locations and handed over as directed; debris shall be disposed of only at approved areas without blocking drains or watercourses.");
      if (category === "bio-engineering") parts.push("Planting shall be executed in the monsoon season; watering and aftercare shall continue during the establishment period and failures shall be replaced.");
      if (category === "maintenance") parts.push("Work shall be executed under traffic diversion with proper safety signs; patches shall be compacted flush with the surrounding pavement.");
      if (isDry) {
        parts.push(dryKind === "soling"
          ? "Dry stone soling shall be hand-packed on a prepared, leveled and compacted bed: stones laid closely together, all interstices wedged tightly with smaller stone chips/spalls, rammed and finished to true line, level and camber. No cement mortar shall be used, and no curing or pointing is required."
          : "Dry rubble masonry shall be hand-packed without mortar: stones laid in courses (coursed or uncoursed as specified) to line, level and plumb, bond stones/through stones provided at regular intervals, and all voids tightly filled with stone chips/spalls. No cement mortar shall be used, and no curing or pointing is required.");
      } else if (isMud) {
        parts.push("Mud-mortar masonry shall be laid in courses to line, level and plumb with proper through/bond stones; joints shall be fully filled with mud mortar and wedged with stone chips. No cement mortar shall be used, and no curing or pointing is required.");
      } else if (category === "concrete" || category === "masonry" || category === "plaster-paint" || category === "flooring") {
        parts.push("Curing shall be carried out for at least 7 days (OPC) / 10 days (PPC) for concrete, and at least 7 days for masonry/plaster, and the work shall be protected from damage, rain and premature loading until handover.");
      }
      if (!isDry && !isMud && category === "masonry" && hasCement) {
        const pointingMix = detectRatioOf(hay);
        parts.push(`Mortar shall be prepared in the specified cement-sand mix, joints shall be packed full, and pointing, where specified, shall be done in ${pointingMix ? `${pointingMix} ` : "specified "}mortar after raking joints 12 mm deep.`);
      }
      if (category === "earthwork") parts.push("Excavated faces shall be trimmed true to line and level; unsuitable material shall be replaced with approved borrow material compacted to not less than 95% of Standard Proctor density.");
      if (category === "gabion-drainage") parts.push("Gabion boxes shall be filled with sound durable stone, laced and tied on all edges, and compacted in layers to the required line, level and slope.");
      if (category === "rebar") parts.push("Bars shall be cut and bent as per the bar bending schedule, tied with 18 SWG binding wire, and placed on chairs/spacers to the specified cover; bars shall be free from loose rust, oil and mud.");
      if (category === "formwork") parts.push("Formwork shall be tight, leak-proof, oiled before concreting, cambered 1/300 of span for slabs/beams where required, and struck only after attaining the specified strength.");
      if (anyRes(inp, /rebar|reinforcement/i) && category === "concrete") parts.push("Reinforcement, where shown in the drawing, shall be fixed as per the bar bending schedule before concreting and checked by the Engineer.");
      parts.push("Work shall be executed strictly as per approved drawing and to the satisfaction of the Engineer, who may order removal and replacement of defective work at no extra cost.");
    } else {
      if (hasRes(inp.equipment, /mixer/i) && !isDry && !isMud) parts.push("कंक्रिट/मोर्टार मेसिन मिक्सरमा मिसाइनेछ र जमिनमा मिसाइने छैन।");
      if (hasRes(inp.equipment, /vibrator/i)) parts.push("कंक्रिट निडल भाइब्रेटरले व्यवस्थित रूपमा कम्प्याक्ट गरिनेछ, छुट्टिने वा खाली ठाउँ नबनाई।");
      if (hasRes(inp.equipment, /excavator.*breaker|breaker/i)) parts.push("चट्टान एक्साभेटरमा जडान गरिएको हाइड्रोलिक ब्रेकरले फुटाइनेछ; स्पष्ट अनुमति नभएसम्म ब्लास्टिङ निषेध छ।");
      else if (hasRes(inp.equipment, /excavator/i)) parts.push("खन्ने काम हाइड्रोलिक एक्साभेटरद्वारा आवश्यक लाइन, तह र ढलानसम्म गरिनेछ।");
      if (hasRes(inp.equipment, /roller/i)) parts.push("तहहरू २०० मिमी भन्दा नबढ्ने गरी फैलाइने, इष्टतम चिस्यानसम्म पानी हालिने र भाइब्रेटरी रोलरले कम्प्याक्ट गरिनेछ।");
      if (hasRes(inp.equipment, /grader/i)) parts.push("फैलाउने र मिलाउने काम मोटर ग्रेडरद्वारा आवश्यक क्रस-फल र सहनशीलतामा गरिनेछ।");
      if (hasRes(inp.equipment, /tipper|tractor|loader/i)) parts.push("खनेको/बढी माटो टिपर/ट्र्याक्टरले लोड गरी स्वीकृत फाल्ने क्षेत्रमा लगिनेछ।");
      if (hasRes(inp.equipment, /crusher/i)) parts.push("गिट्टी क्रसर-रन ग्रेड गरिएको सामग्री निर्दिष्ट ग्रेडिङ अनुसार हुनुपर्छ; निर्दिष्ट नभएसम्म हातले फुटाइएको गिट्टी प्रयोग गरिने छैन।");
      if (hasRes(inp.equipment, /heating plate|screw jack/i)) parts.push("HDPE पाइप हिटिङ प्लेट र स्क्रू ज्याक प्रयोग गरी बट-फ्युजनले जोडिनेछ, भर्नुअघि चुहावट परीक्षण गरिनेछ।");
      if (/chiseling|chisel/i.test(hay) && !hasRes(inp.equipment, /breaker/i)) parts.push("कडा चट्टान हातले छिनोले खुकुलो पारिनेछ; इन्जिनियरले स्पष्ट अनुमति नदिएसम्म ब्लास्टिङ निषेध छ।");
      if (/blasting/i.test(hay) && !/prohibit/i.test(hay)) parts.push("ब्लास्टिङद्वारा चट्टान खन्ने काम इन्जिनियरको लिखित अनुमति, उचित सुरक्षा सावधानी र उड्ने ढुङ्गा नियन्त्रणसहित मात्र गरिनेछ।");
      if (category === "bituminous") parts.push("बिटुमेन निर्दिष्ट तापक्रममा तताई छर्किनेछ, गिट्टी आवश्यक बाक्लोपन र क्याम्बरमा फैलाई रोल गरिनेछ, र ट्राफिक खोल्नुअघि सतह संरक्षण गरिनेछ।");
      if (category === "pipes") parts.push("पाइप कम्प्याक्ट गरिएको बेडिङमा आवश्यक लाइन र ग्रेडियन्टमा राखिनेछ, निर्दिष्ट अनुसार पानी नचुहिने गरी जोडिनेछ, र २०० मिमी तहमा भर्नुअघि परीक्षण गरिनेछ।");
      if (category === "canal-works") parts.push("लाइनिङ/गेट डिजाइन सेक्सन र ग्रेडियन्ट अनुसार कार्यान्वयन गरिनेछ; विस्तार जोर्नी निर्दिष्ट अनुसार सिल गरिनेछ र सिमेन्टयुक्त काम कम्तीमा ७ दिन क्युरिङ गरिनेछ।");
      if (category === "steel-works") parts.push("स्टील स्वीकृत ड्रइङ अनुसार मिलाएर निर्माण गरिनेछ, सतह तयार गरी प्राइमर र निर्दिष्ट अनुसार फिनिस पेन्टिङ/ग्याल्भेनाइजिङ गरिनेछ, र लाइन, तह र ठाडोपनमा खडा गरिनेछ।");
      if (category === "site-clearance") parts.push("पुनः प्रयोगयोग्य सामग्री सावधानीपूर्वक जोगाई स्वीकृत ठाउँमा थुपारी निर्देशन अनुसार हस्तान्तरण गरिनेछ; फोहोर नाली वा खोलानाल अवरुद्ध नगरी स्वीकृत क्षेत्रमा मात्र फालिनेछ।");
      if (category === "bio-engineering") parts.push("रोपण मनसुन मौसममा गरिनेछ; स्थापना अवधिमा पानी हाल्ने र हेरचाह गरिनेछ र असफल बिरुवा पुनः रोपिनेछ।");
      if (category === "maintenance") parts.push("काम उचित सुरक्षा चिन्हसहित ट्राफिक डाइभर्सनमा गरिनेछ; प्याच वरपरको पेभमेन्टसँग मिल्ने गरी कम्प्याक्ट गरिनेछ।");
      if (isDry) {
        parts.push(dryKind === "soling"
          ? "सुक्खा ढुङ्गा सोलिङ तयार, समतल र कम्प्याक्ट गरिएको बेडमा हातले प्याक गरिनेछ: ढुङ्गा नजिक-नजिक राखी, सबै खाली ठाउँ साना ढुङ्गा चिप्स/स्पल्सले कडा गरी भरी, ठोक्काएर साँचो लाइन, तह र क्याम्बरमा मिलाइनेछ। सिमेन्ट मोर्टार प्रयोग गरिने छैन, र क्युरिङ वा पोइन्टिङ आवश्यक छैन।"
          : "सुक्खा ढुङ्गा गाह्रो मोर्टार बिना हातले प्याक गरिनेछ: ढुङ्गा निर्दिष्ट अनुसार तहमा (तहबद्ध वा अतहबद्ध) लाइन, तह र ठाडोपनमा राखी, नियमित अन्तरमा बन्धन ढुङ्गा/थ्रु ढुङ्गा राख्ने र सबै खाली ठाउँ ढुङ्गा चिप्स/स्पल्सले कडा गरी भरिनेछ। सिमेन्ट मोर्टार प्रयोग गरिने छैन, र क्युरिङ वा पोइन्टिङ आवश्यक छैन।");
      } else if (isMud) {
        parts.push("माटो मोर्टार गाह्रो उचित थ्रु/बन्धन ढुङ्गासहित लाइन, तह र ठाडोपनमा तहबद्ध रूपमा राखिनेछ; जोर्नी माटो मोर्टारले पूर्ण रूपमा भरी ढुङ्गा चिप्सले कडा गरिनेछ। सिमेन्ट मोर्टार प्रयोग गरिने छैन, र क्युरिङ वा पोइन्टिङ आवश्यक छैन।");
      } else if (category === "concrete" || category === "masonry" || category === "plaster-paint" || category === "flooring") {
        parts.push("कंक्रिटको लागि कम्तीमा ७ दिन (OPC) / १० दिन (PPC) र गाह्रो/प्लास्टरको लागि कम्तीमा ७ दिन क्युरिङ गरिनेछ, र हस्तान्तरण नभएसम्म क्षति, वर्षा र समयअघि लोडबाट जोगाइनेछ।");
      }
      if (!isDry && !isMud && category === "masonry" && hasCement) {
        const pointingMix = detectRatioOf(hay);
        parts.push(`मोर्टार निर्दिष्ट सिमेन्ट-बालुवा मिक्समा तयार गरिनेछ, जोर्नी पूर्ण रूपमा भरिनेछ, र निर्दिष्ट भएमा १२ मिमी गहिरो जोर्नी खोस्रिएपछि ${pointingMix ? `${pointingMix} ` : "निर्दिष्ट "}मोर्टारमा पोइन्टिङ गरिनेछ।`);
      }
      if (category === "earthwork") parts.push("खनेको सतह लाइन र तहमा मिलाइनेछ; अनुपयुक्त सामग्री स्वीकृत उधारो सामग्रीले प्रतिस्थापन गरी मानक प्रोक्टर घनत्वको कम्तीमा ९५% सम्म कम्प्याक्ट गरिनेछ।");
      if (category === "gabion-drainage") parts.push("ग्याबियन बक्स स्वस्थ टिकाउ ढुङ्गाले भरिनेछ, सबै किनारमा बाँधिनेछ, र आवश्यक लाइन, तह र ढलानमा तह-तहमा कम्प्याक्ट गरिनेछ।");
      if (category === "rebar") parts.push("डण्डी बार बेन्डिङ तालिका अनुसार काटी बङ्ग्याइनेछ, १८ SWG बाइन्डिङ तारले बाँधिनेछ, र निर्दिष्ट कभरमा चेयर/स्पेसरमा राखिनेछ; डण्डीमा खुकुलो खिया, तेल र माटो हुनु हुँदैन।");
      if (category === "formwork") parts.push("फर्मवर्क टाइट, चुहावट नहुने र कंक्रिट गर्नुअघि तेल लगाइएको हुनुपर्छ, स्ल्याब/बिमको लागि आवश्यक परेमा स्प्यानको १/३०० क्याम्बर दिइनेछ, र निर्दिष्ट शक्ति पुगेपछि मात्र खोलिनेछ।");
      if (anyRes(inp, /rebar|reinforcement/i) && category === "concrete") parts.push("ड्रइङमा देखाइएको रिबार कंक्रिट गर्नुअघि बार बेन्डिङ तालिका अनुसार फिक्स गरी इन्जिनियरबाट जाँच गराइनेछ।");
      parts.push("काम स्वीकृत ड्रइङ अनुसार र इन्जिनियरको सन्तुष्टि हुने गरी गरिनेछ; दोषपूर्ण काम अतिरिक्त लागतबिना हटाएर पुनः गराउन इन्जिनियरले आदेश दिन सक्नुहुन्छ।");
    }
    return parts.join(" ");
  })();

  /* --- 5. Measurement & Payment --- */
  const measurement = (() => {
    const unitTxt = unit || (isUC ? "निर्दिष्ट एकाइ" : "specified unit");
    /* Dry/mud stone work: the generic masonry measurement rule mentions
       pointing — substitute a dry-stone rule with no pointing. */
    const dryMeasureEn = "Measured in Cum (or Sqm as specified) net in place. No deduction for stone chips/spalls used to wedge interstices; no separate measurement for mortar, curing or pointing, which are not applicable to dry stone work.";
    const dryMeasureNe = "Cum (वा निर्दिष्ट अनुसार Sqm) मा खुद ठाउँमा नापिन्छ। खाली ठाउँ भर्न प्रयोग गरिएको ढुङ्गा चिप्स/स्पल्समा कटौती हुँदैन; मोर्टार, क्युरिङ वा पोइन्टिङको लागि छुट्टै नापिँदैन, जुन सुक्खा ढुङ्गा काममा लागू हुँदैन।";
    const mudMeasureEn = "Measured in Cum net in place; deduct openings > 0.1 sqm (no deduction for openings < 0.1 sqm or for lintel bearings). Mud mortar is included in the rate; no separate measurement for cement mortar, curing or pointing, which are not applicable to mud-mortar masonry.";
    const mudMeasureNe = "Cum मा खुद ठाउँमा नापिन्छ; ०.१ वर्ग मिटरभन्दा ठूला खुला भागहरू कटौती गरिन्छ (०.१ वर्ग मिटरभन्दा साना खुला भाग र लिन्टेल बियरिङमा कटौती हुँदैन)। माटो मोर्टार दरमा समावेश छ; सिमेन्ट मोर्टार, क्युरिङ वा पोइन्टिङको लागि छुट्टै नापिँदैन, जुन माटो मोर्टार गाह्रोमा लागू हुँदैन।";
    const measureRule = isDry
      ? isUC
        ? dryMeasureNe
        : dryMeasureEn
      : isMud
        ? isUC
          ? mudMeasureNe
          : mudMeasureEn
        : isUC
          ? spec.measureNe
          : spec.measureEn;
    /* Dry/mud stone work: no cement mortar/curing/pointing in the rate. */
    const inclusion = isDry
      ? isUC
        ? "दरमा सामग्री, श्रम, उपकरण, कार्यान्वयन र निर्दिष्ट अनुसार बढी सामग्री फाल्ने लागत समावेश छ। सुक्खा काम भएकोले मोर्टार, क्युरिङ र पोइन्टिङ समावेश छैन।"
        : "The rate includes cost of materials, labour, equipment, execution and disposal of surplus material as specified. Being dry work, no mortar, curing or pointing is included."
      : isMud
        ? isUC
          ? "दरमा सामग्री, श्रम, उपकरण, कार्यान्वयन र निर्दिष्ट अनुसार बढी सामग्री फाल्ने लागत समावेश छ। माटो मोर्टार काम भएकोले सिमेन्ट मोर्टार, क्युरिङ र पोइन्टिङ समावेश छैन।"
          : "The rate includes cost of materials, labour, equipment, execution and disposal of surplus material as specified. Being mud-mortar work, no cement mortar, curing or pointing is included."
        : isUC
          ? "दरमा सामग्री, श्रम, उपकरण, कार्यान्वयन, क्युरिङ/संरक्षण र निर्दिष्ट अनुसार बढी सामग्री फाल्ने लागत समावेश छ।"
          : "The rate includes cost of materials, labour, equipment, execution, curing/protection and disposal of surplus material as specified.";
    const exclusion = isDry
      ? isUC
        ? "बाहेक: मोर्टार, क्युरिङ र पोइन्टिङ — सुक्खा ढुङ्गा काममा लागू हुँदैन।"
        : "Excludes: mortar, curing and pointing — not applicable to dry stone work."
      : isMud
        ? isUC
          ? "बाहेक: सिमेन्ट मोर्टार, क्युरिङ र पोइन्टिङ — माटो मोर्टार गाह्रोमा लागू हुँदैन।"
          : "Excludes: cement mortar, curing and pointing — not applicable to mud-mortar masonry."
        : (isUC ? EXCLUSION_NE[category] : EXCLUSION_EN[category]) ?? "";
    const payment = isUC
      ? `भुक्तानी BOQ दरमा ${unitTxt} मा नापिएको परिमाणको आधारमा गरिनेछ।`
      : `Payment shall be made at the BOQ rate for the quantity measured in ${unitTxt}.`;
    const head = isUC ? `${unitTxt} मा नापिनेछ।` : `Measured in ${unitTxt}.`;
    /* A resolved Master Specification measurement rule replaces the
       generated rule (inclusion/exclusion/payment boilerplate kept). */
    const effectiveRule = filledMaster?.measurement_rule.trim() || measureRule;
    return [head, effectiveRule, inclusion, exclusion, payment].filter(Boolean).join(" ");
  })();

  return {
    key: "",
    index,
    title: base,
    unit,
    normCode,
    authority,
    category,
    fields: { reference, scope, materials, methodology, measurement },
  };
};

/* ------------------------------------------------------------------ */
/* Public builder                                                      */
/* ------------------------------------------------------------------ */

/**
 * Build the full Technical Specification document from consolidated
 * AoC/BoQ items + their Rate Analysis inputs. Item keys are assigned by
 * the caller via smartSpecItemKey so overrides stay aligned with the
 * AoC/BoQ description persistence.
 */
export const buildTechnicalSpecification = (
  items: TechSpecItemLike[],
  inputs: Record<string, SmartSpecInput>,
  mode: ExecutionMode,
  keyOf: (item: TechSpecItemLike) => string,
  masterSpecs?: MasterSpecification[],
): TechSpecDocument => {
  const safeItems = Array.isArray(items) ? items.filter((it) => !!it && typeof it === "object") : [];
  const safeInputs = inputs && typeof inputs === "object" ? inputs : {};
  const blocks: TechSpecItemBlock[] = [];
  const authorities = new Set<string>();
  const categories = new Set<SpecCategoryId>();
  safeItems.forEach((item, i) => {
    const input = inputForItem(item, safeInputs);
    const block = buildItemBlock(item, input, i + 1, mode, masterSpecs);
    block.key = keyOf(item);
    blocks.push(block);
    if (block.authority) authorities.add(block.authority);
    categories.add(block.category);
  });
  const authArr = Array.from(authorities);
  const catArr = Array.from(categories);
  return {
    general: buildGeneralClauses(mode, authArr, catArr),
    items: blocks,
    authorities: authArr,
    categories: catArr,
  };
};
