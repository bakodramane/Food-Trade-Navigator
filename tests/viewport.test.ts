import assert from 'node:assert/strict';
import {test} from 'node:test';
import {centre, clampView, initialView, maxZoom, panBy, transform, wheelFactor, zoomAt} from '../src/viewport.ts';
import {matchChoice, wrapText} from '../src/text.ts';

/** Screen position (viewBox units) of a map point under a view: centre + pan + zoom × (point − centre). */
const project = (view: ReturnType<typeof initialView>, point: [number, number]) =>
  [0, 1].map(axis => centre[axis] + view.pan[axis] + view.zoom * (point[axis] - centre[axis]));

test('zooming keeps the point under the cursor fixed', () => {
  const cursor: [number, number] = [700, 120];
  const start = {zoom: 1.5, pan: [40, -25] as [number, number]};
  const mapPoint = [0, 1].map(axis => centre[axis] + (cursor[axis] - centre[axis] - start.pan[axis]) / start.zoom) as [number, number];
  const zoomed = zoomAt(start, 1.6, cursor);
  assert.ok(Math.abs(zoomed.zoom - 2.4) < 1e-12);
  project(zoomed, mapPoint).forEach((value, axis) => assert.ok(Math.abs(value - cursor[axis]) < 1e-9));
});

test('the zoom buttons anchor on the centre and keep the existing transform', () => {
  const view = zoomAt(initialView(), 1.3);
  assert.deepEqual(view, {zoom: 1.3, pan: [0, 0]});
  assert.equal(transform(view), 'translate(450 230) scale(1.3) translate(-450 -230)');
});

test('zoom and pan stay within limits', () => {
  assert.equal(zoomAt(initialView(), 100).zoom, maxZoom);
  assert.equal(zoomAt(initialView(), 0.01).zoom, 1);
  assert.deepEqual(panBy(initialView(), 10_000, -10_000).pan, [450, -230]);
  assert.deepEqual(panBy({zoom: 2, pan: [0, 0]}, 10_000, 0).pan, [900, 0]);
  assert.deepEqual(clampView({zoom: Number.NaN, pan: [Number.NaN, 5]}), {zoom: 1, pan: [0, 5]});
});

test('wheel deltas normalise across delta modes and directions', () => {
  assert.ok(wheelFactor(-100, 0) > 1);
  assert.ok(wheelFactor(100, 0) < 1);
  assert.equal(wheelFactor(-3, 1), wheelFactor(-48, 0));
  assert.equal(wheelFactor(-10_000, 0), wheelFactor(-100, 0));
});

test('long export notes wrap at word boundaries without losing words', () => {
  const note = 'Source: FAO. FAOSTAT (TM 2025-12-23, TCL 2026-07-24). Accessed 2026-11-30. CC BY 4.0.';
  const lines = wrapText(note, 30);
  assert.ok(lines.every(line => line.length <= 30));
  assert.equal(lines.join(' '), note);
  assert.deepEqual(wrapText('https://example.org/a-very-long-unbroken-link', 10), ['https://example.org/a-very-long-unbroken-link']);
  assert.deepEqual(wrapText('', 10), []);
});

test('search text resolves to one choice by exact name, then unique prefix, then unique word', () => {
  const choices: [string, string][] = [
    ['68', 'France'],
    ['69', 'French Guyana'],
    ['158', 'Niger'],
    ['159', 'Nigeria'],
    ['27', 'Rice (paddy)'],
    ['31', 'Rice; milled'],
    ['231', 'United States of America'],
  ];
  assert.equal(matchChoice(choices, '  france ', 'en-GB'), '68');
  assert.equal(matchChoice(choices, 'fra', 'en-GB'), '68');
  assert.equal(matchChoice(choices, 'Niger', 'en-GB'), '158');
  assert.equal(matchChoice(choices, 'nige', 'en-GB'), null);
  assert.equal(matchChoice(choices, 'paddy', 'en-GB'), '27');
  assert.equal(matchChoice(choices, 'milled', 'en-GB'), '31');
  assert.equal(matchChoice(choices, 'rice', 'en-GB'), null);
  assert.equal(matchChoice(choices, 'america', 'en-GB'), '231');
  assert.equal(matchChoice(choices, 'fr', 'en-GB'), null);
  assert.equal(matchChoice(choices, '', 'en-GB'), null);
  assert.equal(matchChoice(choices, 'atlantis', 'en-GB'), null);
});
