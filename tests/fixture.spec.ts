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
  expect(image).toContain('<tspan x=');
  expect(image).toContain('Russian Federation</tspan>');
  expect(image).toContain('.map-label text{font-family:Inter');
  expect(image).toContain('Arrow labels in 1,000 USD');
  expect(image).not.toContain('<title>');
});

test('flows map names the countries beside the dots and values the arrows', async ({page}) => {
  const violations = await open(page);
  const shown = (kind: string) => page.locator(`.map-label.${kind}:not([display])`);
  await expect(shown('origin')).toHaveText('Egypt');
  await expect(shown('name').filter({hasText: 'Russian Federation'})).toHaveCount(1);
  // Every arrow has a value label; whether it fits depends on the rendered map size, so only some are shown.
  await expect(page.locator('.map-label.value').filter({hasText: /^3\.9k$/i})).toHaveCount(1);
  expect(await shown('value').count()).toBeGreaterThan(0);
  await expect(page.locator('#legend')).toContainText('Arrow labels in 1,000 USD');
  // Placed labels never overlap each other.
  const boxes = await page
    .locator('.map-label:not([display])')
    .evaluateAll(nodes => nodes.map(node => node.querySelector('text')!.getBoundingClientRect().toJSON() as DOMRect));
  for (const [index, a] of boxes.entries())
    for (const b of boxes.slice(index + 1))
      expect(a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).toBe(false);
  // Labels stay the same size on screen when zoomed in.
  const before = await shown('origin').locator('text').boundingBox();
  await page.getByRole('button', {name: 'Zoom in'}).click();
  const after = await shown('origin').locator('text').boundingBox();
  expect(Math.abs(after!.height - before!.height)).toBeLessThan(1);
  const toggle = page.getByRole('button', {name: 'Labels', exact: true});
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.map-label')).toHaveCount(0);
  await expect(page.locator('#legend')).not.toContainText('Arrow labels');
  await page.getByRole('button', {name: 'Totals', exact: true}).click();
  await expect(toggle).toBeHidden();
  expect(violations).toEqual([]);
});

test('the year-by-year view records as a video and restores the selected year', async ({page}) => {
  test.setTimeout(60_000);
  const violations = await open(page, '?year=2023');
  const record = page.locator('#map-video');
  await expect(record).toBeEnabled();
  // Stopping discards the recording and keeps the selected view.
  await record.click();
  await expect(record).toHaveText('Stop recording');
  await expect(page.locator('form.filters')).toHaveJSProperty('inert', true);
  await record.click();
  await expect(page.getByRole('status')).toContainText('nothing was saved');
  await expect(record).toHaveText('Record video');
  await expect(page.locator('#profile-item')).toContainText('2023');
  // A full recording downloads one video covering every year, then restores the view.
  const downloading = page.waitForEvent('download', {timeout: 45_000});
  await record.click();
  await expect(page.getByRole('status')).toContainText('Recording video: 2021 (1 of 4)');
  await expect(page.locator('#profile-item')).toContainText('2023');
  const video = await downloading;
  expect(video.suggestedFilename()).toMatch(/^faostat-map-animation-15-59-flows-2021-2024\.(mp4|webm)$/);
  const bytes = await readFile(await video.path());
  expect(bytes.length).toBeGreaterThan(1000);
  await expect(page.getByRole('status')).toContainText('Video saved as faostat-map-animation-15-59-flows-2021-2024');
  await expect(page.locator('form.filters')).toHaveJSProperty('inert', false);
  await expect(page).toHaveURL(/year=2023/);
  expect(violations).toEqual([]);
});

