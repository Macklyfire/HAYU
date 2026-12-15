import { createContext, useContext, useMemo, ReactNode } from "react";
import type { GlobalData } from "@/pms/lib/projects";
import type { MasterSpecification } from "@/pms/types/masterSpecification";
import type { PendingNorm } from "@/pms/lib/norms-types";
import type { LetterheadSettings } from "@/pms/lib/letterhead";
import type { MunicipalityProfile } from "@/pms/lib/municipality";
import type { DistrictRatesPayload } from "@/pms/lib/projects";
import type { DistrictEquipmentInputs } from "@/pms/data/dorEquipment";
import { WARD_DEFAULTS } from "@/pms/lib/constants";

interface MasterSettingsContextValue {
  /** Flat master rates map (resourceKey → NRs.) */
  rates: GlobalData["rates"];
  /** Full norms library (built-in + cloud + custom) */
  norms: GlobalData["norms"];
  /** VAT overrides (resourceKey → boolean) */
  vatOverrides: GlobalData["vatOverrides"];
  /** Master Specifications library */
  specifications: MasterSpecification[];
  /** Pending norms awaiting engineer_admin approval */
  pendingNorms: PendingNorm[];
  /** Official print letterhead */
  letterhead: LetterheadSettings;
  /** Palika profile (name, type, ward count, logos) */
  municipality: MunicipalityProfile;
  /** Total wards (single source of truth = municipality.totalWards) */
  totalWards: number;
  /** Grouped district master rates (manpower/materials/equipment_rental/transportation) */
  districtRates: DistrictRatesPayload | null;
  /** DoR Plant & Machinery district input rates */
  dorEquipmentInputs: DistrictEquipmentInputs;
}

const MasterSettingsContext = createContext<MasterSettingsContextValue | null>(null);

export interface MasterSettingsProviderProps {
  children: ReactNode;
  globalData: GlobalData;
}

export const MasterSettingsProvider = ({ children, globalData }: MasterSettingsProviderProps) => {
  const value = useMemo<MasterSettingsContextValue>(() => ({
    rates: globalData.rates,
    norms: globalData.norms,
    vatOverrides: globalData.vatOverrides,
    specifications: globalData.specifications ?? [],
    pendingNorms: globalData.pendingNorms ?? [],
    letterhead: globalData.letterhead,
    municipality: globalData.municipality,
    totalWards: globalData.municipality?.totalWards ?? globalData.totalWards ?? WARD_DEFAULTS.DEFAULT,
    districtRates: globalData.districtRates ?? null,
    dorEquipmentInputs: globalData.dorEquipmentInputs,
  }), [globalData]);

  return (
    <MasterSettingsContext.Provider value={value}>
      {children}
    </MasterSettingsContext.Provider>
  );
};

export const useMasterSettings = (): MasterSettingsContextValue => {
  const ctx = useContext(MasterSettingsContext);
  if (!ctx) {
    throw new Error("useMasterSettings must be used within a MasterSettingsProvider");
  }
  return ctx;
};