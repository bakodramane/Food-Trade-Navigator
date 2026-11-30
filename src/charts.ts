// SVG charts for the "Top 5 over time" card: grouped columns by year and a bar-chart race.
// Colours follow the area (topfive.colourSlots); all text uses ink colours, never series colours.
// Presentation attributes are set on every mark, so an exported SVG or video frame renders the same.
import {labelFont, labelLines, textWidth} from './labels';
import {svg} from './map';
import {interpolateRace, niceTicks} from './topfive';
import type {RaceRow, Series} from './topfive';

/** Validated categorical palette for a white surface: fixed order, never cycled (see docs/plans). */
export const categorical = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
/** Race bars for areas beyond the palette; every race bar is also named. */
export const otherColour = '#a3ada6';
const ink = {primary: '#1d3228', secondary: '#52645a', faint: '#c3cec5', grid: '#e2e9e0', axis: '#c9d4ca', band: '#eef4ef'};
const width = 900;

export type Entity = {code: string; name: string; colour: string};

function label(content: string, attrs: Record<string, string | number>) {
  const node = svg('text', {'font-family': labelFont, ...attrs});
  node.textContent = content;
  return node;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** A column with a 4-unit rounded data end and a square baseline. */
function column(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${round(x)} ${round(y + h)}V${round(y + r)}Q${round(x)} ${round(y)} ${round(x + r)} ${round(y)}H${round(x + w - r)}Q${round(x + w)} ${round(y)} ${round(x + w)} ${round(y + r)}V${round(y + h)}Z`;
}

/** A bar growing right from the baseline, with a rounded data end. */
function bar(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, h / 2, w);
  return `M${round(x)} ${round(y)}H${round(x + w - r)}Q${round(x + w)} ${round(y)} ${round(x + w)} ${round(y + r)}V${round(y + h - r)}Q${round(x + w)} ${round(y + h)} ${round(x + w - r)} ${round(y + h)}H${round(x)}Z`;
}

/** Legend rows for exported charts (the page shows an HTML legend instead). */
function legendRows(entities: Entity[], left: number, right: number) {
  const rows: {entity: Entity; x: number; row: number}[] = [];
  let x = left;
  let row = 0;
  for (const entity of entities) {
    const itemWidth = 14 + textWidth(entity.name, 11) + 18;
    if (x > left && x + itemWidth > right) {
      x = left;
      row++;
    }
    rows.push({entity, x, row});
    x += itemWidth;
  }
  return rows;
}

export type ColumnsOptions = {
  years: number[];
  /** Year marked with a band; it follows the year selector and playback. */
  highlight: number;
  entities: Entity[];
  series: Series;
  tick: (value: number) => string;
  /** Draw the legend inside the SVG, for downloads and video frames. */
  legend?: boolean;
};

/** Grouped columns: one group per year, one column per area, on a shared zero-based axis. */
export function drawColumns(root: SVGSVGElement, {years, highlight, entities, series, tick, legend = false}: ColumnsOptions) {
  const left = 62;
  const right = 8;
  const items = legend ? legendRows(entities, left, width - right) : [];
  const legendHeight = items.length ? 18 * (items.at(-1)!.row + 1) + 10 : 0;
  const top = 16 + legendHeight;
  const bottom = 26;
  const height = 250 + legendHeight;
  root.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const baseline = height - bottom;
  const values = entities.flatMap(entity => years.map(year => series.get(entity.code)?.get(year)?.value ?? 0));
  const ticks = niceTicks(Math.max(0, ...values));
  const max = ticks.at(-1)!;
  const y = (value: number) => baseline - (Math.max(0, value) / max) * (baseline - top);
  const band = (width - left - right) / years.length;
  const count = Math.max(1, entities.length);
  const thickness = Math.max(1, Math.min(24, (band * 0.8 - 2 * (count - 1)) / count));
  const group = count * thickness + 2 * (count - 1);
  const nodes: SVGElement[] = [];
  const index = years.indexOf(highlight);
  if (index >= 0)
    nodes.push(
      svg('rect', {
        x: left + index * band,
        y: top - 8,
        width: band,
        height: baseline - top + 30,
        rx: 5,
        fill: ink.band,
        class: 'year-band',
      }),
    );
  for (const value of ticks.slice(1))
    nodes.push(svg('line', {x1: left, x2: width - right, y1: y(value), y2: y(value), stroke: ink.grid, 'stroke-width': 1}));
  for (const value of ticks)
    nodes.push(label(tick(value), {x: left - 8, y: y(value) + 3.5, 'text-anchor': 'end', 'font-size': 10, fill: ink.secondary}));
  const every = band >= 34 ? 1 : 2;
  years.forEach((year, yearIndex) => {
    const start = left + yearIndex * band + (band - group) / 2;
    entities.forEach((entity, entityIndex) => {
      const value = series.get(entity.code)?.get(year)?.value;
      if (value == null || value <= 0) return;
      const top = y(value);
      nodes.push(svg('path', {d: column(start + entityIndex * (thickness + 2), top, thickness, baseline - top), fill: entity.colour}));
    });
    if (yearIndex % every === 0 || year === highlight) {
      const current = year === highlight;
      nodes.push(
        label(String(year), {
          x: left + (yearIndex + 0.5) * band,
          y: baseline + 16,
          'text-anchor': 'middle',
          'font-size': 10.5,
          'font-weight': current ? 700 : 400,
          fill: current ? ink.primary : ink.secondary,
        }),
      );
    }
  });
  nodes.push(svg('line', {x1: left, x2: width - right, y1: baseline, y2: baseline, stroke: ink.axis, 'stroke-width': 1}));
  for (const {entity, x, row} of items) {
    nodes.push(svg('rect', {x, y: 6 + row * 18, width: 10, height: 10, rx: 2, fill: entity.colour}));
    nodes.push(label(entity.name, {x: x + 14, y: 15 + row * 18, 'font-size': 11, fill: ink.primary}));
  }
  // Each year's whole band is the hover target, so the pointer never has to land on a thin column.
  years.forEach((year, yearIndex) =>
    nodes.push(
      svg('rect', {
        x: left + yearIndex * band,
        y: top,
        width: band,
        height: baseline - top,
        fill: 'transparent',
        class: 'year-hit',
        'data-year': year,
      }),
    ),
  );
  root.replaceChildren(...nodes);
}

/**
 * One tooltip per year for the column chart, listing every area. It enhances and never gates:
 * the same values are in the table view.
 */
export function columnsTooltip(root: SVGSVGElement, tip: HTMLElement, content: (year: number) => Node[]) {
  const hide = () => {
    tip.hidden = true;
    delete tip.dataset.year;
  };
  root.addEventListener('pointermove', event => {
    const target = event.target instanceof Element ? event.target.closest('.year-hit') : null;
    if (!target) return hide();
    const year = target.getAttribute('data-year')!;
    if (tip.dataset.year !== year) {
      tip.replaceChildren(...content(Number(year)));
      tip.dataset.year = year;
    }
    tip.hidden = false;
    const frame = tip.offsetParent?.getBoundingClientRect() ?? root.getBoundingClientRect();
    // The chart scrolls sideways on narrow screens; the tooltip is positioned within the scrolled content.
    const x = event.clientX - frame.left + (tip.offsetParent?.scrollLeft ?? 0);
    const y = event.clientY - frame.top;
    const left = x + 16 + tip.offsetWidth > frame.width ? x - 16 - tip.offsetWidth : x + 16;
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = `${Math.max(0, y - tip.offsetHeight / 2)}px`;
  });
  root.addEventListener('pointerleave', hide);
}

export type RaceOptions = {
  rows: RaceRow[];
  year: number;
  /** Common scale for every year, so bar lengths compare across time. */
  max: number;
  count: number;
  entity: (code: string) => Entity;
  value: (value: number) => string;
  describe: (code: string, year: number) => string;
  empty: string;
};
const race = {left: 206, right: 92, top: 12, row: 44, thickness: 24};
const raceState = new WeakMap<SVGSVGElement, {rows: RaceRow[]; frame: number}>();

function paintRace(root: SVGSVGElement, {rows, year, max, count, entity, value, describe, empty}: RaceOptions) {
  const height = race.top + count * race.row + 40;
  root.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const span = width - race.left - race.right;
  const nodes: SVGElement[] = [
    svg('line', {x1: race.left, x2: race.left, y1: race.top - 6, y2: race.top + count * race.row - 8, stroke: ink.axis, 'stroke-width': 1}),
  ];
  for (const row of [...rows].sort((a, b) => b.rank - a.rank)) {
    if (row.opacity <= 0.01) continue;
    const area = entity(row.code);
    const length = Math.max(0, (row.value / (max || 1)) * span);
    const group = svg('g', {
      transform: `translate(0 ${round(race.top + row.rank * race.row)})`,
      opacity: round(row.opacity),
      class: 'race-bar',
    });
    const title = svg('title');
    title.textContent = describe(row.code, year);
    const lines = labelLines(area.name, 26);
    const size = lines.length > 1 ? 10.5 : 12;
    const name = label('', {x: race.left - 10, 'text-anchor': 'end', 'font-size': size, 'font-weight': 600, fill: ink.primary});
    lines.forEach((line, index) => {
      const tspan = svg('tspan', {x: race.left - 10, y: round(race.thickness / 2 + 4 + (index - (lines.length - 1) / 2) * size * 1.15)});
      tspan.textContent = line;
      name.append(tspan);
    });
    group.append(
      title,
      name,
      svg('path', {d: bar(race.left, 0, Math.max(length, 1), race.thickness), fill: area.colour}),
      label(value(row.value), {
        x: round(race.left + length + 6),
        y: race.thickness / 2 + 4,
        'font-size': 11.5,
        fill: ink.secondary,
        'font-variant-numeric': 'tabular-nums',
      }),
    );
    nodes.push(group);
  }
  if (!rows.some(row => row.opacity > 0.01))
    nodes.push(label(empty, {x: race.left + 12, y: race.top + race.row, 'font-size': 12, fill: ink.secondary}));
  nodes.push(
    label(String(year), {x: width - 10, y: height - 12, 'text-anchor': 'end', 'font-size': 40, 'font-weight': 700, fill: ink.faint}),
  );
  root.replaceChildren(...nodes);
}

/** Draw the race for a year; with `animate`, bars move and resize from the previous year over 650 ms. */
export function drawRace(root: SVGSVGElement, options: RaceOptions, animate: boolean) {
  const previous = raceState.get(root);
  if (previous?.frame) cancelAnimationFrame(previous.frame);
  const state = {rows: options.rows, frame: 0};
  raceState.set(root, state);
  if (!animate || !previous || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    paintRace(root, options);
    return;
  }
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / 650);
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    paintRace(root, {...options, rows: interpolateRace(previous.rows, options.rows, eased, options.count)});
    state.frame = t < 1 ? requestAnimationFrame(step) : 0;
  };
  state.frame = requestAnimationFrame(step);
}
