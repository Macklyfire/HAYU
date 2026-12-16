import { PartnerEqc, blankPartner } from "./types";

/** Maximum JV partners allowed per PPMO regulations (BDS ITB 4.1(a)). */
export const MAX_JV_PARTNERS = 3;

/**
 * Normalize a partners array for storage/display:
 * - Keep the primary firm (index 0, "You") even if name is blank
 * - Filter out ghost rows: blank name AND no meaningful data (fin1/fin2/fin3 empty)
 * - Cap at MAX_JV_PARTNERS
 * - Ensure at least the primary firm exists
 */
export function normalizePartners(partners: PartnerEqc[]): PartnerEqc[] {
  if (!partners?.length) return [blankPartner("p1")];

  const filtered = partners.filter((p, idx) => {
    // Always keep the primary firm (index 0 = "You")
    if (idx === 0) return true;
    // Keep if has a meaningful name
    const name = (p.name || "").trim();
    if (name) return true;
    // Keep if has any meaningful financial/exp data
    const hasFin1 = p.fin1?.some((y) => y.totalAssets || y.totalLiabilities || y.totalRevenues || y.profitBeforeTax || y.profitAfterTax);
    const hasFin2 = p.fin2?.some((y) => y.turnover);
    const hasFin3 = p.fin3?.liquidAssets || p.fin3?.unencumberedRealAssets || p.fin3?.lineOfCredit;
    const hasExp = p.exp?.some((e) => e.totalAmountExclVat || e.contractName);
    const hasFin5 = p.fin5?.some((f) => f.contractAmountM || f.contractName);
    const hasRunning = p.running?.some((r) => r.contractId || r.officeName);
    const hasLit = p.lit?.some((l) => l.caseRef || l.description);
    return hasFin1 || hasFin2 || hasFin3 || hasExp || hasFin5 || hasRunning || hasLit;
  });

  // Cap at MAX_JV_PARTNERS
  const capped = filtered.slice(0, MAX_JV_PARTNERS);

  // Ensure primary firm exists
  if (capped.length === 0) return [blankPartner("p1")];

  // Re-assign sequential IDs for consistency
  return capped.map((p, i) => ({ ...p, id: `p${i + 1}` }));
}

/** Normalize and return only the count for display purposes. */
export function getDisplayPartnerCount(partners: PartnerEqc[]): number {
  return normalizePartners(partners).length;
}
