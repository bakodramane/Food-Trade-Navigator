import {geoEqualEarth, geoGraticule10, geoInterpolate, geoPath} from 'd3-geo';
import type {FeatureCollection, Geometry, LineString} from 'geojson';
import type {Area} from './data';
import {read} from './data';

type Properties = {id: string; label: string; point: [number, number]};
type World = FeatureCollection<Geometry, Properties>;
const svgNS = 'http://www.w3.org/2000/svg';

export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const element = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
  return element;
}

const worldValid = (value: unknown): value is World =>
  !!value && typeof value === 'object' && (value as World).type === 'FeatureCollection' &&
  Array.isArray((value as World).features);

const projection = geoEqualEarth().scale(145).translate([450, 255]).precision(0.25);
const path = geoPath(projection);
export const loadWorld = () => read('world.json', worldValid);

type MapOptions = {
  world: World; areas: Record<string, Area>; reporter: string; partner: string;
  flows: {code: string; value: number}[]; national: Map<string, number>; totals: boolean;
  change: boolean; importing: boolean; scale: string; zoom: number; pan: [number, number];
  describe: (code: string, mode: "national" | "bilateral") => string;
  onSelect: (code: string) => void; onPartner: (code: string) => void;
};
const shades = ['#d8eada', '#b4d7b9', '#7db88c', '#479a69', '#236b4b'];
export const colours = shades;
export const diverging = ['#a7492c', '#d68667', '#edf1eb', '#78af91', '#26714f'];

export function drawMap(root: SVGSVGElement, settings: MapOptions) {
  const {world, areas, reporter, partner, flows, national, totals, change, importing, scale} = settings;
  const byIso = new Map(Object.entries(areas).filter(([, area]) => area.iso && area.kind === 'country')
    .map(([code, area]) => [area.iso, code]));
  const points = new Map(world.features.map(({properties}) => [properties.id, properties.point]));
  const defs = svg('defs');
  const arrow = svg('marker', {id: 'arrow', viewBox: '0 0 10 10', refX: 9, refY: 5,
    markerWidth: 8, markerHeight: 8, orient: 'auto', markerUnits: 'userSpaceOnUse'});
  arrow.append(svg('path', {d: 'M 0 0 L 10 5 L 0 10 z', fill: 'context-stroke'}));
  defs.append(arrow);
  const layer = svg('g', {transform: `translate(${450 + settings.pan[0]} ${230 + settings.pan[1]}) scale(${settings.zoom}) translate(-450 -230)`});
  root.replaceChildren(defs, layer);
  layer.append(svg('path', {d: path(geoGraticule10()) ?? '', class: 'graticule'}));
  const highest = Math.max(0, ...[...national.values()].map(value => change ? Math.abs(value) : value));
  const scaled = (value: number) => scale === 'log' ? Math.log1p(value) : value;

  for (const feature of world.features) {
    const code = byIso.get(feature.properties.id);
    const value = code ? national.get(code) : undefined;
    const magnitude = value === undefined ? 0 : value / (highest || 1);
    const changeBin = magnitude === 0 ? 2 : magnitude < -0.5 ? 0 : magnitude < 0 ? 1 : magnitude <= 0.5 ? 3 : 4;
    const shade = value === undefined ? '#dfe6df' : change ? diverging[changeBin] : value < 0 ? '#dfe6df' :
      shades[Math.min(4, Math.floor(5 * scaled(value) / (scaled(highest) || 1)))];
    const country = svg('path', {d: path(feature) ?? '', class: code === reporter ? 'country selected' : 'country',
      fill: totals ? shade : code === reporter ? '#28704f' : '#dce5d9'});
    const title = svg('title');
    title.textContent = code ? settings.describe(code, "national") : feature.properties.label;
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
  for (const flow of [...flows].reverse()) {
    const endpoint = points.get(areas[flow.code]?.iso ?? '');
    if (!endpoint || flow.code === reporter) continue;
    const curve = geoInterpolate(...(importing ? [endpoint, origin] : [origin, endpoint]) as
      [[number, number], [number, number]]);
    const line: LineString = {type: 'LineString', coordinates: Array.from({length: 25},
      (_, i) => curve(0.035 + i * 0.93 / 24))};
    const route = svg('path', {d: path(line) ?? '', class: 'route',
      'marker-end': 'url(#arrow)', 'stroke-width': 0.9 + 3.4 * Math.sqrt(flow.value / max),
      stroke: flow.code === partner ? '#a94d22' : '#36825f'});
    const title = svg('title');
    title.textContent = settings.describe(flow.code, "bilateral");
    route.append(title);
    route.addEventListener('click', () => settings.onPartner(flow.code));
    layer.append(route);
    const point = projection(endpoint);
    if (point) {
      const dot = svg('circle', {cx: point[0], cy: point[1], r: 3.1, class: 'partner-dot'});
      dot.addEventListener('click', () => settings.onPartner(flow.code));
      layer.append(dot);
    }
  }
  const point = projection(origin);
  if (point) {
    layer.append(svg('circle', {cx: point[0], cy: point[1], r: 10, class: 'origin-ring'}),
      svg('circle', {cx: point[0], cy: point[1], r: 5.6, class: 'origin-dot'}));
  }
}
