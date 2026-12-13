/**
 * Golanjor Rural Municipality — Master Rates Database
 * आर्थिक वर्ष २०८३/८४ (F/Y 2083/84) Official Rate Analysis
 *
 * Canonical source for the core material & labour rates below. The full
 * legacy rate registry (equipment hire, finishing, electrical, sanitary…)
 * still lives in `src/pages/Index.tsx` (`defaultRates`); this module holds
 * the OFFICIAL FY 2083/84 core rates and is applied on top of it, so the
 * values here always win for the keys listed.
 *
 * Units follow the existing resource keys used by every norm coefficient:
 *  - labour        → NRs. per man-day (md)
 *  - cement        → NRs. per tonne (1 tonne = 20 × 50 kg bags)
 *  - aggregates / sand / stone → NRs. per Cum
 *  - steel / wire  → NRs. per kg (rebar is stored per tonne = kg × 1000)
 */

/**
 * Canonical fiscal-year label — the single source of truth for the
 * long-form label stored on project records (`2083/084`, matching the
 * DB default). Short forms (`083/84`) are derived from this, never
 * hardcoded separately.
 */
export const FISCAL_YEAR_LABEL = "2083/084";
export const FY_LABEL = FISCAL_YEAR_LABEL;
export const FY_LABEL_NE = "२०८३/८४";

/** Official overhead percentage applied in the Rate Analysis print view. */
export const OFFICIAL_OVERHEAD_PCT = 15;

/** Labour rates — NRs. per man-day (MD). */
export const LABOUR_RATES = {
  /** दक्ष, सिपालु कामदार — Skilled Labour */
  skilled_md: 1272,
  /** अदक्ष कामदार — Unskilled Labour */
  unskilled_md: 924,
} as const;

/** Cement rates — per kg, with the per-bag (50 kg) equivalent. */
export const CEMENT_RATES = {
  /** नेपाली सिमेन्ट एन.एस. ओपिसि — Nepali OPC: 13.8/kg → 690/bag → 13,800/tonne */
  opc_per_kg: 13.8,
  opc_per_bag: 690,
  opc_per_tonne: 13800,
  /** नेपाली सिमेन्ट एन.एस. पिपिसि — Nepali PPC: 10.54/kg → 527/bag → 10,540/tonne */
  ppc_per_kg: 10.54,
  ppc_per_bag: 527,
  ppc_per_tonne: 10540,
} as const;

/** Sand, stone & aggregate rates — NRs. per Cum. */
export const AGGREGATE_RATES = {
  /** खानी/खोला/नदीको बालुवा धोएको — River/Local Sand Washed */
  sand_cum: 1209,
  /** धोएको बालुवा क्रसरको — Crusher Sand Washed */
  crusher_sand_cum: 2048,
  /** ढुंगा खोला/नदीको — River/Boulder Stone */
  boulder_cum: 1264,
  /** फोरुवा / ब्लक ढुंगा — Quarry/Block Stone */
  quarry_stone_cum: 1539,
  /** Crusher Aggregate 20–40mm */
  broken_agg_40mm: 2968,
  /** Crusher Aggregate 10–20mm */
  broken_agg_20mm: 3078,
  /** Crusher Aggregate <10mm (Jira) */
  broken_agg_10mm: 2858,
  /** मानिसबाट फुटाएको गिट्टी — Hand-broken Aggregate */
  hand_broken_agg_cum: 2451,
} as const;

/** Steel & wire rates — NRs. per kg (rebar stored per tonne). */
export const STEEL_RATES = {
  /** फलामे डण्डी — HYSD Rebar 10–20mm: 100/kg → 100,000/tonne */
  rebar_per_kg: 100,
  rebar_per_tonne: 100000,
  /** बाइन्डिङ्ग तार — Binding Wire */
  binding_wire: 135,
  /** GI Wire 12 Gauge (Gabion) */
  gi_wire_12g: 134.1,
} as const;

/**
 * Flat key → rate map in the exact resource-key shape used by
 * `defaultRates` in Index.tsx. Applied over the legacy defaults so the
 * official FY 2083/84 values always win for these keys.
 */
