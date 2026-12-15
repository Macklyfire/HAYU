/**
 * Master Specification lookup + template filling engine.
 *
 * `findMasterSpec` resolves the Master Specification for a BOQ/AoC item:
 *   Priority 1 — exact spec_id (linked_spec_id / spec_id), case-insensitive
 *   Priority 2 — mapped_norm_codes (exact, then case-insensitive trimmed)
 *   Priority 3 — category/keyword matching against the nine seeded clauses
 * Returns null when nothing valid matches — never invents a specification.
 *
 * `fillSpecTemplate` fills the `{placeholder}` tokens of a master spec
 * (mix ratio, grade, aggregate size, mixing/compaction method, soil class,
 * execution method, pipe type, finish type) from the item name, norm title
 * and Rate Analysis resources/equipment, picks the language by execution
 * mode, and strips any unresolved braces so print never shows raw tokens.
 * Dry stone soling (DOR-3111) never gains mortar/curing/pointing language —
 * only its own placeholders are replaced.
 */

import type { MasterSpecification } from '@/pms/types/masterSpecification';
import type { ExecutionMode } from '@/pms/lib/estimate';
import { SPEC_ID, type SpecId } from '@/pms/lib/constants';

export type SpecLookupContext = {
  normCode?: string;
  linkedSpecId?: string;
  category?: string;
  itemName?: string;
  /** Item unit (e.g. "Sqm") — drives the Sqm flooring measurement rule. */
  unit?: string;
};

export type FillSpecContext = {
  executionMode: ExecutionMode;
  itemName?: string;
  category?: string;
  normTitle?: string;
  /** Item unit (e.g. "Sqm") — drives the Sqm flooring measurement rule. */
  unit?: string;
  resources?: unknown[];
  equipment?: unknown[];
  /** Explicit template values (win over detection from item/resources). */
  mix_ratio?: string;
  grade?: string;
  aggregate_size?: string;
  mixing_method?: string;
  compaction_method?: string;
  soil_class?: string;
  execution_method?: string;
  pipe_type?: string;
  finish_type?: string;
};

export type FilledSpec = {
  description: string;
  measurement_rule: string;
  quality_standards: string;
  clause_ref: string;
};

const normKey = (s: unknown): string =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

const resourceText = (list: unknown[] | undefined): string =>
  (Array.isArray(list) ? list : [])
    .map((r) => {
      if (!r || typeof r !== 'object') return String(r ?? '');
      const o = r as Record<string, unknown>;
      return `${o.key ?? ''} ${o.label ?? o.nameEn ?? o.name_en ?? o.name ?? ''} ${o.resourceCode ?? ''}`;
    })
    .join(' ')
    .toLowerCase();

/* ------------------------------------------------------------------ */
/* Priority 3 — keyword → seeded spec_id mapping (ordered, specific   */
/* first so dry soling wins over generic stone, reinforcement wins    */
/* over formwork, RCC falls through to concrete).                     */
/* ------------------------------------------------------------------ */

type KeywordRule = { specId: SpecId; test: (hay: string) => boolean };

/* ------------------------------------------------------------------ */
/* Strict authority/name precedence (runs BEFORE every keyword rule).  */
/* Item name & authority take strict precedence over raw number        */
/* substrings: "DUDBC 13.01" (MS Grill) and "DUDBC 8.06" (Tile) must    */
/* NEVER fall through to DOR-1300 (Bituminous) via a loose "13"/"dbc"   */
/* substring match.                                                    */
/* ------------------------------------------------------------------ */

const isGrillSteelItem = (hay: string): boolean =>
  /grill|truss|\bgates?\b|structural steel|dudbc\s*13\.01/.test(hay);

const isTileFlooringItem = (hay: string): boolean =>
  /tile|porcelain|granite|marble|flooring|dudbc\s*8\.06/.test(hay);

/** DOR-1300 (Bituminous) matches ONLY on explicit bituminous terms or an
 *  exact "DOR 13." prefix — never on a bare "13"/"dbc" substring. */
const isBituminousItem = (hay: string): boolean =>
  /bituminous|prime coat|tack coat|premix|asphalt|surface dressing|otta seal|pot-hole|pot hole|\bdor\s*13\./.test(
    hay
  );

/** Sqm thickness-based concrete/screed flooring (e.g. DUDBC 8.01
 *  "38mm Thick PCC Flooring") — measured in Sqm, never Cum. */
