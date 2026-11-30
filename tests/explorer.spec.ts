import {readFile} from 'node:fs/promises';
import {expect, test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('flow direction, partner selection, download and browser navigation', async ({page}) => {
  await page.goto('./');
  await expect(page.getByRole('heading', {name: 'Trade imports map'})).toBeVisible();
  await expect(page.locator('#profile-country')).toHaveText('Egypt');
  const first = page.locator('#leaders button').first();
  await expect(first).toContainText('Russian Federation');
  await first.click();
  await expect(page.locator('#partner-detail')).toContainText('Russian Federation');
  await expect(page).toHaveURL(/partner=185/);
  const line = page.locator('.route').filter({hasText: 'Russian Federation'});
  const imports = await line.getAttribute('d');
  await page.getByRole('button', {name: 'Exports', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Top destinations'})).toBeVisible();
  await page.getByRole('button', {name: 'Quantity', exact: true}).click();
  await expect(page.locator('#map-caption')).toContainText(' · t · ');
  await page.goBack();
  await page.goBack();
  await expect(page.locator('#map-caption')).toContainText('1,000 USD');
  await expect(line).toHaveAttribute('d', imports!);
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Download CSV'}).click();
  const exported = await download;
  expect(exported.suggestedFilename()).toBe('faostat-15-2024-flows.csv');
  expect(await readFile(await exported.path(), 'utf8')).toContain('"185","Russian Federation","country",3057344,"1000 USD","A"');
  await page.reload();
  await expect(page.locator('#partner-detail')).toContainText('Russian Federation');
});

test('country search, Totals map and annual table work without WebGL', async ({page}) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('./');
  const country = page.getByLabel('Reporting country');
  await country.fill('United States of America');
  await country.press('Enter');
  await expect(page.locator('#profile-country')).toHaveText('United States of America');
  await page.getByRole('button', {name: 'Totals', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Top importers'})).toBeVisible();
  await page.getByLabel('Totals colour scale').selectOption('linear');
  await expect(page).toHaveURL(/scale=linear/);
  await page
    .locator('.country.selected')
    .count()
    .then(count => expect(count).toBe(1));
  await page.getByText('Annual values', {exact: true}).click();
  await expect(page.getByRole('region', {name: 'Annual values'})).toBeVisible();
  await page.getByRole('combobox', {name: 'Year', exact: true}).selectOption('2010');
  await expect(page.locator('#map-caption')).toContainText('2010');
});

test('failed fetch can retry, stale requests cannot overwrite newer selection', async ({page}) => {
  await page.route('**/data/partners/15/59.json', route => route.fulfill({status: 503}));
  await page.goto('./');
  await expect(page.getByRole('status')).toContainText('HTTP 503');
  await page.unroute('**/data/partners/15/59.json');
  await page.getByRole('button', {name: 'Retry loading'}).click();
  await expect(page.locator('#profile-country')).toHaveText('Egypt');
  await page.route('**/data/totals/15/2011.json', async route => {
    await new Promise(resolve => setTimeout(resolve, 450));
    await route.continue().catch(() => {});
  });
  await page.getByRole('combobox', {name: 'Year', exact: true}).selectOption('2011');
  await page.getByRole('combobox', {name: 'Year', exact: true}).selectOption('2012');
  await expect(page.locator('#map-caption')).toContainText('2012');
  await expect(page.locator('#profile-country')).toHaveText('Egypt');
});

test('mobile layout, keyboard controls and automated accessibility review', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('./');
  await expect(page.getByRole('heading', {name: 'Trade imports map'})).toBeVisible();
  await page.getByRole('button', {name: 'Zoom in'}).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#map > g')).toHaveAttribute('transform', /scale\(1.3\)/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const results = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations).toEqual([]);
});

test('food balances, supplier scenario and portfolio expose the selected measures', async ({page}) => {
  await page.goto('./');
  await expect(page.locator('#food-caption')).toContainText('Wheat and products');
  await expect(page.locator('#food-data')).toContainText('Import dependency');
  await expect(page.locator('#scenario-result')).toContainText('764,336');
  await page.getByLabel('Reduction').focus();
  await page.keyboard.press('End');
  await expect(page.locator('#scenario-result')).toContainText('3,057,344');
  await page.getByText('Pilot commodity portfolio', {exact: true}).click();
  await expect(page.getByRole('region', {name: 'Pilot commodity portfolio'})).toBeVisible();
  await page.getByRole('region', {name: 'Pilot commodity portfolio'}).getByRole('button', {name: 'Rice (paddy)'}).click();
  await expect(page.locator('#map-caption')).toContainText('Rice (paddy)');
  await expect(page.locator('#food-caption')).toContainText('Rice and products');
  await expect(page.locator('#food-data')).toContainText('not only Rice (paddy). The same group is shown for Rice; milled.');
});

test('map selection and an empty bilateral filter have a table alternative', async ({page}) => {
  await page.goto('./?country=196&item=15&year=2024&flow=e&measure=q');
  await expect(page.locator('#profile-country')).toHaveText('Seychelles');
  await expect(page.locator('#table')).toContainText('No observations');
  await expect(page.getByRole('button', {name: 'Download CSV'})).toBeDisabled();
  const egypt = page.locator('.country.interactive').filter({hasText: 'Egypt'});
  await egypt.click();
  await expect(page.locator('#profile-country')).toHaveText('Egypt');
});

test('bilateral SVG points reverse for the same two countries when perspective changes', async ({page}) => {
  await page.goto('./?country=68&item=15&year=2024&flow=i&measure=v');
  const link = page.locator('.route').filter({hasText: 'Germany'});
  await expect(link).toHaveAttribute('marker-end', 'url(#arrow)');
  const endpoints = () =>
    link.evaluate((path: SVGPathElement) => {
      const start = path.getPointAtLength(0);
      const end = path.getPointAtLength(path.getTotalLength());
      return [
        [start.x, start.y],
        [end.x, end.y],
      ];
    });
  const incoming = await endpoints();
  await page.getByRole('button', {name: 'Exports', exact: true}).click();
  await expect(page.locator('#map-heading')).toHaveText('Trade exports map');
  const outgoing = await endpoints();
  expect(incoming[0][0]).toBeCloseTo(outgoing[1][0], 2);
  expect(incoming[0][1]).toBeCloseTo(outgoing[1][1], 2);
  expect(incoming[1][0]).toBeCloseTo(outgoing[0][0], 2);
  expect(incoming[1][1]).toBeCloseTo(outgoing[0][1], 2);
});

test('comparisons, mirror diagnostics, unit values and brief use matching observations', async ({page}) => {
  await page.goto('./?country=68&item=15&year=2024&flow=i&measure=v&partner=79');
  await expect(page.getByRole('region', {name: 'Mirror declarations', exact: true})).toBeVisible();
  await expect(page.locator('#mirror-caption')).toContainText('Germany → France');
  await expect(page.getByRole('columnheader', {name: 'Matched USD/t'})).toBeVisible();
  await page.getByText('Compare up to four countries', {exact: true}).click();
  await page.getByLabel('Country 2').selectOption('79');
  const comparison = page.getByRole('region', {name: 'Compare country totals'});
  await expect(comparison).toContainText('France');
  await expect(comparison).toContainText('Germany');
  await page.getByText('Annual values', {exact: true}).click();
  await expect(page.getByRole('region', {name: 'Annual values'})).toContainText('Conditional HHI');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Country brief'}).click();
  expect(await readFile(await (await downloaded).path(), 'utf8')).toContain('France — Wheat — 2024');
});

test('regional tables follow the trade perspective and change map uses a comparable baseline', async ({page}) => {
  await page.goto('./');
  await page.getByText('Regional trade', {exact: true}).click();
  const regional = page.getByRole('region', {name: 'Regional trade shares'});
  await expect(regional).toContainText('Africa');
  await expect(page.locator('#regions-caption')).toContainText('imports');
  await page.getByRole('button', {name: 'Exports', exact: true}).click();
  await expect(page.locator('#regions-caption')).toContainText('exports');
  await page.getByRole('button', {name: 'Change', exact: true}).click();
  await expect(page.locator('#map-caption')).toContainText('2023–2024');
  await expect(page.locator('#legend')).toContainText('symmetric scale centred on zero');
  await expect(page.getByRole('columnheader', {name: 'Previous FAOSTAT flag'})).toBeVisible();
  await page.getByRole('combobox', {name: 'Year', exact: true}).selectOption('2010');
  await expect(page.locator('#legend')).toContainText('No comparable previous-year observations');
});

test('year animation can be started and paused', async ({page}) => {
  await page.clock.install();
  await page.goto('./');
  await expect(page.locator('#profile-item')).toContainText('2024');
  await page.getByRole('button', {name: 'Animate years'}).click();
  await page.clock.fastForward(2300);
  await expect(page.locator('#profile-item')).toContainText('2010');
  await page.getByRole('button', {name: 'Pause year animation'}).click();
  await page.clock.fastForward(2300);
  await expect(page.locator('#profile-item')).toContainText('2010');
});