export const OFFICIAL_CORE_RATES: Record<string, number> = {
  skilled_md: LABOUR_RATES.skilled_md,
  unskilled_md: LABOUR_RATES.unskilled_md,
  cement_tonne: CEMENT_RATES.opc_per_tonne,
  cement_ppc_tonne: CEMENT_RATES.ppc_per_tonne,
  sand_cum: AGGREGATE_RATES.sand_cum,
  crusher_sand_cum: AGGREGATE_RATES.crusher_sand_cum,
  boulder_cum: AGGREGATE_RATES.boulder_cum,
  quarry_stone_cum: AGGREGATE_RATES.quarry_stone_cum,
  broken_agg_40mm: AGGREGATE_RATES.broken_agg_40mm,
  broken_agg_20mm: AGGREGATE_RATES.broken_agg_20mm,
  broken_agg_10mm: AGGREGATE_RATES.broken_agg_10mm,
  hand_broken_agg_cum: AGGREGATE_RATES.hand_broken_agg_cum,
  rebar_tonne: STEEL_RATES.rebar_per_tonne,
  binding_wire: STEEL_RATES.binding_wire,
  gi_wire_12g: STEEL_RATES.gi_wire_12g,
};

/** Bilingual display names for the official core resources. */
export const OFFICIAL_RATE_LABELS: Record<string, { en: string; ne: string; unit: string }> = {
  skilled_md: { en: "Skilled Labour", ne: "दक्ष, सिपालु कामदार", unit: "md" },
  unskilled_md: { en: "Unskilled Labour", ne: "अदक्ष कामदार", unit: "md" },
  cement_tonne: { en: "Nepali Cement NS OPC", ne: "नेपाली सिमेन्ट एन.एस. ओपिसि", unit: "Tonne" },
  cement_ppc_tonne: { en: "Nepali Cement NS PPC", ne: "नेपाली सिमेन्ट एन.एस. पिपिसि", unit: "Tonne" },
  sand_cum: { en: "River/Local Sand Washed", ne: "खानी/खोला/नदीको बालुवा धोएको", unit: "Cum" },
  crusher_sand_cum: { en: "Crusher Sand Washed", ne: "धोएको बालुवा क्रसरको", unit: "Cum" },
  boulder_cum: { en: "River/Boulder Stone", ne: "ढुंगा खोला/नदीको", unit: "Cum" },
  quarry_stone_cum: { en: "Quarry/Block Stone", ne: "फोरुवा / ब्लक ढुंगा", unit: "Cum" },
  broken_agg_40mm: { en: "Crusher Aggregate 20–40mm", ne: "क्रसर गिट्टी २०–४० मि.मि.", unit: "Cum" },
  broken_agg_20mm: { en: "Crusher Aggregate 10–20mm", ne: "क्रसर गिट्टी १०–२० मि.मि.", unit: "Cum" },
  broken_agg_10mm: { en: "Crusher Aggregate <10mm (Jira)", ne: "क्रसर गिट्टी १० मि.मि. भन्दा कम (जिरा)", unit: "Cum" },
  hand_broken_agg_cum: { en: "Hand-broken Aggregate", ne: "मानिसबाट फुटाएको गिट्टी", unit: "Cum" },
  rebar_tonne: { en: "HYSD Rebar 10–20mm", ne: "फलामे डण्डी", unit: "Tonne" },
  binding_wire: { en: "Binding Wire", ne: "बाइन्डिङ्ग तार", unit: "Kg" },
  gi_wire_12g: { en: "GI Wire 12 Gauge (Gabion)", ne: "जि.आई. तार १२ गेज (ग्याबियन)", unit: "Kg" },
};

/** Resource keys that are local / VAT-exempt under the official schedule. */
export const OFFICIAL_LOCAL_RATE_KEYS = [
  "sand_cum",
  "crusher_sand_cum",
  "boulder_cum",
  "quarry_stone_cum",
  "broken_agg_40mm",
  "broken_agg_20mm",
  "broken_agg_10mm",
  "hand_broken_agg_cum",
  "skilled_md",
  "unskilled_md",
] as const;
