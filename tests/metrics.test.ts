import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  balance,
  cagr,
  concentration,
  exposure,
  foodRatios,
  growth,
  mirrorDiscrepancy,
  seriesGrowth,
  share,
  unitValue,
} from '../src/metrics.ts';
import {csvCell, manifestValid, partnersValid, totalsValid} from '../src/data.ts';

test('shares preserve zero and reject missing, negative and zero denominators', () => {
  assert.equal(share(0, 10), 0);
  assert.equal(share(60, 100), 60);
  assert.equal(share(110, 100), 110);
  assert.equal(share(null, 100), null);
  assert.equal(share(1, 0), null);
  assert.equal(share(-1, 100), null);
});

test('concentration is conditional and sensitive to coverage and corrections', () => {
  assert.equal(concentration([60, 40], 100).hhi, 0.52);
  assert.equal(concentration([50, 25, 10, 5], 100).topThree, 85);
  assert.equal(concentration([50, null], 100).hhi, null);
  assert.equal(concentration([110], 100).coverage, 110);
  assert.equal(concentration([110], 100).hhi, null);
  assert.equal(concentration([95, -2], 100).hhi, null);
  assert.equal(concentration([], 100).coverage, null);
});

test('balance and annual growth handle missing and ineligible observations', () => {
  assert.equal(balance(20, 100), -80);
  assert.equal(balance(-1, 20), -21);
  assert.equal(balance(null, 20), null);
  assert.equal(growth(120, 100), 20);
  assert.equal(growth(0, 100), -100);
  assert.equal(growth(10, 0), null);
  assert.equal(growth(-10, 20), null);
});

test('CSV escapes external text and retains numeric corrections', () => {
  assert.equal(csvCell(' =2+2'), '"\' =2+2"');
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell(-123), '-123');
  assert.equal(csvCell(null), '');
});

test('runtime validators reject malformed snapshots', () => {
  assert.equal(manifestValid({schema: 2}), false);
  assert.equal(partnersValid([[2024, 'iv', '009', null, 'A']]), true);
  assert.equal(partnersValid([[2024, 'iv', '../bad', 0, 'A']]), false);
  assert.equal(totalsValid([['59', 'iv', 0, '', '']]), true);
  assert.equal(totalsValid([['59', 'iv', Infinity, '', '']]), false);
});

test('food balance ratios share compatible P/M/X and retain ratios above 100%', () => {
  assert.deepEqual(foodRatios(120, 100, 20), {supply: 200, dependency: 50, selfSufficiency: 60});
  assert.deepEqual(foodRatios(20, 100, 40), {supply: 80, dependency: 125, selfSufficiency: 25});
  assert.equal(foodRatios(100, 100, 200).dependency, null);
  assert.equal(foodRatios(100, null, 0).dependency, null);
  assert.equal(foodRatios(-10, 100, 0).selfSufficiency, null);
});

test('supplier loss is measured against the selected positive national total', () => {
  assert.deepEqual(exposure(60, 25, 100), {amount: 15, share: 15});
  assert.deepEqual(exposure(60, 0, null), {amount: 0, share: null});
  assert.equal(exposure(60, 101, 100).amount, null);
  assert.equal(exposure(null, 25, 100).amount, null);
});

test('matched unit values require a positive quantity and a nonnegative value', () => {
  assert.equal(unitValue(50, 2.5), 20_000);
  assert.equal(unitValue(0, 2.5), 0);
  assert.equal(unitValue(50, 0), null);
  assert.equal(unitValue(-1, 3), null);
  assert.equal(unitValue(null, 3), null);
});

test('mirror discrepancy preserves missingness and identifies the direction of the gap', () => {
  assert.deepEqual(mirrorDiscrepancy(150, 50), {absolute: 100, relative: 100});
  assert.deepEqual(mirrorDiscrepancy(50, 150), {absolute: 100, relative: -100});
  assert.deepEqual(mirrorDiscrepancy(0, 0), {absolute: 0, relative: null});
  assert.deepEqual(mirrorDiscrepancy(null, 150), {absolute: null, relative: null});
});

test('CAGR uses actual elapsed years, positive endpoints and reports missing intermediate years', () => {
  assert.ok(Math.abs(cagr(100, 121, 2)! - 10) < 1e-9);
  assert.equal(cagr(100, 100, 5), 0);
  assert.equal(cagr(0, 100, 2), null);
  assert.equal(cagr(100, -5, 2), null);
  assert.equal(cagr(null, 100, 2), null);
  assert.equal(cagr(100, 121, 0), null);
  const series = [
    {period: 2020, value: null},
    {period: 2021, value: 100},
    {period: 2022, value: null},
    {period: 2023, value: 110},
    {period: 2024, value: 133.1},
  ];
  const result = seriesGrowth(series);
  assert.equal(result.start, 2021);
  assert.equal(result.end, 2024);
  assert.equal(result.missing, 1);
  assert.ok(Math.abs(result.rate! - 10) < 1e-9);
  assert.deepEqual(seriesGrowth([{period: 2024, value: 5}]), {start: null, end: null, rate: null, missing: 0});
  assert.equal(
    seriesGrowth([
      {period: 2020, value: 0},
      {period: 2024, value: 10},
    ]).rate,
    null,
  );
});
