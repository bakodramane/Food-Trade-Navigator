import {geoEqualEarth, geoGraticule10, geoInterpolate, geoPath} from 'd3-geo';
import type {FeatureCollection, Geometry, LineString} from 'geojson';
import type {Area} from './data';
import {read} from './data';
import {labelFont, labelLines, labelSize, labelWeight, placeLabels} from './labels';
import type {LabelCandidate, Obstacle} from './labels';
import {wrapText} from './text';
import {transform} from './viewport';
import type {View} from './viewport';

type Properties = {id: string; label: string; point: [number, number]};
type World = FeatureCollection<Geometry, Properties>;
const svgNS = 'http://www.w3.org/2000/svg';

export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const element = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
  return element;
}

const worldValid = (value: unknown): value is World =>
  !!value && typeof value === 'object' && (value as World).type === 'FeatureCollection' && Array.isArray((value as World).features);

const projection = geoEqualEarth().scale(145).translate([450, 255]).precision(0.25);
const path = geoPath(projection);
export const loadWorld = () => read('world.json', worldValid);

type MapOptions = {
  world: World;
  areas: Record<string, Area>;
  reporter: string;
  partner: string;
  /** Mapped links, largest first; `name` and `valueText` are the label texts, formatted by the caller. */
  flows: {code: string; value: number; name: string; valueText: string}[];
  /** Show country names beside the dots and values beside the arrows (flows view only). */
  labels: boolean;
  reporterName: string;
  /** Elements drawn over the map (such as the zoom buttons) that labels must not hide behind. */
  avoid?: () => Element[];
  national: Map<string, number>;
  totals: boolean;
  change: boolean;
  importing: boolean;
  scale: string;
  view: View;
  describe: (code: string, mode: 'national' | 'bilateral') => string;
  onSelect: (code: string) => void;
  onPartner: (code: string) => void;
};
const shades = ['#d8eada', '#b4d7b9', '#7db88c', '#479a69', '#236b4b'];
export const colours = shades;
export const diverging = ['#a7492c', '#d68667', '#edf1eb', '#78af91', '#26714f'];
/** Hatched fill for areas without an eligible observation; distinct from every palette step. */
export const missingColour = '#eef1ec';
export const hatchColour = '#b8c2b9';
export const noDataFill = 'url(#no-data)';
/** Negative national totals are corrections; they are kept out of the nonnegative sequential palette. */
export const negativeColour = '#9aa59c';
const routeColours = {arrow: '#36825f', 'arrow-selected': '#a94d22'};