const isSqmFlooringItem = (hay: string, unit?: string): boolean => {
  const u = String(unit ?? '').trim().toLowerCase();
  const isSqm = u === 'sqm' || u === 'sq.m' || u === 'sq.m.' || u === 'm2';
  if (!isSqm) return false;
  return (
    /flooring|tile|porcelain|granite|marble|screed|neat cement|ips\b/.test(hay) ||
    /\bpcc\b/.test(hay) ||
    /dudbc\s*8\./.test(hay)
  );
};

const KEYWORD_RULES: KeywordRule[] = [
  // Dry Stone Soling MUST be tested before any generic stone term.
  {
    specId: SPEC_ID.DOR_3111,
    test: (h) =>
      /dry stone soling|dry soling|hand[- ]?pack(ed)? (dry )?stone soling|stone soling|boulder packing|hand pack cobble|cobble stone paving|सुक्खा ढुङ्गा सोलिङ|सोलिङ/.test(h)
  },
  // Dry rubble masonry (no mortar) — tested before generic stone masonry.
  {
    specId: SPEC_ID.DOR_2600,
    test: (h) => /dry rubble|dry stone masonry|dry masonry|सुक्खा ढुङ्गा गाह्रो/.test(h)
  },
  // Reinforcement before formwork/concrete so rebar never matches shuttering.
  {
    specId: SPEC_ID.DOR_2014,
    test: (h) =>
      /reinforcement|rebar|hysd|tmt|fe\s?500|bar bending|binding wire|रिबार|डण्डी/.test(h)
  },
  {
    specId: SPEC_ID.DOR_2400,
    test: (h) => /gabion|ग्याबियन/.test(h)
  },
  {
    specId: SPEC_ID.DOR_1800,
    test: (h) => /formwork|shuttering|centering|centring|फर्मा|शटरिङ/.test(h)
  },
  // Brick masonry before generic stone masonry (both contain "masonry").
  {
    specId: SPEC_ID.DUDBC_BRICK,
    test: (h) => /brick masonry|brick work|brick wall|इँटा गाह्रो|इँटाको/.test(h)
  },
  // Stone/rubble masonry (mortar) — explicitly NOT dry soling (handled above).
  {
    specId: SPEC_ID.DOR_2600,
    test: (h) =>
      /stone masonry|rubble masonry|\brrm\b|coursed rubble|random rubble|ढुङ्गा गाह्रो|गाह्रो/.test(h)
  },
  // Plum/cyclopean concrete before generic concrete (contains "concrete").
  {
    specId: SPEC_ID.DOR_3113_PLUM,
    test: (h) => /plum concrete|cyclopean|प्लम कंक्रिट/.test(h)
  },
  // Canal lining before generic concrete (lining concrete contains "concrete").
  {
    specId: SPEC_ID.DWRI_1900_LINING,
    test: (h) => /canal lining|lining|नहर लाइनिङ/.test(h)
  },
  // Concrete / PCC / RCC (RCC reaches here only when no reinforcement term).
  {
    specId: SPEC_ID.DOR_2000,
    test: (h) => /concrete|\bpcc\b|\brcc\b|कंक्रिट|ढलान/.test(h)
  },
  // Hume pipe culverts before generic pipe (both contain "pipe").
  {
    specId: SPEC_ID.DOR_700_PIPE,
    test: (h) => /hume pipe|np2|np3|np4|ह्युम पाइप/.test(h)
  },
  {
    specId: SPEC_ID.DWRI_2100,
    test: (h) => /\bpipe\b|culvert|hdpe|cpvc|upvc|gi pipe|rcc np|पाइप/.test(h)
  },
  /* --- Expanded library (24 seeded specs). These carry no mapped norm
     codes, so keyword matching is their only resolution path. Ordered
     specific-before-generic; rules for ids absent from the library are
     skipped safely by findMasterSpec. Plaster/paint/brick rules precede
     the generic DUDBC-11 finishes rule so dedicated clauses win. (Plum
     concrete and hume pipe rules live earlier, beside their generic
     counterparts.) --- */
  {
    specId: SPEC_ID.DOR_1200_GSB,
    test: (h) => /\bgsb\b|granular sub[- ]?base|ग्र्यानुलर सब[- ]?बेस/.test(h)
  },
  {
    specId: SPEC_ID.DOR_1200_WBM,
    test: (h) => /\bwbm\b|water bound macadam|वाटर बाउन्ड म्याकाडम/.test(h)
  },
  {
    specId: SPEC_ID.DOR_1300,
    // Explicit bituminous terms (or exact "DOR 13." prefix) ONLY — a bare
    // "dbc"/"13" substring (e.g. DUDBC 13.01, DUDBC 8.06) must never match.
    test: (h) =>
      /bituminous|prime coat|tack coat|premix|asphalt|surface dressing|otta seal|pot-hole|pot hole|\bdor\s*13\.|बिटुमिन/.test(h)
  },
  {
    specId: SPEC_ID.DOR_1000,
    test: (h) => /embankment|subgrade|sub[- ]?grade|बाँध|सबग्रेड/.test(h)
  },
  {
    specId: SPEC_ID.DOR_200,
    test: (h) => /site clearance|clearance|dismantl|demolition|grubbing|सफाइ|भत्काउने/.test(h)
  },
  {
    specId: SPEC_ID.DOR_2800_BIO,
    test: (h) => /bio[- ]?engineering|bioengineering|जैविक/.test(h)
  },
  {
    specId: SPEC_ID.DOR_2900_TRAFFIC,
    test: (h) => /traffic sign|road furniture|sign board|ट्राफिक/.test(h)
  },
  {
    specId: SPEC_ID.DUDBC_PAINT,
    test: (h) => /\bpaint|painting|रङ|पेन्ट/.test(h)
  },
  {
    specId: SPEC_ID.DUDBC_PLASTER,
    test: (h) => /plaster|प्लास्टर/.test(h)
  },
  {
    specId: SPEC_ID.DUDBC_ROOF_WOOD,
    // Timber/wooden roof trusses only — steel trusses/grills/gates are
    // claimed earlier by the strict DWRI-2000-GATES precedence rule.
    test: (h) => /timber roof|wooden roof|काठको छाना/.test(h)
  },
  {
    specId: SPEC_ID.DWRI_2000_GATES,
    test: (h) => /grill|truss|\bgates?\b|structural steel|sluice|ms gate|गेट/.test(h)
  },
  {
    specId: SPEC_ID.DUDBC_11,
    test: (h) =>
      /plaster|flooring|tile|tiles|porcelain|granite|marble|प्लास्टर|फ्लोरिङ|टायल/.test(h)
  },
  {
    specId: SPEC_ID.DOR_900,
    test: (h) => /earthwork|excavat|earth work|embankment fill|borrow|माटोको काम|खन्ने/.test(h)
  }
];

