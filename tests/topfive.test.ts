import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  colourSlots,
  interpolateRace,
  niceTicks,
  raceRows,
  ranked,
  rankingYear,
  ranks,
  seriesFromPartners,
  seriesFromTotals,
  topCodes,
} from '../src/topfive.ts';

const partners = [
  [2021, 'iv', '185', 3000, 'A'],
  [2021, 'iv', '230', 1200, 'A'],
  [2021, 'iv', '68', 800, 'A'],
  [2021, 'iq', '185', 9000, 'A'],
  [2022, 'iv', '185', 2500, 'A'],
  [2022, 'iv', '230', 2600, 'A'],
  [2022, 'iv', '9', 400, 'X'],
  [2022, 'iv', '68', null, ''],
  [2022, 'iv', '5000', 9999, 'A'],
  [2023, 'iv', '68', 0, 'A'],
] as const;
const country = (code: string) => code !== '5000';

test('partner series keep one measure and countries only', () => {
  const series = seriesFromPartners(partners, 'iv', country);
  assert.deepEqual([...series.keys()].sort(), ['185', '230', '68', '9']);
  assert.deepEqual(series.get('185')?.get(2021), {value: 3000, flag: 'A'});
  assert.equal(series.get('68')?.get(2022)?.value, null);
});

test('national series combine one partition per year', () => {
  const series = seriesFromTotals(
    new Map([
      [2021, [['59', 'iv', 10, 'A', '']] as const],
      [
        2022,
        [
          ['59', 'iv', 12, 'E', 'Estimated'],
          ['5000', 'iv', 99, 'A', ''],
        ] as const,
      ],
    ]),
    'iv',
    country,
  );
  assert.deepEqual([...series.keys()], ['59']);
  assert.deepEqual(series.get('59')?.get(2022), {value: 12, flag: 'E'});
});

test('ranking uses positive observations only, largest first, ties by code', () => {
  const series = seriesFromPartners(
    [...partners, [2023, 'iv', '230', 50, 'A'], [2023, 'iv', '10', 50, 'A'], [2023, 'iv', '9', -5, 'A']],
    'iv',
    country,
  );
  assert.deepEqual(topCodes(series, 2022), ['230', '185', '9']);
  assert.deepEqual(
    ranked(series, 2023).map(row => row.code),
    ['10', '230'],
  );
  assert.deepEqual(
    [...ranks(series, 2021)],
    [
      ['185', 1],
      ['230', 2],
      ['68', 3],
    ],
  );
});

test('an empty selected year falls back to the latest earlier year with observations', () => {
  const series = seriesFromPartners(partners, 'iv', country);
  const years = [2020, 2021, 2022, 2023, 2024];
  assert.equal(rankingYear(series, years, 2022), 2022);
  assert.equal(rankingYear(series, years, 2024), 2022);
  assert.equal(rankingYear(series, years, 2020), 2022);
  assert.equal(rankingYear(new Map(), years, 2022), null);
});

test('colours follow the country: ranking-year top first, then entrants in year order', () => {
  const series = seriesFromPartners(partners, 'iv', country);
  const slots = colourSlots(series, [2021, 2022, 2023], 2021, 3, 4);
  assert.deepEqual(
    [...slots],
    [
      ['185', 0],
      ['230', 1],
      ['68', 2],
      ['9', 3],
    ],
  );
  const crowded = colourSlots(series, [2021, 2022], 2021, 3, 3);
  assert.equal(crowded.get('9'), null);
  assert.equal(crowded.get('68'), 2);
});

test('the race tween moves staying rows, fades entering and leaving rows', () => {
  const series = seriesFromPartners(partners, 'iv', country);
  const from = raceRows(series, 2021, 3);
  const to = raceRows(series, 2022, 3);
  assert.deepEqual(
    interpolateRace(from, to, 0, 3).find(row => row.code === '185'),
    {code: '185', value: 3000, rank: 0, opacity: 1},
  );
  const middle = interpolateRace(from, to, 0.5, 3);
  assert.deepEqual(
    middle.find(row => row.code === '185'),
    {code: '185', value: 2750, rank: 0.5, opacity: 1},
  );
  assert.deepEqual(
    middle.find(row => row.code === '9'),
    {code: '9', value: 200, rank: 2.5, opacity: 0.5},
  );
  assert.deepEqual(
    middle.find(row => row.code === '68'),
    {code: '68', value: 400, rank: 2.5, opacity: 0.5},
  );
  assert.deepEqual(
    interpolateRace(from, to, 1, 3)
      .filter(row => row.opacity > 0)
      .map(row => row.code),
    ['230', '185', '9'],
  );
});

test('axis ticks are round numbers that reach the maximum', () => {
  assert.deepEqual(niceTicks(3_060_000), [0, 1_000_000, 2_000_000, 3_000_000, 4_000_000]);
  assert.deepEqual(niceTicks(9), [0, 2.5, 5, 7.5, 10]);
  assert.deepEqual(niceTicks(0), [0, 1]);
  assert.deepEqual(niceTicks(100), [0, 25, 50, 75, 100]);
});
