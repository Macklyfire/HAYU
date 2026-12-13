/**
 * Print / UI coordination store — replaces the old <body> dataset stamps
 * (data-print-tab, data-bundle-print, data-billing-print, data-techspec-open,
 * data-open-techspec, data-focus-rate-row) that Index.tsx and the suite
 * panels used to coordinate printing and cross-tab focus.
 *
 * Two channels:
 *  1. Body CLASSES for the print CSS: `print-tab-<tab>` (e.g.
 *     `print-tab-boq`), `bundle-print`, `billing-print`, `techspec-open`.
 *     The @media print stylesheets key off these classes instead of
 *     attribute selectors. (The `printHeaderMode` dataset stamp is kept —
 *     print CSS needs it.)
 *  2. A tiny module-level store for one-shot signals that are not CSS:
 *     "open the BoQ techspec sub-view" and "focus this rate-analysis row".
 *     Consumers poll/consume on mount; producers set before switching tabs.
 */

const PRINT_TAB_PREFIX = "print-tab-";
const BUNDLE_CLASS = "bundle-print";
const BILLING_CLASS = "billing-print";
const TECHSPEC_OPEN_CLASS = "techspec-open";

const body = (): HTMLElement | null =>
  typeof document !== "undefined" ? document.body : null;

/** Set (or clear, with null) the active print-tab body class. */
export const setPrintTabClass = (tab: string | null): void => {
  const b = body();
  if (!b) return;
  Array.from(b.classList)
    .filter((c) => c.startsWith(PRINT_TAB_PREFIX))
    .forEach((c) => b.classList.remove(c));
  if (tab) b.classList.add(`${PRINT_TAB_PREFIX}${tab}`);
};

/** Currently stamped print tab (e.g. "boq", "techspec"), or null. */
export const getPrintTabClass = (): string | null => {
  const b = body();
  if (!b) return null;
  const found = Array.from(b.classList).find((c) => c.startsWith(PRINT_TAB_PREFIX));
  return found ? found.slice(PRINT_TAB_PREFIX.length) : null;
};

/** Stamp/clear the full-estimate-bundle print class. */
export const setBundlePrintClass = (on: boolean): void => {
  body()?.classList.toggle(BUNDLE_CLASS, on);
};

/** True while the full-estimate-bundle print class is stamped. */
export const isBundlePrintClass = (): boolean =>
  body()?.classList.contains(BUNDLE_CLASS) ?? false;

/** Stamp/clear the billing-package print class. */
export const setBillingPrintClass = (on: boolean): void => {
  body()?.classList.toggle(BILLING_CLASS, on);
};

/** Stamp/clear the "BoQ techspec sub-view is open" class (print CSS). */
export const setTechspecOpenClass = (on: boolean): void => {
  body()?.classList.toggle(TECHSPEC_OPEN_CLASS, on);
};

/** Clear every print-coordination body class (afterprint / page switch). */
export const clearPrintClasses = (): void => {
  setPrintTabClass(null);
  setBundlePrintClass(false);
  setBillingPrintClass(false);
  setTechspecOpenClass(false);
};

/* ------------------------------------------------------------------ */
/* One-shot signals (module store)                                     */
/* ------------------------------------------------------------------ */

let pendingOpenTechspec = false;
let pendingFocusRateRow: string | null = null;

/** Ask BoqRates to open its techspec sub-view on next mount. */
export const requestOpenTechspec = (): void => {
  pendingOpenTechspec = true;
};

/** Consume the open-techspec request (true once, then false). */
export const consumeOpenTechspec = (): boolean => {
  const v = pendingOpenTechspec;
  pendingOpenTechspec = false;
  return v;
};

/** Ask RateAnalysisPanel to scroll to + highlight this row on mount. */
export const requestFocusRateRow = (rowId: string): void => {
  pendingFocusRateRow = rowId;
};

/** Consume the pending focus-row request (rowId once, then null). */
export const consumeFocusRateRow = (): string | null => {
  const v = pendingFocusRateRow;
  pendingFocusRateRow = null;
  return v;
};

/** Read the pending focus-row id WITHOUT consuming it (selector callbacks
 *  that apply to the row the user clicked "Select Norm" on). */
export const peekFocusRateRow = (): string | null => pendingFocusRateRow;

/** Drop any pending focus-row request without consuming it. */
export const clearFocusRateRow = (): void => {
  pendingFocusRateRow = null;
};
