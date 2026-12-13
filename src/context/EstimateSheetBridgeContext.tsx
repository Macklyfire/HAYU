import { createContext, useContext, type ReactNode } from "react";
import type { CrossSectionData, PastedMeasureRow, PastedCrossSectionRow } from "@/lib/estimate";

/**
 * Typed callback bridge for EstimateSheet (AUDIT-005 remainder).
 *
 * EstimateSheet's usage in Index.tsx sits on a giant single-line JSX
 * block, so the five sheet callbacks cannot be passed as props there.
 * Index.tsx provides them through this context instead of the previous
 * window CustomEvent side-channel. EstimateSheet still accepts the same
 * callbacks as props (props win when present); the context is the
 * fallback, and the legacy CustomEvent dispatch remains only as a last
 * resort for mounts outside the provider.
 */
export interface EstimateSheetBridge {
  onPasteRows?: (sheet: 1 | 2, rowId: string, rows: PastedMeasureRow[]) => void;
  onCrossSectionChange?: (sheet: 1 | 2, rowId: string, data: CrossSectionData) => void;
  onCrossSectionPaste?: (sheet: 1 | 2, rowId: string, rows: PastedCrossSectionRow[]) => void;
  onCreateCustomItem?: (sheet: 1 | 2, query: string) => void;
  onViewRateAnalysis?: (rowId: string) => void;
}

const EstimateSheetBridgeContext = createContext<EstimateSheetBridge | null>(null);

export const EstimateSheetBridgeProvider = ({
  children,
  value,
}: {
  children: ReactNode;
  value: EstimateSheetBridge;
}) => (
  <EstimateSheetBridgeContext.Provider value={value}>{children}</EstimateSheetBridgeContext.Provider>
);

/** Returns the bridge callbacks, or null when no provider is mounted. */
export const useEstimateSheetBridge = (): EstimateSheetBridge | null =>
  useContext(EstimateSheetBridgeContext);
