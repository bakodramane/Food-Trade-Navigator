export function share(value: number | null, total: number | null) {
  return value === null || total === null || value < 0 || total <= 0 ? null : 100 * value / total;
}

export function balance(exports: number | null, imports: number | null) {
  return exports === null || imports === null ? null : exports - imports;
}

export function growth(current: number | null, previous: number | null) {
  return current === null || previous === null || previous <= 0 || current < 0
    ? null : 100 * (current - previous) / previous;
}

export function concentration(values: (number | null)[], total: number | null, threshold = 90) {
  const numeric = values.filter((value): value is number => value !== null);
  const known = numeric.reduce((sum, value) => sum + value, 0);
  const ratio = numeric.length ? share(known, total) : null;
  // Remove floating-point roundoff at exact equality without hiding source discrepancies.
  const coverage = ratio !== null && Math.abs(ratio - 100) < 1e-9 ? 100 : ratio;
  const valid = coverage !== null && coverage >= threshold && coverage <= 100 &&
    known > 0 && numeric.every(value => value >= 0);
  return {
    known, coverage,
    hhi: valid ? numeric.reduce((sum, value) => sum + (value / known) ** 2, 0) : null,
    topThree: valid ? share([...numeric].sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0), total) : null,
  };
}

export function foodRatios(production: number | null, imports: number | null, exports: number | null) {
  const supply = production === null || imports === null || exports === null ? null : production + imports - exports;
  const valid = supply !== null && supply > 0 && [production, imports, exports].every(value => value !== null && value >= 0);
  return {supply, dependency: valid ? share(imports, supply) : null, selfSufficiency: valid ? share(production, supply) : null};
}

export function exposure(imports: number | null, reduction: number, total: number | null) {
  const amount = imports === null || imports < 0 || !Number.isFinite(reduction) || reduction < 0 || reduction > 100
    ? null : imports * reduction / 100;
  return {amount, share: share(amount, total)};
}

export function unitValue(valueThousands: number | null, tonnes: number | null) {
  return valueThousands === null || tonnes === null || valueThousands < 0 || tonnes <= 0
    ? null : 1_000 * valueThousands / tonnes;
}

export function mirrorDiscrepancy(exports: number | null, imports: number | null) {
  if (exports === null || imports === null) return {absolute: null, relative: null};
  const absolute = Math.abs(exports - imports);
  const relative = exports >= 0 && imports >= 0 && exports + imports > 0
    ? 200 * (exports - imports) / (exports + imports) : null;
  return {absolute, relative};
}
