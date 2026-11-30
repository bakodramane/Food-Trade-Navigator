import assert from 'node:assert/strict';
import {test} from 'node:test';
import {labelLines, labelSize, placeLabels, textWidth, toScreen} from '../src/labels.ts';
import type {Box, LabelCandidate, Obstacle} from '../src/labels.ts';
import {initialView} from '../src/viewport.ts';

const bounds: Box = {left: 0, top: 25, right: 900, bottom: 470};
const name = (id: string, point: [number, number], text = 'Country'): LabelCandidate => ({
  id,
  kind: 'name',
  point,
  lines: [text],
  radius: 3.1,
});

/** On-screen box of a placed label, for overlap checks. */
function box(candidate: LabelCandidate, placement: NonNullable<ReturnType<typeof placeLabels>[number]>, zoom = 1, scale = 1): Box {
  const [x, y] = toScreen({zoom, pan: [0, 0]}, candidate.point);
  const size = labelSize[candidate.kind] * scale;
  const width = Math.max(...candidate.lines.map(line => textWidth(line, size)));
  const left = x + placement.dx * scale - (placement.anchor === 'start' ? 0 : placement.anchor === 'middle' ? width / 2 : width);
  const top = y + placement.dy * scale - 0.74 * size;
  return {left, top, right: left + width, bottom: top + (candidate.lines.length - 1) * placement.lineHeight * scale + 0.98 * size};
}
const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test('a lone label sits to the right of its dot, clear of the dot', () => {
  const [placement] = placeLabels([name('n:1', [400, 200])], [{id: 'n:1', point: [400, 200], radius: 3.1}], initialView(), bounds);
  assert.ok(placement);
  assert.equal(placement.anchor, 'start');
  assert.ok(placement.dx >= 3.1 + 4 - 1e-9);
});

test('labels near the right edge flip to the left instead of leaving the map', () => {
  const [placement] = placeLabels([name('n:1', [880, 200], 'New Zealand')], [], initialView(), bounds);
  assert.ok(placement);
  assert.equal(placement.anchor, 'end');
});

test('crowded labels never overlap; lower priorities are hidden first', () => {
  const candidates = Array.from({length: 12}, (_, index) => name(`n:${index}`, [450 + (index % 3) * 4, 200 + Math.floor(index / 3) * 4]));
  const obstacles: Obstacle[] = candidates.map(({id, point}) => ({id, point, radius: 3.1}));
  const placements = placeLabels(candidates, obstacles, initialView(), bounds);
  assert.ok(placements[0], 'the highest priority label is always placed when it fits');
  assert.ok(
    placements.some(placement => placement === null),
    'some crowded labels are hidden',
  );
  const boxes = placements.flatMap((placement, index) => (placement ? [box(candidates[index], placement)] : []));
  for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) assert.ok(!overlap(boxes[a], boxes[b]));
});

test('zooming in spreads the anchors so more labels fit, at the same on-screen size', () => {
  const candidates = Array.from({length: 8}, (_, index) => name(`n:${index}`, [440 + index * 3, 220 + index * 2]));
  const visible = (zoom: number) =>
    placeLabels(candidates, [], {zoom, pan: [0, 0]}, {left: -1e4, top: -1e4, right: 1e4, bottom: 1e4}).filter(Boolean).length;
  assert.ok(visible(5) > visible(1));
});

test('labels avoid other dots but not their own', () => {
  const label = name('n:1', [400, 200], 'Egypt');
  const blocking: Obstacle = {id: 'n:2', point: [412, 200], radius: 3.1};
  const [placement] = placeLabels([label], [{id: 'n:1', point: [400, 200], radius: 3.1}, blocking], initialView(), bounds);
  assert.ok(placement);
  assert.notEqual(placement.anchor, 'start');
});

test('a larger label scale keeps local offsets and enlarges the on-screen box', () => {
  const label = name('n:1', [400, 200], 'Egypt');
  const [normal] = placeLabels([label], [], initialView(), bounds, 1);
  const [large] = placeLabels([label], [], initialView(), bounds, 2);
  assert.ok(normal && large);
  const small = box(label, normal);
  const big = box(label, large, 1, 2);
  assert.ok(big.right - big.left > 1.9 * (small.right - small.left));
});

test('an arrow value is hidden when its country name is hidden', () => {
  const crowded = name('n:2', [400, 200], 'Blocked');
  const value: LabelCandidate = {id: 'v:2', kind: 'value', point: [300, 300], lines: ['7'], requires: 'n:2'};
  const wall: Box = {left: 0, top: 0, right: 900, bottom: 260};
  const [first, second] = placeLabels([crowded, value], [], initialView(), bounds, 1, [wall]);
  assert.equal(first, null);
  assert.equal(second, null);
  const [shown, kept] = placeLabels([crowded, value], [], initialView(), bounds);
  assert.ok(shown && kept);
});

test('reserved areas such as the map buttons stay clear of labels', () => {
  const label = name('n:1', [60, 100], 'Canada');
  const buttons: Box = {left: 0, top: 25, right: 60, bottom: 200};
  const [placement] = placeLabels([label], [], initialView(), bounds, 1, [buttons]);
  assert.ok(placement);
  assert.notEqual(placement.anchor, 'end');
  assert.ok(box(label, placement).left >= 60);
});

test('value labels prefer to sit above the arrow midpoint', () => {
  const [placement] = placeLabels([{id: 'v:1', kind: 'value', point: [300, 300], lines: ['3.9K']}], [], initialView(), bounds);
  assert.ok(placement);
  assert.equal(placement.anchor, 'middle');
  assert.ok(placement.dy < 0);
});

test('long official names wrap onto balanced lines instead of being shortened', () => {
  assert.deepEqual(labelLines('Egypt'), ['Egypt']);
  const lines = labelLines('United Kingdom of Great Britain and Northern Ireland');
  assert.equal(lines.join(' '), 'United Kingdom of Great Britain and Northern Ireland');
  assert.ok(lines.length >= 2 && lines.length <= 3);
  assert.deepEqual(labelLines('Iran (Islamic Republic of)'), ['Iran (Islamic', 'Republic of)']);
});
