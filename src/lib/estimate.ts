/** AOC statutory additions.
 * - Contract mode: the 15% Contractor Overhead & Profit and the item-level
 *   3% T&P are ALREADY embedded in each item's Final Unit Rate (Rate
 *   Analysis), so `direct` here is the Total Civil Works Cost INCLUSIVE of
 *   overhead (Σ Qty × Final Unit Rate). tp/overhead are forced to 0 so they
 *   can never be double-counted at summary level:
 *     Contingencies = (Contingency % / 100) × Total Civil Works Cost
 *     Sub-Total (Exclusive of VAT) = Civil + Contingencies + PS
 *     VAT = 13% × Sub-Total (the engine derives the base itself from the
 *     Sub-Total; the caller's vatBase is ignored in contract mode)
 *     Grand = Civil + Contingencies + PS + VAT
 * - User Committee mode (unchanged): T&P = 3% of labour and Overhead = 0%
 *   are added at summary level; contingency is on (Direct + T&P + Overhead);
 *   VAT is selective (13% on isVatable materials only, computed upstream).
 *     Grand = Direct + T&P + Overhead + Contingency + PS + VAT
 */
export const computeAocTotals = (args: {
  direct: number;
  tp: number;
  overhead: number;
  vatBase: number;
  vat: number;
  aoc: AocSettings;
  /** Execution mode — public contribution applies only in user_committee mode. */ executionMode?: ExecutionMode;
}): AocTotals => {
  const a = args || ({} as typeof args);
  const aoc = a.aoc && typeof a.aoc === "object" ? a.aoc : DEFAULT_AOC;
  const direct = Number.isFinite(Number(a.direct)) ? Number(a.direct) : 0;
  const isContract = !executionModeConfig(a.executionMode).isUserCommittee;
  const contingencyPct = Number.isFinite(Number(aoc.contingencyPct)) ? Number(aoc.contingencyPct) : 0;
  const provisionalSum = Number.isFinite(Number(aoc.provisionalSum)) ? Number(aoc.provisionalSum) : 0;
  const vatBase = Number.isFinite(Number(a.vatBase)) ? Number(a.vatBase) : 0;
  let tp = Number.isFinite(Number(a.tp)) ? Number(a.tp) : 0;
  let overhead = Number.isFinite(Number(a.overhead)) ? Number(a.overhead) : 0;
  let contingency: number;
  /* Compute subTotal first (needed for effectiveVatBase in contract mode). */
  if (isContract) {
    /* Overhead & T&P already inside the Final Unit Rates — never add again. */
    tp = 0;
    overhead = 0;
    contingency = (direct * contingencyPct) / 100;
    /* Contract VAT base is the full Sub-Total — every surface (UI, print, Excel) agrees. */
    const subTotal = direct + contingency + provisionalSum;
    const effectiveVatBase = subTotal;
    /* VAT = 13% of effective VAT base (full sub-total in contract mode). */
    const vat = Math.round((Number(effectiveVatBase) * 0.13 + Number.EPSILON) * 100) / 100;
    const grand = direct + contingency + provisionalSum + vat;
  } else {
    contingency = ((direct + tp + overhead) * contingencyPct) / 100;
    /* UC VAT base is the caller's selective vatBase (isVatable materials only). */
    const effectiveVatBase = vatBase;
    const subTotal = direct + contingency + provisionalSum;
    /* VAT = 13% of effective VAT base (selective vatable materials in UC mode). */
    const vat = Math.round((Number(effectiveVatBase) * 0.13 + Number.EPSILON) * 100) / 100;
    const grand = direct + tp + overhead + contingency + provisionalSum + vat;
  }
  const publicContributionPct = clampPublicContributionPct(aoc.publicContributionPct);
  const publicContribution = executionModeConfig(a.executionMode).showPublicContribution ? (grand * publicContributionPct) / 100 : 0;
  const netPayable = grand - publicContribution;
  return { direct, tp, overhead, contingency, provisionalSum, subTotal, vatBase: effectiveVatBase, vat, grand, publicContribution, netPayable };
};