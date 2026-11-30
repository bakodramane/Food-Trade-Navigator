// Top-5 series over time, shared by the grouped-column chart and the bar-chart race.
// Pure functions only (no DOM), unit-tested in tests/topfive.test.ts.

export type Observation = {value: number | null; flag: string};
/** Observations by area code, then by year. */
export type Series = Map<string, Map<number, Observation>>;
export type RaceRow = {code: string; value: number; rank: number; opacity: number};

type PartnerRow = readonly [year: number, key: string, partner: string, value: number | null, flag: string];
type TotalRow = readonly [area: string, key: string, value: number | null, flag: string, note: string];

function add(series: Series, code: string, year: number, observation: Observation) {
  let years = series.get(code);
  if (!years) series.set(code, (years = new Map()));
  years.set(year, observation);
}

/** Bilateral series of one reporter (FAOSTAT TM partitions hold every year). */
export function seriesFromPartners(rows: readonly PartnerRow[], key: string, include: (code: string) => boolean): Series {
  const series: Series = new Map();
  for (const [year, rowKey, code, value, flag] of rows) if (rowKey === key && include(code)) add(series, code, year, {value, flag});
  return series;
}

/** National series of every reporter, from one FAOSTAT TCL partition per year. */
export function seriesFromTotals(
  byYear: ReadonlyMap<number, readonly TotalRow[]>,
  key: string,
  include: (code: string) => boolean,
): Series {
  const series: Series = new Map();
  for (const [year, rows] of byYear)
    for (const [code, rowKey, value, flag] of rows) if (rowKey === key && include(code)) add(series, code, year, {value, flag});
  return series;
}

const byCode = (a: string, b: string) => a.localeCompare(b, 'en-GB', {numeric: true});

/** Areas with a positive observation in a year, largest first; ties are broken by area code. */
export function ranked(series: Series, year: number) {
  return [...series]
    .flatMap(([code, years]) => {
      const value = years.get(year)?.value;
      return value != null && value > 0 ? [{code, value}] : [];
    })
    .sort((a, b) => b.value - a.value || byCode(a.code, b.code));
}

export const topCodes = (series: Series, year: number, count = 5) =>
  ranked(series, year)
    .slice(0, count)
    .map(row => row.code);

/** Rank in each year among areas with a positive observation (1 = largest). */
export function ranks(series: Series, year: number) {
  return new Map(ranked(series, year).map((row, index) => [row.code, index + 1]));
}

/**
 * The year that picks the five areas: the selected year if it has observations, otherwise
 * the latest earlier year with observations, otherwise the latest year with any. `years` ascend.
 */
export function rankingYear(series: Series, years: number[], selected: number) {
  if (ranked(series, selected).length) return selected;
  const observed = years.filter(year => ranked(series, year).length);
  return observed.filter(year => year < selected).at(-1) ?? observed.at(-1) ?? null;
}

/**
 * Colour slots that follow the area, never its rank: the ranking year's top areas take the first
 * slots, then areas entering any year's top in year order. Areas beyond the palette get null.
 */
export function colourSlots(series: Series, years: number[], rankYear: number, count = 5, slots = 8) {
  const order = topCodes(series, rankYear, count);
  for (const year of years) for (const code of topCodes(series, year, count)) if (!order.includes(code)) order.push(code);
  return new Map(order.map((code, index) => [code, index < slots ? index : null]));
}

/** The race in one year: the top areas with their rank (0 = largest). */
export const raceRows = (series: Series, year: number, count = 5): RaceRow[] =>
  ranked(series, year)
    .slice(0, count)
    .map((row, rank) => ({...row, rank, opacity: 1}));

/**
 * Tween between two race years at progress `t` (0 to 1). Areas that stay move and grow;
 * entering areas rise from below the last row and fade in; leaving areas sink and fade out.
 */
export function interpolateRace(from: RaceRow[], to: RaceRow[], t: number, count = 5): RaceRow[] {
  const mix = (a: number, b: number) => a + (b - a) * t;
  const before = new Map(from.map(row => [row.code, row]));
  const after = new Map(to.map(row => [row.code, row]));
  const rows = to.map(row => {
    const old = before.get(row.code);
    return old
      ? {code: row.code, value: mix(old.value, row.value), rank: mix(old.rank, row.rank), opacity: 1}
      : {code: row.code, value: mix(0, row.value), rank: mix(count, row.rank), opacity: t};
  });
  for (const row of from)
    if (!after.has(row.code)) rows.push({code: row.code, value: mix(row.value, 0), rank: mix(row.rank, count), opacity: 1 - t});
  return rows;
}

/** Round axis ticks from zero: steps of 1, 2, 2.5 or 5 times a power of ten, about `count` of them. */
export function niceTicks(max: number, count = 4) {
  if (!(max > 0) || !Number.isFinite(max)) return [0, 1];
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * power).find(candidate => candidate >= rough)!;
  const ticks = [0];
  while (ticks.at(-1)! < max - 1e-9 * max) ticks.push(Number((ticks.length * step).toPrecision(12)));
  return ticks;
}
