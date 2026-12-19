/** Formatting helpers shared by server and client pricing components. */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** "$74.17" for fractional prices, "$89" for whole ones. */
export function money(n: number) {
  const r = Math.round(n * 100) / 100;
  const whole = Number.isInteger(r);
  return r.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
}

/** Compact word counts: 25k, 600k, 1.2M. */
export function fmtWords(n: number, digits = 1) {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(digits)}M`;
  if (n >= 1_000) return `${+(n / 1_000).toFixed(n >= 100_000 ? 0 : digits)}k`;
  return `${Math.round(n)}`;
}
