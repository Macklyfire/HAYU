export type Precision = 2 | 3 | 4;

export const DEFAULT_PRECISION: Precision = 2;

/** Format a number to the given decimal places (default 2), e.g. 12.35. Raw values stay unrounded in state. */
export const formatNum = (n: number, precision: Precision = DEFAULT_PRECISION): string =>
  (Number.isFinite(n) ? n : 0).toLocaleString("en-US", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });

/** Monetary amounts use the same precision setting. */
export const formatMoney = (n: number, precision: Precision = DEFAULT_PRECISION): string =>
  formatNum(n, precision);
