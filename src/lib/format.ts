export type Precision = 2 | 3 | 4;

export const DEFAULT_PRECISION: Precision = 2;

/** Coerce any value to a finite number (null/undefined/NaN → 0). */
export const safeNumber = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Format a number to the given decimal places (default 2), e.g. 12.35. Raw values stay unrounded in state. */
export const formatNum = (n: number, precision: Precision = DEFAULT_PRECISION): string => {
  const v = Number(n);
  const p: Precision = [2, 3, 4].includes(precision as number) ? precision : DEFAULT_PRECISION;
  return (Number.isFinite(v) ? v : 0).toLocaleString("en-US", {
    minimumFractionDigits: p,
    maximumFractionDigits: p,
  });
};

/** Monetary amounts use the same precision setting. */
export const formatMoney = (n: number, precision: Precision = DEFAULT_PRECISION): string =>
  formatNum(n, precision);
