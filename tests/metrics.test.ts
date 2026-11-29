import assert from 'node:assert/strict';
import {test} from 'node:test';
import {balance, concentration, exposure, foodRatios, growth, share} from '../src/metrics.ts';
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