/**
 * Resolve the Master Specification for an item.
 * Priority: 1) exact spec_id, 2) mapped norm codes, 3) keyword/category.
 */
export function findMasterSpec(
  specs: MasterSpecification[],
  context: SpecLookupContext
): MasterSpecification | null {
  const list = Array.isArray(specs) ? specs.filter((s) => s && typeof s === 'object') : [];
  if (!list.length) return null;
  const ctx = context ?? {};

  // Priority 1 — exact specification ID (linked_spec_id or spec_id).
  const wantedIds = [ctx.linkedSpecId, ctx.normCode]
    .map((v) => normKey(v))
    .filter(Boolean);
  // linkedSpecId is the authoritative Priority-1 key; normCode is only
  // treated as a spec id when it literally equals a spec_id.
  const linked = normKey(ctx.linkedSpecId);
  if (linked) {
    const hit = list.find((s) => normKey(s.spec_id) === linked);
    if (hit) return hit;
  }
  for (const w of wantedIds) {
    const hit = list.find((s) => normKey(s.spec_id) === w);
    if (hit) return hit;
  }

  // Priority 2 — mapped norm codes (exact, then case-insensitive trimmed).
  const code = String(ctx.normCode ?? '').trim();
  if (code) {
    const exact = list.find((s) =>
      (Array.isArray(s.mapped_norm_codes) ? s.mapped_norm_codes : []).some(
        (c) => String(c) === code
      )
    );
    if (exact) return exact;
    const ci = normKey(code);
    const ciHit = list.find((s) =>
      (Array.isArray(s.mapped_norm_codes) ? s.mapped_norm_codes : []).some(
        (c) => normKey(c) === ci
      )
    );
    if (ciHit) return ciHit;
  }

  // Priority 3 — category + keyword matching over item name and category.
  // The norm code joins the haystack so authority-prefixed codes
  // ("DUDBC 13.01", "DUDBC 8.06", "DOR 13.x") resolve by their exact
  // authority + number, never by a loose substring.
  const hay = normKey(`${ctx.itemName ?? ''} ${ctx.category ?? ''} ${ctx.normCode ?? ''}`);
  if (!hay) return null;
  /* Strict precedence — item name & authority win over raw number
     substrings, before any generic keyword rule runs:
       grill/truss/gate/structural steel / DUDBC 13.01 → DWRI-2000-GATES
       tile/porcelain/granite/marble/flooring / DUDBC 8.06 → DUDBC-11
       Sqm PCC/screed flooring (DUDBC 8.01) → DUDBC-11
     DOR-1300 (Bituminous) is reachable only via its explicit terms. */
  const strictSpecId: SpecId | null = isGrillSteelItem(hay)
    ? SPEC_ID.DWRI_2000_GATES
    : isTileFlooringItem(hay) || isSqmFlooringItem(hay, ctx.unit)
      ? SPEC_ID.DUDBC_11
      : null;
  if (strictSpecId) {
    const hit = list.find((s) => normKey(s.spec_id) === normKey(strictSpecId));
    if (hit) return hit;
    // Strict spec absent from the library — keep looking at later rules
    // rather than inventing a specification.
  }
  for (const rule of KEYWORD_RULES) {
    if (!rule.test(hay)) continue;
    const hit = list.find((s) => normKey(s.spec_id) === normKey(rule.specId));
    if (hit) return hit;
    // Rule matched a seeded id that is not in the library — keep looking
    // at later rules rather than inventing a specification.
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Template filling                                                    */
/* ------------------------------------------------------------------ */

const detectMixRatio = (hay: string): string => {
  const m = hay.match(/\b(1\s*:\s*\d+(?:\.\d+)?(?:\s*:\s*\d+(?:\.\d+)?)?)\b/);
  return m ? m[1].replace(/\s+/g, '') : '';
};

const detectGrade = (hay: string): string => {
  const m = hay.match(/\bm\s*(10|15|20|25|30|35|40)\b/);
  return m ? `M${m[1]}` : '';
};

const detectAggregateSize = (hay: string): string => {
  if (/40\s*mm/.test(hay)) return '40mm';
  if (/20\s*mm/.test(hay)) return '20mm';
  /* Undetected → empty so the placeholder is stripped rather than
     fabricating a size the item never specified. */
  return '';
};

const detectSoilClass = (hay: string, isUC: boolean): string => {
  if (/hard rock/.test(hay)) return isUC ? 'कडा चट्टान' : 'Hard Rock';
  if (/ordinary rock/.test(hay)) return isUC ? 'साधारण चट्टान' : 'Ordinary Rock';
  if (/soft rock/.test(hay)) return isUC ? 'नरम चट्टान' : 'Soft Rock';
  if (/hard soil/.test(hay)) return isUC ? 'कडा माटो' : 'Hard Soil';
  if (/marshy/.test(hay)) return isUC ? 'दलदले माटो' : 'Marshy Soil';
  if (/gbm/.test(hay)) return isUC ? 'GBM माटो' : 'GBM Soil';
  if (/ordinary soil/.test(hay)) return isUC ? 'साधारण माटो' : 'Ordinary Soil';
  return isUC ? 'निर्दिष्ट माटो वर्ग' : 'specified soil class';
};

const detectPipeType = (hay: string): string => {
  if (/rcc\s*np\s*3|rcc np3/.test(hay)) return 'RCC NP3';
  if (/hdpe/.test(hay)) return 'HDPE';
  if (/cpvc/.test(hay)) return 'CPVC';
  if (/upvc/.test(hay)) return 'uPVC';
  if (/\bgi\b|galvanized|galvanised/.test(hay)) return 'GI';
  return 'HDPE';
};

const detectFinishType = (hay: string, isUC: boolean): string => {
  if (/porcelain/.test(hay)) return isUC ? 'पोर्सिलेन टायल फ्लोरिङ' : 'Porcelain tile flooring';
  if (/ceramic/.test(hay)) return isUC ? 'सेरामिक टायल फ्लोरिङ' : 'Ceramic tile flooring';
  if (/granite/.test(hay)) return isUC ? 'ग्रेनाइट फ्लोरिङ' : 'Granite flooring';
  if (/marble/.test(hay)) return isUC ? 'मार्बल फ्लोरिङ' : 'Marble flooring';
  if (/cement plaster|plaster/.test(hay)) return isUC ? 'सिमेन्ट प्लास्टर' : 'Cement plaster';
  if (/flooring|floor/.test(hay)) return isUC ? 'फ्लोरिङ' : 'Flooring';
  if (/tile/.test(hay)) return isUC ? 'टायल फ्लोरिङ' : 'Tile flooring';
  return isUC ? 'निर्दिष्ट फिनिस' : 'specified finish';
};

/** Remove any unresolved `{placeholder}` tokens safely (never printed raw). */
const stripPlaceholders = (text: string): string =>
  String(text ?? '')
    .replace(/\{[a-zA-Z0-9_]+\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();

/**
 * Fill a master specification template for one item.
 * Language: user_committee → Nepali (fallback English); contract → English.
 */
export function fillSpecTemplate(
  spec: MasterSpecification,
  context: FillSpecContext
): FilledSpec {
  const isUC = context?.executionMode === 'user_committee';
  const hay = normKey(
    `${context?.itemName ?? ''} ${context?.normTitle ?? ''} ${context?.category ?? ''}`
  );
  const resHay = resourceText(context?.resources);
  const eqHay = resourceText(context?.equipment);
  const allHay = `${hay} ${resHay} ${eqHay}`;

  const hasMixer = /mixer|mixture/.test(eqHay) || /mixer/.test(resHay);
  const hasVibrator = /vibrator/.test(eqHay) || /vibrator/.test(resHay);
  const hasExcavator = /excavator|breaker/.test(eqHay) || /excavator|breaker/.test(resHay);

  const mixRatio = detectMixRatio(allHay);
  const grade = detectGrade(allHay);

  const explicit = (v: string | undefined): string => String(v ?? '').trim();
  const values: Record<string, string> = {
    mix_ratio:
      explicit(context?.mix_ratio) ||
      mixRatio ||
      (isUC ? 'निर्दिष्ट मिक्स अनुपात' : 'specified mix ratio'),
    grade:
      explicit(context?.grade) || grade || (isUC ? 'निर्दिष्ट ग्रेड' : 'specified grade'),
    aggregate_size: explicit(context?.aggregate_size) || detectAggregateSize(allHay),
    mixing_method:
      explicit(context?.mixing_method) ||
      (hasMixer
        ? hasVibrator
          ? isUC
            ? 'मेसिनले मिसाएर मेसिनले भाइब्रेट गरी'
            : 'machine mixed and machine vibrated'
          : isUC
            ? 'मेसिनले मिसाएर'
            : 'machine mixed'
        : isUC
          ? 'हातले मिसाएर'
          : 'hand mixed'),
    compaction_method:
      explicit(context?.compaction_method) ||
      (hasVibrator
        ? isUC
          ? 'भाइब्रेटरले कम्प्याक्ट गरी'
          : 'vibrator compacted'
        : isUC
          ? 'हातले ठोकेर कम्प्याक्ट गरी'
          : 'hand rammed'),
    soil_class: explicit(context?.soil_class) || detectSoilClass(allHay, isUC),
    execution_method:
      explicit(context?.execution_method) ||
      (hasExcavator
        ? isUC
          ? 'मेसिनद्वारा'
          : 'mechanical'
        : isUC
          ? 'हातले'
          : 'manual'),
    pipe_type: explicit(context?.pipe_type) || detectPipeType(allHay),
    finish_type: explicit(context?.finish_type) || detectFinishType(allHay, isUC)
  };

  const fill = (template: string): string => {
    let out = String(template ?? '');
    Object.entries(values).forEach(([key, val]) => {
      out = out.split(`{${key}}`).join(val);
    });
    return stripPlaceholders(out);
  };

  /* Language by execution mode with cross-language fallback: a missing
     preferred description uses whichever description exists (never an
     empty body when the other language is populated). */
  const descEn = String(spec.boq_description_en ?? spec.description_en ?? '').trim();
  const descNp = String(spec.boq_description_np ?? spec.description_np ?? '').trim();
  const rawDescription = isUC ? descNp || descEn : descEn || descNp;
  const description = fill(rawDescription);

  /* Sqm thickness-based concrete/screed flooring (DUDBC 8.01 "38mm Thick
     PCC Flooring"): the measurement rule is always the Sqm net-finished-
     area rule whenever the item's unit is Sqm — never a Cum concrete rule. */
  const sqmFlooringRule = isSqmFlooringItem(hay, context?.unit)
    ? isUC
      ? 'Sqm मा खुद तयार फ्लोरिङ क्षेत्रफलमा नापिन्छ'
      : 'Measured in Sqm of net finished flooring area'
    : '';
  return {
    description,
    measurement_rule: sqmFlooringRule || fill(String(spec.measurement_rule ?? '')),
    quality_standards: fill(String(spec.quality_standards ?? '')),
    clause_ref: String(spec.clause_ref ?? '').trim()
  };
}
