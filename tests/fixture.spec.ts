// Offline smoke tests against the synthetic browser fixture.
// Build with `npm run build:fixture`, then run `npm run test:fixture`.
// The fixture values are synthetic and only check application behaviour.
import {readFile} from 'node:fs/promises';
import {expect, test} from '@playwright/test';
import type {Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function open(page: Page, query = '') {
  const violations: string[] = [];
  page.on('console', message => {
    if (/Content Security Policy|Refused to/.test(message.text())) violations.push(message.text());
  });
  page.on('pageerror', error => violations.push(String(error)));
  await page.goto(`./${query}`);
  await expect(page.getByRole('status')).toContainText('Synthetic test fixture');
  return violations;
}

test('synthetic snapshot renders flows under the production CSP and labels itself', async ({page}) => {
  const violations = await open(page);
  await expect(page.locator('#profile-country')).toHaveText('Egypt');
  await expect(page.getByRole('heading', {name: 'Trade imports map'})).toBeVisible();
  await expect(page.locator('#leaders button').first()).toContainText('Russian Federation');
  await expect(page.locator('.route')).toHaveCount(5);
  await expect(page.locator('#legend')).toContainText('5 mapped links');
  await page.locator('#leaders button').first().click();
  await expect(page).toHaveURL(/partner=185/);
  await expect(page.locator('.route[marker-end="url(#arrow-selected)"]')).toHaveCount(1);
  await expect(page.locator('#mirror-caption')).toContainText('Russian Federation → Egypt');
  await expect(page.getByRole('region', {name: 'Mirror declarations', exact: true})).toContainText('3,900');
  expect(violations).toEqual([]);
});

test('totals map distinguishes missing data from the lowest palette step', async ({page}) => {
  await open(page, '?view=totals&year=2023');
  await expect(page.locator('#legend')).toContainText('No data');
  const argentina = page.locator('.country.interactive').filter({hasText: 'Argentina'});
  await expect(argentina).toHaveAttribute('fill', 'url(#no-data)');
  await expect(argentina.locator('title')).toContainText('Unavailable');
  const egypt = page.locator('.country.interactive').filter({hasText: 'Egypt'});
  await expect(egypt).not.toHaveAttribute('fill', 'url(#no-data)');
  await page.getByRole('button', {name: 'Change', exact: true}).click();
  await expect(page.locator('#legend')).toContainText('symmetric scale centred on zero');
  await expect(argentina).toHaveAttribute('fill', 'url(#no-data)');
});

test('annual trend reports compound growth and flags the missing year', async ({page}) => {
  await open(page);
  await expect(page.locator('#trend-summary')).toContainText('Compound annual growth 2021–2024');
  await expect(page.locator('#trend-summary')).toContainText('1 missing intermediate year');
  await page.getByRole('button', {name: 'Quantity', exact: true}).click();
  await expect(page.locator('#trend-summary')).not.toContainText('missing intermediate');
});

test('CSV and SVG map downloads carry the full table and provenance', async ({page}) => {
  await open(page);
  const csv = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Download CSV'}).click();
  const table = await readFile(await (await csv).path(), 'utf8');
  expect(table).toContain('"185","Russian Federation","country",3900,"1000 USD","A"');
  const svgDownload = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Download map (SVG)'}).click();
  const file = await svgDownload;
  expect(file.suggestedFilename()).toBe('faostat-map-15-59-2024-flows.svg');
  const image = await readFile(await file.path(), 'utf8');
  expect(image).toContain('Trade imports map · Egypt');
  expect(image).toContain('SYNTHETIC TEST FIXTURE');
  expect(image).toContain('Source: FAO. FAOSTAT');
  expect(image).toContain('marker-end="url(#arrow)"');
  expect(image).not.toContain('<title>');
});

test('partial coverage withholds concentration and the mobile view passes axe', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await open(page, '?country=68&item=15&year=2024&flow=i&measure=v');
  await expect(page.locator('#profile-country')).toHaveText('France');
  const coverage = page.locator('#coverage');
  await expect(coverage).toContainText('83.33%');
  await expect(coverage.locator('.metric').filter({hasText: 'Conditional HHI'})).toContainText('—');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const results = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations).toEqual([]);
});
