/**
 * DoR 48 Plant & Machinery norms — canonical import path.
 *
 * The full dataset + official formula implementation lives in
 * `src/lib/data/dorEquipment.ts` (already wired into the estimator, cloud
 * sync and the standalone /dor-equipment page). This module re-exports
 * it under the `dorEquipmentNorms` name so new code (and Claude's
 * original snippet) can import from one stable path without duplicating
 * the 48-norm dataset or the calculation logic.
 *
 * Official DoR formulas (Page 2 Note):
 *   Fuel Cost        = Fuel Demand (L/hr) × Diesel Rate / 1.13
 *   Heating Oil Cost = Heating Oil (L/hr) × Heating Oil Rate / 1.13
 *   Crew/hr          = 30 × Skilled Crew Daily Rate / (8 × 26)
 *   Assistant/hr     = 30 × Assistant Daily Rate / (8 × 26)
 */

export {
  DOR_EQUIPMENT_NORMS,
  DOR_NORM_TO_RESOURCE_KEY,
  DEFAULT_DISTRICT_INPUTS,
  calculateDorEquipmentHourlyRate,
  normalizeDistrictEquipmentInputs,
} from "@/lib/data/dorEquipment";

export type {
  DorEquipmentNorm,
  DistrictEquipmentInputs,
  CalculatedEquipmentRate,
} from "@/lib/data/dorEquipment";