test('top 5 card compares the leading partners over time as columns or a race', async ({page}) => {
  test.setTimeout(60_000);
  const violations = await open(page);
  const card = page.locator('#top-five');
  await expect(card.getByRole('heading', {level: 2})).toHaveText('Top 5 suppliers of Egypt over time');
  await expect(page.locator('#top-caption')).toHaveText('Wheat · ranked by 2024 · 1,000 USD · FAOSTAT TM');
  await expect(page.locator('#top-legend button').first()).toHaveText('Russian Federation');
  await expect(page.locator('#top-chart .year-hit')).toHaveCount(4);
  await expect(page.locator('#top-chart .year-band')).toHaveCount(1);
  // Hovering a year lists every country's value for that year.
  await page.locator('#top-chart .year-hit').last().hover();
  await expect(page.locator('#top-tip')).toBeVisible();
  await expect(page.locator('#top-tip')).toContainText('2024');
  await expect(page.locator('#top-tip')).toContainText('3,900');
  const csv = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Download data (CSV)'}).click();
  const table = await readFile(await (await csv).path(), 'utf8');
  expect(table).toContain('"FAOSTAT TM"');
  expect(table).toContain('2024,1,"185","Russian Federation",3900,"1000 USD","A","yes"');
  const svgDownload = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Download chart (SVG)'}).click();
  const file = await svgDownload;
  expect(file.suggestedFilename()).toBe('faostat-top5-columns-15-59-partners-iv-2024.svg');
  const image = await readFile(await file.path(), 'utf8');
  expect(image).toContain('Top 5 suppliers of Egypt over time');
  expect(image).toContain('>Russian Federation<');
  expect(image).toContain('SYNTHETIC TEST FIXTURE');
  expect(image).toContain('Source: FAO. FAOSTAT');
  // The race re-ranks each year, has its own year control and names every bar.
  await card.getByRole('button', {name: 'Race', exact: true}).click();
  await expect(page.locator('#race-controls')).toBeVisible();
  await expect(page.locator('#top-chart .race-bar')).toHaveCount(5);
  await expect(page.locator('#top-chart')).toContainText('Russian Federation');
  await page.locator('#race-year').fill('2021');
  await expect(page.locator('#race-output')).toHaveText('2021');
  await page.getByRole('button', {name: 'Play the race'}).click();
  await expect(page.locator('#race-output')).toHaveText('2022', {timeout: 5_000});
  await page.getByRole('button', {name: 'Pause the race'}).click();
  // Totals rank reporting countries worldwide; a legend entry selects that country.
  await page.getByRole('button', {name: 'Totals', exact: true}).click();
  await expect(card.getByRole('heading', {level: 2})).toHaveText('Top 5 importing countries over time');
  await expect(page.locator('#top-caption')).toContainText('FAOSTAT TCL');
  await page.locator('#top-legend button').filter({hasText: 'France'}).click();
  await expect(page.locator('#profile-country')).toHaveText('France');
  expect(violations).toEqual([]);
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

test('French interface translates the UI, keeps data labels and survives a language switch', async ({page}) => {
  await page.goto('./?lang=fr');
  await expect(page.getByRole('status')).toContainText('Jeu de test synthétique');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.getByRole('heading', {name: 'Carte des importations'})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Principaux fournisseurs', exact: true})).toBeVisible();
  await expect(page.locator('#leaders button').first()).toContainText('Russian Federation');
  await expect(page.locator('#trend-summary')).toContainText('Taux de croissance annuel composé 2021–2024');
  await page.locator('#leaders button').first().click();
  await expect(page).toHaveURL(/partner=185/);
  await expect(page).toHaveURL(/lang=fr/);
  await expect(page.getByRole('region', {name: 'Déclarations miroirs', exact: true})).toContainText('3\u202f900');
  const csv = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Télécharger le CSV'}).click();
  const table = await readFile(await (await csv).path(), 'utf8');
  expect(table).toContain('"imports","59","Egypt","185","Russian Federation","country",3900,"1000 USD","A"');
  const results = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations).toEqual([]);
  const english = page.getByRole('link', {name: 'English'});
  await expect(english).toHaveAttribute('lang', 'en');
  await english.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await expect(page.getByRole('heading', {name: 'Trade imports map'})).toBeVisible();
  await expect(page).toHaveURL(/partner=185/);
  await expect(page).not.toHaveURL(/lang=/);
});

test('map pans by dragging and zooms with Ctrl + wheel without selecting a country', async ({page}) => {
  await open(page);
  const layer = page.locator('#map > g.viewport');
  await expect(layer).toHaveAttribute('transform', 'translate(450 230) scale(1) translate(-450 -230)');
  const box = (await page.locator('#map').boundingBox())!;
  const [x, y] = [box.x + box.width * 0.5, box.y + box.height * 0.5];
  await page.mouse.wheel(0, -300);
  await expect(layer).toHaveAttribute('transform', /scale\(1\)/);
  await page.mouse.move(x, y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await expect(layer).not.toHaveAttribute('transform', /scale\(1\)/);
  await expect(page.locator('#map')).toHaveClass(/zoomed/);
  const zoomed = await layer.getAttribute('transform');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 20, {steps: 5});
  await page.mouse.up();
  await expect(layer).not.toHaveAttribute('transform', zoomed!);
  await expect(page.locator('#profile-country')).toHaveText('Egypt');
  await expect(page).not.toHaveURL(/country=/);
  await page.getByRole('button', {name: 'Reset map position'}).click();
  await expect(layer).toHaveAttribute('transform', 'translate(450 230) scale(1) translate(-450 -230)');
});

test('search fields list every name on focus and apply a picked suggestion at once', async ({page}) => {
  await open(page);
  const country = page.getByLabel('Reporting country');
  await expect(country).toHaveValue('Egypt');
  await country.click();
  // Browsers filter suggestions by the text in the box, so it must be empty to list every country.
  await expect(country).toHaveValue('');
  await expect(country).toHaveAttribute('placeholder', 'Egypt');
  await page.getByRole('heading', {name: 'Trade imports map'}).click();
  await expect(country).toHaveValue('Egypt');
  await expect(page.locator('#profile-country')).toHaveText('Egypt');
  // A suggestion pick replaces the value with an insertReplacementText input event.
  await country.click();
  await country.evaluate((input: HTMLInputElement) => {
    input.value = 'France';
    input.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertReplacementText'}));
  });
  await expect(page.locator('#profile-country')).toHaveText('France');
  await expect(page).toHaveURL(/country=68/);
  const commodity = page.getByLabel('Commodity');
  await commodity.click();
  await expect(commodity).toHaveValue('');
  await commodity.fill('mai');
  await commodity.press('Enter');
  await expect(page.locator('#map-caption')).toContainText('Maize (corn)');
  await expect(commodity).toHaveValue('Maize (corn)');
  await commodity.press('Escape');
  await expect(commodity).toHaveValue('Maize (corn)');
});
