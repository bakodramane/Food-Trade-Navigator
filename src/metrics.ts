export function share(value: number | null, total: number | null) {
  return value === null || total === null || value < 0 || total <= 0 ? null : (100 * value) / total;
}

export function balance(exports: number | null, imports: number | null) {
  return exports === null || imports === null ? null : exports - imports;
}

export function growth(current: number | null, previous: number | null) {
  return current === null || previous === null || previous <= 0 || current < 0 ? null : (100 * (current - previous)) / previous;
}

/**
 * Compound annual growth rate in percent between two positive observations
 * separated by `years` elapsed calendar years. Undefined for nonpositive or missing endpoints.
 */
export function cagr(start: number | null, end: number | null, years: number) {
  return start === null || end === null || start <= 0 || end <= 0 || !Number.isInteger(years) || years <= 0
    ? null
    : 100 * ((end / start) ** (1 / years) - 1);
}

/**
 * CAGR across an annual series, from its first to its last numeric observation.
 * Reports the actual endpoints and how many intermediate years are missing, so a
 * rate spanning gaps is never presented as a complete series.
 */
export function seriesGrowth(series: {period: number; value: number | null}[]) {
  const observed = series.filter(row => row.value !== null).sort((a, b) => a.period - b.period);
  const first = observed[0];
  const last = observed.at(-1);
  if (!first || !last || first.period === last.period) return {start: null, end: null, rate: null, missing: 0};
  const present = new Set(observed.map(row => row.period));
  let missing = 0;
  for (let period = first.period + 1; period < last.period; period++) if (!present.has(period)) missing++;
  return {start: first.period, end: last.period, rate: cagr(first.value, last.value, last.period - first.period), missing};
}

export function concentration(values: (number | null)[], total: number | null, threshold = 90) {
  const numeric = values.filter((value): value is number => value !== null);
  const known = numeric.reduce((sum, value) => sum + value, 0);
  const ratio = numeric.length ? share(known, total) : null;
  // Remove floating-point roundoff at exact equality without hiding source discrepancies.
  const coverage = ratio !== null && Math.abs(ratio - 100) < 1e-9 ? 100 : ratio;
  const valid = coverage !== null && coverage >= threshold && coverage <= 100 && known > 0 && numeric.every(value => value >= 0);
  return {
    known,
    coverage,
    hhi: valid ? numeric.reduce((sum, value) => sum + (value / known) ** 2, 0) : null,
    topThree: valid
      ? share(
          [...numeric]
            .sort((a, b) => b - a)
            .slice(0, 3)
            .reduce((a, b) => a + b, 0),
          total,
        )
      : null,
  };
}

export function foodRatios(production: number | null, imports: number | null, exports: number | null) {
  const supply = production === null || imports === null || exports === null ? null : production + imports - exports;
  const valid = supply !== null && supply > 0 && [production, imports, exports].every(value => value !== null && value >= 0);
  return {supply, dependency: valid ? share(imports, supply) : null, selfSufficiency: valid ? share(production, supply) : null};
}

export function exposure(imports: number | null, reduction: number, total: number | null) {
  const amount =
    imports === null || imports < 0 || !Number.isFinite(reduction) || reduction < 0 || reduction > 100 ? null : (imports * reduction) / 100;
  return {amount, share: share(amount, total)};
}

export function unitValue(valueThousands: number | null, tonnes: number | null) {
  return valueThousands === null || tonnes === null || valueThousands < 0 || tonnes <= 0 ? null : (1_000 * valueThousands) / tonnes;
}

export function mirrorDiscrepancy(exports: number | null, imports: number | null) {
  if (exports === null || imports === null) return {absolute: null, relative: null};
  const absolute = Math.abs(exports - imports);
  const relative = exports >= 0 && imports >= 0 && exports + imports > 0 ? (200 * (exports - imports)) / (exports + imports) : null;
  return {absolute, relative};
}