export function drawMap(root: SVGSVGElement, settings: MapOptions) {
  const {world, areas, reporter, partner, flows, national, totals, change, importing, scale} = settings;
  const byIso = new Map(
    Object.entries(areas)
      .filter(([, area]) => area.iso && area.kind === 'country')
      .map(([code, area]) => [area.iso, code]),
  );
  const points = new Map(world.features.map(({properties}) => [properties.id, properties.point]));
  const defs = svg('defs');
  // One marker per colour: context-stroke is not supported by every browser,
  // and a black fallback arrowhead would hide which link is selected.
  for (const [id, colour] of Object.entries(routeColours)) {
    const arrow = svg('marker', {
      id,
      viewBox: '0 0 10 10',
      refX: 9,
      refY: 5,
      markerWidth: 8,
      markerHeight: 8,
      orient: 'auto',
      markerUnits: 'userSpaceOnUse',
    });
    arrow.append(svg('path', {d: 'M 0 0 L 10 5 L 0 10 z', fill: colour}));
    defs.append(arrow);
  }
  const hatch = svg('pattern', {id: 'no-data', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'});
  hatch.append(
    svg('rect', {width: 6, height: 6, fill: missingColour}),
    svg('line', {x1: 0, y1: 0, x2: 0, y2: 6, stroke: hatchColour, 'stroke-width': 2}),
  );
  defs.append(hatch);
  const layer = svg('g', {class: 'viewport', transform: transform(settings.view)});
  root.replaceChildren(defs, layer);
  labelState.delete(root);
  layer.append(svg('path', {d: path(geoGraticule10()) ?? '', class: 'graticule'}));
  const highest = Math.max(0, ...[...national.values()].map(value => (change ? Math.abs(value) : value)));
  const scaled = (value: number) => (scale === 'log' ? Math.log1p(value) : value);

  for (const feature of world.features) {
    const code = byIso.get(feature.properties.id);
    const value = code ? national.get(code) : undefined;
    const magnitude = value === undefined ? 0 : value / (highest || 1);
    const changeBin = magnitude === 0 ? 2 : magnitude < -0.5 ? 0 : magnitude < 0 ? 1 : magnitude <= 0.5 ? 3 : 4;
    const shade =
      value === undefined
        ? noDataFill
        : change
          ? diverging[changeBin]
          : value < 0
            ? negativeColour
            : shades[Math.min(4, Math.floor((5 * scaled(value)) / (scaled(highest) || 1)))];
    const country = svg('path', {
      d: path(feature) ?? '',
      class: code === reporter ? 'country selected' : 'country',
      fill: totals ? shade : code === reporter ? '#28704f' : '#dce5d9',
    });
    const title = svg('title');
    title.textContent = code ? settings.describe(code, 'national') : feature.properties.label;
    country.append(title);
    if (code) {
      country.classList.add('interactive');
      country.addEventListener('click', () => settings.onSelect(code));
    }
    layer.append(country);
  }

  if (totals) return;
  const origin = points.get(areas[reporter]?.iso ?? '');
  if (!origin) return;
  const max = Math.max(1, ...flows.map(flow => flow.value));
  const candidates: LabelCandidate[] = [];
  const obstacles: Obstacle[] = [];
  const originPoint = projection(origin);
  if (originPoint) {
    candidates.push({id: `o:${reporter}`, kind: 'origin', point: originPoint, lines: labelLines(settings.reporterName), radius: 10});
    obstacles.push({id: `o:${reporter}`, point: originPoint, radius: 10});
  }
  // The selected partner is labelled first, then partners by value, each name before its value.
  const ordered = [...flows.filter(flow => flow.code === partner), ...flows.filter(flow => flow.code !== partner)];
  const labelled = new Map<string, LabelCandidate[]>();
  for (const flow of [...flows].reverse()) {
    const endpoint = points.get(areas[flow.code]?.iso ?? '');
    if (!endpoint || flow.code === reporter) continue;
    const curve = geoInterpolate(...((importing ? [endpoint, origin] : [origin, endpoint]) as [[number, number], [number, number]]));
    const line: LineString = {type: 'LineString', coordinates: Array.from({length: 25}, (_, i) => curve(0.035 + (i * 0.93) / 24))};
    const middle = projection(curve(0.5));
    const route = svg('path', {
      d: path(line) ?? '',
      class: 'route',
      'marker-end': flow.code === partner ? 'url(#arrow-selected)' : 'url(#arrow)',
      'stroke-width': 0.9 + 3.4 * Math.sqrt(flow.value / max),
      stroke: flow.code === partner ? routeColours['arrow-selected'] : routeColours.arrow,
    });
    const title = svg('title');
    title.textContent = settings.describe(flow.code, 'bilateral');
    route.append(title);
    route.addEventListener('click', () => settings.onPartner(flow.code));
    layer.append(route);
    const point = projection(endpoint);
    if (point) {
      const dot = svg('circle', {cx: point[0], cy: point[1], r: 3.1, class: 'partner-dot'});
      const label = svg('title');
      label.textContent = settings.describe(flow.code, 'bilateral');
      dot.append(label);
      dot.addEventListener('click', () => settings.onPartner(flow.code));
      layer.append(dot);
      obstacles.push({id: `n:${flow.code}`, point, radius: 3.1});
    }
    labelled.set(flow.code, [
      ...(point ? [{id: `n:${flow.code}`, kind: 'name' as const, point, lines: labelLines(flow.name), radius: 3.1}] : []),
      ...(middle
        ? [
            {
              id: `v:${flow.code}`,
              kind: 'value' as const,
              point: middle,
              lines: [flow.valueText],
              requires: point ? `n:${flow.code}` : undefined,
            },
          ]
        : []),
    ]);
  }
  if (originPoint) {
    layer.append(
      svg('circle', {cx: originPoint[0], cy: originPoint[1], r: 10, class: 'origin-ring'}),
      svg('circle', {cx: originPoint[0], cy: originPoint[1], r: 5.6, class: 'origin-dot'}),
    );
  }
  if (!settings.labels) return;
  for (const flow of ordered) candidates.push(...(labelled.get(flow.code) ?? []));
  const group = svg('g', {class: 'map-labels'});
  const nodes = candidates.map(candidate => {
    const code = candidate.id.slice(2);
    const selected = code === partner && candidate.kind !== 'origin' ? ' selected' : '';
    const node = svg('g', {class: `map-label ${candidate.kind}${selected}`});
    const text = svg('text', {
      'font-size': labelSize[candidate.kind],
      'font-weight': labelWeight[candidate.kind],
      'font-family': labelFont,
    });
    for (const line of candidate.lines) {
      const tspan = svg('tspan');
      tspan.textContent = line;
      text.append(tspan);
    }
    node.append(text);
    group.append(node);
    return node;
  });
  layer.append(group);
  labelState.set(root, {candidates, obstacles, nodes, view: settings.view, scale: 1, avoid: settings.avoid ?? (() => [])});
  layoutLabels(root, settings.view);
}

type LabelState = {
  candidates: LabelCandidate[];
  obstacles: Obstacle[];
  nodes: SVGGElement[];
  view: View;
  scale: number;
  /** On-page elements drawn over the map, such as the zoom buttons. */
  avoid: () => Element[];
};
const labelState = new WeakMap<SVGSVGElement, LabelState>();
const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Labels keep a readable on-screen size on narrow screens, where the map is drawn small.
 * Exports use scale 1, since their size depends only on the 900-unit viewBox.
 */
function displayScale(root: SVGSVGElement) {
  const matrix = root.getScreenCTM?.();
  const pixelsPerUnit = matrix ? Math.hypot(matrix.a, matrix.b) : 0;
  return pixelsPerUnit > 0 ? Math.min(2.4, Math.max(1, 0.95 / pixelsPerUnit)) : 1;
}

/** Boxes of elements drawn over the map, in viewBox units. */
function reservedBoxes(root: SVGSVGElement, elements: Element[]) {
  const matrix = root.getScreenCTM?.()?.inverse();
  if (!matrix) return [];
  return elements.flatMap(element => {
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return [];
    const [a, b] = [new DOMPoint(rect.left, rect.top), new DOMPoint(rect.right, rect.bottom)].map(point => point.matrixTransform(matrix));
    return [{left: a.x, top: a.y, right: b.x, bottom: b.y}];
  });
}

/**
 * Place every label for the current view; labels keep their on-screen size at any zoom.
 * `onPage` is false for exports, which have no buttons drawn over the map.
 */
function layoutLabels(root: SVGSVGElement, view: View, scale = displayScale(root), onPage = true) {
  const state = labelState.get(root);
  if (!state) return;
  state.view = view;
  state.scale = scale;
  const [x, y, width, height] = (root.getAttribute('viewBox') ?? '0 25 900 445').split(' ').map(Number);
  const bounds = {left: x + 2, top: y + 2, right: x + width - 2, bottom: y + height - 2};
  const reserved = onPage ? reservedBoxes(root, state.avoid()) : [];
  placeLabels(state.candidates, state.obstacles, view, bounds, scale, reserved).forEach((placement, index) => {
    const node = state.nodes[index];
    if (!placement) {
      node.setAttribute('display', 'none');
      return;
    }
    const [px, py] = state.candidates[index].point;
    node.removeAttribute('display');
    node.setAttribute('transform', `translate(${round(px)} ${round(py)}) scale(${Math.round((scale / view.zoom) * 1e4) / 1e4})`);
    const text = node.firstElementChild!;
    text.setAttribute('text-anchor', placement.anchor);
    [...text.children].forEach((line, row) => {
      line.setAttribute('x', String(round(placement.dx)));
      line.setAttribute('y', String(round(placement.dy + row * placement.lineHeight)));
    });
  });
}

/** Move the rendered map without rebuilding it, so dragging and zooming stay responsive. */
export function applyView(root: SVGSVGElement, view: View) {
  root.querySelector(':scope > g.viewport')?.setAttribute('transform', transform(view));
  root.classList.toggle('zoomed', view.zoom > 1);
  layoutLabels(root, view);
}

/** Map styles inlined into exported SVGs, mirroring the on-screen stylesheet. */
const exportStyles = `.graticule{stroke:#dae6dc;stroke-width:.65;fill:none}
.country{stroke:#fafcf8;stroke-width:.65}.country.selected{stroke:#184a33;stroke-width:1.8}
.route{fill:none;opacity:.74;stroke-linecap:round}
.partner-dot,.origin-dot{fill:#256d4a;stroke:#fff;stroke-width:1.2}.origin-ring{fill:#fff9;stroke:#2a7250;stroke-width:1}
.heading,.subtitle,.source{font-family:${labelFont}}.heading{fill:#1d3228}.subtitle,.source{fill:#53655b}
.map-label text{font-family:${labelFont};paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round;stroke-opacity:.92}
.map-label.name text{fill:#1d3228}.map-label.origin text{fill:#184a33}
.map-label.value text{fill:#1f5c40;font-variant-numeric:tabular-nums}.map-label.selected text{fill:#8f3f1b}
.stamp{font-family:${labelFont};fill:#184a33;fill-opacity:.85;paint-order:stroke;stroke:#fff;stroke-width:6px;stroke-linejoin:round;font-variant-numeric:tabular-nums}`;

type ExportOptions = {
  /** Large text drawn in the lower-left corner, such as the year of a video frame. */
  stamp?: string;
  /** Stylesheet for the exported content; defaults to the map styles. */
  styles?: string;
};

/**
 * Serialise the rendered map (or another SVG chart) as a standalone SVG with a title, legend
 * description, source and vintage, so a downloaded image cannot be separated from its provenance.
 */
export function exportSvg(root: SVGSVGElement, title: string, subtitle: string, notes: string[], options: ExportOptions = {}) {
  const [x, y, width, height] = (root.getAttribute('viewBox') ?? '0 25 900 445').split(' ').map(Number);
  const top = 48;
  const lineHeight = 15;
  // About 5.6 units per character at 10 units: wrap so long provenance notes stay inside the image.
  const lines = notes.flatMap(note => wrapText(note, Math.floor((width - 24) / 5.6)));
  const bottom = 14 + lines.length * lineHeight;
  const output = svg('svg', {viewBox: `${x} ${y - top} ${width} ${height + top + bottom}`, width, height: height + top + bottom});
  const style = svg('style');
  style.textContent = `${exportStyles}\n${options.styles ?? ''}`;
  const heading = svg('text', {x: x + 12, y: y - top + 22, 'font-size': 16, 'font-weight': 700, class: 'heading'});
  heading.textContent = title;
  const detail = svg('text', {x: x + 12, y: y - top + 40, 'font-size': 11, class: 'subtitle'});
  detail.textContent = subtitle;
  output.append(style, svg('rect', {x, y: y - top, width, height: height + top + bottom, fill: '#ffffff'}), heading, detail);
  // Exported labels use the standard scale and ignore the on-page buttons drawn over the map.
  const labels = labelState.get(root);
  if (labels) layoutLabels(root, labels.view, 1, false);
  for (const child of root.children) output.append(child.cloneNode(true));
  if (labels) layoutLabels(root, labels.view);
  if (options.stamp) {
    const stamp = svg('text', {x: x + 16, y: y + height - 16, 'font-size': 46, 'font-weight': 700, class: 'stamp'});
    stamp.textContent = options.stamp;
    output.append(stamp);
  }
  output.querySelectorAll('title').forEach(node => node.remove());
  lines.forEach((note, index) => {
    const line = svg('text', {x: x + 12, y: y + height + 14 + index * lineHeight, 'font-size': 10, class: 'source'});
    line.textContent = note;
    output.append(line);
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(output);
}
